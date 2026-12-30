# Handoff: 2026-12-30, rooms out of moss

## What changed

- **P in your own Gloom Domain or Gloom Dimension builds rooms:** chest rooms, libraries, castles and everything else in `docs/features/builds.md`. The punch asks how you want it, as with Snowcrown (Z) and Thornbloom (X). In `docs/features/gloomroot.md`.
- `mossPalette()` in `commands/castle-materials.js` says what they are made of. `wantsRooms()` and `withHouse()` in `commands/ice-orders.js` read the words. `ownCells()` in `world/order-place.js` is what a build may never dig through.

Guesses, easy to change: a room without a building comes in a small house, and rooms stay when the domain closes.

## What's unfinished

- Orders to the ice (J) and the plants (P) still build without asking how you want it. Their Z and X do ask.

## Tested

`npm run test:moss-orders` now includes `tests/moss-rooms.mjs`, and a friend who builds rooms in a host's world. Not tried: real players on two computers.
