# Handoff: 2026-12-30, private dimensions

## What changed

- **A portal in every domain** leads to a dimension of your own: `docs/features/private-dimension.md`.
- **Friends** right-click the portal, and its maker looks at them and presses C. That is for one visit. The owner chose this.
- **Typing** in your own dimension needs no permission, as long as it only changes something in there.
- **Saving:** `dims.private` is new. Older worlds load as before, and an older version of the game leaves it alone.

Guesses, easy to change: a dimension for each player and kind of domain, the headmaster may enter all of them, and what is built there is saved.

## Tested

`npm run test:private-dimension` is new: alone, and a host with a friend. All other tests ran as well. Not tried: real players on two computers.

## Good to know

Code that compares places or picks a random spot should keep in mind that a private dimension is on the same map at x 4096 and more. `pocketAt()` in `core/state.js` says which one a place is in, or null.
