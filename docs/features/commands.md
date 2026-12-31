# Commands

**What it does.** Press / or Enter and say it in your own words: "have zombies move towards me", "spawn 200 slimes", "build a big castle", "make it night". Help lists examples to tap.

**Sizes.** From small to biggest, for "build a ..." and for creatures:

| Size     | Words                                                                      | Times as big |
| -------- | -------------------------------------------------------------------------- | ------------ |
| Small    | small, tiny, little, mini                                                  | 0.6          |
| Big      | big, large, tall                                                           | 1.4          |
| Giant    | giant, huge, massive, enormous, mega                                       | 2            |
| Colossal | colossal, gigantic, humongous, super giant, bigger than giant              | 3            |
| Biggest  | biggest, planet-sized, as big as a mountain, super mega giant, 100x bigger | 4            |

More of these words, or "super" and "really" before one, go a step further. "3 times bigger" works too. A build that doesn't fit under the sky gets as big as it can. Creatures have their own numbers and stop at 4 times their size. "build a ..." is shown first. Look where you want it, punch, and [describe how you want it](builds.md); "undo" takes it back.

**Selecting a space.** Say "select" and punch two blocks (or right-click them). They are opposite corners, and a frame shows the space. The next thing you ask for fills it: "build a castle", "castle", a design of your power, or an order in your own realm. You see it first, and after a punch you can describe it.

- Two blocks on the ground give the width and depth, and the height follows. If the second block is at least 3 higher, it gives the height too.
- With no block in view, such as when you fly and look at the sky, the corner is where you are. A build starts at your feet then. The frame shows where the corner would go.
- Things are stretched to fit, so a long, narrow space gives a long, narrow castle. Castles and other things with rooms are drawn for the space. Two blocks in one row only say how long it is.
- The boxes of the building powers have a button "Select a space" too. A selected space goes before words like "giant".
- After one build the space is forgotten. "unselect" forgets it earlier. Blocks up to 90 away can be picked, and picking needs no permission.
- "remove my build" takes away what was built this way with "build a ...", for friends too.

It is in `player/selecting.js` and `fitSelection()` in `player/snow-building.js`. Test: `npm run test:select`.

"clear my moss" takes back your own Gloomroot moss. "golems come back", "stop growing golems", "start growing golems" and "send my golems away" are for your own golems. "stop being a demon" ends it for yourself. None of these need permission.

"contracts always on", "contracts always off", "contracts on", "contracts off" and "contracts ask me" say whether [Singularity](singularity.md) may teleport you. They need no permission either.

"send hello" is not a command for the world but [chat](chat.md).

"give sam singularity" is only for the headmaster. "end sam's demon" and "end all demons" are for the headmaster and whoever has [Singularity](singularity.md).

"give sam alchemy" is only for the headmaster too. "free sam" and "free everyone" wake gold statues, for the headmaster and whoever has [Alchemy](alchemy.md). "clear my alchemy" puts back the ground you used and needs no permission.

**How it works.** `commands/run.js` checks the rank, splits the sentence at "then", and tries in order: powers, ranks, things about you, things about the world. If nothing fits, it asks Claude when the live page allows it. The understanding of names, numbers and colors is in `commands/parse.js`, and of sizes in `commands/build-size.js`.

**Limits.** English only. Asking Claude works only on the live page.
