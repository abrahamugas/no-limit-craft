# Stormcaller

**What it does.** The storm power. Anyone can choose it at the PowerSchool, and it starts at level 1. Like every power, only one player can have it.

| Key | Move              | Does                                                                                                    |
| --- | ----------------- | ------------------------------------------------------------------------------------------------------- |
| Z   | Tornado throw     | A tornado runs off where you look, sucks up what is in its way and grows with everything it catches     |
| X   | Lightning serpent | You ride a giant serpent of lightning for 25 seconds. W flies where you look, left click strikes        |
| C   | Shock and fear    | Everybody within 14 blocks freezes with fear for 5 seconds                                              |
| H   | Eye of the storm  | Level 10: you are a cloud in the sky for 45 seconds. Left click is lightning, right click a big tornado |

X or H again ends the ride early. You can only start one in your own shape, not while Mimic has changed you.

**Tornadoes** never break or move a block. A small one lasts 9 seconds, a big one 12. They carry creatures and players up and around, and take about 1.5 of 20 health a second from a player. Guardians are too heavy, and moss keeps what it holds. Your own tornadoes don't touch you.

**The serpent feels heat.** Its strike and its bite only find what is warm.

- Cold creatures are skeletons, ghosts, golems, robots, stonelings, frost imps, jellies, slimes, bog blobs and dummies. The serpent leaves them alone.
- A player who used Mimic to become a cold creature, a weapon or a block gives off no heat, so the serpent can't find them. Burning blocks such as lava are warm.
- Teachers in a battle are always found.

**Fear.** Whoever is scared can't walk, jump, use moves, hit or use anything. For those 5 seconds the ordinary hits of whoever scared them hurt, which hits on players normally don't. Bosses and teachers freeze for a moment too.

**The eye of the storm.** The cloud floats about 30 blocks above the ground and can't be hurt. Lightning hits everybody within 3 blocks of where it lands and takes 5 health from a player.

**Who is protected.**

| Has                          | Tornadoes                                  | Serpent                      | Fear    |
| ---------------------------- | ------------------------------------------ | ---------------------------- | ------- |
| Mimic, in your own shape     | Suck you up                                | Finds you                    | Immune  |
| Mimic, as a solid block      | You stay where you are                     | Doesn't find you             | Immune  |
| Mimic, as another cold thing | Suck you up                                | Doesn't find you             | Immune  |
| Energy eye                   | You see it coming, and roots hold you down | Finds you, but you can dodge | Immune  |
| Creative mode                | Suck you up, but take no health            | Takes no health              | Works   |
| Spectator mode               | Nothing                                    | Nothing                      | Nothing |

With the energy eye, lightning and the serpent's bite take 1.2 seconds to land in slow motion, so you can step out of the way. Tornadoes within 30 blocks of somebody's slow motion run at a third of their speed too, and so does whoever rides there without the eye.

Owning Mimic or the energy eye is enough; it need not be the active power.

**How it works.**

- `player/storm.js` has the four moves, riding, and what all of it does to you when somebody else uses it. `player/dread.js` remembers who is scared of whom.
- `world/tornadoes.js` moves tornadoes. The host starts them, counts what they catch and tells friends when one starts or grows. Every game moves its own copy in between, and its own player.
- `data/heat.js` says what is warm.
- `entities/storm-look.js` draws tornadoes, the serpent, the cloud, lightning, roots and trembling.
- `net/storm-messages.js` has the requests of friends. The host checks that the sender has the power, is close enough and isn't too fast. Every player's own game takes away that player's health.

**Limits.** At most 6 tornadoes from one player at a time. Numbers to change are at the top of `player/storm.js`, `player/dread.js` and `world/tornadoes.js`, and the waiting times are in `data/move-kinds.js`.

**Tests.** `npm run test:storm`, and `npm run test:storm-friends` with a host and two friends.
