# Aurora House Curling

[![make.fun competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![make.fun rank](https://make.fun/badge/best-curling-game-20261228-2125/yajingchen2/aurora-house-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![make.fun reward](https://make.fun/badge/best-curling-game-20261228-2125/yajingchen2/aurora-house-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

Aurora House Curling is a complete offline browser curling game built for the
[make.fun curling-game competition](https://make.fun/bounty/best-curling-game-20261228-2125).
Play as Ember against the Glacier AI over 2, 4, or 6 ends, with hammer rules,
late curl, takeouts, guards, draws, and hold-to-sweep control.

## Play

Serve the `game/` directory with any static file server, or open
`game/index.html` in desktop Chrome. The game needs no build step and makes no
network requests.

- Move the mouse to aim.
- Press `A` or `D` to choose in-turn or out-turn.
- Hold and release to set throwing weight.
- Hold while your stone travels to sweep.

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
