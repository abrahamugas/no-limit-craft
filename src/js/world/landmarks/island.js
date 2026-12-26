/*
 * The rare islands.
 *
 * What: three giant islands with terrain found nowhere else.
 *     prism   striped cliffs with tall glowing crystal spires,
 *     bloom   giant flowers and mushrooms over blossom hills,
 *     hollow  black sand, Gloomroot and hanging stone arches.
 * How: islandSurface() tells terrain.js which blocks to use for the ground. buildIsland() adds the big
 *   features, a portal and a ring of power fruit. Positions come from noise.js, so they never change.
 * Exports: islandSurface, buildIsland.
 * Careful: topOf(x, z) must see what was put before, like topOf(), because features stand on top of each other.
 */
import { SEA_LEVEL } from '../../core/constants.js';
import { GLOOMROOT, GLOOMGLOW, PORTAL, CHEST, FRUITS } from '../../data/blocks.js';
import { hash2 } from '../noise.js';
import { brush, lib } from './shapes.js';

const LAYERS = {
  prism: ['Amethyst tiles', 'Rosestone strata', 'Honeystone strata', 'Seastone strata', 'Moonrock strata'],
  bloom: ['Heather', 'Meadow grass', 'Loam', 'Red clay', 'Raw rosestone'],
  hollow: ['Black sand', 'Raw onyx', 'Raw stormstone', 'Raw duskstone', 'Raw onyx'],
};

/** The block at height y in an island column whose top is `height`. */
export function islandSurface(style, y, height) {
  const layers = LAYERS[style];
  if (style === 'bloom') {
    return lib(height - y < 2 ? layers[y % 2] : layers[2 + (y % 3)]);
  }
  if (y === height) {
    return style === 'hollow' && height % 3 === 0 ? GLOOMROOT : lib(layers[0]);
  }
  return lib(layers[1 + (Math.floor(y / 2) % 4)]);
}

const GEM_SPIRES = ['Amethyst cluster', 'Aquamarine cluster', 'Rose quartz cluster', 'Citrine cluster'];

function prismFeature(b, chance) {
  const height = 9 + Math.floor(chance * 16);
  b.cone(0, 0, 0, 1.6 + chance * 1.8, height, lib(GEM_SPIRES[Math.floor(chance * 40) % 4]));
}

function bloomFeature(b, chance) {
  const height = 7 + Math.floor(chance * 9);
  if (chance > 0.5) {
    b.box(0, 1, 0, 0, height, 0, lib('Mushroom stem'));
    b.disc(0, height, 0, 4, lib('Mushroom cap'));
    b.disc(0, height + 1, 0, 3, lib('Mushroom cap'));
    b.disc(0, height - 1, 0, 1, lib('Glowing mushroom stem'));
    return;
  }
  b.box(0, 1, 0, 0, height, 0, lib('Dense ivy'));
  for (let petal = 0; petal < 6; petal++) {
    const angle = (petal / 6) * Math.PI * 2;
    b.ball(Math.cos(angle) * 2.6, height + 1, Math.sin(angle) * 2.6, 1.3, lib('Blossom leaves'));
  }
  b.ball(0, height + 1, 0, 1, lib('Glowing golden leaves'));
}

function hollowFeature(b, chance) {
  const span = 5 + Math.floor(chance * 5);
  const turned = chance > 0.5;
  for (let step = 0; step <= 24; step++) {
    const angle = (step / 24) * Math.PI;
    const along = Math.cos(angle) * span;
    const y = Math.sin(angle) * span * 1.5;
    b.ball(turned ? 0 : along, y, turned ? along : 0, 1, step % 5 === 2 ? GLOOMGLOW : lib('Raw duskstone'));
  }
}

const FEATURES = { prism: prismFeature, bloom: bloomFeature, hollow: hollowFeature };

export function buildIsland(put, site, topOf) {
  const middleY = topOf(site.x, site.z);
  for (let i = 0; i < 34; i++) {
    const angle = hash2(i, site.x, 70) * Math.PI * 2;
    const distance = 9 + hash2(i, site.z, 71) * (site.r - 20);
    const x = Math.round(site.x + Math.cos(angle) * distance);
    const z = Math.round(site.z + Math.sin(angle) * distance);
    const y = topOf(x, z);
    if (y > SEA_LEVEL) {
      FEATURES[site.style](brush(put, x, y, z), hash2(x, z, 72));
    }
  }
  // Clearing with a portal, treasure and one of every power fruit.
  const b = brush(put, site.x, middleY, site.z);
  const stone = lib('Marble paving');
  b.disc(0, 0, 0, 7, stone);
  for (let y = 1; y < 14; y++) {
    b.disc(0, y, 0, 7, 0);
  }
  b.box(-2, 1, 0, 2, 5, 0, (x, y) => (Math.abs(x) === 2 || y === 5 ? lib('Marble pillar') : PORTAL));
  b.set(0, 1, 4, CHEST);
  FRUITS.forEach((fruit, i) => {
    const angle = (i / FRUITS.length) * Math.PI * 2;
    b.set(Math.cos(angle) * 6, 1, Math.sin(angle) * 6, fruit);
  });
}
