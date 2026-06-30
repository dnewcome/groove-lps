# GROOVE-LPS — kickoff brief

- **Problem:** Modern grooveboxes lost the MC-303's walk-up playability. None treat
  live cross-pattern track assembly (Megamix, but manual) as a first-class gesture,
  and cue/preview is usually missing or bolted on.
- **Done looks like:** A software simulator where one pattern plays without ever
  stopping, and per-track sliders pull individual tracks from your other stored
  patterns into it live (slider position = which pattern sources that track),
  switching cleanly on the bar — with a headphone cue bus.
- **Not now:** Real hardware, synth engine (sample-only for v1), pattern crossfade/
  scrub modes, deep editing/song mode. Pattern chaining is assumed, not the focus.
- **First slice:** The Megamix engine — N tracks, a small bank of stored patterns,
  per-track "source pattern" sliders, transport that never stops, quantized
  (on-the-bar) track swaps, driving simple sample playback.
- **Open question:** Quantization feel — do track swaps snap on the next bar, next
  beat, or instantly? And do partial-loop swaps need phase-align so a borrowed
  track stays in time? (Decide once we hear it.)

## Parking lot (great, but after the megamix core)

- **Arpeggiator** — the MC-303 arp is a standout; bring it back (ideally per-track,
  and megamix-aware so an arp'd track can be borrowed across patterns). Belongs once
  we have melodic/synth voices, since drum kits don't arpeggiate meaningfully.

## Target control surface (not built yet)

8 knobs, 16 keys, a few tact switches, headphone cue out. The cue bus is
architected so it can later accept *any* track/pattern, not just preview.

## Inspiration / anti-patterns

- **Inspired by:** Roland MC-303 (walk-up playability), MC-505 Megamix.
- **Rejects:** Octatrack-level complexity. Simplicity is a feature.
- Designer owns 4 real MC-303s (some modded with external transport control).
