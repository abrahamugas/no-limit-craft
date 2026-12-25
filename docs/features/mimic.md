# Mimic

**What it does.** Turns you into anything in the game: a creature, a block, a weapon, a suit or another player. You get what it can do, not only its looks. Only a headmaster can have this power. A headmaster can share it: "give sam mimic powers".

| Key | Does                                                                                       |
| --- | ------------------------------------------------------------------------------------------ |
| Z   | Copy the creature, player or block you look at                                             |
| X   | Open a box and type what to be, such as "dragon", "gold", "sword" or a friend's name       |
| C   | Change back                                                                                |
| H   | Bunny burst, the huge move at level 10: creatures around you turn into rabbits for a while |

Commands do the same: "turn me into a dragon", "become a rabbit", "mimic a bee", "change back". They need the power but no permission for commands.

**What you get**

| Shape    | Abilities                                                                                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creature | Its health, size and speed. Bigger ones hit harder. Flyers and floaters fly (F), crawlers climb walls, Hopkins and Froggles jump high. Those that shoot shoot with the hit button; the Drakelet breathes fire |
| Block    | Hard blocks have 40 health, others 20. Blocks with an effect pass it on to creatures that touch you, so a Freeze plate freezes them                                                                           |
| Weapon   | It hits or shoots like that weapon                                                                                                                                                                            |
| Suit     | Everything the suit does, with G for its power                                                                                                                                                                |
| Player   | Their name, suit and the powers no other friend has (B switches to them). Never their rank, and never Gloomroot or Mimic                                                                                                              |

**Hiding.** Creatures don't notice a block or weapon that stands still. A still block lines up with the blocks around it.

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
- Friends see your shape through presence field `f`, and `w` lists the powers that somebody who copies you may use (`net/sync.js`, `net/peers.js`).
- `RESERVED_POWERS` in `data/powers.js` lists the powers that are only for headmasters: Gloomroot and Mimic.

**Limits.** Shapes are not saved: you come back as yourself. No changing in spectator mode or as a visitor. A weapon that a friend invented looks like a sword to others. In commands and on the host's player list you keep your real name.
