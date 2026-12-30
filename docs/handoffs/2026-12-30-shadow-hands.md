# Handoff: 2026-12-30, shadow hands

## What changed

- **Three hands for ten minutes** instead of eight for one. New ones take the place of the old.
- **They hunt by themselves:** players first, as before, then the nearest creature that belongs to nobody. Called back, they stay with their owner.
- **40 times a golem:** 16,000 to a player. It was 320, less than the 400 of a golem in a Gloom Domain. `struck` messages may carry that much now (`MOST_STRUCK` in `net/messages.js`).

The owner chose ten minutes and 40 times. Three hands was a suggestion they left as it was. Guess, easy to change: new hands replace the old.

## Tested

`npm run test:strong`, with a host and a friend over the stand-in connection. Not tried: real players on two computers.
