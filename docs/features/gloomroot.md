# Gloomroot

**What it does.** Moss, any number of golems and a blast. Only a headmaster can have this power. A headmaster can share it: "give sam gloomroot powers". The names, looks and sounds are the game's own.

| Key    | Does                                                                                                                                                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hold C | Whatever you look at turns into moss: blocks, plants, water, chests, portals and buildings. A creature or another player is trapped in moss, as far as you can see, and turns into your servant after 10 seconds                |
| X      | Raises two more Cairnroots, with no wait. X makes at most 100: after that the two oldest from X leave for every new two. Held for 2 seconds: all of them burst                                                                  |
| Z      | Bloomburst: a fan of petals that hurts creatures, and players ten times as much, in front of you and throws them back. It breaks no blocks, recharges in 3 seconds, and every use fills half the level bar, also when it misses |
| H      | The **Gloom Domain**, the huge move at level 10. It stays open until you press H again. P inside it tells the moss what to do                                                                                                   |

**Who can break it.** Any player with the Gloomroot power can break all Gloomroot: moss that somebody grew, the Gloomroot and Gloomglow of the land, and blocks placed from the Items screen. Whoever grew moss with C can break their own even without the power. Nobody else can, also not the headmaster, and no tool, bomb, golem or command can. One exception: a player caught in a trap can't break it. In somebody else's Gloom Domain it works too.

**Moss.** Breaking one piece of a trap opens the whole trap. A chest, door or portal comes back when its moss is broken; other blocks are gone. "clear my moss" puts everything back as it was. The moss patch grows with the power's level.

**Traps work on anybody you can see**, up to 128 blocks away, where the fog begins, also in the air. Aiming gets easier the further away they are. It also gets easier when a player runs. Plants, water and glass don't hide a player, walls do, and a player comes before any creature in between. The cage closes at once where you see them, also when their internet is slow; if their game misses the news, it is told again every 2 seconds. Moss can't grow above the top of the world, so whoever flies higher is pulled down to just below it. Riding a storm ends. Traps also close when the world can't hold more moss. Nobody can dodge one: the [energy eye](energy-eye.md), Future Sight, being a Demon or a gold statue don't help. Only ghosts can't be trapped. Whoever is knocked out in a trap stays in it.

**Servants.** Whoever is held by your moss for 10 seconds, in a trap from C or in your Gloom Domain, is corrupted: moss creeps over them and then they serve you.

- **Creatures** keep their own kind and grow mossy. You can have 100 of them; more are only held. Straw dummies, a safe Tickler and teachers don't turn. They are saved with the world and travel with you.
- **Players** become a moss body with their name above it. They see through its eyes and can look around, but can't walk, fight, use powers or give commands. The menu still works, so they can leave the world, and the body goes with them. A moss body isn't saved.
- **They work like golems.** Servants guard you, fight your enemies and take the same tasks: punch one, or say "golems, dance". A servant hits for 15. They don't attack players. The burst and "send my golems away" leave them alone.
- **They are as tough as golems.** Only the Sparkstone pickaxe breaks one, in five hits. When a moss body breaks, its player starts again at their starting place with full health.
- **Letting go:** "let sam go", "free the zombies" or "let my servants go", or the button in the task box. There is no time limit. Leaving the world, losing the power or giving up the power also frees them. A creature you let go isn't turned by the domain again, only by a new trap.
- **The headmaster turns too,** except in creative mode. While they are a servant their commands and the menu still work, so nobody can lock them out of their own world.
- **Every other player does, always:** in creative mode, as a Demon, unseen, as a gold statue (the gold breaks), and also when they are knocked out in between, which doesn't start the 10 seconds again. The moss on somebody shrinks again when you open their trap in time.

**Golems out of the moss.** A patch of your own moss of 5 by 5 blocks, on the ground or on a wall, makes one more Cairnroot every 10 seconds. There is no limit, and they don't count towards the 100 of X.

- It stays one every 10 seconds, however many patches you have. Each time a patch is picked at random.
- It goes on wherever you are in the same dimension, as long as you are in the world. The golem comes to you.
- The ground may go up and down two blocks within the patch, and a wall one block in and out. Ceilings and moss around a trapped creature don't count.

**The Gloom Domain.** A dome of moss, 624 blocks from side to side: twice as wide as the Frost Realm. Roots as thick as trees and standing stones grow where you opened it.

- **Nobody gets out.** Everybody inside is caught, except you and your golems. There is no heart to break and no time limit. Teleporting away brings them back to the wall. Only you can let them go, with H. It also ends when you leave the world or travel to another dimension, but not when you are knocked out.
- **Golems hunt them.** Every 2.5 seconds another Cairnroot climbs out of the ground next to each of the ten nearest enemies, up to four per enemy. Enemies are players who can be hurt, and hostile or angry creatures. These golems hit players too, for 400 damage, ten times what they do to a creature, so one hit knocks out. They go away with the domain and are not saved.
- **The moss drains them.** Everybody caught moves at half speed and loses health all the time, peaceful animals too. You get 0.25 health a second for each one inside, counting at most eight.
- Everybody inside is a servant after 10 seconds, see above. Whoever breaks out of their moss body while it is open turns again after another 10. Only "let sam go" keeps the same domain from turning them again.
- A player who is knocked out starts again at their starting place and is still caught. The moss doesn't drain them for 15 seconds, but the 10 seconds go on. To get away they can leave the world.
- **The cairn heals you.** The three big stones on top of each other, with glowing Gloomroot winding up their sides, give the domain's maker 1 health every two seconds, anywhere in the domain, on top of what the caught ones give. Other players can break it like any stone: after ten broken stones its light goes out and it heals no more until the next domain. The glow itself can't be broken without Gloomroot. A private space in the same place takes its stones away; without any left it stops too. The host watches it (`stepCairn()` in `world/frost-realm.js`).
- **Q turns you into Gloomroot,** see [turning into your domain](domain-body.md). Then C also digs tunnels.
- There is no waiting: H opens the next domain as soon as one is closed. Two domains or realms can't overlap. It catches everybody at once, without a warning from the [energy eye](energy-eye.md).
- It replaced Overgrowth, the huge move before it.

It is a third kind of realm in `world/frost-realm.js`, with its roots in `world/gloom-plan.js`, its golems in `entities/gloom-golems.js` and its look in `entities/realm-look.js`.

**Tell the moss: P.** Inside your own open Gloom Domain, or in your own [Gloom Dimension](private-dimension.md), P opens a box to type an order, like J does for the ice in Snowcrown. With a keyboard there is no button for it on the screen.

- **Everything the ice can:** grab, throw, crush, push, bring, free, dance, spin, shrink, grow and fight, building ("make a wall", out of moss, and "clear my moss" takes it away), stealing, "heal me" and "shield me". Moss doesn't freeze, so "freeze sam" holds them.
- **Rooms:** "make a chest room", "make a library", "make a castle with a library and 2 chest rooms". Everything from [describing what you build](builds.md) works, and the punch asks how you want it. A room without a building comes in a small house. The walls are Gloomroot, with dark wood, glowing lights, real bookshelves and chests that work. A hill makes way for rooms, but the domain's own roots, cairn and portal stay. The rooms stay when the domain closes, until "clear my moss". That works until you leave the world or travel.
- **Traps:** "make a trap that sucks them in, then explodes, then burns them". See [typed traps](typed-traps.md).
- **Corrupt:** "corrupt sam" or "turn the cow into my servant" makes a servant at once, without the 10 seconds.
- **Crush:** 14 damage to a creature and 140 to a player.
- **Giant golem:** "grow a giant golem". It hits for 80 and takes ten hits with the Sparkstone pickaxe. You can have 5.
- **Drain:** takes 40 percent of a creature's health, ten times that share from a player, which knocks them out, and gives you 3 for each, at most 9.
- **Swallow:** pulls somebody under and spits them out somewhere else in the domain.
- **Anything else** runs as an ordinary command: "make it night", "spawn 3 cows", "golems, dance", "give me a sword". Those need permission for commands, as always. "get me 10 wood" goes to the golems.
- **The headmaster too,** except in creative mode. Then a friend's moss orders do nothing to them, but the domain itself still holds them.
- The [energy eye](energy-eye.md) gives its owner time to step away from an order.

**Say it with T.** This needs no permission for commands, and the task box has a button for each.

| Say                  | What happens                                                     |
| -------------------- | ---------------------------------------------------------------- |
| golems come back     | All of them drop what they do and rise around you                |
| stop growing golems  | No more climb out of your moss. The world remembers it           |
| start growing golems | They climb out again                                             |
| send my golems away  | All your golems leave, and no more climb out until you say start |

**Very strong.** A golem hits for 40, which knocks out most creatures in one or two blows. It never attacks players, except inside a Gloom Domain; otherwise only the burst hurts them. Nothing hurts it except the Sparkstone pickaxe, which breaks one in five hits: no other weapon, power, bomb, frost or other golem. Its owner can send it away or let it burst, and the headmaster can still say "remove all mobs". Moss can trap it.

**Hold X: the burst.** Hold X for 2 seconds and every golem you have bursts, also those in traps and those out of the moss. The power panel counts down, and letting go in time keeps them. The press itself still raises two, which burst along with the others. "burst my golems" does the same.

- Every golem does 30 damage to each other player within 7 blocks of it. The one who does it isn't hurt, and creatures aren't either.
- For 30 seconds your own hits on players do extra damage: 2, and 0.2 more for each golem, at most 20 (a player's full health, reached with 90 golems). Without a burst, a normal hit on a player does nothing. Shots don't count.
- Players in creative or spectator mode can't be hurt. Armour helps against the burst and the stronger hits.
- The moss goes on making new golems.

**Sparkstone.** Rock in Emberdeep, the lava dimension.

- One block of rock in 220,000 trillion hides it, so nobody will find it by digging. That goes for friends' golems too: they look through some rock and then say that they found nothing.
- The headmaster's golems know where it is and always bring it. Travel to Emberdeep and say "get me 100 spark stone", in one word or two. Near misses from typing or dictation count too: "park stone", "spork stone", "sparks tone" (`spellSparkstone()` in `world/sparkstone.js`). There is no limit: any number works, and "keep getting me spark stone" or "unlimited" goes on until you say "golems, stop". Without a number every golem brings one. The rock closes behind them, so there are no holes.
- Held in the hand, Sparkstone beats anything in one hit: every creature, also a safe Tickler, a teacher in a battle, and a player who can be hurt (no armour helps). The one exception is a golem.
- Put one down and break it, or right-click it, and you have **spark ore**. Three of those on a [crafting table](crafting.md) make a sword, a spear or, with wood, the **Sparkstone pickaxe**, the only thing that breaks a golem, in five hits. A friend who gets a Sparkstone from the headmaster can do the same.
- It isn't in the Items screen or in chests, and no command gives it. Mimic can't copy the pickaxe.
- The story: when lightning strikes a lava lake, the splinter cools from the outside in and the lightning never finds its way out. A Cairnroot is only stones that roots hold on to, and that shock is what makes roots let go.

**One command for all golems.** Press T and name them: "golems, get me 100 gold", "tell all my golems to dance". Or punch one (left click or Q) to open the task box, where "All 12 do it" is the normal choice and "Only this one" the other. In the box you can also say "make them dance" or "golems dance". Without any words it says what is missing. Golems that climb out of the moss later join in while the others are still busy.

- A group shares the work: whoever is free takes the next block or creature. They bring up to 999 blocks from up to 48 blocks away and say so when that was all there is. When there is only work for a few, the others go along and help.
- Something like "make it night" or "spawn 3 cows" is carried out once, by one of them, while the others work along.
- They start at once and work **where they stand**: they build and dig under their own feet, make creatures appear around themselves, and their moss reaches creatures up to 40 blocks away. They only walk for fighting, fetching, following and going somewhere. Afterwards they wait where they finished, until the next task or until you call them back.

Tasks they know:

- guard me, follow me, come here, stay here, stop, sleep, patrol, dance, fight, go away
- attack the zombies, trap the nearest zombie, bring me the sheep
- get me 10 wood, give me all the gold, dig a hole, build a tower
- several in a row, with "then" or "and": "travel to emberdeep and get me 100 sparkstone"

Anything else is tried as a normal command, which needs permission for commands: worlds, creatures, powers and suits. If nothing fits, Claude is asked, and if that doesn't help either the golem says so.

**Who may have it.** The PowerSchool, energy, the Umbra shrine and Mossapples give it only to a headmaster. Worlds saved earlier keep it only if a headmaster gave it or the player is a headmaster. Taking the power away also removes that player's moss and guardians.

**How it works.**

- `player/gloomroot.js` reads the keys and does the work for any player.
- `world/moss.js` keeps who grew each piece and what was there before. `world/edits.js` skips those cells and all other Gloomroot, which is what makes them unbreakable. `mayBreakGloomroot()` in `player/gloomroot.js` says whether the player here may; the host checks a friend's request in `net/messages.js`. `putBack()` in `world/edits.js` is the way around the rule, for undo, the end of a domain and a player who may.
- `entities/moss-trap.js` builds a trap. `entities/creature-ai.js` holds a trapped creature in place.
- `ui/ice-box.js`, `commands/ice-orders.js` and `player/ice-actions.js` carry out orders for both the ice and the moss, by the kind of realm. The host checks them in `net/snow-messages.js`.
- `entities/servants.js` decides who turns and who goes free. `player/corruption.js` is what happens to a player in their own game, `net/moss-messages.js` the messages and `entities/servant-look.js` the moss on them.
- `entities/guardians.js` carries out tasks and `commands/guardian-tasks.js` understands them. `ui/task-box.js` is the box.
- `entities/moss-golems.js` looks for patches and lets golems climb out. `entities/golem-herd.js` draws the nearest 110 together in a few draw calls, and `entities/crowd.js` draws the others as three boxes.
- Golems near you stand on rings around you, so that a crowd doesn't stand in one spot.
- `player/golem-burst.js` is the burst and every hit on a player, decided by the host, and `entities/rootburst.js` draws it.
- `world/sparkstone.js` decides where Sparkstone hides, from the world's seed, so reloading doesn't change anybody's luck. The search by golems is the job `spark` in `entities/guardians.js`. `hurtCreature()` in `entities/creatures.js` is what makes golems so tough.
- `entities/bloom.js` draws the blast.
- `core/identity.js` gives each browser a lasting number, so moss and guardians still know their owner after a reload.
- With friends, the host does everything and checks each request (`net/messages.js`). `G.world.gloom` lists the players it was given to.

**Limits.** At most 20,000 pieces of moss in one place. Golems travel along to other dimensions, except trapped ones. There is no limit to golems from moss, so a very large number slows the game down in the end. Measured in a test browser: the game's own work for each frame took 0.4 ms with 100 golems, 1.5 ms with 1,000, 3 ms with 3,000 and 10 ms with 10,000 (16 ms is the most for 60 frames a second). A slow computer can take several times longer, so expect it to be felt somewhere from 2,000 to 3,000 there. The graphics card was not measured. Friends get new positions for about 500 creatures a second, so with 1,000 golems each one moves only every 2 seconds on a friend's screen. The host checks who breaks moss, but for other Gloomroot it trusts the friend's own game, so a tab that still runs an older version can break that. No moss in adventure mode. Someone who opens the game in another browser counts as another player and can't break their old moss.
