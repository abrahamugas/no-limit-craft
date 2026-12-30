# The tall world

**What it does.** Every world has 500 more blocks of height to build in, and 200 more blocks below to dig in. The land itself did not change, and old worlds have the new room too, with everything where it was.

| World             | Lowest block | Build limit before | Build limit now |
| ----------------- | ------------ | ------------------ | --------------- |
| Home              | -200         | 80                 | 580             |
| Other dimensions  | -200         | 64                 | 564             |
| The oldest, small | -200         | 48                 | 548             |

- Below the land is solid rock with gold and crystal in it, as it was further up. Below floating islands (dream worlds and Skyreach) there is open air, with room to build down.
- Digging through the lowest block still drops you out of the world, and you come back at the start.
- "Build a ..." uses the new room. When the ground is more than 70 blocks away, or you are below the land, it builds at your own height instead of on the ground.
- "teleport to 40 500 40" takes you up.

**How it works.** All of it in memory would need gigabytes, so `world/tall-land.js` keeps only cubes of 16 x 16 x 16 where somebody changed a block. The sky is air, and `deepBlock()` in `world/terrain.js` works out any other cell of the rock. Those cubes are also drawn one by one, so a change on a high tower does not mean drawing all of the tower again.

The new cells have numbers after all those of the land, first the deep, then the sky. So saves did not change, and a save from before loads as it is.

**For whoever writes code.** `WORLD_Y` is the height of the land that is generated. The build limit is `WORLD_TOP`, and the lowest layer is `WORLD_BOTTOM`. Heights can be below 0. Don't loop from the bottom to the top for many columns: `heightsNear()` gives the part worth searching.

**Limits.** Fog hides what is further than about 115 blocks, so from the top of a high tower you don't see the ground. Wild creatures only appear when the ground is less than 70 blocks above or below you. There are no caves in the rock.
