# Commands

**What it does.** Press T and say it in your own words: "have zombies move towards me", "spawn 200 slimes", "build a big castle", "make it night". Help lists examples to tap.

"clear my moss" takes back your own Gloomroot moss. "golems come back", "stop growing golems", "start growing golems" and "send my golems away" are for your own golems. None of these need permission.

**How it works.** `commands/run.js` checks the rank, splits the sentence at "then", and tries in order: powers, ranks, things about you, things about the world. If nothing fits, it asks Claude when the live page allows it. The understanding of names, numbers and colors is in `commands/parse.js`.

**Limits.** English only. Asking Claude works only on the live page.
