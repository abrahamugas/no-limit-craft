# Handoff: 2026-12-31, the hotbar in the inventory

## What changed

- The inventory shows the hotbar, and clicks move things between the two: `docs/features/inventory.md`.
- Picking an item in the catalogue no longer closes the screen. It is picked up, and the next click puts it in a slot.
- Blocks you break no longer replace what you hold when the hotbar is full. They go to the inventory.
- Saved worlds have the same shape as before.

## What's unfinished

- Number keys, and gathered blocks filling the hotbar first, are guesses that the owner has not confirmed.

## Tested

See the pull request.
