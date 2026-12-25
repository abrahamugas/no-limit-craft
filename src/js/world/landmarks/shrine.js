/*
 * The power shrine in each dimension.
 *
 * What: a stone circle at the arrival point with the shrine in the middle and the portal home.
 * How: using the shrine block gives the dimension's power (player/power-sources.js).
 * Exports: buildShrine.
 */
import { SHRINE, PORTAL, LAMP } from '../../data/blocks.js';
import { brush, lib } from './shapes.js';

export function buildShrine(put, site) {
  const b = brush(put, site.x, site.y, site.z);
  for (let y = 1; y < 16; y++) {
    b.disc(0, y, 0, 13, 0);
  }
  b.disc(0, 0, 0, 13, lib('Moonrock paving'));
  b.disc(0, 0, 0, 5, lib('Marble tiles'));
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + 0.39;
    const x = Math.cos(angle) * 10;
    const z = Math.sin(angle) * 10;
    b.box(x, 1, z, x, 6, z, lib('Marble pillar'));
    b.set(x, 7, z, LAMP);
  }
  b.disc(0, 1, 0, 2, lib('Marble tiles'));
  b.set(0, 2, 0, SHRINE);
  b.box(-2, 1, 9, 2, 5, 9, (x, y) => (Math.abs(x) === 2 || y === 5 ? lib('Duskstone pillar') : PORTAL));
}
