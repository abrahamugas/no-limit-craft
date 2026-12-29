# Dimensions

**What it does.** Six other places, each with a shrine that gives a permanent power at level 1.

| Dimension  | Land                              | Shrine gives                           |
| ---------- | --------------------------------- | -------------------------------------- |
| Emberdeep  | Dark stone and lava               | Fire                                   |
| Frosthold  | Frozen peaks and icy lakes        | Ice                                    |
| Skyreach   | Floating islands, light gravity   | Wind                                   |
| Tidehollow | Sandy islets in an endless sea    | Water                                  |
| Stoneheart | Bare rock towers and gem veins    | Earth                                  |
| Umbra      | Always dusk, covered in Gloomroot | Shadow, and Gloomroot for a headmaster |

Right-click a portal, or say "travel to Skyreach" and "go home". Items and powers come with you. What you build in each place is saved.

**With friends** everybody travels together, so only an operator or headmaster can choose.

**How it works.** `data/dimensions.js` lists them, `world/terrain.js` makes the land, `travelTo()` in `session.js` saves one place and loads the next, and `player/power-sources.js` handles the shrine.

**Size.** Each one is 1,600 by 1,600 blocks, 100 times the ground of the 160 by 160 it had at first. The shrine and everything that was built stand where they were, in the middle, and new land of the same kind lies around it. See [the big world](big-world.md).

**Limits.** Dimensions are smaller than home, and the only place in each is its shrine. The new land begins past a strip of sea, which in Emberdeep is lava: fly, build or teleport across.

The rock of Emberdeep hides [Sparkstone](gloomroot.md), one in 220,000 trillion blocks, so only the headmaster's golems ever find it. It beats anything in one hit, and the pickaxe in it is the only thing that breaks a Cairnroot.
