// GROOVE-LPS control surface (v1: megamix engine).
//
// The screen is laid out like the eventual hardware: a transport strip, the
// pattern bank, and one row per track with its megamix slider, level knob, and a
// live read-out of the 16 steps currently sourced for that track.

import { Engine } from "./audio/engine";
import { ParamId, Step, STEPS, TRACK_NAMES, TRACKS } from "./model/patterns";
import "./style.css";

const engine = new Engine();
const BANK_SIZE = engine.bank.length;

const app = document.getElementById("app")!;

// ---- helpers ---------------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const letter = (i: number) => String.fromCharCode("A".charCodeAt(0) + i);

// ---- transport strip -------------------------------------------------------

const playBtn = el("button", "btn play", "▶ PLAY");
const bpmInput = el("input", "bpm");
bpmInput.type = "number";
bpmInput.min = "60";
bpmInput.max = "200";
bpmInput.value = String(engine.bpm);

const beatLamps = el("div", "beatlamps");
const lamps: HTMLElement[] = [];
for (let b = 0; b < 4; b++) {
  const l = el("div", "lamp");
  lamps.push(l);
  beatLamps.appendChild(l);
}

const quantSel = el("select", "quant");
for (const q of ["instant", "beat", "bar"] as const) {
  const o = el("option");
  o.value = q;
  o.textContent = q.toUpperCase();
  if (q === engine.quant) o.selected = true;
  quantSel.appendChild(o);
}

const preBtn = el("button", "btn pre", "PRE-LISTEN");
preBtn.classList.toggle("on", engine.preListen);

// cue-mix crossfader: blend the headphone monitor between MAIN program and CUE
const cueFader = el("input", "cuefader") as HTMLInputElement;
cueFader.type = "range";
cueFader.min = "0";
cueFader.max = "100";
cueFader.value = String(engine.cueMix * 100);
cueFader.addEventListener("input", () => engine.setCueMix(Number(cueFader.value) / 100));
const cueWrap = el("div", "cuewrap");
cueWrap.append(el("span", "xlabel", "MAIN"), cueFader, el("span", "xlabel", "CUE"));

// free-run + nudge cluster
const nudgeBack = el("button", "btn nudge", "‹");
const tapBtn = el("button", "btn tap", "TAP");
const nudgeFwd = el("button", "btn nudge", "›");
const nudgeWrap = el("div", "nudgewrap");
nudgeWrap.append(nudgeBack, tapBtn, nudgeFwd);

const transport = el("div", "transport");
transport.append(
  playBtn,
  labeled("TEMPO", bpmInput),
  labeled("BEAT", beatLamps),
  labeled("QUANTIZE", quantSel),
  labeled("NUDGE / TAP", nudgeWrap),
  labeled("CUE MIX", cueWrap),
  preBtn,
);

function labeled(name: string, node: HTMLElement): HTMLElement {
  const wrap = el("div", "field");
  wrap.append(el("label", "fieldlabel", name), node);
  return wrap;
}

// ---- pattern bank ----------------------------------------------------------

// An abbreviated 8x16 view of a pattern's note data (tracks are fixed; only the
// notes are stored per pattern), plus a moving position column.
function buildMini(patIdx: number): { mini: HTMLElement; pos: HTMLElement } {
  const mini = el("div", "mini");
  const p = engine.bank[patIdx];
  for (let t = 0; t < TRACKS; t++) {
    for (let s = 0; s < STEPS; s++) {
      const d = el("div", "mdot");
      if (p.tracks[t][s].on) d.classList.add("hit");
      if (s % 4 === 0) d.classList.add("mbeat");
      mini.appendChild(d);
    }
  }
  const pos = el("div", "mpos");
  mini.appendChild(pos);
  return { mini, pos };
}

const bankRow = el("div", "bank");
bankRow.append(el("div", "banklabel", "BANK"));
const bankBtns: HTMLElement[] = [];
const bankPos: HTMLElement[] = [];
for (let i = 0; i < BANK_SIZE; i++) {
  const b = el("button", "patbtn");
  const { mini, pos } = buildMini(i);
  const cap = el("div", "patcap");
  cap.innerHTML = `<span class="patid">${engine.bank[i].id}</span><span class="patname">${engine.bank[i].name}</span>`;
  b.append(mini, cap);
  b.addEventListener("click", () => engine.selectPattern(i));
  bankBtns.push(b);
  bankPos.push(pos);
  bankRow.appendChild(b);
}

// ---- hotcues: store a scene (per-track sources) + a launch step -------------

interface Hotcue {
  sources: number[];
  step: number;
}
const hotcues: Array<Hotcue | null> = new Array(8).fill(null);
let setMode = false;

const hcRow = el("div", "hotcues");
hcRow.append(el("div", "banklabel", "HOTCUE"));
const setBtn = el("button", "btn setcue", "SET");
hcRow.appendChild(setBtn);
const hcBtns: HTMLElement[] = [];
for (let i = 0; i < 8; i++) {
  const b = el("button", "hcbtn empty");
  b.innerHTML = `<span class="hcnum">${i + 1}</span><span class="hclabel">—</span>`;
  b.addEventListener("click", () => hotcueClick(i));
  b.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    hotcues[i] = null;
  });
  hcBtns.push(b);
  hcRow.appendChild(b);
}
setBtn.addEventListener("click", () => {
  setMode = !setMode;
  setBtn.classList.toggle("on", setMode);
});

function hotcueClick(i: number) {
  if (setMode) {
    const step = engine.isPlaying ? Math.max(0, engine.playStep) : 0;
    hotcues[i] = { sources: engine.snapshotSources(), step };
    setMode = false;
    setBtn.classList.remove("on");
  } else {
    const hc = hotcues[i];
    if (hc) engine.launch(hc.sources, hc.step);
  }
}

function hcText(hc: Hotcue | null): string {
  if (!hc) return "—";
  const allSame = hc.sources.every((s) => s === hc.sources[0]);
  const pat = allSame ? letter(hc.sources[0]) : "MIX";
  return `${pat}·${hc.step + 1}`;
}

// ---- track rows ------------------------------------------------------------

interface TrackUI {
  row: HTMLElement;
  cells: HTMLElement[];
  srcSlider: HTMLInputElement;
  srcWrap: HTMLElement;
  srcLabel: HTMLElement;
  mute: HTMLElement;
  cue: HTMLElement;
}

const trackUIs: TrackUI[] = [];
const tracksWrap = el("div", "tracks");

for (let t = 0; t < TRACKS; t++) {
  const row = el("div", "track");

  const name = el("div", "trackname", TRACK_NAMES[t]);

  // megamix slider: position = source pattern index
  const srcSlider = el("input", "src") as HTMLInputElement;
  srcSlider.type = "range";
  srcSlider.min = "0";
  srcSlider.max = String(BANK_SIZE - 1);
  srcSlider.step = "1";
  srcSlider.value = "0";
  const srcLabel = el("div", "srclabel", "A");
  srcSlider.addEventListener("input", () => {
    engine.setSource(t, Number(srcSlider.value));
  });
  const srcWrap = el("div", "srcwrap");
  srcWrap.append(srcSlider, srcLabel);

  // level knob (one of the 8 knobs)
  const knob = el("input", "knob") as HTMLInputElement;
  knob.type = "range";
  knob.min = "0";
  knob.max = "100";
  knob.value = String(Math.round(engine.level[t] * 100));
  knob.addEventListener("input", () => {
    engine.level[t] = Number(knob.value) / 100;
  });

  const mute = el("button", "tbtn mute", "M");
  mute.addEventListener("click", () => {
    engine.muted[t] = !engine.muted[t];
    mute.classList.toggle("on", engine.muted[t]);
  });

  const cue = el("button", "tbtn cue", "CUE");
  cue.addEventListener("click", () => {
    engine.cued[t] = !engine.cued[t];
    cue.classList.toggle("on", engine.cued[t]);
  });

  // 16-step read-out of the currently sourced track
  const grid = el("div", "grid");
  const cells: HTMLElement[] = [];
  for (let s = 0; s < STEPS; s++) {
    const c = el("div", "cell");
    if (s % 4 === 0) c.classList.add("beat");
    c.addEventListener("click", () => selectCell(t, s));
    cells.push(c);
    grid.appendChild(c);
  }

  const controls = el("div", "controls");
  controls.append(
    name,
    mute,
    cue,
    labeled("LVL", knob),
    labeled("MEGAMIX", srcWrap),
  );

  row.append(controls, grid);
  tracksWrap.appendChild(row);
  trackUIs.push({ row, cells, srcSlider, srcWrap, srcLabel, mute, cue });
}

// ---- parameter-lock panel --------------------------------------------------
// Click a step to focus it; the panel edits that step's per-step parameter locks
// (pitch/decay/cutoff/pan). An unlocked param shows the track's base value.

interface Focus {
  track: number;
  step: number;
  pattern: number;
}
let focus: Focus | null = null;

interface ParamSpec {
  id: ParamId;
  name: string;
  min: number;
  max: number;
  enc: (v: number) => number; // engine value -> slider value
  dec: (s: number) => number; // slider value -> engine value
}
const PARAMS: ParamSpec[] = [
  { id: "pitch", name: "PITCH", min: -24, max: 24, enc: (v) => v, dec: (s) => s },
  { id: "decay", name: "DECAY", min: 5, max: 100, enc: (v) => Math.round(v * 100), dec: (s) => s / 100 },
  { id: "cutoff", name: "CUTOFF", min: 0, max: 100, enc: (v) => Math.round(v * 100), dec: (s) => s / 100 },
  { id: "pan", name: "PAN", min: -100, max: 100, enc: (v) => Math.round(v * 100), dec: (s) => s / 100 },
];

function fmt(id: ParamId, v: number): string {
  if (id === "pitch") return `${v > 0 ? "+" : ""}${v} st`;
  if (id === "pan") return v === 0 ? "C" : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`;
  return `${Math.round(v * 100)}%`;
}

const plock = el("div", "plock hidden");
const plkTitle = el("div", "plk-title");
const plkOn = el("button", "tbtn", "STEP");
const plkVel = el("input", "plk-vel") as HTMLInputElement;
plkVel.type = "range";
plkVel.min = "0";
plkVel.max = "100";
const plkClear = el("button", "btn", "CLEAR LOCKS");
const plkClose = el("button", "btn", "✕");
const plkHead = el("div", "plk-head");
plkHead.append(plkTitle, plkOn, labeled("VEL", plkVel), plkClear, plkClose);

const plkParams = el("div", "plk-params");
const paramInputs: Record<string, { slider: HTMLInputElement; dot: HTMLElement; val: HTMLElement }> = {};
for (const P of PARAMS) {
  const wrap = el("div", "plk-param");
  const lab = el("div", "plk-plabel", P.name);
  const dot = el("div", "plk-dot");
  lab.appendChild(dot);
  const slider = el("input", "plk-slider") as HTMLInputElement;
  slider.type = "range";
  slider.min = String(P.min);
  slider.max = String(P.max);
  slider.step = "1";
  const val = el("div", "plk-val");
  slider.addEventListener("input", () => setLock(P.id, P.dec(Number(slider.value))));
  slider.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    clearLock(P.id);
  });
  wrap.append(lab, slider, val);
  plkParams.appendChild(wrap);
  paramInputs[P.id] = { slider, dot, val };
}
plock.append(plkHead, plkParams);

function getStep(): Step | null {
  if (!focus) return null;
  return engine.bank[focus.pattern].tracks[focus.track][focus.step];
}
function selectCell(track: number, step: number) {
  focus = { track, step, pattern: engine.source[track] };
  refreshPanel();
}
function setLock(id: ParamId, value: number) {
  const st = getStep();
  if (!st) return;
  if (!st.lock) st.lock = {};
  st.lock[id] = value;
  refreshPanel();
}
function clearLock(id: ParamId) {
  const st = getStep();
  if (!st || !st.lock) return;
  delete st.lock[id];
  if (Object.keys(st.lock).length === 0) st.lock = undefined;
  refreshPanel();
}
plkClose.addEventListener("click", () => {
  focus = null;
  plock.classList.add("hidden");
});
plkClear.addEventListener("click", () => {
  const st = getStep();
  if (st) st.lock = undefined;
  refreshPanel();
});
plkOn.addEventListener("click", () => {
  const st = getStep();
  if (st) st.on = !st.on;
  refreshPanel();
});
plkVel.addEventListener("input", () => {
  const st = getStep();
  if (st) st.vel = Number(plkVel.value) / 100;
});

function refreshPanel() {
  const st = getStep();
  if (!focus || !st) {
    plock.classList.add("hidden");
    return;
  }
  plock.classList.remove("hidden");
  plkTitle.textContent = `${TRACK_NAMES[focus.track]} · STEP ${focus.step + 1} · PTN ${letter(focus.pattern)}`;
  plkOn.classList.toggle("on", st.on);
  plkOn.textContent = st.on ? "ON" : "OFF";
  plkVel.value = String(Math.round(st.vel * 100));
  for (const P of PARAMS) {
    const locked = st.lock?.[P.id] !== undefined;
    const v = locked ? (st.lock![P.id] as number) : engine.params[focus.track][P.id];
    const inp = paramInputs[P.id];
    inp.slider.value = String(P.enc(v));
    inp.dot.classList.toggle("on", locked);
    inp.val.textContent = locked ? fmt(P.id, v) : `${fmt(P.id, v)} ·base`;
  }
}

// ---- assemble --------------------------------------------------------------

const header = el("div", "header");
header.innerHTML =
  `<span class="logo">GROOVE-LPS</span><span class="sub">megamix engine · v1</span>`;

app.append(header, transport, bankRow, hcRow, tracksWrap, plock);

const hint = el("div", "hint");
hint.innerHTML =
  "<b>PLAY</b>, then drag a track's <b>MEGAMIX</b> slider to source it from another " +
  "pattern — swaps on the next <b><span id='qhint'></span></b>, transport never stops. " +
  "Each <b>BANK</b> pad shows that pattern's note data abbreviated, with a live position " +
  "indicator; tap a pad to swap the whole pattern.<br>" +
  "<b>PRE-LISTEN</b> (on): while a swap is queued, the incoming part auditions in the cue " +
  "bus — raise the <b>CUE MIX</b> crossfader toward CUE to monitor it before it lands.<br>" +
  "<b>HOTCUE:</b> hit <b>SET</b> then a pad (or keys 1–8) to store the current scene + " +
  "position; tap a stored pad to relaunch that pattern from its step. Right-click clears.<br>" +
  "<b>P-LOCKS:</b> click any step to open the lock panel — move PITCH/DECAY/CUTOFF/PAN to " +
  "lock that param on just that step (cyan corner = locked; right-click a slider to unlock). " +
  "Locks live in the note data, so they ride along when megamix borrows the track.<br>" +
  "<b>Free-run + nudge:</b> set <b>QUANTIZE = INSTANT</b>, then hold <b>‹ / ›</b> (or ←/→) " +
  "to bend the clock and hit <b>TAP</b> (or T) to snap the grid onto your beat. " +
  "<b>Space</b> = play/stop.";
app.append(hint);

// ---- events ----------------------------------------------------------------

playBtn.addEventListener("click", async () => {
  if (engine.isPlaying) {
    engine.stop();
    playBtn.textContent = "▶ PLAY";
    playBtn.classList.remove("on");
  } else {
    await engine.play();
    playBtn.textContent = "■ STOP";
    playBtn.classList.add("on");
  }
});

bpmInput.addEventListener("change", () => {
  const v = Math.min(200, Math.max(60, Number(bpmInput.value) || engine.bpm));
  engine.bpm = v;
  bpmInput.value = String(v);
});

quantSel.addEventListener("change", () => {
  engine.quant = quantSel.value as Engine["quant"];
  updateQuantHint();
});

preBtn.addEventListener("click", () => {
  engine.preListen = !engine.preListen;
  preBtn.classList.toggle("on", engine.preListen);
});

// nudge: tap for a discrete shift, hold to bend the clock like a platter
const BEND = 0.08;
function bindNudge(btn: HTMLElement, dir: number) {
  const down = (e: Event) => {
    e.preventDefault();
    engine.nudge(dir);
    engine.setBend(dir * BEND);
    btn.classList.add("held");
  };
  const up = () => {
    engine.setBend(0);
    btn.classList.remove("held");
  };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointerleave", up);
  btn.addEventListener("pointercancel", up);
}
bindNudge(nudgeBack, -1);
bindNudge(nudgeFwd, 1);

function doTap() {
  engine.tap();
  tapBtn.classList.add("flash");
  setTimeout(() => tapBtn.classList.remove("flash"), 120);
}
tapBtn.addEventListener("click", doTap);

// keyboard: space=play, ←/→=nudge, T=tap (ignored while typing in a field)
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.code === "Space") {
    e.preventDefault();
    playBtn.click();
  } else if (e.code === "ArrowLeft") {
    engine.nudge(-1);
    engine.setBend(-BEND);
  } else if (e.code === "ArrowRight") {
    engine.nudge(1);
    engine.setBend(BEND);
  } else if (e.code === "KeyT") {
    doTap();
  } else if (e.code.startsWith("Digit")) {
    const n = Number(e.code.slice(5));
    if (n >= 1 && n <= 8) hotcueClick(n - 1);
  }
});
window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "ArrowRight") engine.setBend(0);
});

function updateQuantHint() {
  const q = document.getElementById("qhint");
  if (q) q.textContent = engine.quant === "instant" ? "step (instant)" : engine.quant;
}
updateQuantHint();

// ---- render loop -----------------------------------------------------------

function frame() {
  const cur = engine.currentStep();

  // beat lamps
  for (let b = 0; b < 4; b++) {
    const onBeat = cur >= 0 && Math.floor(cur / 4) === b;
    lamps[b].classList.toggle("on", onBeat);
  }

  for (let t = 0; t < TRACKS; t++) {
    const ui = trackUIs[t];
    const srcIdx = engine.source[t];
    const pendIdx = engine.pending[t];

    // keep slider label + pending state in sync
    ui.srcLabel.textContent = letter(pendIdx);
    const pending = engine.isPending(t);
    ui.srcWrap.classList.toggle("pending", pending);
    ui.srcLabel.classList.toggle("pending", pending);
    // mark the row when its incoming source is auditioning in the cue bus
    ui.row.classList.toggle("auditioning", pending && engine.preListen);

    // paint the currently sourced steps (solid), and ghost the incoming source
    // (semitransparent) while a swap is queued — it solidifies when it goes live.
    const seq = engine.bank[srcIdx].tracks[t];
    const inSeq = pending ? engine.bank[pendIdx].tracks[t] : null;
    for (let s = 0; s < STEPS; s++) {
      const cell = ui.cells[s];
      const sd = seq[s];
      cell.classList.toggle("on", sd.on);
      cell.classList.toggle("accent", sd.vel >= 1);
      cell.classList.toggle("play", s === cur);
      cell.classList.toggle("incoming", !!inSeq && inSeq[s].on);
      cell.classList.toggle("locked", !!sd.lock && Object.keys(sd.lock).length > 0);
      cell.classList.toggle(
        "sel",
        !!focus && focus.track === t && focus.step === s && engine.source[t] === focus.pattern,
      );
    }
  }

  // bank: active highlight, queued highlight, moving position indicator
  const allSame = engine.source.every((s) => s === engine.source[0]);
  const allPendSame = engine.pending.every((p) => p === engine.pending[0]);
  const activeIdx = allSame ? engine.source[0] : -1;
  const queuedIdx = allPendSame && engine.pending[0] !== activeIdx ? engine.pending[0] : -1;
  const playing = cur >= 0;
  for (let i = 0; i < BANK_SIZE; i++) {
    bankBtns[i].classList.toggle("active", i === activeIdx);
    bankBtns[i].classList.toggle("queued", i === queuedIdx);
    const pos = bankPos[i];
    pos.style.opacity = playing ? "1" : "0";
    if (playing) pos.style.transform = `translateX(${cur * 100}%)`;
  }

  // hotcues: keep labels + empty state in sync
  for (let i = 0; i < 8; i++) {
    const lab = hcBtns[i].querySelector(".hclabel");
    if (lab) lab.textContent = hcText(hotcues[i]);
    hcBtns[i].classList.toggle("empty", !hotcues[i]);
  }
  hcRow.classList.toggle("setting", setMode);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// expose for debugging
(window as unknown as { engine: Engine }).engine = engine;
