# GROOVE-LPS — hardware & interface plan

Living design doc for the physical instrument. The software in this repo is the v1
simulator that lets us design the *feel* before committing to hardware. This file is
where the control-surface and hardware thinking lives.

## Design philosophy

MC-303 walk-up playability + modern depth, **without** the menu-diving tax that makes
boxes like the Octatrack powerful but unwelcoming. The enabling idea:

> **Per-key screens dissolve the mode problem.** Every groovebox layers step-edit, note
> entry, pattern-select, mute, and hotcue onto one key matrix, then hides the active
> meaning behind a mode button you must remember. A screen in each keycap makes every
> key *self-labeling*, so the box can have modal depth while staying walk-up-simple.

Discipline: the win is **fewer hidden modes made legible**, not more modes. Keep the
mode count small (MC-303-small). Caps remove memorization; they are not an excuse to
multiply the surface.

## Control-surface variants

### Variant A — 16-key (MC-303 lineage)
8 knobs, 16 keys (steps + chromatic), a few tact switches, headphone cue out. Familiar,
two-handed, closest to the MC-303. OLED caps optional but valuable.

### Variant B — One-handed 8-key (2×4) + thumb SHIFT  ← actively exploring
A compact, **one-handed** performance surface: 8 keys in 2 rows of 4, with a SHIFT key
under the thumb. The other hand stays free for the megamix sliders, cue crossfader, and
nudge — or the unit is small/strap-on so you can move on stage (keytar-style liveness).

```
   [ 1 ][ 2 ][ 3 ][ 4 ]
   [ 5 ][ 6 ][ 7 ][ 8 ]
          [ SHIFT ]   <- thumb
```

Handedness: mirror the layout (SHIFT on the other side) for left/right-handed players.

#### Why 8 keys works so well here
The current instrument already has **8 of almost everything**, so 8 keys map 1:1 with no
shift gymnastics — SHIFT is only needed to page the 16 steps:

| Mode      | 8 keys are…        | Tap                         | SHIFT + key                |
|-----------|--------------------|-----------------------------|----------------------------|
| TRACK     | the 8 tracks       | select active track         | mute / unmute track        |
| STEP      | steps of the track | toggle step on/off          | reach steps 9–16 (page 2)  |
| PATTERN   | the 8 patterns A–H | queue whole-pattern swap    | (store / recall — TBD)     |
| HOTCUE    | the 8 hotcues      | trigger (launch scene+step) | set hotcue                 |

- **STEP paging:** keys 1–8 = steps 1–8; hold SHIFT for steps 9–16. Caps renumber while
  SHIFT is held; the playhead lights the relevant cap (with a hint when it's on the
  other page).
- **Hold a step key** = enter its parameter lock (p-lock). Value entry one-handed is the
  open question (see below).

#### SHIFT behavior
- **Hold** = momentary alt layer (caps flip to shifted labels while held).
- **Tap** (press+release, no other key) = cycle mode / open a mode picker on the caps.

One thumb does both layer-shift and mode-change; the caps always show the current
meaning, so the heavy layering never becomes guesswork.

## OLED-cap hardware notes

- **Displays:** either 16× (or 8×) small SPI color TFT/OLED (0.66–0.85", ST7789 /
  SSD1351) with chip-selects via a GPIO expander, **or** cheaper I²C mono OLEDs
  (SSD1306) behind a TCA9548A I²C mux (mono only — fixed I²C addresses clash without a
  mux). Color sells the pattern thumbnails; mono is simpler/cheaper. The 8-key variant
  halves the display count and cost.
- **Refresh:** OLED/TFT are fast enough for a sweeping playhead and live VU. **E-ink is
  ruled out** (Nemeio-style) — far too slow for live use.
- **Switch feel:** real mechanical switches *under* the caps — the MC-303's keys were
  satisfying and that shouldn't be sacrificed. Prior art: Optimus Popularis, Flux
  keyboard, Work Louder modules.
- **Stage readability:** OLED contrast wins under stage lights.
- **BOM honesty:** ~$3–10/display × (8 or 16) ≈ $25–160 in screens alone, before
  drivers. Boutique-acceptable, not mass-cheap. The simplicity here is in the **UX, not
  the BOM** — name that tradeoff openly.
- **Compute:** an RP2350 / ESP32-S3 / STM32H7 can fan out a framebuffer to several
  small displays; since the UI is already software, a small Linux SoC rendering per-key
  regions is also plausible.

## What each cap shows (per mode)

- **STEP:** step number, on/off (filled vs outline), velocity bar, p-lock glyphs
  (P/D/C/A for pitch/decay/cutoff/pan), playhead highlight → *read your p-locks across
  the bar on the keys.*
- **PATTERN:** the abbreviated pattern thumbnail (already rendered in the sim) + letter
  + a live position indicator.
- **HOTCUE:** the slot label (`C·9`, `MIX·n`, or `—`).
- **TRACK:** track name + live activity (VU) + mute state.

## Open questions

- **One-handed p-lock value entry.** Hold-step opens the lock; how is the value set
  without the other hand's knobs? Candidate: while holding a step, the 8 keys become a
  coarse value ramp, or a relative +/- pair. Needs prototyping.
- **Per-track megamix on the keys.** Megamix is continuous-ish (choose 1 of 8 source
  patterns per track). A MEGAMIX mode could be: tap track key → caps show A–H → tap
  target. Two-step vs. the one-gesture slider. How do keys and sliders coexist?
- **Mode switching ergonomics.** Tap-SHIFT-to-cycle vs. a dedicated mode key vs. chords.
- **Default mode count.** Resist creep; pick the smallest set that covers live needs.
- **Step paging clarity.** Making "you're on page 2 (steps 9–16)" unmistakable at a
  glance under stage lights.

## Roadmap

1. **Simulate OLED caps** in the app (render the 16/8 keys as little screens) to design
   what each cap shows per mode — before any hardware.
2. Prototype **Variant B** (one-handed 8-key + thumb SHIFT) interaction in the sim,
   leaning on the clean 8↔{tracks,patterns,hotcues} mapping.
3. Resolve the open questions above through use, not spec.
4. Then: display-driving breadboard (start with mono I²C + mux, or a few SPI TFTs).
