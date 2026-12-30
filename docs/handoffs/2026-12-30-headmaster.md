# Handoff: 2026-12-30, abilities on the headmaster

## What changed

- **Every ability works on the headmaster** when they aren't in creative mode. New for them: the orders of the moss and the garden, being stolen from, and turning into a servant of the moss.
- Being knocked out no longer frees them from a moss trap.
- **A servant headmaster can still use commands and the menu,** but can't change shape with Mimic.
- `isSafeHeadmaster()` in `ranks.js` is the one place that decides. New abilities should ask it, or nothing at all.

Guesses, easy to change: the headmaster is safe in creative mode, and keeps their commands while they are a servant. As before, creative mode doesn't stop traps, being frozen, potions or gold.

## Tested

With a host and a friend in `tests/servants-friends.mjs`, `moss-orders-friends.mjs`, `plant-orders-friends.mjs`, `domain-turns-friends.mjs` and `ice-steal.mjs`. Not tried: real players on two computers.
