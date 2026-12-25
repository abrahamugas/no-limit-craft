# Gloomroot

**What it does.** Moss, two guardians and a blast. Only a headmaster can have this power. A headmaster can share it: "give sam gloomroot powers". The names, looks and sounds are the game's own.

| Key    | Does                                                                                                                                          |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Hold C | Whatever you look at turns into moss: blocks, plants, water, chests, portals and buildings. A creature is trapped in moss and does not change |
| X      | Raises two Cairnroots. X again brings the same two back                                                                                       |
| Z      | Bloomburst: a fan of petals that hurts creatures in front of you and throws them back. It breaks no blocks and needs 6 seconds to recharge    |
| H      | Overgrowth, the huge move at level 10: moss spreads around you and traps every creature nearby                                                |

**Moss.** Only the player who grew it can break it. No tool, bomb or command of anyone else can. Breaking one piece of a trap opens the whole trap. A chest, door or portal comes back when its moss is broken; other blocks are gone. "clear my moss" puts everything back as it was. The moss patch grows with the power's level.

**Guardians.** Punch one (left click or Q) to open the task box, type a task, and choose "This one does it" or "Both do it". The guardian starts at once and works **where it stands**: it builds and digs under its own feet, makes creatures appear around itself, and its moss reaches creatures up to 40 blocks away. It only walks for fighting, fetching, following and going somewhere. Afterwards it waits where it finished, until the next task or until X calls it back.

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
- `entities/bloom.js` draws the blast.
- `core/identity.js` gives each browser a lasting number, so moss and guardians still know their owner after a reload.
- With friends, the host does everything and checks each request (`net/messages.js`). `G.world.gloom` lists the players it was given to.

**Limits.** At most 20,000 pieces of moss in one place. Other players can't be trapped. Guardians don't travel to other dimensions; press X again there. No moss in adventure mode. Someone who opens the game in another browser counts as another player and can't break their old moss.
