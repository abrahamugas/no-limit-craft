# Handoff: 2026-12-30, worlds that didn't open in a full browser

## What changed

- Worlds of somebody with an account open even when the browser is full. Before, the game downloaded the world and then refused to open it: "This browser has no room for this world. Delete another one here, or use another browser." Deleting takes a world out of the account too, so that was bad advice, and it is gone.
- When the browser is full, `persist()` leaves out worlds that are online exactly as they are here (`isSafeOnline()` in `net/own-worlds.js`). They are fetched when they are played.
- Worlds are no longer downloaded in the background once the browser is full.
- What fills it is changed blocks, about 13 bytes each. The bigger land and the empty dimensions take almost nothing.

The shape of a save did not change, so the version before can still read it.

## What's unfinished

- Without an account (the Claude page, `npm run dev`) the limit is still about 5 MB for all worlds. IndexedDB would hold more.
- While somebody is offline, worlds that were left out can't be opened.

## Tested

See the pull request.
