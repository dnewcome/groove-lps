// The pattern bank. Megamix works by letting the live pattern source each track
// from any of these stored patterns, independently, on the fly.

export const STEPS = 16; // 16th notes in one bar
export const TRACKS = 8;

/** Track voices, in order. Index = track slot used everywhere (sliders, knobs, kit). */
export const TRACK_NAMES = [
  "KICK",
  "SNARE",
  "C.HAT",
  "O.HAT",
  "CLAP",
  "TOM",
  "RIM",
  "CYM",
] as const;

// Lockable per-voice parameters. A "parameter lock" overrides one of these on a
// single step; unlocked params fall back to the track's base value.
export type ParamId = "pitch" | "decay" | "cutoff" | "pan";

export interface Step {
  on: boolean;
  vel: number; // 0..1
  // Per-step parameter locks. Part of the pattern's note data, so they travel
  // with the track when megamix sources it into another pattern.
  lock?: Partial<Record<ParamId, number>>;
}

export type TrackSeq = Step[]; // length STEPS
export type PatternTracks = TrackSeq[]; // length TRACKS

export interface Pattern {
  id: string; // "A".."H"
  name: string;
  tracks: PatternTracks;
}

const A = "A".charCodeAt(0);

/**
 * Compact authoring helper. A row string is 16 chars:
 *   '.' = off, 'x' = hit (vel .8), 'X' = accent (vel 1.0), 'o' = ghost (vel .45)
 */
function row(s: string): TrackSeq {
  const cells = s.replace(/\s/g, "");
  const out: TrackSeq = [];
  for (let i = 0; i < STEPS; i++) {
    const c = cells[i] ?? ".";
    const vel = c === "X" ? 1.0 : c === "x" ? 0.8 : c === "o" ? 0.45 : 0;
    out.push({ on: vel > 0, vel });
  }
  return out;
}

function pattern(idx: number, name: string, rows: string[]): Pattern {
  const tracks: PatternTracks = [];
  for (let t = 0; t < TRACKS; t++) tracks.push(row(rows[t] ?? "."));
  return { id: String.fromCharCode(A + idx), name, tracks };
}

// Eight deliberately distinct patterns so cross-pattern swaps are obvious by ear.
// Row order matches TRACK_NAMES: KICK SNARE C.HAT O.HAT CLAP TOM RIM CYM
export function makeBank(): Pattern[] {
  return [
    pattern(0, "FOUR", [
      "X...X...X...X...", // kick — four on the floor
      "....X.......X...", // snare backbeat
      "x.x.x.x.x.x.x.x.", // closed hat 8ths
      "..............x.", // open hat
      "................", // clap
      "................", // tom
      "................", // rim
      "X...............", // cymbal accent on 1
    ]),
    pattern(1, "BREAK", [
      "X.....X...X.....", // broken kick
      "....X.......X..o", // snare + ghost
      "x.xxx.x.x.xxx.x.", // busy hats
      "................",
      "................",
      "..........x...x.", // tom fills
      "..x...x...x...x.", // rim
      "................",
    ]),
    pattern(2, "HOUSE", [
      "X...X...X...X...",
      "................",
      "..x...x...x...x.", // offbeat hat
      "..............X.", // open hat offbeat feel
      "....X.......X...", // clap on backbeat
      "................",
      "................",
      "................",
    ]),
    pattern(3, "TRAP", [
      "X.......X.X.....", // sparse kick
      "........X.......", // snare on 3
      "x.x.xxxxx.x.xxxx", // rolling hats
      "................",
      "................",
      "................",
      "................",
      "................",
    ]),
    pattern(4, "ELEC", [
      "X.X.X.X.X.X.X.X.", // driving kick
      "....X.......X...",
      "xxxxxxxxxxxxxxxx", // 16th hats
      "................",
      "................",
      "................",
      "o.o.o.o.o.o.o.o.", // rim texture
      "................",
    ]),
    pattern(5, "DUB", [
      "X.........X.....", // laid-back kick
      "............X...", // late snare
      "....x.......x...",
      "x.............x.",
      "................",
      "X.....o.....o...", // tom melody-ish
      "................",
      "................",
    ]),
    pattern(6, "FUNK", [
      "X..X...X..X..X..", // syncopated kick
      "....X..o....X..o", // snare + ghosts
      "x.x.x.x.x.x.x.x.",
      "................",
      "................",
      "................",
      "..o..o..o..o..o.", // rim ride
      "................",
    ]),
    pattern(7, "MIN", [
      "X...............", // minimal: one kick
      "........X.......", // one snare
      "....x.......x...", // sparse hat
      "................",
      "................",
      "................",
      "................",
      "................",
    ]),
  ];
}
