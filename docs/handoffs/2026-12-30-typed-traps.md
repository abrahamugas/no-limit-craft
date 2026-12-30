# Handoff: 2026-12-30, typing your own traps

## What changed

The owner typed a trap and got a big statue of a person: the game didn't know the word "trap" and built its best guess. Now a typed trap is a trap, and does what the words say in their order. See `docs/features/typed-traps.md`.

`digBlocks()` in `world/temp-blocks.js` is new: a hole that fills up again and is never saved.

## Guesses

Made without the owner's answers, and easy to change: all three powers have it, a trap works once, creatures set it off too, 20 traps at most, the list of steps and all numbers (`data/trap-steps.js`, `PLAYER_DAMAGE` and `CREATURE_DAMAGE` in `player/order-traps.js`). The damage is low on purpose: whoever is knocked out starts somewhere else and misses the rest of the trap.

## Tested

`npm run test:traps` is new: the words, all three kinds, and a host with a friend, both ways. Not tried: a real iPad, real players on two computers, and Claude reading words the game doesn't know, which only works on the Claude page.
