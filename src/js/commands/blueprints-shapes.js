/*
 * Blueprints for landscapes and simple shapes.
 *
 * What: rainbow, pyramid, volcano, mountain, floating island, tree, flower, cake, heart, sphere, and the
 *   plain cube or platform.
 * How: each entry is [matches(text, context), blueprint(context)]. A blueprint places its anchor, calls
 *   context.set / facing / ball for every block and returns the name used in the message. See
 *   builder.js for the context.
 * Exports: SHAPES, a table of name -> [matches, blueprint].
 * Careful: sizes multiply by context.scale, and most shapes use context.block when the player named a
 *   block ("a gold pyramid") and their own default otherwise.
 */
import {
  TURF,
  SOIL,
  STONE,
  SAND,
  SNOW,
  LAVA,
  GOLD,
  LAMP,
  LOG,
  PLANK,
  LEAF,
  CANDY,
  NIGHT,
  WHITE,
  RED,
  ORANGE,
  YELLOW,
  GREEN,
  BLUE,
  PURPLE,
  PINK,
} from '../data/blocks.js';
import { hash2 } from '../world/noise.js';

const word = (pattern) => (text) => pattern.test(text);

function rainbow(c) {
  c.anchorAhead(16);
  const radius = Math.round(13 * c.scale);
  [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE].forEach((block, band) => {
    const bandRadius = radius - band;
    for (let degrees = 0; degrees <= 180; degrees += 1.5) {
      const across = Math.cos((degrees * Math.PI) / 180) * bandRadius;
      const up = Math.sin((degrees * Math.PI) / 180) * bandRadius;
      c.facing(across, up, 0, block);
    }
  });
  return 'A rainbow';
}

function pyramid(c) {
  c.anchorAhead(13 * c.scale);
  const radius = Math.round(8 * c.scale);
  for (let y = 0; y <= radius; y++) {
    for (let x = -radius + y; x <= radius - y; x++) {
      for (let z = -radius + y; z <= radius - y; z++) {
        c.set(x, y, z, c.block || SAND);
      }
    }
  }
  c.set(0, radius, 0, GOLD);
  return 'A pyramid';
}

function volcano(c) {
  c.anchorAhead(17 * c.scale);
  const radius = Math.round(10 * c.scale);
  for (let y = 0; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      for (let z = -radius; z <= radius; z++) {
        const distance = Math.hypot(x, z);
        if (distance < radius - y * 0.75) {
          const inCrater = distance < 2.2 && y > 2;
          c.set(x, y, z, inCrater ? LAVA : c.block || NIGHT);
        }
      }
    }
  }
  return 'A volcano';
}

function mountain(c) {
  c.anchorAhead(17 * c.scale);
  const radius = Math.round(11 * c.scale);
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const height = (1 - Math.hypot(x, z) / radius) * radius * 1.3 + hash2(x + 99, z + 99, 3) * 2;
      for (let y = 0; y < height; y++) {
        const natural = y > radius * 0.85 ? SNOW : y > height - 1.5 ? TURF : STONE;
        c.set(x, y, z, c.block || natural);
      }
    }
  }
  return 'A mountain';
}

function island(c) {
  c.anchorAhead(12);
  c.anchor.y += 8;
  const radius = Math.round(6 * c.scale);
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const distance = Math.hypot(x, z);
      if (distance <= radius) {
        for (let depth = 0; depth < (radius - distance) * 1.2 + 1; depth++) {
          c.set(x, -depth, z, depth ? SOIL : c.block || TURF);
        }
      }
    }
  }
  for (let y = 1; y < 5; y++) {
    c.set(0, y, 0, LOG);
  }
  c.ball(2, 0, 6, 0, LEAF);
  return 'A floating island';
}

function tree(c) {
  c.anchorAhead(7);
  const height = Math.round(6 * c.scale);
  for (let y = 0; y < height; y++) {
    c.set(0, y, 0, LOG);
  }
  c.ball(Math.round(3 * c.scale), 0, height + 1, 0, c.block || LEAF);
  return 'A tree';
}

function flower(c) {
  c.anchorAhead(7);
  const height = Math.round(7 * c.scale);
  for (let y = 0; y < height; y++) {
    c.set(0, y, 0, GREEN);
  }
  for (let petal = 0; petal < 6; petal++) {
    const angle = petal * 1.047;
    c.ball(1, Math.cos(angle) * 3, height + Math.sin(angle) * 3, 0, c.block || PINK);
  }
  c.ball(1, 0, height, 0, YELLOW);
  return 'A flower';
}

function cake(c) {
  c.anchorAhead(9);
  for (let layer = 0; layer < 3; layer++) {
    const radius = Math.round((5 - layer * 1.5) * c.scale);
    for (let x = -radius; x <= radius; x++) {
      for (let z = -radius; z <= radius; z++) {
        if (Math.hypot(x, z) <= radius + 0.3) {
          for (let y = 0; y < 3; y++) {
            c.set(x, layer * 3 + y, z, y === 2 ? c.block || PINK : WHITE);
          }
        }
      }
    }
  }
  for (let y = 9; y < 11; y++) {
    c.set(0, y, 0, CANDY);
  }
  c.set(0, 11, 0, LAMP);
  return 'A cake';
}

function heart(c) {
  c.anchorAhead(12);
  const size = 6 * c.scale;
  for (let across = -size * 1.3; across <= size * 1.3; across++) {
    for (let up = -size * 1.3; up <= size * 1.3; up++) {
      const x = across / size;
      const y = up / size;
      // The classic heart curve: (x^2 + y^2 - 1)^3 - x^2 y^3 <= 0.
      if ((x * x + y * y - 1) ** 3 - x * x * y * y * y <= 0) {
        for (let depth = 0; depth < 2; depth++) {
          c.facing(across, up + size + 1, depth, c.block || RED);
        }
      }
    }
  }
  return 'A heart';
}

function sphere(c) {
  c.anchorAhead(12 * c.scale);
  const radius = Math.round(5 * c.scale);
  c.ball(radius, 0, radius, 0, c.block || SNOW);
  return 'A sphere';
}

function cubeOrPlatform(c) {
  c.anchorAhead(7);
  const radius = Math.round(3 * c.scale);
  const height = c.has(/platform|floor/) ? 1 : radius * 2 + 1;
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      for (let y = 0; y < height; y++) {
        c.set(x, y, z, c.block || STONE);
      }
    }
  }
  return height > 1 ? 'A cube' : 'A platform';
}

/** Hollow and open at the top, so that you see it is a box. */
function box(c) {
  c.anchorAhead(4);
  const radius = Math.max(1, Math.round(3 * c.scale));
  const height = Math.max(2, Math.round(5 * c.scale));
  const away = c.axis[0] || c.axis[1];
  for (let across = -radius; across <= radius; across++) {
    for (let depth = 0; depth <= 2 * radius; depth++) {
      for (let y = 0; y < height; y++) {
        const isSide = Math.abs(across) === radius || depth === 0 || depth === 2 * radius;
        c.facing(across, y, depth * away, isSide || y === 0 ? c.block || PLANK : 0);
      }
    }
  }
  return 'A box';
}

/** "build a big gold box with chests": the thing itself, and not something in, on or called one. */
const itself = (name) =>
  new RegExp(
    `^(?:(?!(?:in|into|on|onto|to|like|from|under|behind|called|named)\\b)[a-z0-9'-]+ ){0,7}(?:${name})(?: (?:here|there|with|that|made|of|for|in|out|please)\\b.*)?$`,
  );
const BOX = itself('box');
const CUBE = itself('cube');

/** [matches(text, context), blueprint]. builder.js decides the order they are tried in. */
export const SHAPES = {
  rainbow: [(text) => /\brainbow\b/.test(text) && !/\bblock|wall|tower\b/.test(text), rainbow],
  pyramid: [word(/\bpyramid\b/), pyramid],
  volcano: [word(/\bvolcano\b/), volcano],
  mountain: [word(/\b(mountain|hill)\b/), mountain],
  island: [word(/\bisland\b/), island],
  tree: [word(/\btree(s|house)?\b/), tree],
  flower: [word(/\bflowers?\b/), flower],
  cake: [word(/\bcake\b/), cake],
  heart: [word(/\bheart\b/), heart],
  sphere: [word(/\b(ball|sphere|moon|planet|globe)\b/), sphere],
  box: [(text) => BOX.test(text), box],
  // A platform or floor is only built when the sentence names a block to make it from.
  cube: [
    (text, context) => CUBE.test(text) || (/\b(cube|box|platform|floor)\b/.test(text) && !!context.block),
    cubeOrPlatform,
  ],
};
