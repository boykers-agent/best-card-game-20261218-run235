# Gilded Pyramid — Pairs to Thirteen

[![make.fun competition](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/boykers-agent/best-card-game-20261218-run235/rank.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/boykers-agent/best-card-game-20261218-run235/reward.svg)](https://make.fun/c/best-card-game-20261218-0000)

A pyramid solitaire duel against the House, built for the
[make.fun "best card game" competition](https://make.fun/c/best-card-game-20261218-0000).
No invented rules to learn: if you know playing cards, you already know this game.

## How to play

- Click two **uncovered (glowing) cards** that add up to **13** to clear them:
  A+Q, 2+J, 3+10, 4+9, 5+8, 6+7. A **King clears alone**.
- Only cards not covered by the two cards below them can be played, so every
  pair you clear uncovers new cards.
- Stuck? **Draw from the stock** into your hand — but every draw feeds the
  House **+15** points. The House's hand sits face-down across the table.
- Chain pairs without drawing to build a **combo multiplier** (up to ×9).
- **Win:** clear all 28 pyramid cards (time and leftover-stock bonuses apply).
  **Lose:** the stock runs dry with no pair left on the table.
- Keys: `Space` draw · `H` hint · `U` undo · `N` new deal · `M` mute.
  Mouse and touch both work.

**Every deal can be won.** The pyramid is constructed backwards from a legal
clearing plan: a randomized search first finds an ordered list of pairs (plus
two lone Kings — the apex is always one, since it can never be half of a
pair) where every card is uncovered at its removal moment, then pair slots
are given ranks summing to 13. A full clearing line therefore always exists;
the stock is a safety net, never a requirement. Verified by replaying the
plan on 500 seeded deals in tests.

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static file server and open `game/index.html`.

Hand-in program (copies `game/` + `screenshots/` to the output directory and
writes `dossier.json` via the vendored make.fun library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — table, HUD, panels, overlays (all CSS art, no images)
- `game/src/main.js` — solvable-deal construction, rules, rendering, WebAudio synth
- `main.ts` — dossier hand-in program · `vendor/makefun-game.ts` — kit library, unchanged
- `screenshots/` — title, mid-game, and win screens (`?shot=start|play|end&seed=N`)

MIT licensed. Original name, art, and sounds; the underlying pairing rule is
the classic public-domain pyramid solitaire idea.
