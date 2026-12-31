# Mimic

**What it does.** Turns you into anything in the game: a creature, a block, a weapon, a suit or another player. You get what it can do, not only its looks. Only a headmaster can have this power. A headmaster can share it: "give sam mimic powers".

| Key | Does                                                                                          |
| --- | --------------------------------------------------------------------------------------------- |
| Z   | Copy the creature, player or block you look at                                                |
| X   | Open a box and type what to be, such as "dragon", "gold", "sword" or a friend's name          |
| C   | Change back                                                                                   |
| M   | As a block, weapon or suit: make more of yourself. Hold it to leave them wherever you walk    |
| O   | Give an effect to whoever wears or carries you                                                |
| T   | As a suit that controls its wearer: give them control and stay on them. T again takes it back |
| L   | Let go of whoever has you, or get rid of a living item when you can                           |
| H   | Bunny burst, the huge move at level 10: creatures around you turn into rabbits for a while    |

Commands do the same: "turn me into a dragon", "become a rabbit", "mimic a bee", "change back". They need the power but no permission for commands.

**What you get**

| Shape    | Abilities                                                                                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creature | Its health, size and speed. Bigger ones hit harder. Flyers and floaters fly (F), crawlers climb walls, Hopkins and Froggles jump high. Those that shoot shoot with the hit button; the Drakelet breathes fire |
| Block    | Hard blocks have 40 health, others 20. Blocks with an effect pass it on to creatures that touch you, so a Freeze plate freezes them                                                                           |
| Weapon   | It hits or shoots like that weapon                                                                                                                                                                            |
| Suit     | Everything the suit does, with G for its power                                                                                                                                                                |
| Player   | Their name, suit and the powers no other friend has (B switches to them). Never their rank, and never Gloomroot or Mimic                                                                                      |

**Hiding.** Creatures don't notice a block or weapon that stands still. A still block lines up with the blocks around it.

**Making more of yourself.** Only as a block, weapon or suit. In every other shape, and without one, M opens the menu as always (Esc does too).

- A block leaves real blocks, behind you if there is room. They stay, and "undo" takes back those of one press. Water, lava, doors and blocks that do something when used can't be copied. You need to be allowed to build.
- A weapon or suit leaves one that looks just like you and is as solid. Right click picks it up, for anybody but visitors.
- Right click on the one that is really you takes you along, see "Living items".
- At most 60 weapons and suits lie in a world, then the oldest goes. They are not saved with the world, and are gone when everybody travels.

**Living items.** As a suit or a weapon you can be worn or carried. You go along unseen and can't be hurt.

| How it starts                         | What happens                                                                                                                                            | How it ends for them               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| As a suit you right click a friend    | They wear you over their own suit, get everything the suit does and G for its power. They stay in control                                               | L at any time                      |
| Somebody right clicks you as a suit   | They wear you, and you control them: walking, looking, jumping, flying, hitting, using things and G                                                     | Being knocked out, or breaking you |
| Somebody right clicks you as a weapon | You are in their things like any weapon. Nothing says that it is you until you give them an effect. You don't control them, and they can't put you away | Being knocked out, or breaking you |

- **Effects:** O opens a box with every good and bad effect of a potion. They last a minute, like a potion's, and you can give one every second and a half.
- **Giving control back:** while you control somebody, T lets them move by themselves, as often as you like. You stay on them: you still take their hits and can give effects, and they can't take you off. T again and you control them. Only you can do this, not the wearer.
- **Durability:** you are the only item that has any, 200 hits. Only hits of other players on whoever has you count, not those of creatures and not their own.
- **A suit takes the hits:** whoever wears you because they put you on can't be hurt by any hit, from players or creatures, until you break. While you are broken they can. Lava, prickly blocks, fire, poison and cold go through as always, and so does the effect Harm. The number is in the corner of the screen.
- **Broken:** they are free for 10 seconds and can press L to get rid of you. If they don't, you are whole again with 200 hits and hold them as before.
- **No other way out:** they can't change shape with a Mimic of their own or become a spectator. Leaving the world does end it, and so does losing Mimic.
- You let go with L or by changing back. For 10 seconds after that no suit can get onto them, but they can still put one on.
- Nobody who has a shape, is a gold statue or is a spectator can wear or carry you, and nobody can have two of you.
- A controlled player keeps chat, commands and the menu. Neither of you can use the moves of their powers or change the item in their hand with a key meanwhile. While you have given them control with T, they can do both.

**Solid.** Nobody can go through you while you have a shape, and you can't go through them. Creatures you walk into are pushed along, so a crowd can't lock you in. Other players stop you. Creatures and players can stand on you. Without a shape, everybody walks through each other as before.

**Health.** A shape has its own health. When that runs out you are yourself again, with your own health as it was, and you can't change for 8 seconds.

**Room.** You can't take a shape, or change back, where the new body doesn't fit.

**Levels.** A higher level copies from further away and hits harder.

**Names from elsewhere.** Only things in this game can be copied. Other names get "There is no ... in this world".

**How it works.**

- `data/forms.js` describes every shape. It works most abilities out from the catalogues, so new creatures, blocks and weapons can be copied without extra work.
- `player/form.js` has the keys, the words and the changing. `player/body.js` answers how big you are, which suit counts and whether you are hidden.
- `entities/form-model.js` draws shapes, for you and for friends. `ui/shape-box.js` is the box.
- `entities/bumping.js` makes shapes solid. Its boxes are as big as what is drawn. The smaller box for walls and doors stays in `player/body.js`. Each browser stops its own player and the host moves the creatures.
- `player/copies.js` is M, `entities/lying-items.js` the weapons and suits that lie around and `net/mimic-messages.js` who gets them: the host decides.
- `player/living-suit.js` is a living item and whoever has it, `ui/effect-box.js` the box on O. What a controlled wearer does happens in their own browser with their own rank, so a suit can't do through them what they may not do.
- Friends see your shape through presence field `f`, and `w` lists the powers that somebody who copies you may use (`net/sync.js`, `net/peers.js`).
- `RESERVED_POWERS` in `data/powers.js` lists the powers that are only for headmasters: Gloomroot and Mimic.

**Limits.** Shapes are not saved: you come back as yourself. No changing in spectator mode or as a visitor. A weapon that a friend invented looks like a sword to others. In commands and on the host's player list you keep your real name.
