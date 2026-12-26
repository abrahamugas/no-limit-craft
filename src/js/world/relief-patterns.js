/*
 * Lifelike surface patterns.
 *
 * What: describes surfaces such as brick, bark, wool or riveted metal as small height maps.
 * How: a pattern is a function (u, v, t) called once per pixel. u and v run from 0 to 1 across the tile
 *   (v downwards). It fills in and returns t.out:
 *     h     height, 0 deep to 1 raised. textures.js turns height differences into light and shadow.
 *     tone  brightness change, about -0.5 to 0.5.
 *     hex   optional colour used instead of the block's own colour (moss, rust, mortar, berries).
 *     hole  true for a fully transparent pixel (only for blocks with `cut`).
 *   t also offers noise(u, v, frequency, seed), cells(u, v, count) and the block's face and record.
 *   The same function draws the 16 px pixel tile and the 64 px realistic tile, just sampled more finely.
 * Exports: RELIEF, makeSampler.
 * Careful: everything must repeat at the tile edge, so frequencies have to be whole numbers. All
 *   randomness comes from the seed given to makeSampler, so a block looks the same for everybody.
 */
const MOSS = '#5a7a34';
const RUST = '#8a4523';

function hash(x, y, seed) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed + 11, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const wrap = (value, size) => ((value % size) + size) % size;
const ease = (t) => t * t * (3 - 2 * t);
const step = (edge0, edge1, x) => ease(Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0))));

/** Helpers bound to one tile's seed. */
export function makeSampler(seed, block, face) {
  const cellResult = { edge: 0, id: 0, centre: 0 };
  return {
    block,
    face,
    out: { h: 0.5, tone: 0, hex: null, hole: false },
    /** Smooth tileable noise, 0 to 1. */
    noise(u, v, frequency, salt = 0) {
      const x = u * frequency;
      const y = v * frequency;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = ease(x - x0);
      const fy = ease(y - y0);
      const at = (cx, cy) => hash(wrap(cx, frequency), wrap(cy, frequency), seed * 31 + salt);
      return (
        (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
        (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
      );
    },
    random: (x, y, salt = 0) => hash(x, y, seed * 31 + salt),
    /** Irregular stones: distance to the nearest border and an id per stone. */
    cells(u, v, count, salt = 0) {
      let first = 9;
      let second = 9;
      const cx = Math.floor(u * count);
      const cy = Math.floor(v * count);
      for (let dx = -1; dx < 2; dx++) {
        for (let dy = -1; dy < 2; dy++) {
          const gx = wrap(cx + dx, count);
          const gy = wrap(cy + dy, count);
          const px = cx + dx + 0.15 + 0.7 * hash(gx, gy, seed + salt);
          const py = cy + dy + 0.15 + 0.7 * hash(gx, gy, seed + salt + 77);
          const distance = Math.hypot(u * count - px, v * count - py);
          if (distance < first) {
            second = first;
            first = distance;
            cellResult.id = hash(gx, gy, seed + salt + 5);
          } else if (distance < second) {
            second = distance;
          }
        }
      }
      cellResult.edge = second - first;
      cellResult.centre = first;
      return cellResult;
    },
  };
}

function put(t, h, tone, hex = null) {
  t.out.h = h;
  t.out.tone = tone;
  t.out.hex = hex;
  t.out.hole = false;
  return t.out;
}

const grain = (t, u, v, salt = 0) => t.noise(u, v, 8, salt) * 0.6 + t.noise(u, v, 16, salt + 1) * 0.4 - 0.5;

/** A grid of blocks: returns the distance to the nearest joint and an id for the block. */
function grid(u, v, columns, rows, offset) {
  const row = Math.floor(v * rows);
  const x = u * columns + (row % 2 ? offset : 0);
  const column = wrap(Math.floor(x), columns);
  const fx = x - Math.floor(x);
  const fy = v * rows - row;
  return {
    row,
    column,
    fx,
    fy,
    edge: Math.min(Math.min(fx, 1 - fx) / columns, Math.min(fy, 1 - fy) / rows),
  };
}

function masonry(t, u, v, columns, rows, offset, joint = 0.03, variety = 0.16) {
  const g = grid(u, v, columns, rows, offset);
  const raised = step(joint * 0.4, joint * 1.6, g.edge);
  const tone = (t.random(g.column, g.row, 3) - 0.5) * variety + grain(t, u, v) * 0.22 - (1 - raised) * 0.28;
  return put(t, raised * 0.8 + grain(t, u, v, 5) * 0.15, tone);
}

function boards(t, u, v, count, alongU, options = {}) {
  const across = alongU ? v : u;
  const along = alongU ? u : v;
  const board = Math.floor(across * count);
  const f = across * count - board;
  const gap = step(0.02, 0.12, Math.min(f, 1 - f));
  const shift = t.random(board, 1, 9);
  const end = Math.abs(wrap(along - shift, 1) - 0.5);
  const endGap = options.noEnds ? 1 : step(0.005, 0.03, end);
  const waves = t.noise(along, across, 4, board + 20) * 0.6;
  const fibre = Math.sin((f * 9 + waves * 5 + shift * 7) * Math.PI) * 0.5 + 0.5;
  const fine = t.noise(alongU ? u : u, v, 16, 4) - 0.5;
  const raised = Math.min(gap, endGap);
  return put(
    t,
    raised * 0.7 + fibre * 0.12,
    (shift - 0.5) * 0.2 - (1 - raised) * 0.35 - fibre * 0.1 + fine * 0.1,
  );
}

function rings(t, u, v) {
  const d = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 0.55 + Math.hypot(u - 0.5, v - 0.5) * 0.45;
  const wobble = t.noise(u, v, 4) * 0.05;
  if (d > 0.44) {
    return put(t, 0.3 + grain(t, u, v) * 0.4, -0.35 + grain(t, u, v) * 0.3);
  }
  const ring = Math.sin((d + wobble) * 62) * 0.5 + 0.5;
  return put(t, 0.6 + ring * 0.1, ring * -0.16 + grain(t, u, v) * 0.08);
}

/** Paint patches of moss, frost or rust over a finished pixel. */
function overgrow(t, u, v, hex, amount, salt) {
  const patch = t.noise(u, v, 4, salt) * 0.65 + t.noise(u, v, 16, salt + 1) * 0.35;
  if (patch > 1 - amount) {
    put(t, 0.85 + grain(t, u, v, salt) * 0.3, grain(t, u, v, salt + 3) * 0.6, hex);
  }
  return t.out;
}

function addCracks(t, u, v) {
  const a = Math.abs(t.noise(u, v, 4, 40) - 0.5);
  const b = Math.abs(t.noise(u, v, 8, 41) - 0.5);
  if (a < 0.035 || (b < 0.03 && a < 0.2)) {
    t.out.h -= 0.5;
    t.out.tone -= 0.3;
  }
  return t.out;
}

export const RELIEF = {
  speck: (u, v, t) => put(t, 0.5 + grain(t, u, v) * 0.4, grain(t, u, v, 2) * 0.35),
  soil(u, v, t) {
    const c = t.cells(u, v, 6);
    return put(t, 0.5 + c.edge * 0.4 + grain(t, u, v) * 0.5, grain(t, u, v, 2) * 0.5 + (c.id - 0.5) * 0.16);
  },
  rock(u, v, t) {
    const big = t.noise(u, v, 3, 1);
    put(t, big * 0.8 + grain(t, u, v) * 0.6, (big - 0.5) * 0.22 + grain(t, u, v, 2) * 0.3);
    if (Math.abs(t.noise(u, v, 4, 40) - 0.5) < 0.03) {
      t.out.h -= 0.35;
      t.out.tone -= 0.16;
    }
    return t.out;
  },
  cobble(u, v, t) {
    const c = t.cells(u, v, 4);
    const raised = step(0.04, 0.3, c.edge);
    return put(
      t,
      raised * 0.9 + grain(t, u, v) * 0.15,
      (c.id - 0.5) * 0.3 + grain(t, u, v) * 0.2 - (1 - raised) * 0.4,
    );
  },
  gravel(u, v, t) {
    const c = t.cells(u, v, 7);
    const raised = step(0.03, 0.35, c.edge);
    return put(t, raised * 0.8, (c.id - 0.5) * 0.55 - (1 - raised) * 0.35 + grain(t, u, v) * 0.12);
  },
  smooth: (u, v, t) => put(t, 0.5 + grain(t, u, v) * 0.08, grain(t, u, v) * 0.13),
  plaster: (u, v, t) => put(t, 0.5 + t.noise(u, v, 5) * 0.35, grain(t, u, v) * 0.12),
  terracotta: (u, v, t) =>
    put(t, 0.5 + grain(t, u, v) * 0.15, grain(t, u, v) * 0.16 + (t.noise(0, v, 5) - 0.5) * 0.16),
  polished(u, v, t) {
    const edge = Math.min(u, 1 - u, v, 1 - v);
    const vein = Math.abs(t.noise(u, v, 3, 8) - 0.5) < 0.035 ? 0.1 : 0;
    const sheen = step(0.35, 0, Math.abs(wrap(u + v * 0.7, 1) - 0.45)) * 0.1;
    return put(
      t,
      step(0, 0.07, edge) * 0.4,
      vein + sheen + grain(t, u, v) * 0.08 - (edge < 0.035 ? 0.14 : 0),
    );
  },
  brick: (u, v, t) => masonry(t, u, v, 2, 4, 0.5),
  smallbrick: (u, v, t) => masonry(t, u, v, 4, 8, 0.5, 0.016, 0.26),
  mossbrick(u, v, t) {
    masonry(t, u, v, 2, 4, 0.5);
    return overgrow(t, u, v, MOSS, 0.42, 60);
  },
  crackbrick(u, v, t) {
    masonry(t, u, v, 2, 4, 0.5);
    return addCracks(t, u, v);
  },
  tile: (u, v, t) => masonry(t, u, v, 2, 2, 0, 0.025, 0.1),
  mosaic: (u, v, t) => masonry(t, u, v, 5, 5, 0, 0.016, 0.42),
  paving(u, v, t) {
    const half = v < 0.5;
    return masonry(t, half ? u : wrap(u + 0.25, 1), v, half ? 1 : 2, 2, 0, 0.03, 0.16);
  },
  herring(u, v, t) {
    const n = 4;
    const x = Math.floor(u * n);
    const y = Math.floor(v * n);
    const k = wrap(x + y, 4);
    const horizontal = k < 2;
    const fx = u * n - x;
    const fy = v * n - y;
    const edges = horizontal
      ? [fy, 1 - fy, k === 0 ? fx : 1, k === 1 ? 1 - fx : 1]
      : [fx, 1 - fx, k === 3 ? 1 - fy : 1, k === 2 ? fy : 1];
    const raised = step(0.03, 0.16, Math.min(...edges));
    const id = horizontal ? t.random(x - k, y, 1) : t.random(x, y - (k - 2), 2);
    return put(
      t,
      raised * 0.7,
      (id - 0.5) * 0.22 - (1 - raised) * 0.32 + grain(t, u, v) * 0.15 + (horizontal ? 0.03 : -0.03),
    );
  },
  checks(u, v, t) {
    const dark = (Math.floor(u * 2) + Math.floor(v * 2)) % 2;
    masonry(t, u, v, 2, 2, 0, 0.014, 0.04);
    t.out.tone += dark ? -0.3 : 0.12;
    return t.out;
  },
  pillar(u, v, t) {
    if (t.face) {
      return RELIEF.carved(u, v, t);
    }
    const f = wrap(u * 4, 1);
    return put(t, Math.sin(f * Math.PI) * 0.9, (Math.sin(f * Math.PI) - 0.6) * 0.3 + grain(t, u, v) * 0.14);
  },
  carved(u, v, t) {
    const d = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
    const diamond = Math.abs(u - 0.5) + Math.abs(v - 0.5);
    let h = 0.7;
    if ((d > 0.36 && d < 0.42) || Math.abs(diamond - 0.27) < 0.035) {
      h = 0.15;
    }
    return put(t, h + grain(t, u, v) * 0.1, (h - 0.6) * 0.4 + grain(t, u, v) * 0.15);
  },
  panel(u, v, t) {
    const d = Math.min(u, 1 - u, v, 1 - v);
    const inner = step(0.17, 0.23, d);
    return put(t, 0.8 - inner * 0.5, inner * -0.1 + grain(t, u, v) * 0.16);
  },
  crack(u, v, t) {
    RELIEF.smooth(u, v, t);
    return addCracks(t, u, v);
  },
  mossy(u, v, t) {
    RELIEF.cobble(u, v, t);
    return overgrow(t, u, v, MOSS, 0.5, 61);
  },
  strata(u, v, t) {
    const band = t.noise(u, v + t.noise(u, v, 3) * 0.12, 1, 3) + v * 6;
    const line = wrap(band, 1);
    return put(t, line * 0.6, (t.random(Math.floor(wrap(band, 6)), 2) - 0.5) * 0.4 + grain(t, u, v) * 0.14);
  },
  log: (u, v, t) => (t.face ? rings(t, u, v) : RELIEF.bark(u, v, t)),
  bark(u, v, t) {
    const ridge = Math.abs(t.noise(u, v * 0.999, 6, 2) - 0.5) * 2;
    const long = Math.abs(Math.sin((u * 5 + t.noise(u, v, 3, 7) * 0.9) * Math.PI));
    const h = long * 0.7 + ridge * 0.4;
    return put(t, h, (h - 0.6) * 0.45 + grain(t, u, v) * 0.2);
  },
  plank: (u, v, t) => boards(t, u, v, 4, true),
  wideplank: (u, v, t) => boards(t, u, v, 2, true),
  vplank: (u, v, t) => boards(t, u, v, 4, false, { noEnds: 1 }),
  oldplank(u, v, t) {
    boards(t, u, v, 4, true);
    t.out.tone += (t.noise(u, v, 4, 30) - 0.55) * 0.45;
    return addCracks(t, u, v);
  },
  mossplank(u, v, t) {
    boards(t, u, v, 4, true);
    return overgrow(t, u, v, MOSS, 0.42, 62);
  },
  parquet(u, v, t) {
    const flip = (Math.floor(u * 2) + Math.floor(v * 2)) % 2;
    return boards(t, u, v, 8, !flip, { noEnds: 1 });
  },
  beam(u, v, t) {
    if (t.face) {
      return rings(t, u, v);
    }
    boards(t, u, v, 1, false, { noEnds: 1 });
    t.out.h += step(0, 0.1, Math.min(u, 1 - u)) * 0.5;
    return t.out;
  },
  shingle(u, v, t) {
    const g = grid(u, v, 4, 4, 0.5);
    const bottom = g.fy - 0.12 * Math.sin(g.fx * Math.PI);
    const raised = step(0.05, 0.2, Math.min(g.fx, 1 - g.fx));
    return put(
      t,
      bottom * 0.8 * raised,
      (t.random(g.column, g.row) - 0.5) * 0.28 + (bottom - 0.6) * 0.32 - (1 - raised) * 0.2,
    );
  },
  crate(u, v, t) {
    const d = Math.min(u, 1 - u, v, 1 - v);
    const brace = Math.abs(u - v) < 0.1;
    if (d < 0.13 || brace) {
      return put(t, 0.9 - (d < 0.02 ? 0.4 : 0), 0.08 + grain(t, u, v) * 0.2);
    }
    boards(t, u, v, 4, false, { noEnds: 1 });
    t.out.h *= 0.4;
    t.out.tone -= 0.16;
    return t.out;
  },
  lattice(u, v, t) {
    const a = wrap(u * 4 + 0.15, 1);
    const b = wrap(v * 4 + 0.15, 1);
    put(t, a < 0.3 ? 0.9 : 0.5, (a < 0.3 ? 0.06 : -0.1) + grain(t, u, v) * 0.2);
    t.out.hole = a > 0.3 && b > 0.3;
    return t.out;
  },
  mesh(u, v, t) {
    const a = wrap((u + v) * 5, 1);
    const b = wrap((u - v) * 5, 1);
    put(t, 0.7, grain(t, u, v) * 0.2);
    t.out.hole = a > 0.28 && b > 0.28;
    return t.out;
  },
  rivet(u, v, t) {
    const edge = Math.min(u, 1 - u, v, 1 - v);
    const du = Math.min(Math.abs(u - 0.14), Math.abs(u - 0.86));
    const dv = Math.min(Math.abs(v - 0.14), Math.abs(v - 0.86), Math.abs(v - 0.5));
    const bolt = step(0.07, 0.03, Math.hypot(du, dv));
    return put(t, step(0, 0.05, edge) * 0.4 + bolt * 0.6, bolt * 0.14 + (t.noise(u, v, 16) - 0.5) * 0.1);
  },
  brushed: (u, v, t) =>
    put(t, 0.5, (t.noise(u * 0.001, v, 32) - 0.5) * 0.2 + (t.noise(u, v, 4) - 0.5) * 0.12),
  rust(u, v, t) {
    RELIEF.brushed(u, v, t);
    return overgrow(t, u, v, RUST, 0.55, 63);
  },
  tread(u, v, t) {
    const x = Math.floor(u * 4);
    const y = Math.floor(v * 4);
    const fx = u * 4 - x - 0.5;
    const fy = v * 4 - y - 0.5;
    const slant = (x + y) % 2 ? fx + fy : fx - fy;
    const across = (x + y) % 2 ? fx - fy : fx + fy;
    const bar = Math.abs(slant) < 0.16 && Math.abs(across) < 0.6;
    return put(t, bar ? 0.9 : 0.3, (bar ? 0.12 : -0.05) + grain(t, u, v) * 0.1);
  },
  corrugated: (u, v, t) => {
    const s = Math.sin(u * Math.PI * 8) * 0.5 + 0.5;
    return put(t, s, (s - 0.5) * 0.35 + grain(t, u, v) * 0.1);
  },
  ingots(u, v, t) {
    const g = grid(u, v, 2, 4, 0.5);
    const e = Math.min(Math.min(g.fx, 1 - g.fx) * 2, Math.min(g.fy, 1 - g.fy));
    return put(t, step(0, 0.25, e), step(0, 0.2, e) * 0.35 - 0.3 + (g.fy < 0.4 ? 0.14 : 0));
  },
  hammered(u, v, t) {
    const c = t.cells(u, v, 5);
    return put(t, c.centre * 0.9, (0.45 - c.centre) * -0.25 + grain(t, u, v) * 0.06);
  },
  wool(u, v, t) {
    const x = Math.floor(u * 8);
    const y = Math.floor(v * 8);
    const fx = u * 8 - x - 0.5;
    const fy = v * 8 - y - 0.5;
    const loop = 1 - Math.hypot(fx, fy * 1.2);
    return put(t, loop * 0.7 + grain(t, u, v) * 0.5, (loop - 0.6) * 0.22 + (t.random(x, y) - 0.5) * 0.16);
  },
  canvas(u, v, t) {
    const weave = (Math.floor(u * 16) + Math.floor(v * 16)) % 2;
    const fold = Math.sin((u + t.noise(u, v, 2) * 0.15) * Math.PI * 4) * 0.5;
    return put(t, 0.5 + fold * 0.4, (weave ? 0.045 : -0.045) + fold * 0.1 + grain(t, u, v) * 0.08);
  },
  leather(u, v, t) {
    const c = t.cells(u, v, 9);
    return put(t, step(0, 0.25, c.edge) * 0.35, grain(t, u, v) * 0.2 + (c.edge < 0.08 ? -0.14 : 0));
  },
  quilt(u, v, t) {
    const a = Math.abs(wrap((u + v) * 2, 1) - 0.5);
    const b = Math.abs(wrap((u - v) * 2, 1) - 0.5);
    const puff = step(0, 0.3, Math.min(0.5 - a, 0.5 - b));
    return put(t, puff, (puff - 0.6) * 0.3 + grain(t, u, v) * 0.08);
  },
  glazed(u, v, t) {
    const x = Math.abs(u - 0.5);
    const y = Math.abs(v - 0.5);
    const r = Math.hypot(x, y);
    const petal = Math.abs(Math.sin(Math.atan2(y, x) * 2)) * 0.28 + 0.1;
    masonry(t, u, v, 1, 1, 0, 0.02, 0);
    if (r < petal) {
      t.out.tone += 0.36;
    } else if (Math.hypot(0.5 - x, 0.5 - y) < 0.2) {
      t.out.tone -= 0.26;
    }
    return t.out;
  },
  pane(u, v, t) {
    const d = Math.min(u, 1 - u, v, 1 - v);
    const glint = Math.abs(u + v - 0.75) < 0.05 || Math.abs(u + v - 0.93) < 0.02;
    return put(t, d < 0.06 ? 0.8 : 0.4, d < 0.06 ? 0.2 : glint ? 0.4 : 0);
  },
  lamp(u, v, t) {
    const d = Math.min(u, 1 - u, v, 1 - v);
    if (d < 0.08 || Math.abs(u - 0.5) < 0.035 || Math.abs(v - 0.5) < 0.035) {
      return put(t, 0.9, grain(t, u, v) * 0.2, '#3b342c');
    }
    const glow = 1 - Math.hypot(u - 0.5, v - 0.5);
    return put(t, 0.5, (glow - 0.6) * 0.6);
  },
  ore(u, v, t) {
    const c = t.cells(u, v, 4, 9);
    if (c.id > 0.45 && c.centre < 0.3) {
      return put(t, 0.95 - c.centre, 0.25 - c.centre);
    }
    RELIEF.rock(u, v, t);
    t.out.hex = '#7f8287';
    return t.out;
  },
  facets(u, v, t) {
    const c = t.cells(u, v, 4);
    return put(t, c.centre, (c.id - 0.45) * 0.75 + (c.edge < 0.06 ? 0.25 : 0));
  },
  gem(u, v, t) {
    const x = u - 0.5;
    const y = v - 0.5;
    const d = Math.max(Math.abs(x), Math.abs(y));
    if (d < 0.24) {
      return put(t, 0.8, 0.22 + (x + y) * -0.4);
    }
    const side = Math.abs(x) > Math.abs(y) ? (x < 0 ? 0.1 : -0.18) : y < 0 ? 0.28 : -0.32;
    return put(t, 0.8 - d, side + grain(t, u, v) * 0.05);
  },
  ripple(u, v, t) {
    const s = Math.sin((v * 5 + t.noise(u, v, 3) * 0.9) * Math.PI * 2) * 0.5 + 0.5;
    return put(t, s * 0.35 + grain(t, u, v) * 0.35, (s - 0.5) * 0.1 + grain(t, u, v, 2) * 0.2);
  },
  roots(u, v, t) {
    RELIEF.soil(u, v, t);
    if (Math.abs(t.noise(u, v, 4, 50) - 0.5) < 0.045) {
      return put(t, 1, grain(t, u, v) * 0.3, '#8d7350');
    }
    return t.out;
  },
  frosted(u, v, t) {
    RELIEF.soil(u, v, t);
    return overgrow(t, u, v, '#e4edf2', 0.5, 64);
  },
  leaf(u, v, t) {
    const c = t.cells(u, v, 6);
    const deep = t.noise(u, v, 5, 3);
    return put(
      t,
      (1 - c.centre) * 0.8,
      (c.id - 0.5) * 0.4 + (deep - 0.5) * 0.5 - c.centre * 0.25 + (c.edge < 0.08 ? -0.2 : 0.05),
    );
  },
  denseleaf(u, v, t) {
    const c = t.cells(u, v, 9);
    return put(t, 1 - c.centre, (c.id - 0.5) * 0.4 - c.centre * 0.3);
  },
  berryleaf(u, v, t) {
    const c = t.cells(u, v, 4, 21);
    if (c.id > 0.5 && c.centre < 0.17) {
      return put(t, 1.2 - c.centre * 3, 0.1 - c.centre, '#b5273a');
    }
    return RELIEF.leaf(u, v, t);
  },
  turf(u, v, t) {
    if (t.face) {
      const blade = t.noise(u, v, 16, 1);
      return put(t, blade * 0.7, (blade - 0.5) * 0.3 + (t.noise(u, v, 4, 2) - 0.5) * 0.22);
    }
    const fringe = 0.16 + t.random(Math.floor(u * 16), 3) * 0.2;
    if (v < fringe) {
      return put(t, 0.9, (t.random(Math.floor(u * 16), 8) - 0.5) * 0.3 - v * 0.5, t.block.tint);
    }
    return RELIEF.soil(u, v, t);
  },
  water: (u, v, t) => {
    const s = Math.abs(t.noise(u, v, 4) - 0.5) * 2;
    return put(t, 0.5, s < 0.12 ? 0.22 : (s - 0.5) * 0.1);
  },
  snow: (u, v, t) =>
    put(t, t.noise(u, v, 4) * 0.4, (t.noise(u, v, 16) - 0.6) * 0.07 + (t.noise(u, v, 3) - 0.5) * 0.05),
  ice(u, v, t) {
    const line = Math.abs(t.noise(u, v, 3, 5) - 0.5) < 0.025;
    return put(t, 0.5, (line ? 0.3 : 0) + (t.noise(u, v, 4) - 0.5) * 0.14);
  },
  lava(u, v, t) {
    const n = t.noise(u, v, 4) * 0.7 + t.noise(u, v, 8, 3) * 0.3;
    return n > 0.5 ? put(t, 0.3, (n - 0.5) * 1.3) : put(t, 0.9, (n - 0.5) * 1.7);
  },
  swirlglow(u, v, t) {
    const x = u - 0.5;
    const y = v - 0.5;
    const s = Math.sin(Math.atan2(y, x) * 3 + Math.hypot(x, y) * 22) * 0.5 + 0.5;
    return put(t, 0.5, s * 0.55 - 0.25);
  },
  sparkstone(u, v, t) {
    // Dark glassy rock with lightning caught inside: a white-hot line in a wide pale glow, copper at the rim.
    const fork = Math.min(Math.abs(t.noise(u, v, 3, 3) - 0.5), Math.abs(t.noise(u, v, 4, 9) - 0.46) * 1.3);
    if (fork < 0.035) {
      return put(t, 1, 0.3, '#e9fdff');
    }
    if (fork < 0.085) {
      return put(t, 0.8, 0.12 - fork, '#6fd9ee');
    }
    if (fork < 0.11) {
      return put(t, 0.6, 0, '#b5713c');
    }
    const c = t.cells(u, v, 4);
    return put(t, c.centre * 0.6, (c.id - 0.5) * 0.6);
  },
  sparkore(u, v, t) {
    // Plain grey rock with a few splinters of Sparkstone in it, each in a burnt copper crust.
    const c = t.cells(u, v, 3, 4);
    const splinter = c.centre + (t.noise(u, v, 8, 2) - 0.5) * 0.25;
    if (c.id > 0.3 && splinter < 0.17) {
      return put(t, 1, 0.3, '#e9fdff');
    }
    if (c.id > 0.3 && splinter < 0.31) {
      return put(t, 0.85, 0.1 - splinter * 0.3, '#6fd9ee');
    }
    if (c.id > 0.3 && splinter < 0.38) {
      return put(t, 0.6, -0.1, '#8c5a34');
    }
    const rock = t.cells(u, v, 5, 9);
    return put(t, 0.3 + rock.edge * 0.5, (rock.id - 0.5) * 0.3 + grain(t, u, v) * 0.3);
  },
  gloomroot(u, v, t) {
    // Shaggy moss hanging in tufts, woody root cords pressed into it, and lit seed pods where it glows.
    const c = t.cells(u, v, 4);
    if (t.block.glow && c.centre < 0.3 && c.id > 0.35) {
      return put(t, 1 - c.centre, 0.35 - c.centre * 1.6, '#f5a93a');
    }
    const cord = Math.abs(t.noise(u, v, 3, 3) - 0.5);
    if (cord < 0.045) {
      return put(t, 0.95 - cord * 5, (0.03 - cord) * 5 + grain(t, u, v) * 0.4, '#6b3d29');
    }
    const hair = t.noise(u, (v + t.noise(u, v, 4, 5) * 0.12) % 1, 16, 7) - 0.5;
    return put(
      t,
      0.35 + c.edge * 0.6 + hair * 0.7,
      (c.id - 0.5) * 0.35 + hair * 0.5 - (c.edge < 0.08 ? 0.18 : 0),
    );
  },
  books(u, v, t) {
    if (t.face) {
      return boards(t, u, v, 4, true);
    }
    const shelf = wrap(v * 2, 1);
    if (shelf > 0.84 || u < 0.05 || u > 0.95) {
      return put(t, 0.9, grain(t, u, v) * 0.2);
    }
    const book = Math.floor(u * 9);
    const row = Math.floor(v * 2);
    const top = 0.08 + t.random(book, row, 2) * 0.22;
    if (shelf < top) {
      return put(t, 0, -0.65);
    }
    const colors = ['#8a3a30', '#3d5a7d', '#567542', '#a5803a', '#5c4470', '#7a6552'];
    return put(
      t,
      0.7,
      wrap(u * 9, 1) < 0.15 ? -0.3 : 0,
      colors[Math.floor(t.random(book, row, 5) * colors.length)],
    );
  },
  chalkboard(u, v, t) {
    if (Math.min(v, 1 - v) < 0.08) {
      return put(t, 0.9, grain(t, u, v) * 0.2, '#7a5633');
    }
    const line = Math.floor(v * 7);
    const writing =
      wrap(v * 7, 1) > 0.4 && wrap(v * 7, 1) < 0.6 && u > 0.12 && u < 0.5 + t.random(line, 1) * 0.4;
    return put(t, 0.5, writing && t.noise(u, v, 16, 2) > 0.4 ? 0.65 : grain(t, u, v) * 0.14);
  },
  register(u, v, t) {
    if (t.face) {
      const page = u > 0.14 && u < 0.86 && v > 0.16 && v < 0.84;
      if (page) {
        const text = wrap(v * 9, 1) < 0.3 && Math.abs(u - 0.5) > 0.06 && u > 0.2 && u < 0.8;
        return put(t, Math.abs(u - 0.5) < 0.03 ? 0.4 : 0.9, text ? -0.5 : 0.02, '#e9dfc4');
      }
    }
    return RELIEF.panel(u, v, t);
  },
  bell(u, v, t) {
    const y = v * 1.25 - 0.12;
    const width = 0.14 + 0.24 * step(0.15, 0.85, y);
    if (!t.face && y > 0.05 && y < 0.82 && Math.abs(u - 0.5) < width) {
      return put(t, 1 - Math.abs(u - 0.5), 0.2 - (u - 0.3) * 0.7);
    }
    RELIEF.panel(u, v, t);
    t.out.hex = '#5e432c';
    return t.out;
  },
  campfire(u, v, t) {
    const n = t.noise(u, v, 4) * 0.6 + t.noise(u, v, 8, 2) * 0.4;
    if (n > 0.52) {
      return put(t, 0.4, (n - 0.5) * 1.6, '#f08a24');
    }
    return RELIEF.bark(u, v, t);
  },
  fruit(u, v, t) {
    const shine = Math.hypot(u - 0.32, v - 0.3);
    if (Math.abs(u - 0.5) < 0.08 && v < 0.16) {
      return put(t, 1, 0, '#4c3a24');
    }
    return put(t, 0.5, (shine < 0.12 ? 0.42 : 0.1 - shine * 0.35) + grain(t, u, v) * 0.14);
  },
};
RELIEF.plain = RELIEF.smooth;
