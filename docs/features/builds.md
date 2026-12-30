# Describing what you build

**What it does.** Say "build a castle", look where you want it, and punch. A box asks how you want it. Type it in your own words, or tap the ideas, and press Enter: "dark blue walls, a gold roof, 4 floors and a chest room on the second floor". Without a word it is built the usual way. A line in the box says what the game understood and what it can't do.

This works for everything you build: "build a ...", and what Snowcrown, Thornbloom and Alchemy make. In your own realm, orders to the ice (J) and the plants (P) are built right after the punch. The moss (P) asks for everything that can have rooms, and builds the rest right away.

**Castles** have the shape of [the pink ones](places.md), but in gray stone with a blue roof unless you say something else: an outer wall with a gate, round towers, a courtyard, and a keep with spires. A normal one has 3 floors with stairs, bigger ones have 4. Every floor has 4 rooms. Without a description there is a throne room, a chest room, bedrooms and a few others.

| You can say     | Such as                                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Floors          | "4 floors", up to 10                                                                                                                               |
| Rooms           | chest room, throne room, bedroom, library, dining room, kitchen, dungeon, armory, bathroom, pool, party, garden, workshop, trap room, empty room   |
| Any other room  | "a cat room" gets a table and a carpet. If the word is a material, like "ruby room", it is made of that                                            |
| How many, where | "3 bedrooms", "a library on the top floor", "a chest room on every floor", "only a chest room", "no kitchen"                                       |
| Colors          | walls, roof, towers, floors, windows and carpets, in any color or material: "white marble walls". Two colors without a part are the walls and roof |
| More            | a moat (of water, lava or slime), a garden, tall towers, and [sizes](commands.md) such as "giant"                                                  |

**Other builds.** Houses, igloos, pyramids and towers get floors and rooms too, as soon as you ask for some. Everything else, such as a ship, can have other colors and chests: "red, with 3 chests".

**Words.** Put "words" at the end to write something in blocks: "build hello words". Without it nothing is ever spelled out.

**Things the game doesn't know** get a best try, in `commands/best-try.js`: a simple drawing (car, plane, rocket, table, bed, sword, lamp, star, arch, animal), the nearest thing it knows (a shop is a house, "castel" is a castle), or for a word like "zorp" a made-up creature that is the same every time. On the Claude game page Claude is asked first.

**Chests** in builds always start empty, whatever you ask for. You can put your things in, and everybody sees them. "private chests" asks for [private ones](chests.md), which belong to whoever builds. When you take a build away, what was shared in its chests is in the next chest you open.

**How it works.** `commands/castle-words.js` turns the words into a wish, `commands/castle-materials.js` finds the blocks, and `commands/castle-plan.js` draws castles and everything else with rooms. `commands/describe.js` decides which of the two ways to build is used and changes the colors of ready-made designs. `ui/describe-box.js` is the box, and `describePlaced()` in `player/snow-building.js` builds the answer. The chests are a block of their own, "Storage chest", because an ordinary chest fills itself with treasure.

**Limits.**

- English only, and nothing is asked of Claude. What the game doesn't understand it says, and leaves out.
- A build has at most 60,000 blocks. With all its rooms, a colossal castle is about that much (97 blocks wide), so the biggest one is the same.
- A [selected space](commands.md) smaller than 19 x 15 is too small for rooms you can walk through. The castle is squeezed into it then, and the game says so.
- With a power everything is made of what the power is made of, so colors don't count. Moss builds have Gloomroot walls, and dark wood, amber windows and real bookshelves inside.
- Alchemy pays for each block, so its castle is the small one without rooms unless you ask for floors or rooms.
- In a chain of commands ("build a castle then ..."), and when a helper builds, it appears at once.

Test: `npm run test:describe`.
