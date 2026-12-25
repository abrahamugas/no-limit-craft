# Powers

**What it does.** A power has three moves on Z, X and C. B switches between powers you own. The panel on the left shows the level, the moves and how long until each is ready.

- **Powers with moves:** fire, wind, ice, water, earth, shadow, energy, and two that are only for headmasters: [Gloomroot](gloomroot.md) and [Mimic](mimic.md).
- **Always-on boosts:** flying, super speed, super jump, toughness and the energy eye.
- **Your own:** any typed power, such as "bubbles", borrows the moves of the closest built-in power.

**Where powers come from**

| Source             | Level                     | How long                                         |
| ------------------ | ------------------------- | ------------------------------------------------ |
| PowerSchool        | 1, or full for energy     | Permanent                                        |
| Dimension shrine   | 1                         | Permanent                                        |
| Headmaster command | 1, or the level asked for | Until taken away                                 |
| Power fruit        | 3                         | 60 seconds; eating another starts the time again |

**Levels** go from 1 to 10. Using a power gives 1 point and hitting creatures gives more. Passing a school challenge gives a whole level. Fruit powers don't level up.

**Fruit.** Emberplum fire, Frostberry ice, Gustpear wind, Tidemelon water, Stonefig earth, Voltcherry energy, Nightgrape shadow, Mossapple Gloomroot (headmasters only), Skyapple flying, Zoomberry speed, Springpeach jumping, Toughnut toughness. Right-click to eat. Hold Shift and right-click to place one as a block.

**Headmaster commands.** "give me fire powers", "give sam the power of bubbles", "give everyone all powers", "set my fire power to level 5", "change my power to energy", "take away sam's powers". Only a headmaster can use them. They can always take any power away.

## One player per power

In each world, no two operators, members or visitors can have the same power. Whoever gets it first keeps it. The headmaster can have any power, also one that a friend has.

- This covers the PowerSchool, fruit, shrines, headmaster commands, Gloomroot, Mimic and the always-on boosts.
- A power opens up when its player changes it or a headmaster takes it away. A fruit's power opens up when it wears off.
- **Somebody leaves:** they keep their power for when they come back. The headmaster can open it up while they are away: "take away sam's fire power". Fruit powers open up at once.
- **Older worlds where two friends have the same power:** the first one back keeps it. The other is told, and can choose again at the PowerSchool.
- **Typed words** are the same power when the word is the same ("bubble" and "bubbles") or when all four moves are the same. Other words that only mean something similar are different powers.
- **Energy** brings shadow and the energy eye only when nobody else has those.
- **Mimic:** a friend who copies a player gets the looks, but not a power that another friend has. The headmaster gets all of them.
- **"give everyone all powers"** gives each friend only what is still free, so the first friend gets most of them.

`player/claims.js` holds the rule. The host keeps the list, saves it with the world and decides when two friends choose at the same moment. Each game runs its own powers, so somebody who changes their game's code could still use one without telling the host. Gloomroot is the exception, because the host carries it out.

## The code

**How it works.** `data/powers.js` lists powers and moves. `player/abilities.js` is the only place that adds, removes or levels them. `player/moves.js` performs moves. `commands/ability-commands.js` reads the sentences and checks the rank on the host. `ui/power-hud.js` draws the panel.
