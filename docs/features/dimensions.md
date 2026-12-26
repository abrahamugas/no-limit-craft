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

**Limits.** Dimensions are 160 blocks wide, smaller than home.

The rock of Emberdeep hides [Sparkstone](gloomroot.md), one in 220,000 trillion blocks, so only the headmaster's golems ever find it. It beats anything in one hit, and the pickaxe in it is the only thing that breaks a Cairnroot.
