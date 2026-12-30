# Handoff: 2026-12-30, K on a player

## What changed

- **Letting a friend into your own dimension** is K while you look at them, in all three kinds. C is only a power key again. The owner asked for this. They still right-click the portal first, and it is still for one visit.
- **K on any other player, anywhere,** makes them immune to your next domain, and K again takes it back: `docs/features/immunity.md`. The owner asked for this too.
- After a G move K still means kill, and lets nobody in.

Guesses, easy to change: what immune covers, 64 blocks, and that it is used up when the domain closes.

## Tested

`npm run test:immune` is new, and `npm run test:private-dimension` has checks for K, C and the touch button. Not tried: real players on two computers.
