# Memory

**What it does.** The game keeps as little as it can in the memory of the computer, without looking any different. Nearly all of it is land: the code, the creatures and the pictures of items take about 11 MB together, so loading those later would not help much.

**How it works.**

- **Drawn land** (`world/chunk-mesh.js`): a face takes 112 bytes instead of 188. Places are whole numbers of 1/400 block, and all meshes share one index. When the graphics card has a mesh, the page throws its own copy away.
- **Land far away** (`world/far-land.js`): the 340 to 420 pieces used last are ready to read. The others are packed to about a fifth, also the ones with buildings, and unpacked when somebody asks for a block there.
- **Landmarks** (`shrinkBoard()` in `world/terrain.js`): the drawing that pieces copy from has one byte for a block and no empty layers.
- **Block pictures** (`useAtlas()` in `world/textures.js`): only those of the graphics mode in use are painted.
- **School storeys** (`dropOldRooms()` in `world/chunks.js`): forgotten 30 seconds after they were last shown, and built again when you come back.

**Careful.** Nothing here is saved, and saves did not change. A new block with a `box` must have sides in steps of 1/400. Nothing can read the places of a mesh after it has been drawn. When the browser takes the graphics card away and gives it back, all land is built again.

**Limits.** The middle of a world (`W.vox`) still takes 22 MB all the time at home. A big screen needs a lot of graphics memory of its own; a lower render scale in Settings helps with that.
