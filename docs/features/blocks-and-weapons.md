# Blocks, weapons and graphics

**Blocks.** There are over 2,000, made by combining real materials with finishes: stone, wood, metal, color, gems, earth and plants, plus special blocks, traps and fruit. Find them in Items with the tabs or the search box. Players can also invent blocks: "make a green block called Zapper that launches me".

**Looks.** Pixelated is the default and Realistic is in Settings. Both use the same surface patterns, such as brick, bark and hammered metal, lit from the side so they have depth.

**Render scale.** Menu, Settings, a slider from 100% down to 20% in steps of 5. A lower number draws fewer pixels and stretches the picture to fill the screen, so it is blurrier and less work for the computer. Menus and text stay sharp. It starts at 100%, changes at once, and each browser remembers its own choice, so it never affects friends. It stops at 20% because 0% would draw nothing.

**Weapons.** Each weapon is one picture turned into one solid shape, so blade, guard and handle can't come apart or flicker into each other. The hand is drawn after the world, so nothing you hold can sink into a block.

**How it works.** `data/block-library.js` makes the list. `world/relief-patterns.js` describes surfaces and `world/textures.js` paints a block only when it is first seen. `entities/weapon-art.js` draws weapons and their icons. `player/hand.js` draws the hand. `setRenderScale()` in `core/renderer.js` sets the scale, `ui/settings.js` has the slider, and the choice is saved as `renderScale`.

**Limits.** Invented weapons are not shared with friends yet.
