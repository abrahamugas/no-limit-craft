# Commands

**What it does.** Press T and say it in your own words: "have zombies move towards me", "spawn 200 slimes", "build a big castle", "make it night". Help lists examples to tap.

**Sizes.** From small to biggest, for "build a ..." and for creatures:

| Size     | Words                                                                      | Times as big |
| -------- | -------------------------------------------------------------------------- | ------------ |
| Small    | small, tiny, little, mini                                                  | 0.6          |
| Big      | big, large, tall                                                           | 1.4          |
| Giant    | giant, huge, massive, enormous, mega                                       | 2            |
| Colossal | colossal, gigantic, humongous, super giant, bigger than giant              | 3            |
| Biggest  | biggest, planet-sized, as big as a mountain, super mega giant, 100x bigger | 4            |

More of these words, or "super" and "really" before one, go a step further. "3 times bigger" works too. A build that doesn't fit under the sky gets as big as it can. Creatures have their own numbers and stop at 4 times their size. "build a ..." appears at once, without a preview; "undo" takes it back.

"clear my moss" takes back your own Gloomroot moss. "golems come back", "stop growing golems", "start growing golems" and "send my golems away" are for your own golems. "stop being a demon" ends it for yourself. None of these need permission.

"contracts always on", "contracts always off", "contracts on", "contracts off" and "contracts ask me" say whether [Singularity](singularity.md) may teleport you. They need no permission either.

"send hello" is not a command for the world but [chat](chat.md).

"give sam singularity" is only for the headmaster. "end sam's demon" and "end all demons" are for the headmaster and whoever has [Singularity](singularity.md).

"give sam alchemy" is only for the headmaster too. "free sam" and "free everyone" wake gold statues, for the headmaster and whoever has [Alchemy](alchemy.md). "clear my alchemy" puts back the ground you used and needs no permission.

**How it works.** `commands/run.js` checks the rank, splits the sentence at "then", and tries in order: powers, ranks, things about you, things about the world. If nothing fits, it asks Claude when the live page allows it. The understanding of names, numbers and colors is in `commands/parse.js`, and of sizes in `commands/build-size.js`.

**Limits.** English only. Asking Claude works only on the live page.
