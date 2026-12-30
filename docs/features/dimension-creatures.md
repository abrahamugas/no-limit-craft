# Creatures of your dimension

**What it does.** Creatures live in [your own dimension](private-dimension.md). The friendly ones do what you tell them. The hostile ones in the caves drop special gear.

| Dimension | Friendly                                            | Hostile                                                    | Boss                                    | Gear                                |
| --------- | --------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------- | ----------------------------------- |
| Frost     | Rimeling, Frosthorn, Waddlefrost, Floekin, Snowback | Icefang, Shardling, Frostcoil, Hailback, Rimewalker        | Glacier Gorilla, Rime Knight, Frostmaw  | Ice sword, pickaxe and armor        |
| Gloom     | Mosskin, Rootling, Capling, Lanternsnail, Stumpback | Gloomcrawler, Sporecaster, Mudmaw, Hollowbark, Rotwing     | Rotback Gorilla, Gloom Knight, Gloommaw | Gloomroot sword, pickaxe and armor  |
| Plant     | Petalkin, Fernback, Dewbug, Hopleaf, Stemstrider    | Bramblehound, Thornspitter, Vinecoil, Stingbloom, Burrball | Bramble Gorilla, Rose Knight, Thornmaw  | Thornbloom sword, pickaxe and armor |

Every one of them has a body of its own.

**Friendly creatures.** Up to five walk around near you on the surface. They follow nobody. Right-click one, also with a block in your hand: the block is not placed, and a box opens where you type what it should do. They do the jobs of golems (follow, guard, fight, fetch blocks and creatures, dig, build), but can't look for Sparkstone or grow moss. When they are done they wander again. "Follow me", "guard me" and "stay" end after two minutes. Only the player whose dimension it is can tell them, not guests and not the headmaster.

**Hostile creatures.** They attack at any time of day, but only in natural caves, 6 blocks or more below the surface. Most bite. Shardling, Hailback, Sporecaster, Thornspitter and Stingbloom throw things. Icefang, Mudmaw and Vinecoil jump at you, Rimewalker and Hollowbark run at you, Hailback and Stingbloom throw three at once, a Rotwing flies, and a Burrball falls into two small ones.

**The bosses.** One waits in the big hall at the bottom of each cave. Every dimension has three: a gorilla, a knight in armor and a giant snapping plant. Which one is in a cave never changes, and neighboring caves have different ones. A bar at the top shows its health. It raises its arms or opens its mouth before it strikes, so you can get away. Bosses are too big to be frozen, shrunk or pushed. One is back ten minutes after it was beaten.

Gorillas jump at you. Knights run at you, and their shield stops 85% of what comes from the front, so hit them from behind or right after they struck. Plants hardly walk. Half beaten, gorillas and knights get faster, a knight's shield breaks, and plants grow three helpers.

| Boss            | Its powers                                                                           | What only it drops                                                |
| --------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Glacier Gorilla | A shock wave where it lands (jump over it), boulders of ice                          | Avalanche maul: throws all monsters around into the air           |
| Rime Knight     | A blow that freezes you, icicles from above. Its shield bursts into flying splinters | Rime halberd: icicles fall on the monsters nearby and freeze them |
| Frostmaw        | Breath that freezes you, crystals under your feet, ice spit                          | Frostmaw bloom: breathes cold over everything in front of you     |
| Rotback Gorilla | Clouds of spores that stay, hurt and make slow, and bombs that leave more            | Rotback fist: a hit leaves such a cloud                           |
| Gloom Knight    | A wide blow, roots that break out of the ground in a line                            | Knight's shield: while you hold it, 70% of every hit is stopped   |
| Gloommaw        | Three heads. Dives and comes up under you, spore bombs, pulls you                    | Gloommaw bulb: jaws come up under up to three monsters            |
| Bramble Gorilla | Thorns in six lines where it lands, three punches that send thorns                   | Bramble fists: very quick, every hit sends out a line of thorns   |
| Rose Knight     | A long thrust with its lance, a whirl of petals around it                            | Rose lance: reaches 8 blocks, petals push monsters away from you  |
| Thornmaw        | Vines out of the ground, one that drags you to its mouth, five seeds at once         | Snapjaw: bites 9 blocks away, drags monsters to you and heals you |

You get the special thing on top of the gear, as long as you don't have it yet.

**The gear.** The boss always drops a piece, the others about one time in six. It goes straight into the bag of whoever beat them, first a piece they don't have. Nobody can ask for it, find it in a chest or pick it in creative mode. It works everywhere.

|                | Sword                                                                           | Pickaxe breaks at once                         | Armor, to whoever hits you         | G, with the armor on                   |
| -------------- | ------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------- | -------------------------------------- |
| **Ice**        | Freezes                                                                         | Ice of every kind                              | Freezes them                       | A wall of ice behind them, then spikes |
| **Gloomroot**  | Infects for 6 seconds: slow and losing health. It jumps to one other monster    | Duskstone, Nightstone, Gloomroot you may break | Traps them in Gloomroot            | Pulls them into the ground             |
| **Thornbloom** | The strongest. Every hit heals you by 1, and holding it pricks whoever hits you | Earth, trunks, leaves, vines and flowers       | Hurts them and wraps them in vines | A cage of thorns                       |

Everything else the pickaxes break eight times as fast as a bare hand.

**The G move.** Look at a player or creature within 30 blocks and press G. They can't move from that moment. When it has closed around them a card asks you: K kills, N spares. Without an answer in 12 seconds they are spared. Then the armor needs 30 seconds. Killed players go back to the start, as always. It doesn't work on bosses, golems and servants, players in creative mode, or in somebody else's domain.

**Friends.** They are frozen for 2 seconds, held for 2.5 or infected for 5, and are then safe from it for 6. A hit takes none of their health, as with other weapons, but thorns do, and the infection does down to 3. The headmaster can be hit too in survival, but not in creative mode.

**How it works.** `entities/native-models.js` has the bodies, `entities/boss-moves.js` the fights and `player/boss-prizes.js` what the nine prizes do. `data/natives.js` lists who lives where. `entities/natives.js` makes them appear, moves the hostile ones and decides what drops. The jobs are those of golems (`entities/guardians.js`, `commands/guardian-tasks.js`), with `chief` for whoever told them. `player/native-gear.js` is what the gear does, `player/gear-moves.js` the G moves with their look in `entities/gear-trap-look.js` (only a picture: no block changes), `ui/judge-card.js` and `net/gear-messages.js`, `net/native-messages.js` the messages, `ui/native-box.js` the box and `ui/boss-bar.js` the bar.

**Guesses, easy to change.** The powers of Gloomroot and Thornbloom that weren't asked for (both pickaxes, the Thornbloom sword and both G moves), all the seconds, names, looks and fights, two minutes, ten minutes, one in six.

**Limits.** Beaten bosses are back when the world is loaded again. One hit with Sparkstone beats a boss, like everything else.

**Tests.** `npm run test:natives` and `npm run test:gear`.
