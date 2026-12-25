# Gloomroot

**What it does.** Moss, any number of golems and a blast. Only a headmaster can have this power. A headmaster can share it: "give sam gloomroot powers". The names, looks and sounds are the game's own.

| Key    | Does                                                                                                                                                                                            |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hold C | Whatever you look at turns into moss: blocks, plants, water, chests, portals and buildings. A creature is trapped in moss and does not change                                                   |
| X      | Raises two more Cairnroots, with no wait. X makes at most 100: after that the two oldest from X leave for every new two                                                                         |
| Z      | Bloomburst: a fan of petals that hurts creatures in front of you and throws them back. It breaks no blocks, recharges in 3 seconds, and every use fills half the level bar, also when it misses |
| H      | Overgrowth, the huge move at level 10: moss spreads around you and traps every creature nearby                                                                                                  |

**Moss.** Only the player who grew it can break it. No tool, bomb or command of anyone else can. Breaking one piece of a trap opens the whole trap. A chest, door or portal comes back when its moss is broken; other blocks are gone. "clear my moss" puts everything back as it was. The moss patch grows with the power's level.

**Golems out of the moss.** A patch of your own moss of 5 by 5 blocks, on the ground or on a wall, makes one more Cairnroot every 10 seconds. There is no limit, and they don't count towards the 100 of X.

- It stays one every 10 seconds, however many patches you have. Each time a patch is picked at random.
- It goes on wherever you are in the same dimension, as long as you are in the world. The golem comes to you.
- The ground may go up and down two blocks within the patch, and a wall one block in and out. Ceilings and moss around a trapped creature don't count.

**Say it with T.** This needs no permission for commands, and the task box has a button for each.

| Say                  | What happens                                                     |
| -------------------- | ---------------------------------------------------------------- |
| golems come back     | All of them drop what they do and rise around you                |
| stop growing golems  | No more climb out of your moss. The world remembers it           |
| start growing golems | They climb out again                                             |
| send my golems away  | All your golems leave, and no more climb out until you say start |

**Very strong.** A golem hits for 40, which knocks out most creatures in one or two blows. It never hurts players. Nothing hurts it except the Sparkstone pickaxe, which breaks one in five hits: no other weapon, power, bomb, frost or other golem. Its owner can send it away, and the headmaster can still say "remove all mobs". Moss can trap it.

**Sparkstone pickaxe.** Everybody can find one, also without Gloomroot.

- Travel to Emberdeep, the lava dimension, and dig. One in 1,000 blocks of rock there hides Sparkstone. You can't see it until you break that block; then it lies there glowing. Break it, or right-click it, and you have the pickaxe.
- Finding one takes about 1,000 blocks on average: roughly 5 to 10 minutes of steady digging in creative mode or with a Mining pick, and around 20 with bare hands. Luck can make that much shorter or longer.
- It isn't in the Items screen or in chests, and no command gives it. Mimic can't copy it.
- The story: when lightning strikes a lava lake, the splinter cools from the outside in and the lightning never finds its way out. A Cairnroot is only stones that roots hold on to, and that shock is what makes roots let go.

**Guardians.** Punch one (left click or Q) to open the task box, type a task, and choose "This one does it" or "All 12 do it". A group shares fetching and trapping. The guardian starts at once and works **where it stands**: it builds and digs under its own feet, makes creatures appear around itself, and its moss reaches creatures up to 40 blocks away. It only walks for fighting, fetching, following and going somewhere. Afterwards it waits where it finished, until the next task or until you call it back.

Tasks they know:

- guard me, follow me, come here, stay here, patrol, dance, go away
- attack the zombies, trap the nearest zombie, bring me the sheep
- get me 10 wood, dig a hole, build a tower
- several in a row, with "then"

Anything else is tried as a normal command, which needs permission for commands. If nothing fits, the guardian says so.

**Who may have it.** The PowerSchool, energy, the Umbra shrine and Mossapples give it only to a headmaster. Worlds saved earlier keep it only if a headmaster gave it or the player is a headmaster. Taking the power away also removes that player's moss and guardians.

**How it works.**

- `player/gloomroot.js` reads the keys and does the work for any player.
- `world/moss.js` keeps who grew each piece and what was there before. `world/edits.js` skips those cells, which is what makes them unbreakable.
- `entities/moss-trap.js` builds a trap. `entities/creature-ai.js` holds a trapped creature in place.
- `entities/guardians.js` carries out tasks and `commands/guardian-tasks.js` understands them. `ui/task-box.js` is the box.
- `entities/moss-golems.js` looks for patches and lets golems climb out. `entities/golem-herd.js` draws the nearest 110 together in a few draw calls, and `entities/crowd.js` draws the others as three boxes.
- Golems near you stand on rings around you, so that a crowd doesn't stand in one spot.
- `world/sparkstone.js` decides where Sparkstone hides, from the world's seed, so reloading doesn't change anybody's luck. `hurtCreature()` in `entities/creatures.js` is what makes golems so tough.
- `entities/bloom.js` draws the blast.
- `core/identity.js` gives each browser a lasting number, so moss and guardians still know their owner after a reload.
- With friends, the host does everything and checks each request (`net/messages.js`). `G.world.gloom` lists the players it was given to.

**Limits.** At most 20,000 pieces of moss in one place. Other players can't be trapped. Golems travel along to other dimensions, except trapped ones. There is no limit to golems from moss, so a very large number slows the game down in the end. Measured in a test browser: the game's own work for each frame took 0.4 ms with 100 golems, 1.5 ms with 1,000, 3 ms with 3,000 and 10 ms with 10,000 (16 ms is the most for 60 frames a second). A slow computer can take several times longer, so expect it to be felt somewhere from 2,000 to 3,000 there. The graphics card was not measured. Friends get new positions for about 500 creatures a second, so with 1,000 golems each one moves only every 2 seconds on a friend's screen. No moss in adventure mode. Someone who opens the game in another browser counts as another player and can't break their old moss.
