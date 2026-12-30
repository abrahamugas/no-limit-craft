# Snowcrown

**What it does.** A snow princess power that anyone can choose at the PowerSchool. It starts at level 1. Whoever has it as their active power wears a crown of frosted twigs and berries and a quilted berry-red cloak, and friends see that too. The name, looks, buildings and sounds are the game's own.

| Key | Move               | Does                                                                                                                                 |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Z   | Build in snow      | Type anything, choose how big, look at it, then punch. It builds itself out of snow, layer by layer                                  |
| X   | Freeze from inside | The creature or player you look at slows down and loses health for 10 seconds, until it is knocked out                               |
| C   | Frost Realm        | A huge dome with an ice castle around you for 10 minutes. C again closes it                                                          |
| J   | Tell the ice       | Only inside your own realm or [Frost Dimension](private-dimension.md): type an order and the ice does it (Shift+J is the energy eye) |
| H   | Crownfall          | Level 10: a crown as wide as a house drops where you look, throws what it hits and freezes up to 20                                  |

**Healing.** Whoever owns Snowcrown gets 1 health back every 2 seconds, everywhere.

**Boosts.** Every freeze gives 2% more damage, 5% more speed and 10% higher jumps for one minute. They add up, and each has its own minute. At most 20 count at once.

**Building in snow.** The game has its own designs for castle, igloo, snowman, throne, slide, crown and fountain, the shapes of the "build" command, and a statue of every creature. On the game page Claude designs anything else. Without Claude, as at the game's own address, other things get a [best try](builds.md). "hello words" writes HELLO in big snow letters. "melt my snow" puts everything back that you built since you came into this place. The host can also say "undo".

**Sizes and the preview.** The same for Snowcrown, Thornbloom and Alchemy, and for "make a ..." in your own Frost Realm or Gloom Domain.

- Choose Small, Normal, Big, Giant, Colossal or Biggest, or type it: "giant castle", "super mega giant castle", "3 times bigger castle". [All the words](commands.md).
- A see-through picture shows where you look. Something big stands in front of you, far enough away to see it. Punch, [say how you want it](builds.md) if you like, and it is built. Z again changes the words or the size, or throws it away. In a realm, give the order again.
- Nothing can go through the top of the world, which is 580 blocks high at home and 564 in other dimensions, and one build has at most 60,000 blocks. Something that would be bigger gets as big as it can, and the game says so.
- Alchemy still needs enough loose ground for it.

**Being frozen.** The freeze takes exactly the health that is there when it starts, so healing can save you: a healing tile gives more than the cold takes. In creative mode a player is only slowed.

**The Frost Realm.** It is 312 blocks from side to side, 50 times the ground of the first version, which was 44 blocks wide. That is most of the middle of a world, where the school is. A glowing wall of ice blocks, the barrier, stands at its edge and thins out into the dome.

- Everybody inside except its owner (and the owner's guardians) can't get out, moves at half speed and loses health. A creature lasts about 40 seconds, and so does a player with full health.
- Inside, the owner hits twice as hard, moves are ready twice as fast and X needs 5 seconds.
- **Getting out:** right-click or break the glowing heart in the pavilion of the castle. That ends the realm for everybody. When you are caught, the game says how far away the castle is. Whoever is knocked out is free, and the same realm can't hold them again.
- It also ends when its owner is knocked out, leaves or travels. The next one can be opened after 60 seconds.
- The castle only fills empty space. When it ends, everything is as before, and it is never saved.

**Orders for the ice (J).** It also makes [typed traps](typed-traps.md).

- Make something: "make a wall", "make a giant throne". You see it first, and a punch builds it, only as far as the realm reaches, and stays until "melt my snow".
- Do something to somebody: grab, freeze, crush, throw, bring, push, let go, dance, spin, shrink, grow, fight. "grab that zombie", "throw everyone", "freeze sam". Without a name it takes the one you look at, or the nearest.
- Steal from another player who is inside the realm: "steal sam's sword", "take the gold from sam", "steal what sam is holding", "steal something". See below.
- "heal me", "shield me", "close the realm".
- On the game page Claude turns other sentences into one of these.

**Stealing.**

- One order takes one weapon, suit or egg, or up to 16 of one block. Then the ice needs 10 seconds. An order that finds nothing costs no wait.
- Without a name it takes from the nearest player, and without a thing it takes what they hold.
- **Never from a headmaster in creative mode.** In survival it does. The host checks that. A creator who plays with a lower rank can be stolen from.
- Both players read what was taken and by whom. A worn suit comes off. Invented weapons, Sparkstone and its pickaxe can be stolen too, and no second one is made.
- In creative mode it leaves the hotbar, but everybody can pick a new one there.
- If the thief leaves before the thing has arrived, it goes back.

**How it works.**

- `player/snowcrown.js` has X, C, H, the healing and what these do to you. `player/frost-rush.js` keeps the boosts.
- `ui/snow-box.js` is the Z box. `commands/snow-designs.js` finds a design, `commands/snow-ai.js` asks Claude for one, and `player/snow-building.js` shows the preview, builds and melts.
- `entities/core-frost.js` is the freeze: health per second and the ice that grows out of the middle.
- `world/frost-realm.js` opens and closes realms, grows the castle and holds and drains creatures. `entities/realm-look.js` draws the barrier, the dome and the snow. They cost the same at any size.
- `ui/ice-box.js` is the J box, `commands/ice-orders.js` understands orders and `player/ice-actions.js` carries them out.
- `net/steal-messages.js` has the rules for stealing and how a thing changes hands without being copied or lost. `player/ice-steal.js` finds it in the victim's things.
- `entities/crown.js` and `entities/crownfall.js` are the outfit and the huge move.
- With friends, the host freezes creatures and runs realms, and checks each request (`net/snow-messages.js`). Every player's own game takes away that player's health.

**Limits.** One snow design has at most 9,000 blocks and only one builds at a time. Realms can't overlap, so there is hardly ever room for two in one world. A realm is 156 blocks in every direction (`REALM_RADIUS` in `world/frost-realm.js`). A friend's order can freeze one player at a time.

**Tests.** `npm run test:size`, `npm run test:snowcrown`, `npm run test:realm`, `npm run test:steal`, and a part of `npm run test:multiplayer`.
