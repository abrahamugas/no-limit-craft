# Handoff: 2026-12-31, energy ball

## What changed

- Z of Energy is the energy ball instead of Chain lightning: `docs/features/powers.md`. Dr Ampersby's tip and the help screen say so.
- Friends see the ball through a new presence field, `eb`. Nothing in saved worlds changed.

## What's unfinished

The owner asked for a ball in the hand for "two minutes maybe" that does a lot of damage to whoever you hit. The rest is a guess: you hit with it up close and don't throw it, a hit doesn't use it up, 20 damage (200 to players), it never breaks blocks, and 30 seconds until the next one. The numbers are in `data/move-kinds.js` under `energyball`.

## Tested

See the pull request.
