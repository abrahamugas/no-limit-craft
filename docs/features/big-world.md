# The big world

**What it does.** A world has 100 times the ground it had at first: 3,840 by 3,840 blocks instead of 384 by 384. Old worlds grew too. Everything in them stands exactly where it was, and the new land begins past a strip of shallow sea.

- The new land has about 100 pink castles, 100 giant camps and 150 islands, each with its chests and portals. "Find a castle" with the energy eye points at the nearest one.
- Pink cats move into a far castle when somebody comes near.
- The oldest, small worlds grew from 96 to 960 blocks wide, without castles, because their sky is too low.
- The six other [dimensions](dimensions.md) grew the same way on 2026-12-29: 1,600 by 1,600 blocks instead of 160 by 160. They have no castles, camps or islands far out. Their land goes from -720 to 879 in both directions.
- The picture behind the menu kept its size.
- "teleport to 1500 40 -900" gets you around. The land goes from -1728 to 2111 in both directions.

**How it works.** The whole land at once would need over 2 gigabytes. So:

- The **middle**, 384 by 384 from position 0, is all in memory in `W.vox`, as before.
- The land **around it** is made in pieces of 16 by 16 columns the first time anybody asks for a block there (`world/far-land.js`, `generatePiece()` in `world/terrain.js`). The same seed always gives the same land. At most about 1,200 pieces are kept; the ones not used for longest are dropped and made again later. A piece that somebody changed is never dropped. Only the 340 to 420 used last are ready to read; the others are packed (see [memory](memory.md)).
- Landmarks are drawn once on a "stamp" and copied into every piece they cover. `farSitesFor()` in `world/sites.js` says where they are: the land is divided into squares of 192, with at most one place in each.
- Every cell has a number. Cells of the middle have the same number as before, and those around it count on from there. So **saves did not change**, and a save from before loads as it is. The changes far out are in the same list as all others.
- A host tells friends with `g: 1` in the `init` message that the land is big.

**For whoever writes code.** Read blocks with `getBlock(x, y, z)` or `readCell(index)`, never from `W.vox`. Turn a number into a position with `cellOf(index)` or `middleOf(index)`. Keep things inside the world with `onLand(x, z, margin)`, which gives `[x, z]`. Check numbers from saves and friends with `isCell(index)`. Don't loop over the whole world.

**Careful.** `tests/big-world.mjs` has fingerprints of the old land. If one changes, players' buildings stand in different land: find out why, and don't update the fingerprint.

**Limits.** Finding a kind of block looks through the middle and the land that is loaded, so not all the way to the far edges. A creature or golem only does something where land is needed, which makes that land.
