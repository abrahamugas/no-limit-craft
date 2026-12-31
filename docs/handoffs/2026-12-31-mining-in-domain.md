# Handoff: 2026-12-31, mining inside your domain

## What changed

- Made of your domain, you can mine while you are inside of its blocks and in the ground: `docs/features/domain-body.md`. Before, mining was switched off in the ground, and inside of a wall the aim skipped every block up to the next open spot.
- It starts at the block you are in and goes the way you look: down, sideways or up. The Sparkstone pickaxe takes its whole size.
- Nothing in saved worlds changed.

## What's unfinished

The owner chose where mining starts and which way it goes. Guesses: it works in all three domains, you get the blocks as always, it never turns you back, you still can't fight in the ground, and in the ground you only go deeper by yourself when you look down.

## Tested

`npm run test:domain-powers` has checks for all of it. See the pull request for the rest.
