# Creatures of your dimension

**What it does.** Creatures live in [your own dimension](private-dimension.md). The friendly ones do what you tell them. The hostile ones in the caves drop special gear.

| Dimension | Friendly                                            | Hostile                                                    | Boss            | Gear                                |
| --------- | --------------------------------------------------- | ---------------------------------------------------------- | --------------- | ----------------------------------- |
| Frost     | Rimeling, Frosthorn, Waddlefrost, Floekin, Snowback | Icefang, Shardling, Frostcoil, Hailback, Rimewalker        | Glacier Gorilla | Ice sword, pickaxe and armor        |
| Gloom     | Mosskin, Rootling, Capling, Lanternsnail, Stumpback | Gloomcrawler, Sporecaster, Mudmaw, Hollowbark, Rotwing     | Gloom Knight    | Gloomroot sword, pickaxe and armor  |
| Plant     | Petalkin, Fernback, Dewbug, Hopleaf, Stemstrider    | Bramblehound, Thornspitter, Vinecoil, Stingbloom, Burrball | Thornmaw        | Thornbloom sword, pickaxe and armor |

Every one of them has a body of its own.

**Friendly creatures.** Up to five walk around near you on the surface. They follow nobody. Right-click one, also with a block in your hand: the block is not placed, and a box opens where you type what it should do. They do the jobs of golems (follow, guard, fight, fetch blocks and creatures, dig, build), but can't look for Sparkstone or grow moss. When they are done they wander again. "Follow me", "guard me" and "stay" end after two minutes. Only the player whose dimension it is can tell them, not guests and not the headmaster.

**Hostile creatures.** They attack at any time of day, but only in natural caves, 6 blocks or more below the surface. Most bite. Shardling, Hailback, Sporecaster, Thornspitter and Stingbloom throw things. Icefang, Mudmaw and Vinecoil jump at you, Rimewalker and Hollowbark run at you, Hailback and Stingbloom throw three at once, a Rotwing flies, and a Burrball falls into two small ones.

**The bosses.** One waits in the big hall at the bottom of each cave. A bar at the top shows its health. It raises its arms or opens its mouth before it strikes, so you can get away. Bosses are too big to be frozen, shrunk or pushed. One is back ten minutes after it was beaten.

- **Glacier Gorilla** jumps at you. A shock wave runs over the ground where it lands: jump over it. It also throws boulders of ice. Half beaten, it roars and gets faster.
- **Gloom Knight** wears armor and hides behind a shield that stops 85% of what comes from the front. Hit it from behind, or right after it struck. It runs at you, swings its sword, and makes roots break out of the ground in a line. Half beaten, the shield breaks and it gets faster.
- **Thornmaw** is a giant snapping plant that hardly walks. The ground stirs where its vines will come out. Another vine drags you to its mouth, and it spits five seeds at once. Half beaten, it grows three helpers.

**What only one boss drops.** On top of the gear, as long as you don't have it yet:

- **Avalanche maul** (Glacier Gorilla): a hit throws every monster around into the air.
- **Knight's shield** (Gloom Knight): while you hold it, 70% of every hit is stopped.
- **Snapjaw** (Thornmaw): bites from 9 blocks away, drags what it bit to you, and heals you.

**The gear.** The boss always drops a piece, the others about one time in six. It goes straight into the bag of whoever beat them, first a piece they don't have. Nobody can ask for it, find it in a chest or pick it in creative mode. It works everywhere.

- **Ice** freezes whoever you hit, and the armor freezes whoever hits you.
- **Gloomroot** does the same, but slows them down.
- **Thornbloom** has the strongest sword. The armor, and holding the sword, hurts whoever hits you.
- The **pickaxes** break blocks eight times as fast as a bare hand.

Friends are frozen for 2 seconds or slowed for 3, and are then safe from it for 6. A hit takes none of their health, as with other weapons.

**How it works.** `entities/native-models.js` has the bodies, `entities/boss-moves.js` the fights and `player/boss-prizes.js` what the three prizes do. `data/natives.js` lists who lives where. `entities/natives.js` makes them appear, moves the hostile ones and decides what drops. The jobs are those of golems (`entities/guardians.js`, `commands/guardian-tasks.js`), with `chief` for whoever told them. `player/native-gear.js` is what the gear does, `net/native-messages.js` the messages, `ui/native-box.js` the box and `ui/boss-bar.js` the bar.

**Guesses, easy to change.** Names, looks and fights, two minutes, ten minutes, one in six.

**Limits.** Beaten bosses are back when the world is loaded again. One hit with Sparkstone beats a boss, like everything else.

**Tests.** `npm run test:natives`.
