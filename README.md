# GROOVE-LPS

A live-performance groovebox, designed simplicity-first in the spirit of the Roland
MC-303 — but with the one feature it never had as a first-class gesture: **Megamix**,
done by hand. Pull individual tracks out of your other patterns into the one that's
playing, live, on sliders, while the transport never stops.

This repo is the **v1 software simulator** — a browser app (TypeScript + Web Audio,
no framework) that proves out the workflow before any hardware exists.

> Inspired by the MC-303/MC-505. Deliberately rejects Octatrack-level complexity:
> simplicity is the feature.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
```

## What it does

- **Megamix** — each track has a slider that selects *which stored pattern* sources
  that track. Build the playing pattern as a live collage of your bank.
- **Non-stop transport** — swaps are quantized (instant / beat / bar) and land
  musically; the clock never stops.
- **Pre-listen cue** — while a swap is queued, the incoming part auditions in a
  separate cue bus so you hear it before it lands. A cue-mix crossfader (MAIN ↔ CUE,
  equal-power) blends the headphone monitor.
- **Free-run + nudge** — run free in INSTANT mode, then bend the clock (hold ‹/›) or
  TAP to snap the grid onto your beat if a trigger lands late or early.
- **Abbreviated pattern view** — every bank pad shows that pattern's note data with a
  live position indicator. Queued swaps preview as a semitransparent ghost that
  solidifies when they go live.
- **Hotcues** — store a scene (per-track sources) + a launch step; trigger to relaunch
  a pattern from a particular step. Keys 1–8.
- **Parameter locks** — click any step to lock pitch / decay / cutoff / pan on just
  that step. Locks live in the note data, so they ride along when megamix borrows the
  track.

## Controls

| | |
|---|---|
| Space | play / stop |
| ← / → | nudge (hold to bend the clock) |
| T | tap-align the grid |
| 1–8 | trigger hotcues |
| click step | open the parameter-lock panel |
| right-click | clear a hotcue / unlock a param |

## Architecture

- `src/model/patterns.ts` — the pattern bank. Tracks are fixed (8 voices); a pattern
  stores only note data (on/vel + optional per-step parameter locks).
- `src/audio/voices.ts` — drum kit synthesized into AudioBuffers at startup, played as
  one-shot samples (so real `.wav` files drop in later with no engine change).
- `src/audio/engine.ts` — non-stop transport + Web Audio lookahead scheduler, megamix
  source/pending state, quantized swaps, cue bus, nudge/tap, hotcues, p-lock playback.
- `src/main.ts` + `src/style.css` — the control surface.

See [`BRIEF.md`](./BRIEF.md) for the design brief and roadmap (real samples,
per-pattern length / phase-align, the 16 keys, and the MC-303 arpeggiator).

## Status

Early prototype, evolving fast. v1 goal is to nail the *feel* of the megamix gesture.
