# Handoff: 2026-12-30, turning into your domain

## What changed

- **Q in your own domain** turns you into what it is made of, and back. In `docs/features/domain-body.md`.
- **The cairn of the Gloom Domain** heals its maker while it stands. In `docs/features/gloomroot.md`.

Guesses, easy to change: it is only a look, your powers still work, the Plant Domain makes you leaves and petals, the cairn gives 1 health every two seconds (`CAIRN_HEAL` in `player/snowcrown.js`), and ten broken stones end it (`CAIRN_BREAKS` in `world/frost-realm.js`).

Q no longer hits inside your own domain, so tests that punch there use `hit()` instead.

## Tested

`npm run test:domain-body` is new: one player, and a host with a friend. Not tried: a real iPad, and real players on two computers.
