# Rocket Fists

**What it does.** Steel gauntlets that shoot rockets. Anyone can choose the power at the PowerSchool, and only one player in a world can have it, like every power. It starts at level 1. Friends see the gauntlets on your arms, and the colour of the rocket that is loaded.

| Key           | Does                                                                               |
| ------------- | ---------------------------------------------------------------------------------- |
| Z             | Loads a Quick rocket: small and fast, short reload, small explosion                |
| X             | Loads a Grenade rocket: the one in the middle                                      |
| C             | Loads a Heavy rocket: big and slow, long reload, the widest explosion of the three |
| Left click, Q | Shoots the loaded rocket. Hold the button to go on shooting                        |
| H             | Giant rocket, the huge move at level 10                                            |

All rockets fly straight and explode like a grenade. There is no homing, ice or fire.

**Fists up, fists down.** Loading a rocket raises your fists, and from then on the hit button shoots. Pick any hotbar slot, or press the key of the loaded rocket again, to lower them. Then you hit, dig and use weapons as always.

| Rocket  | Speed | Reload at level 1 | Explosion reaches | Hole, radius | Damage to creatures | To players |
| ------- | ----- | ----------------- | ----------------- | ------------ | ------------------- | ---------- |
| Quick   | 46    | 0.6 s             | 2.5 blocks        | 1.6          | 4                   | 2.5        |
| Grenade | 32    | 1.3 s             | 4 blocks          | 2.1          | 7                   | 4.5        |
| Heavy   | 18    | 2.5 s             | 6 blocks          | 3.1          | 11                  | 7          |
| Giant   | 30    | 36 s at level 10  | 11 blocks         | 6            | 12                  | 10         |

Damage is about three quarters of these numbers at level 1 and double at level 10. A player has 20 health, so a giant rocket knocks out somebody without armour.

**Holes.** Every rocket breaks blocks for good, for everybody in the world. These stay whole:

- Gloomroot moss, whoever grew it.
- Chests with what is in them, and blocks that do something, such as portals, shrines, bells and the register, because nobody can put those back.
- Water, lava and the lowest layer of the world.
- The rooms, walls and floors of the big PowerSchool, so that lessons and battles don't wreck it. The roof and the yard do break.

In adventure mode and for visitors nothing breaks. "undo" does not bring blocks back.

**Players.** Rockets hurt and throw other players in survival and adventure mode, never in creative or spectator mode. Armour helps. Your own rockets never hurt you.

**Energy eye.** Somebody with the energy eye sees a rocket coming at them in slow motion and can step out of the way.

**How it works.**

- `data/rockets.js` has all the numbers. `ROCKETS_HURT_PLAYERS` there turns damage to players off.
- `player/rocket-fists.js` loads, aims and shoots, and says what an explosion does.
- `entities/rockets.js` flies rockets and draws them, their smoke and the explosions. `entities/gauntlets.js` is the outfit.
- `world/craters.js` digs the holes.
- `hit()` in `player/tools.js` asks `rocketSlot()` first, which is -1 while the fists are down.
- With friends, a `rocket` message starts a copy of the rocket in every game. The game of whoever shot it hurts creatures and digs the hole. Each other game hurts only its own player, when its own copy explodes next to them. So what you see is what hits you, and you can dodge it. A rocket only counts from a player who is seen with the power, near where they stand, and not faster than the power allows.

**Limits.** A friend's copy of a rocket can land a little differently when creatures move. At most 60 rockets fly at once.

**Tests.** `npm run test:rockets`.
