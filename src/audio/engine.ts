// The megamix engine.
//
// Core idea: the transport NEVER stops. The "live pattern" is an assembly — for
// each track slot it reads steps from whichever stored pattern that track is
// currently sourced from. Moving a megamix slider changes a track's *pending*
// source; the swap is applied at the next quantize boundary so it lands musically.
//
// Timing uses the Web Audio lookahead scheduler pattern (a coarse JS timer that
// schedules sample-accurate note onsets a little ahead of the audio clock).

import { makeBank, ParamId, Pattern, Step, STEPS, TRACKS } from "../model/patterns";
import { renderKit } from "./voices";

export type Quant = "instant" | "beat" | "bar";

const LOOKAHEAD_MS = 25; // how often the scheduler wakes
const SCHEDULE_AHEAD = 0.1; // seconds of audio scheduled in advance

export interface SwapEvent {
  track: number;
  from: number;
  to: number;
}

export class Engine {
  readonly bank: Pattern[] = makeBank();

  // Megamix state: which stored pattern sources each track right now, and what's
  // queued to take over at the next boundary.
  source: number[] = new Array(TRACKS).fill(0);
  pending: number[] = new Array(TRACKS).fill(0);

  // Per-track mixer state.
  level: number[] = new Array(TRACKS).fill(0.85);
  muted: boolean[] = new Array(TRACKS).fill(false);
  cued: boolean[] = new Array(TRACKS).fill(false);

  // Base per-voice params (global per track). Per-step locks override these.
  params: Record<ParamId, number>[] = Array.from({ length: TRACKS }, () => ({
    pitch: 0, // semitones
    decay: 1, // 0..1 length multiplier
    cutoff: 1, // 0..1 lowpass openness (1 = open)
    pan: 0, // -1..1
  }));

  bpm = 124;
  quant: Quant = "bar";

  // Headphone cue/monitor blend (a DJ-mixer "cue mix" crossfader):
  // 0 = monitor the MAIN program, 1 = monitor the CUE bus only, between = both.
  cueMix = 0;
  private master = 0.9;

  // Pre-listen: while a track's swap is queued (pending != source), audition the
  // INCOMING source in the cue bus so you can hear it before it lands on main.
  // This is the gesture where cue + megamix become one feature.
  preListen = true;

  isPlaying = false;
  private step = 0; // next step index to schedule (0..STEPS-1)
  private nextNoteTime = 0;
  private timer: number | null = null;

  private ctx: AudioContext | null = null;
  private kit: AudioBuffer[] = [];
  private mainBus!: GainNode;
  private cueBus!: GainNode;
  private ready = false;

  // For UI: a queue of upcoming notes so the playhead can track the *sounding*
  // step rather than the (look-ahead) scheduled step.
  private uiQueue: Array<{ step: number; time: number }> = [];
  private lastUiStep = -1;

  onSwap: ((e: SwapEvent) => void) | null = null;

  /** Lazily create the audio context + render the kit. Call from a user gesture. */
  async init(): Promise<void> {
    if (this.ready) return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.mainBus = ctx.createGain();
    this.cueBus = ctx.createGain();
    this.mainBus.gain.value = 0.9;
    this.cueBus.gain.value = 0.9;
    // Both buses sum to the one output we have in a browser. On real hardware the
    // cue bus would feed a separate physical (headphone) output.
    this.mainBus.connect(ctx.destination);
    this.cueBus.connect(ctx.destination);
    this.setCueMix(this.cueMix);
    this.kit = await renderKit(ctx.sampleRate);
    this.ready = true;
  }

  async play(): Promise<void> {
    await this.init();
    if (this.ctx!.state === "suspended") await this.ctx!.resume();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.nextNoteTime = this.ctx!.currentTime + 0.05;
    this.timer = window.setInterval(() => this.scheduler(), LOOKAHEAD_MS);
  }

  stop(): void {
    this.isPlaying = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.step = 0;
    this.uiQueue.length = 0;
    this.lastUiStep = -1;
  }

  /** Queue a track to source from a different pattern. */
  setSource(track: number, patternIdx: number): void {
    this.pending[track] = patternIdx;
    // When stopped, or in instant mode, there's no musical reason to defer.
    if (!this.isPlaying || this.quant === "instant") this.applyTrack(track);
  }

  /** Queue ALL tracks to a single pattern (classic "select pattern" gesture). */
  selectPattern(patternIdx: number): void {
    for (let t = 0; t < TRACKS; t++) this.setSource(t, patternIdx);
  }

  private applyTrack(t: number): void {
    if (this.source[t] === this.pending[t]) return;
    const e: SwapEvent = { track: t, from: this.source[t], to: this.pending[t] };
    this.source[t] = this.pending[t];
    this.onSwap?.(e);
  }

  private isBoundary(step: number): boolean {
    if (this.quant === "bar") return step === 0;
    if (this.quant === "beat") return step % 4 === 0;
    return true; // instant boundaries every step (already applied on set)
  }

  /** True if a track has a queued swap not yet applied. */
  isPending(t: number): boolean {
    return this.source[t] !== this.pending[t];
  }

  private scheduler(): void {
    const ctx = this.ctx!;
    while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD) {
      // Apply queued megamix swaps at the boundary BEFORE scheduling this step,
      // so the boundary step already plays the new source.
      if (this.isBoundary(this.step)) {
        for (let t = 0; t < TRACKS; t++) this.applyTrack(t);
      }
      this.scheduleStep(this.step, this.nextNoteTime);
      this.uiQueue.push({ step: this.step, time: this.nextNoteTime });

      this.nextNoteTime += this.secondsPerStep();
      this.step = (this.step + 1) % STEPS;
    }
  }

  /** Nominal 16th-note duration, ignoring any live tempo bend. */
  private baseStep(): number {
    return 60 / this.bpm / 4;
  }

  /** Step duration the scheduler actually advances by, including a held bend. */
  private secondsPerStep(): number {
    return this.baseStep() / (1 + this.bend);
  }

  // ---- free-run + nudge -----------------------------------------------------
  // The transport runs free; these let you realign it by hand if a trigger lands
  // late or early — without ever stopping.

  /** Held tempo bend: >0 runs faster (phase creeps forward), <0 slower. */
  bend = 0;
  setBend(b: number): void {
    this.bend = b;
  }

  /** One discrete phase shift. dir>0 = sooner (pull forward), dir<0 = later. */
  nudge(dir: number): void {
    if (!this.isPlaying || !this.ctx) return;
    this.nextNoteTime -= Math.sign(dir) * this.baseStep() * 0.12;
    const floor = this.ctx.currentTime + 0.005;
    if (this.nextNoteTime < floor) this.nextNoteTime += this.baseStep();
  }

  /** Snap the running grid so a step boundary lands on this instant (your tap). */
  tap(): void {
    if (!this.isPlaying || !this.ctx) return;
    const now = this.ctx.currentTime;
    const sps = this.baseStep();
    const r = (((this.nextNoteTime - now) % sps) + sps) % sps; // time to next grid line
    if (r <= sps - r) this.nextNoteTime -= r; // nearest line is ahead -> pull it here
    else this.nextNoteTime += sps - r; // nearest line just passed -> push to here
    const floor = now + 0.005;
    if (this.nextNoteTime < floor) this.nextNoteTime += sps;
  }

  private scheduleStep(step: number, time: number): void {
    for (let t = 0; t < TRACKS; t++) {
      if (this.muted[t]) continue;

      // Committed source -> main bus (or the cue bus if this track is solo-cued).
      const cur = this.bank[this.source[t]].tracks[t][step];
      if (cur.on) this.trigger(t, time, cur, this.cued[t] ? this.cueBus : this.mainBus);

      // Pre-listen: audition the queued (pending) source in the cue bus so the
      // incoming part can be heard before it lands on main at the next boundary.
      if (this.preListen && this.isPending(t)) {
        const pend = this.bank[this.pending[t]].tracks[t][step];
        if (pend.on) this.trigger(t, time, pend, this.cueBus);
      }
    }
  }

  private trigger(track: number, time: number, cell: Step, bus: GainNode): void {
    const ctx = this.ctx!;
    const base = this.params[track];
    // effective param = per-step lock, else the track's base value
    const pitch = cell.lock?.pitch ?? base.pitch;
    const decay = cell.lock?.decay ?? base.decay;
    const cutoff = cell.lock?.cutoff ?? base.cutoff;
    const pan = cell.lock?.pan ?? base.pan;

    const amp = cell.vel * this.level[track];
    if (amp <= 0) return;

    const buf = this.kit[track];
    const node = ctx.createBufferSource();
    node.buffer = buf;
    node.playbackRate.value = Math.pow(2, pitch / 12);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 200 * Math.pow(90, cutoff); // ~200 Hz (closed) .. 18 kHz (open)

    const dur = Math.max(0.02, buf.duration * decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, amp * 0.001), time + dur);

    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;

    node.connect(lp).connect(g).connect(panner).connect(bus);
    node.start(time);
    node.stop(time + dur + 0.02);
  }

  /** Returns the step index currently sounding, for the UI playhead. -1 if idle. */
  currentStep(): number {
    if (!this.isPlaying || !this.ctx) return -1;
    const now = this.ctx.currentTime;
    while (this.uiQueue.length && this.uiQueue[0].time <= now) {
      this.lastUiStep = this.uiQueue.shift()!.step;
    }
    return this.lastUiStep;
  }

  /** Crossfade the headphone monitor between MAIN program (0) and CUE bus (1). */
  setCueMix(x: number): void {
    this.cueMix = Math.min(1, Math.max(0, x));
    if (!this.mainBus) return;
    const a = (this.cueMix * Math.PI) / 2; // equal-power blend
    this.mainBus.gain.value = this.master * Math.cos(a);
    this.cueBus.gain.value = this.master * Math.sin(a);
  }

  // ---- position + hotcues ---------------------------------------------------

  /** The step currently sounding (for capturing a hotcue at this instant). */
  get playStep(): number {
    return this.lastUiStep;
  }

  /** Snapshot the per-track megamix source assignment (a "scene"). */
  snapshotSources(): number[] {
    return [...this.source];
  }

  /** Re-anchor the running transport so the next step is `step`. */
  jumpToStep(step: number): void {
    this.step = ((step % STEPS) + STEPS) % STEPS;
    this.lastUiStep = this.step;
    if (this.isPlaying && this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.02;
      this.uiQueue.length = 0;
    }
  }

  /**
   * Launch a hotcue: slam the stored source assignment in immediately (ignoring
   * quantize — a hotcue is a deliberate jump) and re-anchor playback to `step`.
   */
  launch(sources: number[], step: number): void {
    for (let t = 0; t < TRACKS; t++) {
      this.pending[t] = sources[t];
      this.applyTrack(t);
    }
    this.jumpToStep(step);
  }
}
