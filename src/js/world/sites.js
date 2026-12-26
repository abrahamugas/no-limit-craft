/*
 * Where the landmarks are.
 *
 * What: the fixed places in a big world: the PowerSchool, pink castles, camps and rare islands, plus the
 *   shrine in each dimension.
 * How: a site is { type, n name, x, z centre, r radius, y ground level }. The big PowerSchool is not round: it has
 *   `pads`, rectangles of flat ground around (x, z), which is its front door. siteEdge() measures the
 *   distance to either kind. sitesFor() returns the list for a world; terrain.js asks shapeGround() to flatten the land under each site (or raise an island out of
 *   the sea) before the landmark builders in world/landmarks/ put the blocks down.
 *   A world has a school version: 1 is the small school of worlds made before teachers came, 2 the big one, 3 the
 *   big one with a basement, 4 the one with a class more down there, 5 the one with two (world/school-version.js decides which).
 *   The land around the middle has places too: it is divided into squares of FAR_SQUARE columns, and most squares
 *   have a castle, a camp or an island somewhere inside (farSitesFor(), kept in W.farSites). A place never reaches
 *   over the edge of its square, so farSiteNear() has to look at one square only.
 * Exports: SCHOOL_VERSION, sitesFor, farSitesFor, farSiteNear, siteEdge, shapeGround, siteAt, nearestSite,
 *   schoolSite, WORLD_MIDDLE.
 * Careful: positions are part of how a world is generated. Moving a site changes everybody's saved
 *   worlds, so add new sites instead of moving old ones. Small (old) worlds have no sites. Castles stay in
 *   the list when they are switched off, so the land is the same; only their blocks are skipped.
 */
import { BIG_WORLD, SEA_LEVEL, WORLD_X, WORLD_Y, LAND_FROM, LAND_TO } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { W } from '../core/state.js';
import { hash2 } from './noise.js';
import { PADS } from './landmarks/big-school-plan.js';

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

/** The school that new worlds get. */
export const SCHOOL_VERSION = 5;
const BIG_SCHOOL = { type: 'school', n: 'PowerSchool', x: 192, z: 214, r: 22, y: PAD, pads: PADS };
const withSchool = (school) => HOME_SITES.map((site) => (site.type === 'school' ? school : site));
const SITES_BY_SCHOOL = {
  1: HOME_SITES,
  2: withSchool(BIG_SCHOOL),
  3: withSchool({ ...BIG_SCHOOL, cellar: true }),
  4: withSchool({ ...BIG_SCHOOL, cellar: true, vault: true }),
  5: withSchool({ ...BIG_SCHOOL, cellar: true, vault: true, circle: true }),
};

const DIMENSION_SITES = [{ type: 'shrine', n: 'Power shrine', x: 80, z: 80, r: 14, y: 24 }];

export function sitesFor(isBig, dimension, school = 1) {
  if (dimension !== 'home') {
    return DIMENSION_SITES;
  }
  return isBig ? SITES_BY_SCHOOL[school] || HOME_SITES : [];
}

const FAR_SQUARE = 192;
const squareOf = (x, z) => Math.floor(x / FAR_SQUARE) + ',' + Math.floor(z / FAR_SQUARE);
/** One of these stands in a square of far land. The empty ones leave it as wild land. */
const FAR_KINDS = [
  { type: 'castle', n: 'Pink castle', r: 38, y: PAD },
  { type: 'camp', n: 'Giant camp', r: 32, y: PAD },
  { type: 'castle', n: 'Pink castle', r: 38, y: PAD },
  { type: 'camp', n: 'Giant camp', r: 32, y: PAD },
  { type: 'island', n: 'Prism island', r: 46, y: PAD + 2, style: 'prism' },
  { type: 'island', n: 'Bloom island', r: 40, y: PAD + 2, style: 'bloom' },
  { type: 'island', n: 'Hollow island', r: 40, y: PAD + 2, style: 'hollow' },
  null,
];

/** The places outside the middle, by square. Low worlds have none, because a castle doesn't fit in. Uses W.seed. */
export function farSitesFor() {
  const found = new Map();
  if (LAND_FROM === 0 || WORLD_Y < BIG_WORLD[1]) {
    return found;
  }
  const [from, to] = [Math.floor(LAND_FROM / FAR_SQUARE), Math.ceil(LAND_TO / FAR_SQUARE)];
  const middle = WORLD_X / FAR_SQUARE;
  for (let a = from; a < to; a++) {
    for (let b = from; b < to; b++) {
      const kind = FAR_KINDS[Math.floor(hash2(a, b, 901) * FAR_KINDS.length)];
      if (!kind || (a >= 0 && b >= 0 && a < middle && b < middle)) {
        continue;
      }
      // The land changes up to 16 columns around a place.
      const room = FAR_SQUARE / 2 - kind.r - 18;
      const place = (square, salt) =>
        Math.round((square + 0.5) * FAR_SQUARE + (hash2(a, b, salt) * 2 - 1) * room);
      const [x, z] = [place(a, 902), place(b, 903)];
      found.set(squareOf(x, z), { ...kind, x, z });
    }
  }
  return found;
}

/** The only far place that can have to do with this column, or null. */
export const farSiteNear = (x, z) => W.farSites.get(squareOf(x, z)) || null;

/** Blocks from a position to a site's edge. Below 0 inside. */
export function siteEdge(site, x, z) {
  if (!site.pads) {
    return Math.hypot(x - site.x, z - site.z) - site.r;
  }
  let best = Infinity;
  for (const [x0, z0, x1, z1] of site.pads) {
    const dx = Math.max(site.x + x0 - x, x - site.x - x1);
    const dz = Math.max(site.z + z0 - z, z - site.z - z1);
    best = Math.min(best, dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz));
  }
  return best;
}

/** The big school if this world has one, otherwise null. */
export const schoolSite = () => W.sites.find((site) => site.pads) || null;

const SLOPE = 12;
function levelled(site, height, distance) {
  const t = clamp(distance / SLOPE, 0, 1);
  const blend = t * t * (3 - 2 * t);
  return Math.round(site.y * (1 - blend) + height * blend);
}

/** Adjust a column's natural height for the sites around it. Also returns the island it belongs to. */
export function shapeGround(x, z, height, sites = W.sites) {
  const school = sites === W.sites ? schoolSite() : null;
  if (!school) {
    return shapeRound(x, z, height, sites);
  }
  // The big school comes on top of whatever the places around it did to the land.
  const distance = siteEdge(school, x, z);
  if (distance <= 0) {
    return { height: school.y, island: null };
  }
  const land = shapeRound(x, z, height, sites);
  return distance < SLOPE && !land.island
    ? { height: levelled(school, land.height, distance), island: null }
    : land;
}

function shapeRound(x, z, height, sites) {
  for (const site of sites) {
    if (site.pads) {
      continue;
    }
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
    } else if (distance < site.r + SLOPE) {
      return { height: levelled(site, height, distance - site.r), island: null };
    }
  }
  return { height, island: null };
}

/** The site a position is inside, or null. */
export function siteAt(x, z) {
  const far = farSiteNear(x, z);
  return W.sites.find((site) => siteEdge(site, x, z) < 2) || (far && siteEdge(far, x, z) < 2 ? far : null);
}

/** The closest site of a type. Switched-off castles do not count. */
export function nearestSite(type, x, z) {
  return (
    [...W.sites, ...W.farSites.values()]
      .filter((site) => site.type === type && (type !== 'castle' || W.castles))
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || null
  );
}
