// Synthesized drum kit, rendered offline into AudioBuffers.
//
// v1 is "sample-based": every voice is a one-shot AudioBuffer played by a
// BufferSource. These happen to be synthesized at startup, but the engine treats
// them exactly like loaded samples — so dropping in real .wav files later is a
// pure asset swap, no engine change. Order matches TRACK_NAMES.

import { TRACKS } from "../model/patterns";

type Build = (ctx: OfflineAudioContext) => void;

function whiteNoise(ctx: BaseAudioContext, dur: number): AudioBuffer {
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

async function render(sampleRate: number, dur: number, build: Build): Promise<AudioBuffer> {
  const len = Math.ceil(sampleRate * dur);
  const ctx = new OfflineAudioContext(1, len, sampleRate);
  build(ctx);
  return ctx.startRendering();
}

function kick(ctx: OfflineAudioContext) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(150, 0);
  o.frequency.exponentialRampToValueAtTime(45, 0.12);
  g.gain.setValueAtTime(1, 0);
  g.gain.exponentialRampToValueAtTime(0.0008, 0.35);
  o.connect(g).connect(ctx.destination);
  o.start(0);
  o.stop(0.4);
}

function snare(ctx: OfflineAudioContext) {
  const noise = ctx.createBufferSource();
  noise.buffer = whiteNoise(ctx, 0.2);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1400;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.9, 0);
  ng.gain.exponentialRampToValueAtTime(0.001, 0.18);
  noise.connect(hp).connect(ng).connect(ctx.destination);

  const o = ctx.createOscillator();
  o.type = "triangle";
  o.frequency.value = 185;
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.6, 0);
  og.gain.exponentialRampToValueAtTime(0.001, 0.12);
  o.connect(og).connect(ctx.destination);

  noise.start(0);
  o.start(0);
  o.stop(0.18);
}

function hat(ctx: OfflineAudioContext, dur: number) {
  const noise = ctx.createBufferSource();
  noise.buffer = whiteNoise(ctx, dur);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 7000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.5, 0);
  g.gain.exponentialRampToValueAtTime(0.001, dur);
  noise.connect(hp).connect(g).connect(ctx.destination);
  noise.start(0);
}

function clap(ctx: OfflineAudioContext) {
  const noise = ctx.createBufferSource();
  noise.buffer = whiteNoise(ctx, 0.25);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1200;
  bp.Q.value = 1.2;
  const g = ctx.createGain();
  // three quick bursts then a tail = the classic clap stutter
  const t = [0, 0.012, 0.024, 0.036];
  g.gain.setValueAtTime(0.0001, 0);
  for (const time of t) {
    g.gain.setValueAtTime(0.8, time);
    g.gain.exponentialRampToValueAtTime(0.05, time + 0.011);
  }
  g.gain.exponentialRampToValueAtTime(0.001, 0.22);
  noise.connect(bp).connect(g).connect(ctx.destination);
  noise.start(0);
}

function tom(ctx: OfflineAudioContext) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(160, 0);
  o.frequency.exponentialRampToValueAtTime(80, 0.18);
  g.gain.setValueAtTime(0.9, 0);
  g.gain.exponentialRampToValueAtTime(0.001, 0.3);
  o.connect(g).connect(ctx.destination);
  o.start(0);
  o.stop(0.32);
}

function rim(ctx: OfflineAudioContext) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "square";
  o.frequency.value = 1700;
  g.gain.setValueAtTime(0.5, 0);
  g.gain.exponentialRampToValueAtTime(0.001, 0.035);
  o.connect(g).connect(ctx.destination);
  o.start(0);
  o.stop(0.05);
}

function cymbal(ctx: OfflineAudioContext) {
  const noise = ctx.createBufferSource();
  noise.buffer = whiteNoise(ctx, 0.7);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 8000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.4, 0);
  g.gain.exponentialRampToValueAtTime(0.001, 0.6);
  noise.connect(hp).connect(g).connect(ctx.destination);
  noise.start(0);
}

/** Render the full kit. Returns one AudioBuffer per track, in TRACK_NAMES order. */
export async function renderKit(sampleRate: number): Promise<AudioBuffer[]> {
  const specs: Array<[number, Build]> = [
    [0.4, kick],
    [0.25, snare],
    [0.06, (c) => hat(c, 0.05)], // closed hat
    [0.35, (c) => hat(c, 0.3)], // open hat
    [0.28, clap],
    [0.34, tom],
    [0.06, rim],
    [0.72, cymbal],
  ];
  const kit = await Promise.all(specs.map(([dur, build]) => render(sampleRate, dur, build)));
  if (kit.length !== TRACKS) throw new Error("kit size mismatch");
  return kit;
}
