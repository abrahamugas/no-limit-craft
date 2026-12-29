# Mimic

**What it does.** Turns you into anything in the game: a creature, a block, a weapon, a suit or another player. You get what it can do, not only its looks. Only a headmaster can have this power. A headmaster can share it: "give sam mimic powers".

| Key | Does                                                                                       |
| --- | ------------------------------------------------------------------------------------------ |
| Z   | Copy the creature, player or block you look at                                             |
| X   | Open a box and type what to be, such as "dragon", "gold", "sword" or a friend's name       |
| C   | Change back                                                                                |
| M   | As a block, weapon or suit: make more of yourself. Hold it to leave them wherever you walk |
| L   | Let go of whoever wears you, or take off a suit that is alive                              |
| H   | Bunny burst, the huge move at level 10: creatures around you turn into rabbits for a while |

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
- Right click on a weapon that is really a player gives nothing: "You found Sam!", and Sam is told.
- At most 60 weapons and suits lie in a world, then the oldest goes. They are not saved with the world, and are gone when everybody travels.

**Living suits.** As a suit you can be worn. The wearer gets everything the suit does, over their own suit, and G for its power. You go along unseen and can't be hurt.

| How it starts                          | Who is in control                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| You right click a friend               | The friend. They can take you off with L at any time                                                               |
| Somebody right clicks you, to wear you | You: walking, looking, jumping, flying, hitting, using things and G. They can take you off with L after 10 seconds |

You let go with L or by changing back. For 10 seconds after a living suit comes off, no suit can get onto that player, but they can still put one on. Nobody who has a shape of their own, is a gold statue or is a spectator can wear one. A controlled player keeps chat, commands and the menu. Neither of them can use the moves of the wearer's powers or change the item in the wearer's hand with a key meanwhile.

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
- `player/living-suit.js` is a suit and its wearer. What a controlled wearer does happens in their own browser with their own rank, so a suit can't do through them what they may not do.
- Friends see your shape through presence field `f`, and `w` lists the powers that somebody who copies you may use (`net/sync.js`, `net/peers.js`).
- `RESERVED_POWERS` in `data/powers.js` lists the powers that are only for headmasters: Gloomroot and Mimic.

**Limits.** Shapes are not saved: you come back as yourself. No changing in spectator mode or as a visitor. A weapon that a friend invented looks like a sword to others. In commands and on the host's player list you keep your real name.
