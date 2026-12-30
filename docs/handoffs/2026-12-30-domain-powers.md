# Handoff: 2026-12-30, powers of the domain form

## What changed

- **Made of your domain** (Q) you now have powers: `docs/features/domain-body.md`. It works in your own private dimension too.
- **`collides()` and `moveAndSlide()`** (`entities/physics.js`) know blocks that somebody can walk through: `body.passes`. Those under their feet still carry them.
- **`hurtPlayer()`** has a fourth value, the creature that did it.
- **Two new messages,** `chill` and `chilled`: whoever hurts somebody made of ice freezes.

The owner chose moving in the ground until Shift is pressed again, the trail that only you see, and that hitting doesn't end the disguise.

## Tested

`npm run test:domain-powers` is new: alone, and a host with a friend. Not tried: a real iPad, and real players on two computers.

## Good to know

A test that clears the ground in a Frost Realm or Plant Domain has to leave the heart (`W.realms[0].heart`), or the domain ends.
