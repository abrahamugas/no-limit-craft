# Powers

**What it does.** Every power has its own moves: three on Z, X and C, and one huge move on H. No two built-in powers share a move. B switches between powers you own. Every power recharges by itself: using one never makes another one wait, and it goes on recharging while you use the other. The panel on the left shows the level, the moves and how long until each is ready.

| Power       | Z               | X              | C            | H, huge          |
| ----------- | --------------- | -------------- | ------------ | ---------------- |
| Fire        | Flame breath    | Burning ground | Blaze trail  | Volcano          |
| Wind        | Tornado         | Updraft        | Soar         | Hurricane        |
| Ice         | Deep freeze     | Ice cage       | Ice bridge   | Glacier          |
| Water       | Tidal wave      | Whirlpool      | Healing rain | Great flood      |
| Earth       | Rock spikes     | Stone wall     | Stone skin   | Earthquake       |
| Shadow      | Shadow hands    | Shadow cloak   | Shadow step  | Total eclipse    |
| Energy      | Energy ball     | Force field    | Energy surge | Overload beam    |
| Flying      | Feather dart    | Feather storm  | Barrel roll  | Great flock      |
| Super speed | Zip strike      | Dust ring      | Rewind       | Lightspeed blitz |
| Super jump  | Ground stomp    | Trampoline     | Spring tower | Moon drop        |
| Toughness   | Shoulder charge | Come here      | Second wind  | Unbreakable fort |

- Flying, super speed, super jump and toughness also stay always on. The energy eye has no moves.
- [Snowcrown](snowcrown.md), the snow princess power, has its own page: building in snow, freezing, a realm of ice and Crownfall.
- [Stormcaller](storm.md), the storm power, has its own page: tornadoes, a serpent of lightning, fear and the eye of the storm.
- [Thornbloom](thornbloom.md), the plant power, has its own page: poison ivy, growing things, healing herbs and a garden that fights.
- [Rocket Fists](rocket-fists.md) has its own page too: three kinds of rocket and a giant one.
- [Gloomroot](gloomroot.md) and [Mimic](mimic.md) are only for headmasters and have their own pages.
- [Singularity](singularity.md) is only for whoever the headmaster gives it to: potions, teleporting anybody, dodging every hit, and Demons.
- [Alchemy](alchemy.md) is only for whoever the headmaster gives it to as well: things made out of the ground, and gold statues.

**The huge move** opens at level 10 and needs about 36 seconds to recharge. Energy starts at full power, so its huge move is there from the start.

**Typed powers.** Type any word at the PowerSchool or in a command. Its moves come from what the word means.

1. The game knows about 380 words itself, such as "dragon", "bubbles" or "thunder", and answers at once.
2. Any other word goes to Claude, which knows what it means and picks four fitting moves with fitting names. This works only on the game page.
3. If it isn't a real word, the game says "that's not a word" and gives nothing.

In a copy run with `npm run dev` there is no Claude. Words outside the game's own list get "that's not a word this copy of the game knows".

**Raised blocks.** Walls, bridges, cages, towers and forts disappear after a few seconds. They are never saved and never replace a block. Where building isn't allowed, the move happens without blocks. Moves never hurt other players, except those of Stormcaller, Snowcrown, Thornbloom, Rocket Fists, Shadow, Energy and Gloomroot.

**Abilities work in every domain.** In a Frost Realm, Plant Domain or Gloom Domain, and in every private dimension, everybody can use all of their abilities, not only its maker: to fight back, or to reach the heart. Until 30 December 2026 only its maker could.

- The [energy eye](energy-eye.md) still warns before a Frost Realm or Plant Domain catches you, and goes on in there.
- Abilities don't get you out: whoever is caught is held at the edge, also when they fly.
- Nobody can open a domain inside another one.
- Singularity can't [teleport](singularity.md) into, out of or inside a domain. That rule is in `world/domain-rule.js`.

`npm run test:domain-rule` checks it.

**Ten times as strong against players.** Every attack of Shadow, Energy and Gloomroot does ten times as much to a player as to a creature: Total eclipse, Energy ball, Force field, Overload beam, Bloomburst, the burst of golems, the golems of a Gloom Domain, and its moss when told to crush or drain. Most of them knock out a player with one hit, armour or not. A word that means the same as one of these powers, such as "dark", counts too. Players in creative mode, ghosts and gold statues feel nothing, and nobody else is hit while you battle a teacher. Golems never burst creatures, so their 30 each is ten times what it was. What drains slowly inside a Gloom Domain, and the extra damage of your punches after a burst, are as before. The rules are in `player/smite.js`.

**Energy ball.** Z puts a ball of energy in your hand for two minutes. Get close and hit somebody with it.

- **Damage.** 20 to a creature at level 10, a whole health bar, and less below that. Ten times as much to a player, so one hit knocks them out. Only one target for each hit, at most two hits a second, up to about five blocks away.
- **Throwing.** Right click throws it (R, or Use on touch screens). It flies straight to what is under the crosshair, up to 54 blocks, and bursts on the first player, creature or block it touches. It does as much as a hit and never changes a block. Then it is used up, also when it misses.
- **A hit doesn't use it up.** You can make the next one 30 seconds after it fades or was thrown, at every level, also in your own Frost Realm.
- **It sits in the slot you were on.** While it is in your hand right click only throws it, so pick another slot to open a door or a chest. There you have your usual things, and back in that one the ball is there again. It never breaks blocks and doesn't reach through them.
- It stays when you switch powers with B, and friends see it in your hand.
- Until 31 December 2026 Z was Chain lightning. Typed powers can still have that kind of move.

It lives in `player/energy-ball.js`, its looks in `entities/energy-ball.js` and its flight in `entities/flying-balls.js`. `npm run test:ball` checks it, and `npm run test:strong` between two players.

**Shadow hands.** Z calls three dark hands out of the ground where you look. They sink back after ten minutes, or when you call new ones.

- **Players first.** They go for the nearest other player within 64 blocks who can be hurt, whatever you told them, and reach six blocks up. You are safe from your own.
- **Then creatures.** Without a player around they go for the nearest creature that belongs to nobody, also within 64 blocks. Golems and servants are left alone. After "hands, come back" they stay with you instead.
- **Orders.** They do what golems do: "hands, attack the zombies", "hands, get me 10 wood", "hands, come back", "send my hands away". Or punch one. "hands, attack sam" says who comes first. They can't grow moss.
- **Damage.** 8 to a creature. To a player 40 times what a golem does: 400 times 40, so 16,000. The ten times above isn't added.
- Anybody can beat a hand, with 20 health. They are not saved and don't travel.
- Coming up, they grab the creatures that stand there, and fight those first.

They live in `entities/shadow-hands.js`, the move and the orders in `player/shadow-hands.js`, the messages in `net/shadow-messages.js`.

**Where powers come from**

| Source             | Level                     | How long         |
| ------------------ | ------------------------- | ---------------- |
| PowerSchool        | 1, or full for energy     | Permanent        |
| Dimension shrine   | 1                         | Permanent        |
| Headmaster command | 1, or the level asked for | Until taken away |

**Levels** go from 1 to 10. Using a power gives 1 point and hitting creatures gives more. Passing a school challenge or beating a [teacher](teachers.md) gives a whole level.

**Headmaster commands.** "give me fire powers", "give sam the power of dragons", "give everyone all powers", "set my fire power to level 5", "change sam's fire power to ice", "take away sam's powers". Only a headmaster can use them. They can always take any power away.

## Two powers each, for good

Operators, members and visitors have at most two powers. A power is permanent from the moment they get it. The headmaster can have any number, and is the only one who can switch powers: their own and everybody's.

| What                         | Does it use one of the two?                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| PowerSchool                  | Yes. The game asks once more first, because it is for good                                        |
| Dimension shrine             | Yes. With two powers a shrine gives nothing                                                       |
| Given by the headmaster      | Yes. A third one is refused, and the game says to switch one                                      |
| Energy                       | Counts as one, with its shadow and energy eye. Shadow or the eye without energy counts as a power |
| Borrowed by copying a player | No                                                                                                |

- **Switching:** "change sam's fire power to ice" or "swap my fire power for ice". With only one power the old one needn't be named. The new power starts at its own first level. Switching energy also takes the shadow and eye that belong to it.
- **Friends with more than two,** from before this rule, get a screen when they come into the world. They pick two to keep and can't close it without choosing. The others open up for everybody, and their levels are gone.
- **The creator with a lower rank** gets no new powers above two but keeps what they collected as headmaster.
- **"give everyone all powers"** only gives them to the headmaster.

`POWER_LIMIT` and the counting are in `data/powers.js`, `mayAddPower()` and `mainPowers()` in `player/abilities.js`, the screen in `ui/keep-powers.js`. For commands the host checks the limit in `commands/ability-commands.js`. For the PowerSchool and shrines each game checks its own player, so somebody who changes their game's code could get around it.

## One player per power

In each world, no two operators, members or visitors can have the same power. Whoever gets it first keeps it. The headmaster can have any power, also one that a friend has.

- This covers the PowerSchool, shrines, headmaster commands, Gloomroot, Mimic, Singularity, Alchemy and the always-on boosts.
- A power opens up when a headmaster switches it or takes it away.
- **Somebody leaves:** they keep their power for when they come back. The headmaster can open it up while they are away: "take away sam's fire power".
- **Older worlds where two friends have the same power:** the first one back keeps it. The other is told, and can choose again at the PowerSchool.
- **Typed words** are the same power when the word is the same ("bubble" and "bubbles") or when all four moves are the same. Other words that only mean something similar are different powers.
- **Energy** brings shadow and the energy eye only when nobody else has those.
- **Mimic:** a friend who copies a player gets the looks, but not a power that another friend has. The headmaster gets all of them.

`player/claims.js` holds the rule. The host keeps the list, saves it with the world and decides when two friends choose at the same moment. Each game runs its own powers, so somebody who changes their game's code could still use one without telling the host. Gloomroot, Singularity, Alchemy and most of Snowcrown and Thornbloom are the exceptions, because the host carries them out.

## The code

**How it works.**

- `data/powers.js` lists the powers. A move is a short recipe: `[name, kind, effect, block]`.
- `moveWait()` and `startWait()` in `player/abilities.js` are the waiting times, one for every move of every power. The Frost Realm and the Plant Domain also rest for a minute each, and the Gloom Domain never does, on their own (`frostRealm()` in `player/snowcrown.js`). `npm run test:switching` checks both.
- `data/move-kinds.js` holds the numbers for every kind: wait, damage, reach and time. `cleanMoves()` there checks every recipe that comes from Claude, a saved world or a friend, so nothing outside the list can run.
- `player/moves.js` reads the keys and starts a move. `player/casting.js` aims, finds creatures and runs whatever lasts longer than a moment. `player/move-kinds.js` has the ordinary kinds and `player/huge-moves.js` the huge ones.
- `entities/power-looks.js` draws them. `world/temp-blocks.js` raises blocks and takes them away.
- `data/word-powers.js` is the game's own word list. `player/word-lookup.js` decides what a typed word becomes and `core/claude.js` asks Claude.
- `player/abilities.js` is the only place that adds, removes or levels powers. `commands/ability-commands.js` reads the sentences and checks the rank on the host. `ui/power-hud.js` draws the panel.
- With friends, the host applies the hits (`hits`) and the blocks (`rise`) and checks both; `look` shows a move to the others (`net/messages.js`).

**To add a power,** add it to `POWERS` with four recipes. A new kind needs its numbers in `data/move-kinds.js` and a function in `player/move-kinds.js` or `player/huge-moves.js`. Mark a kind `own: 1` if typed powers must not get it. `npm run test:powers` fails when two powers share a move or a move does nothing.

**Limits.** Typed powers saved before this change keep their name and level and get moves that fit the name. At most 260 blocks per move and 2,600 in the world at once.
