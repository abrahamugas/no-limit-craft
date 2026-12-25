/*
 * Where the landmarks are.
 *
 * What: the fixed places in a big world: the PowerSchool, pink castles, camps and rare islands, plus the
 *   shrine in each dimension.
 * How: a site is { type, n name, x, z centre, r radius, y ground level }. sitesFor() returns the list for a
 *   world; terrain.js asks shapeGround() to flatten the land under each site (or raise an island out of
 *   the sea) before the landmark builders in world/landmarks/ put the blocks down.
 * Exports: sitesFor, shapeGround, siteAt, nearestSite, WORLD_MIDDLE.
 * Careful: positions are part of how a world is generated. Moving a site changes everybody's saved
 *   worlds, so add new sites instead of moving old ones. Small (old) worlds have no sites. Castles stay in
 *   the list when they are switched off, so the land is the same; only their blocks are skipped.
 */
import { BIG_WORLD, SEA_LEVEL } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { W } from '../core/state.js';

const PAD = SEA_LEVEL + 4;
export const WORLD_MIDDLE = BIG_WORLD[0] / 2;

const HOME_SITES = [
  { type: 'spawn', n: 'Spawn', x: 192, z: 192, r: 12, y: PAD },
  { type: 'school', n: 'PowerSchool', x: 192, z: 232, r: 22, y: PAD },
  { type: 'castle', n: 'Pink castle', x: 112, z: 196, r: 38, y: PAD },
  { type: 'camp', n: 'Giant camp', x: 268, z: 196, r: 32, y: PAD },
  { type: 'island', n: 'Prism island', x: 192, z: 78, r: 50, y: PAD + 2, style: 'prism' },
  { type: 'island', n: 'Bloom island', x: 326, z: 70, r: 40, y: PAD + 2, style: 'bloom' },
  { type: 'island', n: 'Hollow island', x: 196, z: 330, r: 40, y: PAD + 2, style: 'hollow' },
  { type: 'castle', n: 'Far pink castle', x: 322, z: 318, r: 38, y: PAD },
  { type: 'camp', n: 'Lakeside camp', x: 74, z: 316, r: 32, y: PAD },
  { type: 'castle', n: 'North pink castle', x: 62, z: 66, r: 38, y: PAD },
  { type: 'camp', n: 'Eastern camp', x: 346, z: 196, r: 32, y: PAD },
];

const DIMENSION_SITES = [{ type: 'shrine', n: 'Power shrine', x: 80, z: 80, r: 14, y: 24 }];

export function sitesFor(isBig, dimension) {
  if (dimension !== 'home') {
    return DIMENSION_SITES;
  }
  return isBig ? HOME_SITES : [];
}

/** Adjust a column's natural height for the sites around it. Also returns the island it belongs to. */
export function shapeGround(x, z, height) {
  for (const site of W.sites) {
    const distance = Math.hypot(x - site.x, z - site.z);
    if (site.type === 'island') {
      if (distance < site.r) {
        // Sloping shore, then hills that rise towards the middle.
        const inland = clamp((site.r - distance) / 12, 0, 1);
        const hills = Math.max(0, height - SEA_LEVEL) * 0.6 * inland;
        return { height: Math.floor(SEA_LEVEL - 3 + inland * 7 + hills), island: site };
      }
      if (distance < site.r + 16) {
        const t = clamp((distance - site.r - 8) / 8, 0, 1);
        return { height: Math.floor((SEA_LEVEL - 5) * (1 - t) + height * t), island: null };
      }
    } else if (distance < site.r + 12) {
      const t = clamp((distance - site.r) / 12, 0, 1);
      const blend = t * t * (3 - 2 * t);
      return { height: Math.round(site.y * (1 - blend) + height * blend), island: null };
    }
  }
  return { height, island: null };
}

/** The site a position is inside, or null. */
export const siteAt = (x, z) =>
  W.sites.find((site) => Math.hypot(x - site.x, z - site.z) < site.r + 2) || null;

/** The closest site of a type. Switched-off castles do not count. */
export function nearestSite(type, x, z) {
  return (
    W.sites
      .filter((site) => site.type === type && (type !== 'castle' || W.castles))
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || null
  );
}
