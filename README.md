# Aurora House Curling — ride the aurora ribbons: coin-toss hammer, fresh ice every restart, impact shockwaves

[![make.fun competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![make.fun rank](https://make.fun/badge/best-curling-game-20261228-2125/yajingchen2/aurora-house-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![make.fun reward](https://make.fun/badge/best-curling-game-20261228-2125/yajingchen2/aurora-house-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Aurora House Curling is a complete offline browser curling game built for the
[make.fun curling-game competition](https://make.fun/bounty/best-curling-game-20261228-2125).
The northern ice is alive: every end, 1–2 **aurora ribbons** settle across the
sheet — visible bands of charged ice that really change a stone's friction and
curl as it crosses them. A cold ribbon (friction ×0.70, curl ×1.45) sends
stones running long and bending late; a warm ribbon (friction ×1.32, curl
×0.55) makes them check up and straighten. The glowing aim preview simulates
the same ice, so the bend is readable skill, never luck.

## Three modes

- **Match** — Ember vs **Sigrid Frost**, the Glacier AI skip: a patient
  guard-builder who hides her shot stone, punishes loose draws, and has
  something to say between ends. CLUB (friendly) or PRO (sharp) difficulty,
  2, 4 or 6 ends, 6 stones per side. A **coin toss** opens every match: the
  winner holds the hammer and throws last, so the other side throws first —
  it is a fair 50/50, never fixed to the opponent. After that the real
  hammer rules apply: scoring hands the hammer over, blank ends keep it.
- **Challenge** — 6 preset shot puzzles, each graded 0–3 stars from where the
  stones actually finish (18 stars in total, progress saved locally). Every
  attempt re-rolls the layout: preset stones jitter a few pixels and the ice
  and ribbons change, so a retry is a new read, not a memorised throw:
  1. *Draw to the Button* — one stone, empty house, land on the pin.
  2. *Take Out the Shot Stone* — remove Glacier's counter; stay in for more stars.
  3. *Guard the House* — park a guard in the gold zone in front of your shot stone.
  4. *Double Takeout* — remove both Glacier stones with one delivery.
  5. *Freeze to the Shot Stone* — stop touching her stone without moving it.
  6. *Steal the End* — Glacier counts 2 and holds the hammer; two stones to steal.
- **2P Local** — two players, one sheet, hot-seat turns with full scoring, a
  coin toss for the hammer (shown as P1/P2) and the same hammer rules.

## Living ice and tactics

- Each end rolls an ice condition — **Keen** (fast, late curl), **True**,
  **Heavy** (slow, frosty) or **Swingy** (big late curl) — shown on the HUD
  with its exact friction/curl multipliers, next to the ribbon readout.
  **Every restart is a fresh sheet**: new ice, new ribbon positions, a new
  coin toss and new AI choices (a `?seed=` URL instead gives a deterministic
  seed-plus-restart sequence for reproducible scenes).
- A **big centre scoreboard** (`EMBER 2 : 1 GLACIER`, leader highlighted)
  keeps the match score readable at a glance, with the per-end mini table,
  end count, hammer and remaining-stone dots around it.
- The tactical panel shows who is counting, the skip's suggested shot call,
  and a live preview of the counting if your stone stops where the preview
  line says. Shot calls (guard / draw / raise / takeout), in-turn and
  out-turn, and a weight meter with named zones guide every delivery.
- Sweeping carries the stone farther and holds its line, kicking up ice
  chips. Collisions land with weight: a light tap is a small kiss of sparks,
  a firm takeout throws an expanding **shockwave ring**, a contact flash, a
  spray of ice chips, both stones flashing and popping, a short camera
  shudder and a layered granite clack (ping + ice spray + low thump) — all
  scaled by impact speed. Scored ends burst into aurora confetti, and the
  camera leans gently toward the running stone.
- **Replay**: press `V` or the REPLAY button to watch the last delivery again.
- **Career**: match record (W–L–D), takeouts, challenge stars and five
  achievement badges persist in `localStorage` (fully failure-tolerant —
  the game plays identically where storage is unavailable).

## Play

Serve the `game/` directory with any static file server, or open
`game/index.html` in desktop Chrome. The game needs no build step, no assets
and makes no network requests; all sound is synthesised with WebAudio.

- Move the mouse to aim the broom; the preview line bends through the ribbons.
- Press `A` / `D` (or the TURN buttons) to choose in-turn or out-turn.
- Hold and release (mouse or `SPACE`) to set throwing weight.
- Hold while your stone travels to sweep.
- Keys: `1`–`4` shot calls · `V` replay · `P` pause · `M` mute ·
  `R` restart · `H` help · `Esc` main menu.

## Hand-in program

With Node.js 22.18 or later:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes the deterministic
`out/dossier.json` used by the competition grader.

## License

MIT. See [LICENSE](LICENSE).
