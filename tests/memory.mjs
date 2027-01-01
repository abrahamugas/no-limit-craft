/*
 * Memory test: the land takes little of it, and nothing is lost by that.
 *
 * What: land far away is packed and comes back exactly the same, with what people built; drawn land keeps no copy in
 *   the page; only the block pictures in use are painted; school storeys that you left are forgotten and come back;
 *   and everything is drawn again when the graphics card was taken away for a moment.
 * How: one page, driven like tests/big-world.mjs. Run with `node tests/memory.mjs`. Prints one line per check and
 *   exits with code 1 if any failed.
 * Careful: this counts what the game itself keeps, as the memory of a whole browser is different every time.
 */
import { openGame } from './harness.mjs';

const results = [];
function check(name, passed, detail = '') {
  results.push(!!passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : ' -> ' + JSON.stringify(detail)}`);
}
// Losing the graphics card only works with a real one, so this always paints.
const game = await openGame('src', { width: 320, height: 200, paint: true });
const { page } = game;
page.setDefaultTimeout(5000);
const inPage = (code) =>
  page.evaluate(`(async () => {
    const { G, P, W, E, BLOCKS, loadWorld, getB, step, runCommand } = window.__nlc;
    const vox = await import('/js/world/voxels.js');
    const far = await import('/js/world/far-land.js');
    const { setBlocks } = await import('/js/world/edits.js');
    const { chunkMeshes } = await import('/js/world/chunks.js');
    const { atlasTextures } = await import('/js/world/textures.js');
    const { schoolSite } = await import('/js/world/sites.js');
    const id = (name) => BLOCKS.findIndex((b) => b && b.n === name);
    const tick = (n = 5, dt = 0.05) => { for (let i = 0; i < n; i++) step(dt); };
    const meshes = () => [...chunkMeshes.values()].flat();
    const corners = (mesh) => mesh.geometry.attributes.position.data;
    const area = (x0, z0, side) => { let a = 7;
      for (let x = x0; x < x0 + side; x++) for (let z = z0; z < z0 + side; z++) for (let y = 0; y < 80; y++) a = Math.imul(a ^ getB(x, y, z), 16777619);
      return a >>> 0; };
    /** Ask for a block in this many pieces of land. */
    const visit = (count) => { for (let i = 0; i < count; i++) getB(500 + (i % 40) * 16, 5, 700 + Math.floor(i / 40) * 16); };
    ${code}
  })()`);

await page.click('#quick');
await page.click('#modal button:has-text("PowerSchool")');
await inPage(`runCommand('creative mode'); runCommand('remove all mobs'); tick(40);`);

// ---- land far away ----
const land = await inPage(`const gold = id('Gold'); const spot = [-500, 70, -500];
  setBlocks([[vox.voxelIndex(...spot), gold]]);
  const before = area(-512, -512, 48); const open = far.farLandBytes() / far.farLandSize();
  visit(800);
  const bytes = far.farLandBytes() / far.farLandSize(); const pieces = far.farLandSize();
  let found = 0; far.eachFarPiece((data, x, z) => { if (x === -512 && z === -512 && data[12 + 12 * 16 + 70 * 256] === gold) found++; });
  const after = area(-512, -512, 48);
  setBlocks([[vox.voxelIndex(-499, 70, -500), gold]]); visit(1600);
  return { same: before === after, found, pieces, open, bytes, both: [getB(...spot), getB(-499, 70, -500)].every((b) => b === gold) };`);
check('land that nobody is near is packed', land.pieces > 700 && land.bytes < land.open * 0.6, land);
check('it comes back exactly the same', land.same, land);
check('searching for a block still looks in it', land.found === 1, land);
check('what people built there stays, also after packing twice', land.both, land);

// ---- drawn land ----
const drawn = await inPage(`P.fly = true; P.p.set(192, 60, 150); P.v.set(0, 0, 0);
  for (let i = 0; i < 12; i++) { P.yaw = i; P.pitch = -0.5; tick(4); }
  const all = meshes(); const list = all.filter((mesh) => corners(mesh).array);
  const faces = all.reduce((sum, { geometry }) => sum + geometry.drawRange.count / 6, 0);
  const wrong = all.filter((mesh) => { const { center, radius } = mesh.geometry.boundingSphere; mesh.updateMatrixWorld();
    const at = center.clone().applyMatrix4(mesh.matrixWorld); const size = radius * mesh.scale.x;
    return !(size > 0 && size < 60 && at.x > -200 && at.x < 600); });
  return { all: all.length, kept: list.length, faces, bytes: all.reduce((sum, mesh) => sum + corners(mesh).count * corners(mesh).stride * 2, 0), wrong: wrong.length };`);
check('the page keeps no copy of land that is drawn', drawn.all > 200 && drawn.kept < drawn.all / 2, drawn);
check('a face takes at most 112 bytes', drawn.bytes <= drawn.faces * 112, drawn);
check('every piece of land knows where it is', drawn.wrong === 0, drawn);

// ---- block pictures ----
const sizes = () => inPage(`return atlasTextures.map(({ image }) => image.width);`);
/** How many of the pixels in the atlas of a mode are painted. */
const paintedIn = (mode) =>
  inPage(`const { image } = atlasTextures[${mode}]; const { data } = image.getContext('2d').getImageData(0, 0, image.width, image.height / 32);
    let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] ? 1 : 0; return n / (data.length / 4);`);
check('pixel graphics keep only the small block pictures', String(await sizes()) === '512,1', await sizes());
await inPage(`runCommand('realistic mode'); tick(2);`);
check('realistic graphics get the big ones', String(await sizes()) === '1,2048', await sizes());
check('painted with every block in use', (await paintedIn(1)) > 0.5, await paintedIn(1));
await inPage(`runCommand('pixel mode'); tick(2);`);
check('and back', String(await sizes()) === '512,1' && (await paintedIn(0)) > 0.5, await sizes());

// ---- the school ----
const school = await inPage(`const site = schoolSite();
  let late = 0; const now = performance.now.bind(performance); performance.now = () => now() + late;
  const inside = () => { P.p.set(site.x, site.y + 2, site.z); P.v.set(0, 0, 0); tick(60); };
  const rooms = () => meshes().filter((mesh) => mesh.userData.group >= 0);
  inside(); const first = rooms().length; const seen = rooms().filter((mesh) => mesh.visible).length;
  P.p.set(site.x, 75, site.z - 60); tick(10); const soon = rooms().length;
  late = 40000; tick(3); const later = rooms().length;
  inside(); return { first, seen, soon, later, again: rooms().filter((mesh) => mesh.visible).length };`);
check('storeys stay for a while after you leave', school.seen > 5 && school.soon > school.first / 2, school);
check('then they are forgotten', school.later < school.soon / 2, school);
check('and built again when you come back', school.again >= school.seen, school);

// ---- a graphics card that goes away ----
await page.evaluate(
  `window.__card = document.querySelector('#view').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__card.loseContext();`,
);
await page.waitForTimeout(300);
await page.evaluate(`window.__card.restoreContext()`);
await page.waitForTimeout(300);
const back = await inPage(
  `tick(60); return { meshes: meshes().length, drawn: meshes().filter((mesh) => !corners(mesh).array).length };`,
);
check(
  'everything is drawn again after the graphics card went away',
  back.meshes > 100 && back.drawn > 20,
  back,
);
check('nothing went wrong in the page', !game.errors.length, game.errors);

console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
await game.close();
process.exit(results.every(Boolean) ? 0 : 1);
