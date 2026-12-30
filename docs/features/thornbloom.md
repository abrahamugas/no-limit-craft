# Thornbloom

**What it does.** The plant power. Anyone can choose it at the PowerSchool, under the usual rule of one player per power, and it starts at level 1. "give me plant powers" works as well.

| Key | Move             | Does                                                                                                    |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------- |
| Z   | Poison ivy twist | Winds poison ivy around the creature or player you look at. They slow down and die within 10 seconds    |
| X   | Plant creation   | Type anything, [choose how big](snowcrown.md), then punch. It grows out of plants, layer by layer       |
| C   | Medicine twist   | Healing herbs wrap around the friend you look at, or every friend within 14 blocks, and around yourself |
| H   | Plant domain     | Level 10: a huge garden for 10 minutes whose giant plants fight for you. H again closes it              |

**Poison ivy.** The poison takes exactly the health that is there when it starts, so healing can save you: a healing tile or the medicine twist. In creative mode a player is only slowed. Golems and safe Ticklers don't mind it.

**Growing things.** The game has its own flower, tree house, hedge maze, mushroom and snapping plant. It also knows everything Snowcrown can build, such as castles, slides and a statue of every creature, and grows it out of hedge, vines and petals. On the game page Claude designs anything else. Without Claude, other words get a [best try](builds.md), and "hello words" writes HELLO in leaves. "clear my plants" puts everything back that you grew since you came into this place.

**Medicine.** It gives 8 health plus 1 for each level over 5 seconds, and ends poison ivy and Snowcrown's freeze at once.

**The plant domain.** The same size as a Frost Realm, 312 blocks from side to side, with a wall of hedge at its edge and falling petals.

- Next to an enemy a plant as tall as a tree shoots up, aims for a little over a second and bites: 8 damage for a creature and 4 for a player, and it holds them for a moment. Whoever moves 2 blocks away in time is missed. One enemy meets a new plant every 4 seconds, and at most 10 plants aim at once.
- **Enemies** are hostile or angry creatures and all other players. A friend you healed with the medicine twist is safe for two minutes. Peaceful creatures are left alone.
- Nobody loses health or gets slower just by being inside, but nobody except the owner can walk out.
- **Getting out:** right-click or break the glowing heart in the pavilion in the middle. That ends the domain for everybody.
- It also ends when its owner is knocked out, leaves or travels. The next one can be opened after 60 seconds.
- The garden only fills empty space. When it ends everything is as before, and it is never saved.

**Tell the plants: P.** Inside your own open plant domain, or in your own [Plant Dimension](private-dimension.md), P opens a box to type an order. On a touch screen there is a button, Tell the plants. It also makes [typed traps](typed-traps.md).

- **Hold and let go:** "grab the zombie", "wrap sam in vines", "let them go". It holds the headmaster too, except in creative mode.
- **Build:** "make a wall", "make a giant flower". You see it first, and a punch grows it. "clear my plants" takes it away.
- **Plant fighters:** "grow a plant fighter", "grow 3 plant monsters". A Snapling is a walking snapping plant with 40 health that stays near you, goes after monsters within 40 blocks by itself and bites for 10. It leaves players and peaceful creatures alone. You can have 5, each for 10 minutes. Others can beat them. They are not saved and don't travel to another dimension.
- **Heal:** "heal me" gives 10 health, every 12 seconds.
- **Anything else** runs as an ordinary command: "make it night", "spawn 3 cows". In your domain those need permission for commands, in your own dimension they don't.

**How it works.**

- `player/plants.js` has Z, C and H and what they do to you. The poison is Snowcrown's freeze with `ivy` set (`player/snowcrown.js`, `entities/core-frost.js`), and `entities/vines.js` draws it.
- X is Snowcrown's builder with other blocks: `MATTERS` in `player/snow-building.js`, `commands/plant-designs.js` for the designs and `ui/snow-box.js` for the box.
- The domain is a realm of the kind "garden" in `world/frost-realm.js` (`REALM_KINDS`). `world/garden-plan.js` says what grows, `entities/realm-look.js` draws the dome and `entities/garden-plants.js` has the plants that bite.
- P is `ui/ice-box.js`, `commands/ice-orders.js` and `player/ice-actions.js`, shared with the ice and the moss. `world/order-place.js` says where somebody's surroundings obey them. `entities/snaplings.js` has the fighters.
- With friends the host carries everything out and checks each request (`net/snow-messages.js`, `net/plant-messages.js`). Every player's own game changes that player's health.

**Limits.** Realms and domains can't overlap, so there is hardly room for two in one world. A plant can't reach somebody more than 9 blocks above the ground.

**Tests.** `npm run test:plants`, `npm run test:plant-orders`, and a part of `npm run test:multiplayer`.
