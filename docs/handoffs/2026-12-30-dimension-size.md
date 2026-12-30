# Handoff: 2026-12-30, full-size private dimensions

## What changed

- **The three private dimensions are as big as normal worlds**, also in height and depth: `docs/features/private-dimension.md`.
- **Deep caves** in all of them, with halls, chests and a big hall at the bottom. The owner asked for caves that lead deep underground.
- **Older saves:** blocks, chests and creatures stay where they were on the island. Only the bridges and the bottom of the valley are new there.
- `onLand(x, z, margin)` now takes and gives both coordinates.

Guesses, easy to change: the valley with bridges around the old island, and one cave in each square of 160 blocks.

## What's next

Mobs, special drops and a boss for the caves are being built separately. They use `pocketSurface()` and `pocketLairs()`.

## Good to know

- Somebody with an older version still open sees other places than somebody with this one. Everybody should load the page again.
- Private dimensions are at x 2304 and more, in rows along z. Always use `pocketAt()` and `pocketMiddle()`.

## Tested

`tests/private-land.mjs` is new: the old islands block by block, older saves, and walking caves from top to bottom. Not tried: real players on two computers.
