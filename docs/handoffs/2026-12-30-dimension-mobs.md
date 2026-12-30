# Handoff: 2026-12-30, creatures of the private dimensions

## What changed

- **Friendly creatures** in all three private dimensions. Using anything on one, also a block, opens a box to tell it what to do. Only the player whose dimension it is can.
- **Hostile creatures** in the deep caves, and a **boss** in the big hall at the bottom of each.
- **Ice, Gloomroot and Thornbloom** swords, pickaxes and armor that only they drop.
- All of it: `docs/features/dimension-creatures.md`.

The owner answered the questions: jobs like golems, only the owner may tell them, two hostile kinds and a boss, the gear works everywhere.

## Good to know

- `SUITS` can now be marked `found`, like weapons. Lists of suits that anybody may have go through `isFreeSuit()`.
- The new creature and item keys are saved with worlds, so never rename them.
- A shot of a creature only hits the local player. Friends get those of the new creatures with a "spit" message.

## Tested

`tests/natives.mjs` in the real caves and `tests/natives-friends.mjs` with a host and a friend. Not tried: real players on two computers, and walking the whole way down by hand.

## Second round: more kinds and nine bosses

- 10 kinds in each dimension, each with a builder in `entities/native-models.js`. The keys of the first round are the same, because they are saved with worlds. `frosttyrant` is now the Glacier Gorilla, `gloomtyrant` the Gloom Knight and `thorntyrant` Thornmaw.
- To add a kind: a row in `data/creatures.js`, the key in `data/natives.js` (and TRICKS), and a builder.
- Boss fights are in `entities/boss-moves.js`: the host decides, and "bossmove" plays the move in every game. A new move is an entry of FIGHTS and one of PLAY.
- Every dimension has a gorilla, a knight and a snapping plant (Pablo's answer). `bossOf()` in `entities/natives.js` says which one waits in which cave.
- PRIZES in `data/natives.js` is what only that boss drops: `player/boss-prizes.js`. My guesses: the names, the powers, and that each of the nine drops something else.
