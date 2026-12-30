# Creatures of your dimension

**What it does.** Creatures live in [your own dimension](private-dimension.md). The friendly ones do what you tell them. The hostile ones in the caves drop special gear.

| Dimension | Friendly            | Hostile                    | Boss         | Gear                                |
| --------- | ------------------- | -------------------------- | ------------ | ----------------------------------- |
| Frost     | Rimeling, Frosthorn | Icefang, Shardling         | Frost Tyrant | Ice sword, pickaxe and armor        |
| Gloom     | Mosskin, Rootling   | Gloomcrawler, Sporecaster  | Gloom Tyrant | Gloomroot sword, pickaxe and armor  |
| Plant     | Petalkin, Fernback  | Bramblehound, Thornspitter | Thorn Tyrant | Thornbloom sword, pickaxe and armor |

**Friendly creatures.** Up to five walk around near you on the surface. They follow nobody. Right-click one, also with a block in your hand: the block is not placed, and a box opens where you type what it should do. They do the jobs of golems (follow, guard, fight, fetch blocks and creatures, dig, build), but can't look for Sparkstone or grow moss. When they are done they wander again. "Follow me", "guard me" and "stay" end after two minutes. Only the player whose dimension it is can tell them, not guests and not the headmaster.

**Hostile creatures.** They attack at any time of day, but only in natural caves, 6 blocks or more below the surface. In each dimension one kind bites and one throws things.

**The boss.** One waits in the big hall at the bottom of each cave. It throws five shots at once, calls three others when half beaten, and is too big to be frozen, shrunk or pushed. A bar at the top shows its health. It is back ten minutes after it was beaten.

**The gear.** The boss always drops a piece, the others about one time in six. It goes straight into the bag of whoever beat them, first a piece they don't have. Nobody can ask for it, find it in a chest or pick it in creative mode. It works everywhere.

|                | Sword                                                                           | Pickaxe breaks at once                         | Armor, to whoever hits you         | G, with the armor on                   |
| -------------- | ------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------- | -------------------------------------- |
| **Ice**        | Freezes                                                                         | Ice of every kind                              | Freezes them                       | A wall of ice behind them, then spikes |
| **Gloomroot**  | Infects for 6 seconds: slow and losing health. It jumps to one other monster    | Duskstone, Nightstone, Gloomroot you may break | Traps them in Gloomroot            | Pulls them into the ground             |
| **Thornbloom** | The strongest. Every hit heals you by 1, and holding it pricks whoever hits you | Earth, trunks, leaves, vines and flowers       | Hurts them and wraps them in vines | A cage of thorns                       |

Everything else the pickaxes break eight times as fast as a bare hand.

**The G move.** Look at a player or creature within 30 blocks and press G. They can't move from that moment. When it has closed around them a card asks you: K kills, N spares. Without an answer in 12 seconds they are spared. Then the armor needs 30 seconds. Killed players go back to the start, as always. It doesn't work on bosses, golems and servants, players in creative mode, or in somebody else's domain.

**Friends.** They are frozen for 2 seconds, held for 2.5 or infected for 5, and are then safe from it for 6. A hit takes none of their health, as with other weapons, but thorns do, and the infection does down to 3. None of the gear works on the headmaster.

**How it works.** `data/natives.js` lists who lives where. `entities/natives.js` makes them appear, moves the hostile ones and decides what drops. The jobs are those of golems (`entities/guardians.js`, `commands/guardian-tasks.js`), with `chief` for whoever told them. `player/native-gear.js` is what the gear does, `player/gear-moves.js` the G moves with their look in `entities/gear-trap-look.js` (only a picture: no block changes), `ui/judge-card.js` and `net/gear-messages.js`, `net/native-messages.js` the messages, `ui/native-box.js` the box and `ui/boss-bar.js` the bar.

**Guesses, easy to change.** The powers of Gloomroot and Thornbloom that weren't asked for (both pickaxes, the Thornbloom sword and both G moves), all the seconds, the headmaster being safe, names and looks, two minutes, ten minutes, one in six.

**Limits.** Beaten bosses are back when the world is loaded again. One hit with Sparkstone beats a boss, like everything else.

**Tests.** `npm run test:natives` and `npm run test:gear`.
