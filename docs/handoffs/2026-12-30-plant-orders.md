# Handoff: 2026-12-30, telling the plants what to do

## What changed

- **P in your own plant domain** opens a box: hold somebody, build, grow plant fighters (Snaplings), heal, or any other command. In `docs/features/thornbloom.md`.
- **The order boxes work in your own private dimension:** J for the ice, P for the moss and the plants. In `docs/features/private-dimension.md`.
- J and P now go by the powers you have, not only by the one that is active.
- A hint on a touch screen that is replaced by nothing no longer stops the game (`ui/touch-words.js`).

Guesses, easy to change: what the garden can do (`GARDEN_ACTIONS` in `player/ice-actions.js`), that it leaves the headmaster alone, and the numbers of the fighters: 5 at most, 10 minutes, 10 damage (`entities/snaplings.js`).

## Tested

`npm run test:plant-orders` is new: one player, a host with a friend, and all three private dimensions. `npm run test:touch` taps the new buttons. Not tried: a real iPad, and real players on two computers.
