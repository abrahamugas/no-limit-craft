# Crafting

**Making a table.** Mine a piece of wood (a Trunk), put it down, and right-click it. It turns into a crafting table, and another right click opens it. Only wood that somebody put down and that touches no other wood does this, so trees, log walls and pillars stay wood. Holding a different block, or Shift, puts a block against the wood instead.

**Using it.** The table has 3 x 3 spots. Pick a material, click the spots, and click "Make it". Or click a shape in the list, which fills the table; what you don't have is shown faintly with what is missing. Nothing leaves your bag until you click "Make it". A shape smaller than the table works in any corner, and every shape works mirrored.

**Spark tools.** The headmaster's golems bring Sparkstone (see [Gloomroot](gloomroot.md)). Breaking or right-clicking one gives one **spark ore**.

| Tool               | Shape                                              | Special                                         |
| ------------------ | -------------------------------------------------- | ----------------------------------------------- |
| Sparkstone sword   | Three ore in a line                                | The quickest                                    |
| Sparkstone spear   | Three ore on a diagonal                            | Reaches 9 blocks                                |
| Sparkstone pickaxe | Three ore across the top, two wood down the middle | Breaks any block in one hit, and golems in five |

All three beat everything but a golem in one hit, players who can be hurt included. Pickaxes from before this change keep working.

**How much the pickaxe mines.** Right-click with it (Use on a touch screen) and pick a size, or type any other one, such as 3 x 5. "mine 8 x 8" in the command bar does the same. Sizes are wide x high, from 1 x 1 to 10 x 10, and always one block deep. A frame in the world shows what the next hit breaks. Walking on the ground, it leaves the floor under a tunnel alone. Gloomroot blocks only go along for a player with the Gloomroot power. Doors, chests, moss, liquids and blocks that do something, such as a crafting table, stay when they are only part of the square; hit one itself to break it. In survival you get every block. Each browser remembers its own size.

**Everything else** that used to be in the Craft list of the bag has a shape too: planks, doors, chests, [private chests](chests.md), club, bow, sword, battle axe, war hammer, four suits, glass, brick, lamps, launch pads and tickle machines. The list in the bag is gone. A spot holds one item, so things that used to cost more than nine, such as the War hammer and the Slate, Star and Max suits, are cheaper now, and a few others changed by one or two.

**Who can use it.** Everybody who may build. Not visitors, and not in adventure mode. In creative mode blocks are endless, but spark ore is always counted. Commands, chests and the Items screen never give spark ore or spark tools. Snowcrown's ice can steal them from a friend who has them.

**How it works.** `data/recipes.js` has the shapes as small letter pictures, `player/crafting.js` compares the table with them, spends the items and turns wood into a table (`makeTable()`), and `ui/crafting-screen.js` is the screen. `player/mining-size.js` works out which blocks a hit takes and draws the frame, and `ui/mine-box.js` is the box. `use()` and `hit()` in `player/tools.js` handle the right click and the pickaxe. To add a recipe, add one line to `RECIPES`; `npm run test:crafting` checks that no two shapes are the same.

**Limits.** The pickaxe doesn't break moss that belongs to somebody else. What lies on the table is only seen by the player using it.
