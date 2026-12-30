# Creatures

**What it does.** There is no limit on how many you can spawn. Big groups arrive in batches so the game keeps moving, and the game waits when frames get slow. "stop spawning" cancels the rest. Groups follow orders: move, dance, fight, stay, follow.

**How it works.** `entities/spawn-queue.js` spawns in batches of 60. `entities/crowd.js` gives the nearest 110 full bodies and draws the others as simple figures. `main.js` lets far creatures take turns thinking. `entities/creature-ai.js` moves them and `data/creatures.js` lists them.

Cairnroots are the guardians of the [Gloomroot](gloomroot.md) power. They only obey the player who raised them, no command can spawn them, and only the Sparkstone pickaxe breaks them. Snaplings are the plant fighters of [Thornbloom](thornbloom.md).

Friendly and hostile creatures of the private dimensions: [creatures of your dimension](dimension-creatures.md).

**Limits.** At most 3,000 creatures are saved with a world. How many run smoothly depends on the computer.
