import os from 'node:os';
import { openGame } from './harness.mjs';
console.log(os.cpus()[0].model, os.cpus().length, process.env.NLC_PAINT);
for (const n of [1, 3]) {
  const games = await Promise.all(Array.from({ length: n }, () => openGame('src', { realTime: true, width: 320, height: 200 })));
  for (const g of games) {
    await g.page.click('#quick');
    await g.page.waitForFunction('window.__nlc.G.on', null, { timeout: 60000 });
  }
  await games[0].page.waitForTimeout(6000);
  const out = await Promise.all(games.map((g) => g.page.evaluate(async () => {
    const t0 = performance.now(); let s = 0; for (let i = 0; i < 3e7; i++) s += Math.sqrt(i); const js = performance.now() - t0;
    let frames = 0, stepMs = 0; const step = () => { frames++; requestAnimationFrame(step); }; requestAnimationFrame(step);
    await new Promise((r) => setTimeout(r, 5000)); const fps = frames / 5;
    const t1 = performance.now(); for (let i = 0; i < 20; i++) window.__nlc.step(0.05); stepMs = (performance.now() - t1) / 20;
    return { js: Math.round(js), fps, stepMs: +stepMs.toFixed(1) };
  })));
  console.log(n, 'browsers', JSON.stringify(out));
  await Promise.all(games.map((g) => g.close()));
}
