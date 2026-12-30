# Chests

**Regular chest.** Everybody in a world sees the same things in it. When somebody puts something in or takes it out, everybody who has the chest open sees that at once. If two players take the same thing, one of them gets it. Whoever breaks a regular chest gets what was in it.

**Private chest.** Everybody can open it, but each player sees only their own things in it. Only the player who put it down can break it, not even the headmaster can. It has bands of gold and a gold lock.

- **Making one:** a chest in the middle of the crafting table with gold in the eight spots around it.
- **In builds:** it belongs to whoever had the build made.
- **When its owner breaks it,** the owner gets their own things. What others had in it isn't lost: the game tells them, and their things are in the next chest they open in that place, where only they see them.

**Older worlds.** Chests used to show every player only their own things, and a world kept only those of its owner. Those things stay the owner's alone: they show at the bottom of the same chest, under "Only you can see these". Nobody else can see or take them.

**Treasure.** A chest of the land, such as one at a camp or castle, is filled the first time somebody opens it. What is in it is there once, for everybody together.

**Who can use them.** Everybody but visitors, from nearby, also in adventure mode. A chest holds 60 kinds of things, and a private chest 60 for each player. In a friend's world, what you carry is gone when you leave, as before, but what you put in a chest stays there.

**How it works.** The host has everything that is in the chests: `world/chests.js` holds what is shared (`G.chests`), what only one player sees (`G.kept`) and who may break which private chest (`W.locks`). `net/chest-messages.js` moves things between a player's bag and a chest; a message that gets lost or arrives twice neither copies nor loses anything. `ui/chest.js` is the screen. `splitChests()` in `core/world-parts.js` changes older worlds, once. Whoever places a private chest with `setBlocks()` owns it, and `setBlocks()` leaves other players' private chests standing.

**Limits.** Owners are known by the number of their browser or account, like moss and golems.
