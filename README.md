# Aurora House Curling — Championship Tour: 4 rival skips, 4 venues, storm ends, your own skip name, live sweeping

[![make.fun competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![make.fun rank](https://make.fun/badge/best-curling-game-20261228-2125/yajingchen2/aurora-house-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![make.fun reward](https://make.fun/badge/best-curling-game-20261228-2125/yajingchen2/aurora-house-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Aurora House Curling is a complete offline browser curling game built for the
[make.fun curling-game competition](https://make.fun/bounty/best-curling-game-20261228-2125).
The northern ice is alive: every end, 1–3 **aurora ribbons** settle across the
sheet — visible bands of charged ice that really change a stone's friction and
curl as it crosses them. A cold ribbon (friction ×0.70, curl ×1.45) sends
stones running long and bending late; a warm ribbon (friction ×1.32, curl
×0.55) makes them check up and straighten. The glowing aim preview simulates
the same ice, so the bend is readable skill, never luck. Ribbons glow as
soft feathered light through the ice, and wind streams across the whole
arena — a light ambient drift on ordinary ends, a full gusting blow with
snow on storm ends.

The game opens on a title screen — **Start Game**, **Language**
(English / 中文, persisted locally; English by default) and **How to
Play** — before the mode menu. The whole game follows the chosen language — splash, menus, name
pop-up, match HUD, side rail, ice labels, banners, live commentary,
challenges, tour map and summaries (player names and rival proper
nouns stay as written).

## Championship Tour — 4 rival skips, 4 venues

Climb the tour in order; beat each skip to unlock the next venue (progress
persists locally, losing costs nothing — retry freely), and lift the
**Aurora Crown trophy** at the top. Every skip is a real AI personality:
guard/takeout tendencies drive her shot calls, error rates drive her
accuracy, and each venue bends the ice under its own scenery.

1. **Sigrid Frost, the Glacier Wall** at **Fjordlight Rink** (4 ends) —
   patient guard-builder: guards 80%, takeouts 45%, honest fjord ice.
2. **Anders Holt, the Harbour Hammer** at **Harborlight Arena** (4 ends) —
   takeout artist: hits 94% of open stones under the lighthouse; sea-softened
   ice and warm ribbons grip and straighten.
3. **Yuna Park, the Lantern Surgeon** at **Lantern Village Ice** (6 ends) —
   draw & freeze specialist on fast night ice with cold ribbons.
4. **Ingrid Solberg, the Aurora Queen** at **Aurora Crown Colosseum**
   (6 ends) — complete champion: 3 wide ribbons, charged ice, crowd and
   flags in the stands, and the trophy on the line.

The tour map shows every rival's quantified style (guard %, takeout %,
accuracy %), venue, ends and lock state before you play a stone.

## Aurora-storm ends and live commentary

- **⚡ One Aurora Storm end per match** (never the first), forecast on the
  commentary ticker from the coin toss so both skips can plan around it.
  When it breaks, the ribbons widen (×1.7) and multiply, wind and snow stream
  over the whole arena (stands, boards and sheet), and the whole sheet runs faster and curls harder —
  friction ×0.88, curl ×1.35, folded into the physics and the aim preview.
- **🎙 Live commentary ticker** along the bottom of the sheet, driven by real
  events: the counting after every delivery, takeouts, steals, big ends,
  hammer stones, hogged stones, blank ends and the storm forecast.
- Each end also rolls an ice condition — **Keen**, **True**, **Heavy** or
  **Swingy** — and each venue adds its own friction/curl tendency; the HUD
  shows the combined multipliers. **Every restart is a fresh sheet**: new
  ice, new ribbons, a new coin toss, a new storm end (a `?seed=` URL instead
  gives a deterministic sequence for reproducible scenes).

## Four modes

- **Championship** — the 4-stage tour above.
- **Match** — you vs **Sigrid Frost** (CLUB or PRO, 2, 4 or 6 ends,
  6 stones per side). A **coin toss** opens every match: the winner holds
  the hammer and throws last, so the other side throws first — a fair 50/50,
  never fixed. Scoring hands the hammer over; blank ends keep it.
- **Challenge** — 6 preset shot puzzles, each graded 0–3 stars from where the
  stones actually finish (18 stars in total, progress saved locally). Every
  attempt re-rolls the layout: preset stones jitter and the ice changes, so
  a retry is a new read, not a memorised throw:
  1. *Draw to the Button* — one stone, empty house, land on the pin.
  2. *Take Out the Shot Stone* — remove the shot stone; stay in for more stars.
  3. *Guard the House* — park a guard in the orange zone in front of your stone.
  4. *Double Takeout* — remove both rival stones with one delivery.
  5. *Freeze to the Shot Stone* — stop touching her stone without moving it.
  6. *Steal the End* — rival counts 2 and holds the hammer; two stones to steal.
- **2P Local** — two players, one sheet, hot-seat turns with full scoring, a
  coin toss for the hammer (shown as P1/P2) and the same hammer rules.

## Living ice and tactics

- A **big centre scoreboard** (`EMBER 4 : 3 YUNA`, leader highlighted) keeps
  the score readable at a glance, with the per-end mini table, end count,
  hammer, remaining-stone dots and the storm forecast around it. The stands
  strip above the sheet carries each venue's scenery — fjord flags, harbour
  lighthouse, village lanterns, colosseum crowd — without covering the ice.
- The tactical panel shows who is counting, the skip's suggested shot call,
  and a live preview of the counting if your stone stops where the preview
  line says. Shot calls (guard / draw / raise / takeout), in-turn and
  out-turn, and a weight meter with named zones guide every delivery.
- **Your own skip name**: press PLAY and a centred ✏ ENTER YOUR NAME
  pop-up asks for it — type your own (max 10 letters) or tap a preset
  (EMBER / NIILO / AURORA / FROST), then START. Esc cancels back to the
  menu. The name is remembered locally and rides the big scoreboard, the
  commentary ticker, end summaries and the trophy screen. Championship
  stages ask when you pick a stage; 2P asks for both players.
- **Both teams sweep, audibly**: sweeping is a trim, not a launch — it
  carries a stone ~11% farther and holds its line, so a draw swept the
  whole way still stops in the house. Hold while your stone runs (best
  when it looks short; an IF SWEPT ring previews the carry) and your two
  sweepers scrub in fast out-of-phase strokes — polished shine band,
  friction streaks, ice spray and a brush-friction sound that rises with
  broom power. The AI's sweepers work their stone too, lower and to the
  right in the stereo field, so you can hear whose brooms are down.
- **Guided weight control**: an always-on step strip (aim → spin → hold
  to charge → release → hold to sweep) lights up the current step, the
  weight meter reads out percent, zone (GUARD/DRAW/RAISE/TAKEOUT) and the
  predicted stop in metres — its call markers move with the ice, so DRAW
  weight on keen storm ice is honestly a shorter hold than on heavy ice, and a 10-second how-to card opens your first
  match. Longer hold = the stone slides farther — stated on screen. Collisions land with weight: a light tap is a small kiss of sparks,
  a firm takeout throws an expanding **shockwave ring**, a contact flash, a
  spray of ice chips, both stones flashing and popping, a short camera
  shudder and a layered granite clack — all scaled by impact speed. Scored
  ends burst into aurora confetti, and the camera leans toward the runner.
- **First-person delivery cam** 👁: click your thrower (or press `F`) and a
  picture-in-picture box opens top-left, riding the delivery in pseudo-3D —
  your hand on the handle and the house ahead while you aim, the stone
  pulling back as you charge, then the camera chasing it down the sheet
  with ribbons streaming past, stones sweeping by and both brooms scrubbing
  in from the sides when you sweep. It follows the AI's stone too, lingers
  on the resting stone, and closes with a click on the box.
- **Replay**: press `V` or the REPLAY button to watch the last delivery again.
- **Career**: tour progress and trophy, match record (W–L–D), takeouts,
  challenge stars and five achievement badges persist in `localStorage`
  (fully failure-tolerant — the game plays identically where storage is
  unavailable).

## Play

Serve the `game/` directory with any static file server, or open
`game/index.html` in desktop Chrome. The game needs no build step, no assets
and makes no network requests; all sound is synthesised with WebAudio.

- Press PLAY, then type your name in the pop-up (or tap a preset) and START.
- Move the mouse to aim the broom; the preview line bends through the ribbons.
- Press `A` / `D` (or the TURN buttons) to choose in-turn or out-turn.
- **Hold** mouse or `SPACE` to charge — the longer you hold, the farther
  the stone slides — then **release** to throw at the weight shown.
- **Hold again while your stone travels — if it looks short — to sweep**
  it farther and straighter. The IF SWEPT ring shows the carry first.
- Click your thrower (or `F`) for the first-person delivery cam; click
  the little box to close it.
- Keys: `1`–`4` shot calls · `F` first-person cam · `V` replay · `P` pause · `M` mute ·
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
