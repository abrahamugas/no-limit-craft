# Alchemy

**What it does.** A power that turns the ground into things. Whatever it makes is paid for with blocks that were there. Only the headmaster can hand it out: "give sam alchemy" (the headmaster can take it too). It isn't on the PowerSchool list. It starts at level 1, and like every power only one operator, member or visitor can have it.

| Key | Move             | Does                                                                                     | Wait at level 10 |
| --- | ---------------- | ---------------------------------------------------------------------------------------- | ---------------- |
| Z   | Circle of making | Type anything, [choose how big](snowcrown.md), punch, and it rises out of a circle       | 0.6 s            |
| X   | Ground fists     | A giant fist and a row of spikes shoot up under whoever you aim at                       | 1.5 s            |
| C   | Mending circle   | For 5 seconds a circle heals everybody in it and puts back what was broken there         | 7.2 s            |
| H   | Golden circle    | Level 10: a circle of 24 blocks turns every creature and player it reaches into a statue | 36 s             |

**Making things (Z).** It knows the same designs as [Snowcrown](snowcrown.md), and on the game page Claude draws anything else. Without Claude, other words get a [best try](builds.md). "hello words" is written in letters.

- **The price:** a castle of 2,600 blocks takes exactly 2,600 blocks out of the ground around it. The hole is a bowl, open at the top. The walls are made of whatever there was most of, the trimmings of what there was least of. Windows stay open, because the ground has no glass.
- **What it never takes:** blocks that somebody placed, moss, trees and houses, and the ground of the school, the castles, the camps and the spawn. If there isn't enough ground, it says so and nothing happens.
- **Real items:** "sword", "bow", "axe", "hammer", "club" and suits you can craft, such as "slate suit", go into your bag for 8 blocks. "suit" is a Max suit. Sparkstone tools still have to be found. "giant sword" makes a sculpture.
- **"clear my alchemy"** takes your builds away and fills the holes. So does "undo" for the last one.

**Ground fists (X).** They are made of the block they come out of, and go back without leaving a hole. They reach whoever is up to 12 blocks above the ground. The fist hurts and throws everybody within 3 blocks of it.

**Mending circle (C).** 8 blocks wide to every side. It heals 11 health at level 1 and 20 at level 10, for everybody inside. Broken blocks come back for ten minutes after they were dug out or blown up, no matter by whom. Chests, plants with fruit, liquids and sparkstone don't come back.

**Golden circle (H).**

- **Creatures** stand still, can't be hurt and are saved with the world as statues. Your own guardians stay as they are, and peaceful creatures that aren't yours turn to gold too.
- **Players** can't move, hit, or use anything, and nothing hurts them. Creative mode doesn't help, but ghosts (spectators) are left alone.
- **With the [energy eye](energy-eye.md)** time slows down by itself for 10 seconds just before the gold touches you. The circle and everybody else nearly stand still, and only you keep moving, so you can get out: from the middle that takes about 5 seconds. If you are still inside after that, you turn to gold. J holds the circle back as well. Without the eye there is no help.
- **Getting free:** another player hits the statue three times. The headmaster and whoever has Alchemy can also say "free sam" or "free everyone", and the headmaster "free me". The gold also lets go when nobody else is left who could help, and when the player leaves or travels.
- **Teachers** in a battle are only held for a moment.

**The class.** Master Quillon teaches it in the basement of the PowerSchool, at the foot of the stairs on the right, around a big circle of gold in the floor. See [classes and teachers](teachers.md).

**How it works.**

- `player/snow-building.js` does Z, like for Snowcrown and Thornbloom. `player/alchemy-ground.js` finds the blocks to pay with and decides which goes where.
- `player/alchemy.js` has X, C and H, the real items, and what these moves do to you when somebody else uses them.
- `player/golden.js` is being a statue yourself, `entities/gold.js` is creatures as statues and how gold looks.
- `world/broken.js` remembers what was broken. `setBlocks()` in `world/edits.js` tells it, and friends hear it with the edit.
- `entities/circles.js` and `entities/ground-fists.js` draw the circles and fists. The circle is an original drawing.
- With friends, the host decides who is hit, healed or turned to gold, and checks that the sender owns the power (`net/alchemy-messages.js`).

**To add a natural block** that can be paid with: a name in `isNatural()` in `player/alchemy-ground.js`.

**Limits.** "clear my alchemy" only knows what you made since you came into the world. Each game keeps its own player's gold, so somebody who changes their game's code could ignore it.

**Tests.** `npm run test:alchemy`.
