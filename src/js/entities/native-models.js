/*
 * Bodies of the creatures of the private dimensions.
 *
 * What: one builder for each of them (data/natives.js), so that no two have the same shape. The shared builders of
 *   entities/creature-models.js are not used for these.
 * How: BODIES[key] puts boxes into the model with the tools of makeKit(). The `look` in data/creatures.js still says how
 *   the creature is drawn far away, how big it is, and how it walks, so it should fit the body. A limb is a pivot group that
 *   entities/creature-draw.js moves by its userData:
 *     nothing     swings like a leg. The order counts: two legs, then two arms, or four legs
 *     arm (up)    `raise`: swings while walking, and goes up over the head before a boss strikes
 *     sway        waves by itself: tails, feelers, hair. The number is where in the wave it is
 *     slither     a piece of a long body that winds along. The number is which piece
 *     w           a wing
 *     jaw, gape   half of a mouth. `gape` opens it wide before a strike instead of closing it
 *     guard       the shield of a knight, which is lowered after a strike and gone when it is half beaten
 * Exports: BODIES.
 * Careful: sizes are in blocks before the size of the creature (s). Front is +z. A body should be about 1.5 tall, or the
 *   crosshair misses it (aimCreature in player/tools.js).
 */
import { addPart } from './models.js';

const WHITE = '#ffffff';
const DARK = '#1c102a';
const IVORY = '#efe9d2';
const TURN = Math.PI * 2;

const lights = {};
/** A colour that shines in the dark. */
function light(color) {
  lights[color] ??= new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).convertSRGBToLinear(),
    toneMapped: false,
  });
  return lights[color];
}

function makeKit(group, limbs) {
  const part = (color, width, height, depth, x, y, z) => addPart(group, color, width, height, depth, x, y, z);
  /** A pivot that moves. `parent` is another pivot, or the model itself. */
  const limb = (x, y, z, data = {}, parent = group) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    Object.assign(pivot.userData, data);
    parent.add(pivot);
    limbs.push(pivot);
    return pivot;
  };
  /** A pivot that stays as it is turned here. */
  const still = (x, y, z, turnX = 0, turnY = 0, turnZ = 0, parent = group) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.set(turnX, turnY, turnZ);
    parent.add(pivot);
    return pivot;
  };
  const glow = (color, width, height, depth, x, y, z, parent = group) => {
    const mesh = addPart(parent, color, width, height, depth, x, y, z);
    mesh.material = light(color);
    return mesh;
  };
  const eyes = (y, z, size = 0.1, apart = 0.13, parent = group) => {
    for (const x of [-apart, apart]) {
      addPart(parent, WHITE, size * 1.3, size * 1.5, 0.05, x, y, z);
      addPart(parent, DARK, size * 0.7, size * 0.9, 0.05, x, y - 0.01, z + 0.03);
    }
  };
  const lamps = (color, y, z, size = 0.09, apart = 0.13, parent = group) => {
    for (const x of [-apart, apart]) {
      glow(color, size, size, 0.05, x, y, z, parent);
    }
  };
  const leg = (color, x, z, long, wide, foot = '') => {
    const pivot = limb(x, long, z);
    addPart(pivot, color, wide, long, wide, 0, -long / 2, 0);
    if (foot) {
      addPart(pivot, foot, wide * 1.25, 0.09, wide * 1.6, 0, -long + 0.045, wide * 0.25);
    }
    return pivot;
  };
  const four = (color, wide, deep, long, thick, foot) => {
    for (const x of [-wide, wide]) {
      for (const z of [-deep, deep]) {
        leg(color, x, z, long, thick, foot);
      }
    }
  };
  /** A pointed thing: three boxes, each smaller than the one below, leaning as told. */
  const spike = (color, x, y, z, long, wide, turnX = 0, turnZ = 0, parent = group) => {
    const pivot = still(x, y, z, turnX, 0, turnZ, parent);
    addPart(pivot, color, wide, long * 0.45, wide, 0, long * 0.2, 0);
    addPart(pivot, color, wide * 0.66, long * 0.4, wide * 0.66, 0, long * 0.55, 0);
    addPart(pivot, color, wide * 0.34, long * 0.34, wide * 0.34, 0, long * 0.84, 0);
    return pivot;
  };
  return { group, part, limb, still, glow, eyes, lamps, leg, four, spike };
}

// ---- ice: friendly ----

/** Two snowballs, a scarf and a carrot. */
function rimeling(k, snow, blue) {
  k.leg(blue, -0.16, 0, 0.18, 0.2);
  k.leg(blue, 0.16, 0, 0.18, 0.2);
  k.part(snow, 0.84, 0.66, 0.8, 0, 0.5, 0);
  k.part(snow, 0.58, 0.52, 0.56, 0, 1.06, 0);
  k.part(blue, 0.62, 0.13, 0.62, 0, 0.83, 0);
  k.part(blue, 0.14, 0.36, 0.08, 0.2, 0.66, 0.4);
  k.eyes(1.12, 0.28, 0.08, 0.13);
  k.part('#ff9436', 0.09, 0.09, 0.26, 0, 1.0, 0.38);
  for (const y of [0.62, 0.42]) {
    k.part(DARK, 0.07, 0.07, 0.05, 0, y, 0.41);
  }
  for (const side of [-1, 1]) {
    const arm = k.limb(side * 0.4, 0.68, 0, { sway: side });
    addPart(arm, '#7b5534', 0.36, 0.06, 0.06, side * 0.2, 0.06, 0).rotation.z = side * 0.4;
    addPart(arm, '#7b5534', 0.06, 0.16, 0.06, side * 0.36, 0.2, 0);
  }
  // Earmuffs.
  k.part(blue, 0.1, 0.22, 0.22, -0.31, 1.1, 0);
  k.part(blue, 0.1, 0.22, 0.22, 0.31, 1.1, 0);
  k.part(blue, 0.6, 0.07, 0.1, 0, 1.35, 0);
}

/** A tall deer with antlers of ice. */
function frosthorn(k, fur, ice) {
  k.four('#b9cdd8', 0.18, 0.32, 0.66, 0.12, '#5b7486');
  k.part(fur, 0.48, 0.46, 0.96, 0, 0.86, 0);
  k.part(WHITE, 0.52, 0.3, 0.3, 0, 0.98, 0.36);
  k.still(0, 1, 0.46, 0.5).add(k.part(fur, 0.24, 0.6, 0.26, 0, 0.22, 0));
  k.part(fur, 0.28, 0.28, 0.44, 0, 1.44, 0.78);
  k.part('#5b7486', 0.16, 0.12, 0.1, 0, 1.38, 1.02);
  k.eyes(1.5, 0.98, 0.06, 0.11);
  for (const side of [-1, 1]) {
    k.spike(ice, side * 0.1, 1.56, 0.7, 0.66, 0.08, -0.25, -side * 0.5);
    k.spike(ice, side * 0.28, 1.8, 0.66, 0.34, 0.06, 0.5, side * 0.2);
    k.spike(ice, side * 0.32, 1.86, 0.6, 0.36, 0.06, -0.4, -side * 1.1);
    k.part(fur, 0.18, 0.09, 0.08, side * 0.22, 1.5, 0.64);
  }
  k.part(WHITE, 0.16, 0.24, 0.12, 0, 0.98, -0.52);
}

/** A round bird in a tail coat. */
function waddlefrost(k, coat, beak) {
  k.leg(beak, -0.16, 0.04, 0.12, 0.2);
  k.leg(beak, 0.16, 0.04, 0.12, 0.2);
  k.part(coat, 0.7, 0.92, 0.6, 0, 0.58, 0);
  k.part(WHITE, 0.54, 0.74, 0.12, 0, 0.52, 0.27);
  k.part(coat, 0.56, 0.42, 0.52, 0, 1.2, 0);
  k.part(WHITE, 0.42, 0.2, 0.08, 0, 1.16, 0.25);
  k.eyes(1.24, 0.28, 0.07, 0.13);
  k.part(beak, 0.2, 0.1, 0.24, 0, 1.08, 0.36);
  k.part('#ffd83d', 0.4, 0.09, 0.1, 0, 0.94, 0.27);
  for (const side of [-1, 1]) {
    const flipper = k.limb(side * 0.36, 0.94, 0, { sway: side });
    addPart(flipper, coat, 0.1, 0.62, 0.3, side * 0.06, -0.28, 0).rotation.z = side * 0.24;
  }
  k.part(coat, 0.3, 0.1, 0.26, 0, 0.16, -0.36);
  // A tuft of ice.
  k.spike('#9fe3ff', 0, 1.38, -0.04, 0.3, 0.12, -0.5);
}

/** A seal that slides on its belly. */
function floekin(k, skin, spots) {
  for (const [x, z] of [
    [-0.42, 0.3],
    [0.42, 0.3],
  ]) {
    const flipper = k.limb(x, 0.2, z);
    addPart(flipper, spots, 0.44, 0.08, 0.26, Math.sign(x) * 0.18, -0.12, 0.06);
  }
  k.part(skin, 0.74, 0.5, 0.7, 0, 0.32, 0.2);
  k.part(skin, 0.6, 0.42, 0.6, 0, 0.27, -0.3);
  k.part(WHITE, 0.6, 0.2, 0.9, 0, 0.14, 0.14);
  const tail = k.limb(0, 0.2, -0.56, { sway: 2 });
  addPart(tail, skin, 0.34, 0.24, 0.42, 0, 0, -0.16);
  for (const side of [-1, 1]) {
    addPart(tail, spots, 0.32, 0.07, 0.3, side * 0.17, 0, -0.46).rotation.y = -side * 0.4;
  }
  k.part(skin, 0.52, 0.5, 0.48, 0, 0.72, 0.46);
  k.part(WHITE, 0.32, 0.18, 0.14, 0, 0.62, 0.72);
  k.part(DARK, 0.12, 0.08, 0.06, 0, 0.7, 0.8);
  for (const x of [-0.14, 0.14]) {
    k.part(DARK, 0.11, 0.13, 0.05, x, 0.82, 0.7);
    k.part(WHITE, 0.04, 0.04, 0.05, x + 0.02, 0.86, 0.72);
    k.part(WHITE, 0.26, 0.02, 0.02, x * 2, 0.62, 0.72);
  }
  for (const [x, y, z] of [
    [-0.2, 0.56, -0.1],
    [0.16, 0.57, 0.02],
    [0.05, 0.49, -0.4],
  ]) {
    k.part(spots, 0.16, 0.05, 0.16, x, y, z);
  }
}

/** A woolly giant with a trunk and two long tusks. */
function snowback(k, wool, tusk) {
  k.four(wool, 0.28, 0.36, 0.5, 0.28, '#6d8494');
  k.part(wool, 0.92, 0.78, 1.2, 0, 0.86, -0.04);
  k.part(WHITE, 0.98, 0.18, 1.1, 0, 1.26, -0.06);
  k.part(WHITE, 0.6, 0.2, 0.6, 0, 1.4, 0);
  for (const side of [-1, 1]) {
    // Long hair down the sides.
    for (let i = 0; i < 4; i++) {
      k.part(i % 2 ? wool : '#a9c2d2', 0.08, 0.36, 0.22, side * 0.48, 0.5, 0.36 - i * 0.26);
    }
  }
  k.part(wool, 0.66, 0.66, 0.5, 0, 1.16, 0.7);
  k.part(WHITE, 0.5, 0.18, 0.4, 0, 1.52, 0.68);
  k.eyes(1.24, 0.96, 0.08, 0.2);
  for (const side of [-1, 1]) {
    k.part(wool, 0.12, 0.42, 0.34, side * 0.4, 1.16, 0.6);
    const point = k.still(side * 0.22, 0.92, 0.92, 1.2, 0, 0);
    addPart(point, tusk, 0.1, 0.36, 0.1, 0, 0.14, 0);
    k.spike(tusk, 0, 0.3, 0, 0.4, 0.09, -0.9, 0, point);
  }
  const trunk = k.limb(0, 1.06, 0.96, { sway: 1 });
  addPart(trunk, wool, 0.22, 0.3, 0.2, 0, -0.1, 0.02);
  addPart(trunk, wool, 0.18, 0.32, 0.17, 0, -0.36, 0.05);
  addPart(trunk, wool, 0.15, 0.16, 0.26, 0, -0.56, 0.12);
}

// ---- ice: hostile ----

/** A lean wolf with sabre teeth and a mane of icicles. It jumps at you. */
function icefang(k, fur, ice) {
  k.four('#54789a', 0.2, 0.42, 0.44, 0.14, ice);
  k.part(fur, 0.42, 0.44, 0.6, 0, 0.72, 0.24);
  k.part(fur, 0.34, 0.34, 0.6, 0, 0.7, -0.3);
  k.part(fur, 0.4, 0.36, 0.4, 0, 0.98, 0.68);
  k.part('#54789a', 0.24, 0.16, 0.34, 0, 0.94, 0.98);
  k.part('#54789a', 0.22, 0.07, 0.28, 0, 0.8, 0.94);
  k.lamps('#7df3ff', 1.08, 0.88, 0.08, 0.12);
  for (const side of [-1, 1]) {
    k.spike(IVORY, side * 0.08, 0.9, 1.1, 0.34, 0.07, Math.PI);
    k.spike(fur, side * 0.14, 1.12, 0.6, 0.28, 0.12, -0.2, -side * 0.2);
    for (let i = 0; i < 3; i++) {
      k.spike(ice, side * 0.13, 0.94, 0.42 - i * 0.24, 0.42 - i * 0.06, 0.1, -0.9, -side * 0.5);
    }
  }
  const tail = k.limb(0, 0.8, -0.58, { sway: 0 });
  k.spike(ice, 0, 0, 0, 0.62, 0.15, -1.9, 0, tail);
}

/** Splinters of ice that hang together around a cold light. */
function shardling(k, ice, light2) {
  k.spike(ice, -0.16, 0.5, 0, 0.52, 0.2, Math.PI);
  k.spike(ice, 0.16, 0.5, 0, 0.52, 0.2, Math.PI);
  k.glow('#dffbff', 0.26, 0.3, 0.26, 0, 0.92, 0);
  for (let i = 0; i < 6; i++) {
    const around = (i / 6) * TURN;
    const ring = k.limb(0, 0.9, 0, { sway: i });
    const shard = k.still(Math.sin(around) * 0.3, 0, Math.cos(around) * 0.3, 0, around, 0, ring);
    k.spike(i % 2 ? ice : light2, 0, -0.1, 0, 0.6, 0.16, 0.35, 0, shard);
    k.spike(i % 2 ? ice : light2, 0, -0.06, 0, 0.36, 0.15, Math.PI - 0.35, 0, shard);
  }
  k.part(ice, 0.36, 0.34, 0.32, 0, 1.44, 0);
  k.spike(light2, 0, 1.56, 0, 0.46, 0.2);
  k.spike(ice, -0.16, 1.5, 0, 0.32, 0.12, 0, 0.6);
  k.spike(ice, 0.16, 1.5, 0, 0.32, 0.12, 0, -0.6);
  k.glow('#dffbff', 0.24, 0.07, 0.05, 0, 1.44, 0.17);
}

/** A crawler as long as three wolves, each piece with its own legs. */
function frostcoil(k, shell, ice) {
  for (let i = 0; i < 7; i++) {
    const wide = 0.5 - i * 0.04;
    const piece = k.limb(0, 0.3, 0.55 - i * 0.32, { slither: i });
    addPart(piece, i % 2 ? shell : '#3f6f96', wide, 0.32 - i * 0.02, 0.3, 0, 0, 0);
    k.spike(ice, 0, 0.12, -0.02, 0.32 - i * 0.02, 0.12, -0.5, 0, piece);
    for (const side of [-1, 1]) {
      addPart(piece, ice, 0.24, 0.05, 0.05, side * (wide / 2 + 0.08), -0.06, 0).rotation.z = -side * 0.5;
      addPart(piece, ice, 0.05, 0.2, 0.05, side * (wide / 2 + 0.19), -0.2, 0);
    }
    if (!i) {
      k.lamps('#7df3ff', 0.08, 0.17, 0.09, 0.14, piece);
      for (const side of [-1, 1]) {
        k.spike(IVORY, side * 0.17, -0.06, 0.14, 0.34, 0.09, 1.4, side * 0.5, piece);
        addPart(piece, ice, 0.04, 0.4, 0.04, side * 0.14, 0.34, 0.1).rotation.set(0.6, 0, -side * 0.4);
      }
    }
    if (i === 6) {
      k.spike(ice, 0, 0, -0.1, 0.5, 0.12, -1.7, 0, piece);
    }
  }
}

/** A ball of icicles on four short feet. It throws three at once. */
function hailback(k, skin, ice) {
  k.part(skin, 0.8, 0.62, 0.86, 0, 0.44, 0);
  k.part(skin, 0.36, 0.3, 0.3, 0, 0.32, 0.5);
  k.part(DARK, 0.12, 0.1, 0.08, 0, 0.36, 0.68);
  k.lamps('#7df3ff', 0.46, 0.62, 0.07, 0.12);
  for (const x of [-0.26, 0.26]) {
    for (const z of [-0.26, 0.26]) {
      k.part('#54789a', 0.18, 0.16, 0.22, x, 0.08, z);
    }
  }
  for (let row = 0; row < 4; row++) {
    for (let i = -2; i <= 2; i++) {
      const lean = -0.25 - row * 0.42;
      k.spike((row + i) % 2 ? ice : '#8fd0ee', i * 0.16, 0.66, 0.26 - row * 0.2, 0.58, 0.12, lean, -i * 0.42);
    }
  }
}

/** A small body high up on four stilts. */
function rimewalker(k, body, ice) {
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ]) {
    const hip = k.limb(x * 0.16, 1.14, z * 0.16);
    const thigh = k.still(0, 0, 0, z * 0.5, 0, -x * 0.9, hip);
    addPart(thigh, body, 0.09, 0.5, 0.09, 0, 0.24, 0);
    const shin = k.still(x * 0.36, 0.28, z * 0.2, -z * 0.12, 0, x * 0.12, hip);
    k.spike(ice, 0, 0.04, 0, 1.46, 0.1, Math.PI, 0, shin);
  }
  k.part(body, 0.5, 0.32, 0.56, 0, 1.18, 0);
  k.part(ice, 0.34, 0.16, 0.4, 0, 1.38, -0.04);
  k.glow('#7df3ff', 0.26, 0.2, 0.06, 0, 1.2, 0.28);
  k.part(DARK, 0.08, 0.16, 0.04, 0, 1.2, 0.33);
  for (const side of [-1, 1]) {
    k.spike(ice, side * 0.14, 1.06, 0.3, 0.42, 0.08, 2.5, side * 0.2);
  }
}

// ---- Gloomroot: friendly ----

/** A heap of moss with long arms. You only see its eyes. */
function mosskin(k, moss, root) {
  k.leg(root, -0.2, 0, 0.24, 0.24);
  k.leg(root, 0.2, 0, 0.24, 0.24);
  k.part(moss, 0.78, 0.9, 0.62, 0, 0.72, 0);
  k.part('#93a344', 0.9, 0.3, 0.72, 0, 0.42, 0);
  k.part('#93a344', 0.64, 0.4, 0.6, 0, 1.24, 0);
  k.part('#66752a', 0.72, 0.2, 0.66, 0, 1.0, 0);
  k.part(DARK, 0.4, 0.2, 0.06, 0, 1.2, 0.29);
  k.lamps('#ffe28a', 1.2, 0.33, 0.1, 0.11);
  for (const side of [-1, 1]) {
    const arm = k.limb(side * 0.46, 1.04, 0);
    addPart(arm, moss, 0.2, 0.72, 0.22, side * 0.03, -0.34, 0);
    addPart(arm, root, 0.24, 0.14, 0.26, side * 0.03, -0.74, 0.02);
  }
  k.part(root, 0.05, 0.26, 0.05, 0.12, 1.54, 0);
  k.part('#b9c95a', 0.24, 0.05, 0.16, 0.22, 1.66, 0);
  k.part('#b9c95a', 0.18, 0.05, 0.14, 0.02, 1.6, 0.02);
}

/** A knot of roots that walks on eight of them. */
function rootling(k, root, lime) {
  for (let i = 0; i < 8; i++) {
    const around = (i / 8) * TURN + 0.2;
    const toe = k.limb(Math.sin(around) * 0.18, 0.34, Math.cos(around) * 0.18);
    const bent = k.still(0, 0, 0, 0, around, 0, toe);
    addPart(bent, root, 0.1, 0.1, 0.34, 0, 0, 0.14);
    addPart(bent, '#543524', 0.08, 0.34, 0.09, 0, -0.16, 0.32);
  }
  k.part(root, 0.42, 0.36, 0.42, 0, 0.5, 0);
  k.part('#80553c', 0.46, 0.1, 0.46, 0, 0.44, 0);
  k.eyes(0.56, 0.22, 0.09, 0.1);
  for (let i = 0; i < 3; i++) {
    const leaf = k.limb(0, 0.68, 0, { sway: i });
    const stem = k.still(0, 0, 0, 0.35, (i / 3) * TURN, 0, leaf);
    addPart(stem, '#6f7f2c', 0.05, 0.36, 0.05, 0, 0.18, 0);
    addPart(stem, lime, 0.22, 0.05, 0.32, 0, 0.38, 0.12);
  }
}

/** Two feet under a hat that is far too big. */
function capling(k, stem, cap) {
  k.leg(stem, -0.13, 0, 0.2, 0.17, '#8a765a');
  k.leg(stem, 0.13, 0, 0.2, 0.17, '#8a765a');
  k.part(stem, 0.44, 0.52, 0.42, 0, 0.46, 0);
  k.eyes(0.56, 0.21, 0.09, 0.1);
  k.part('#e8a0a0', 0.09, 0.05, 0.04, 0.17, 0.44, 0.21);
  k.part('#e8a0a0', 0.09, 0.05, 0.04, -0.17, 0.44, 0.21);
  k.part('#d9c49a', 0.96, 0.08, 0.96, 0, 0.76, 0);
  k.part(cap, 1.24, 0.24, 1.24, 0, 0.9, 0);
  k.part(cap, 0.98, 0.22, 0.98, 0, 1.1, 0);
  k.part(cap, 0.6, 0.18, 0.6, 0, 1.28, 0);
  for (const [x, y, z, size] of [
    [0.3, 1.2, 0.3, 0.2],
    [-0.34, 1.19, 0.12, 0.24],
    [0.06, 1.36, -0.1, 0.22],
    [-0.5, 0.96, 0.52, 0.18],
    [0.52, 0.98, -0.2, 0.2],
  ]) {
    k.glow('#ffe7a0', size, 0.07, size, x, y, z);
  }
}

/** A snail with a lantern hanging from its house. */
function lanternsnail(k, skin, shell) {
  for (let i = 0; i < 4; i++) {
    const foot = k.limb(0, 0.12, 0.48 - i * 0.34, { slither: i * 0.5 });
    addPart(foot, skin, 0.42 - i * 0.05, 0.22, 0.38, 0, 0, 0);
  }
  k.part(skin, 0.32, 0.42, 0.26, 0, 0.4, 0.6);
  k.part(skin, 0.34, 0.24, 0.3, 0, 0.62, 0.64);
  for (const side of [-1, 1]) {
    const stalk = k.limb(side * 0.1, 0.7, 0.66, { sway: side });
    addPart(stalk, skin, 0.06, 0.32, 0.06, 0, 0.16, 0);
    addPart(stalk, WHITE, 0.14, 0.14, 0.12, 0, 0.36, 0.01);
    addPart(stalk, DARK, 0.07, 0.08, 0.05, 0, 0.36, 0.07);
  }
  // The house winds inwards: smaller, lighter and wider in every turn.
  k.part(shell, 0.46, 0.86, 0.86, 0, 0.72, -0.12);
  k.part('#c98d4a', 0.54, 0.62, 0.62, 0, 0.74, -0.14);
  k.part(shell, 0.62, 0.4, 0.4, 0, 0.76, -0.16);
  k.glow('#ffb84a', 0.68, 0.18, 0.18, 0, 0.77, -0.17);
  k.part('#4a3021', 0.05, 0.26, 0.05, 0, 1.24, -0.3);
  k.part('#4a3021', 0.05, 0.05, 0.36, 0, 1.36, -0.44);
  const lantern = k.limb(0, 1.34, -0.6, { sway: 3 });
  addPart(lantern, '#4a3021', 0.03, 0.16, 0.03, 0, -0.07, 0);
  k.glow('#ffd36a', 0.18, 0.2, 0.18, 0, -0.24, 0, lantern);
  addPart(lantern, '#4a3021', 0.22, 0.05, 0.22, 0, -0.13, 0);
  addPart(lantern, '#4a3021', 0.22, 0.05, 0.22, 0, -0.36, 0);
}

/** A tortoise with a tree stump instead of a shell, and a small wood growing on it. */
function stumpback(k, skin, bark) {
  k.four(skin, 0.36, 0.34, 0.26, 0.24, '#4d5a24');
  k.part(bark, 1.04, 0.5, 1.12, 0, 0.5, -0.04);
  k.part('#4a3021', 1.12, 0.14, 1.2, 0, 0.3, -0.04);
  k.part('#c79a63', 0.86, 0.07, 0.94, 0, 0.77, -0.04);
  k.part('#a97c48', 0.56, 0.05, 0.62, 0, 0.81, -0.04);
  k.part('#c79a63', 0.28, 0.05, 0.32, 0, 0.84, -0.04);
  k.part(skin, 0.24, 0.24, 0.4, 0, 0.5, 0.66);
  k.part(skin, 0.36, 0.34, 0.34, 0, 0.68, 0.88);
  k.eyes(0.75, 1.05, 0.08, 0.12);
  k.part('#4d5a24', 0.2, 0.05, 0.04, 0, 0.58, 1.06);
  k.part(skin, 0.12, 0.1, 0.24, 0, 0.3, -0.7);
  const tree = k.limb(-0.2, 0.84, -0.24, { sway: 1 });
  addPart(tree, '#4a3021', 0.09, 0.36, 0.09, 0, 0.18, 0);
  addPart(tree, '#8a9a35', 0.42, 0.22, 0.42, 0, 0.44, 0);
  addPart(tree, '#a9b53c', 0.26, 0.18, 0.26, 0, 0.62, 0);
  k.part('#c9622e', 0.2, 0.08, 0.2, 0.26, 0.98, 0.14);
  k.part(IVORY, 0.08, 0.16, 0.08, 0.26, 0.88, 0.14);
}

// ---- Gloomroot: hostile ----

/** A beetle with a cracked shell that shines from inside, and two pincers. */
function gloomcrawler(k, shell, light2) {
  for (const x of [-0.34, 0.34]) {
    for (const z of [-0.36, -0.04, 0.26]) {
      const hip = k.limb(x, 0.34, z);
      const side = Math.sign(x);
      addPart(hip, shell, 0.36, 0.07, 0.08, side * 0.16, 0.08, 0).rotation.z = side * 0.4;
      addPart(hip, '#4d443c', 0.07, 0.46, 0.07, side * 0.34, -0.1, 0);
    }
  }
  k.glow(light2, 0.58, 0.32, 0.78, 0, 0.46, -0.14);
  for (const side of [-1, 1]) {
    k.still(side * 0.18, 0.56, -0.14, 0, 0, -side * 0.2).add(k.part(shell, 0.34, 0.3, 0.92, 0, 0, 0));
    k.spike('#4d443c', side * 0.22, 0.66, -0.34, 0.3, 0.12, -0.5, -side * 0.4);
  }
  k.part(shell, 0.44, 0.3, 0.32, 0, 0.42, 0.42);
  k.lamps(light2, 0.5, 0.59, 0.08, 0.08);
  k.lamps(light2, 0.42, 0.59, 0.06, 0.17);
  for (const side of [-1, 1]) {
    const pincer = k.limb(side * 0.16, 0.32, 0.56, { sway: side * 2 });
    addPart(pincer, '#4d443c', 0.1, 0.1, 0.3, side * 0.08, 0, 0.12);
    k.spike(IVORY, side * 0.1, 0, 0.24, 0.3, 0.08, 1.57, side * 0.5, pincer);
  }
}

/** A hooded figure without a face, with a censer full of spores. */
function sporecaster(k, robe, spores) {
  k.part(robe, 0.84, 0.3, 0.76, 0, 0.17, 0);
  k.part(robe, 0.66, 0.44, 0.58, 0, 0.5, 0);
  k.part('#5d4a3c', 0.52, 0.46, 0.44, 0, 0.9, 0);
  k.part(spores, 0.56, 0.07, 0.48, 0, 0.7, 0);
  k.part(robe, 0.54, 0.5, 0.5, 0, 1.36, -0.02);
  k.spike(robe, 0, 1.54, -0.1, 0.44, 0.34, -0.7);
  k.part('#120c10', 0.36, 0.34, 0.06, 0, 1.32, 0.23);
  k.lamps(spores, 1.36, 0.27, 0.07, 0.08);
  k.glow(spores, 0.06, 0.06, 0.05, 0, 1.24, 0.27);
  const left = k.limb(-0.34, 1.06, 0.04, { sway: 2 });
  addPart(left, robe, 0.2, 0.46, 0.26, -0.04, -0.2, 0.06);
  const right = k.limb(0.34, 1.06, 0.04, { sway: 0 });
  addPart(right, robe, 0.2, 0.24, 0.5, 0.04, -0.06, 0.2);
  addPart(right, '#4a3021', 0.03, 0.34, 0.03, 0.04, -0.26, 0.42);
  addPart(right, '#7a5a34', 0.24, 0.2, 0.24, 0.04, -0.5, 0.42);
  k.glow(spores, 0.16, 0.12, 0.16, 0.04, -0.38, 0.42, right);
  for (const [x, y, tall] of [
    [-0.2, 1.14, 0.22],
    [0.18, 1.12, 0.16],
    [-0.05, 1.18, 0.12],
  ]) {
    k.part(IVORY, 0.07, tall, 0.07, x, y + tall / 2, -0.24);
    k.part(spores, 0.22, 0.08, 0.22, x, y + tall, -0.24);
  }
}

/** Nearly all mouth. It jumps at you. */
function mudmaw(k, skin, belly) {
  for (const side of [-1, 1]) {
    k.leg('#3a2c20', side * 0.42, 0.34, 0.2, 0.2, '#3a2c20');
    const back = k.limb(side * 0.46, 0.34, -0.3);
    addPart(back, skin, 0.24, 0.4, 0.5, 0, 0.02, 0);
    addPart(back, '#3a2c20', 0.24, 0.1, 0.44, side * 0.04, -0.28, 0.16);
  }
  k.part(skin, 0.94, 0.3, 0.94, 0, 0.3, 0);
  k.part(belly, 0.8, 0.2, 0.84, 0, 0.2, 0.08);
  k.part('#7a2f36', 0.8, 0.06, 0.72, 0, 0.47, 0.12);
  const lid = k.limb(0, 0.52, -0.36, { jaw: 1 });
  addPart(lid, skin, 0.96, 0.26, 0.92, 0, 0.12, 0.44);
  addPart(lid, '#5b4a34', 0.6, 0.12, 0.6, 0, 0.28, 0.36);
  for (const side of [-1, 1]) {
    addPart(lid, skin, 0.26, 0.24, 0.26, side * 0.28, 0.34, 0.66);
    k.glow('#ffb84a', 0.16, 0.14, 0.05, side * 0.28, 0.36, 0.8, lid);
    addPart(lid, DARK, 0.04, 0.13, 0.04, side * 0.28, 0.36, 0.83);
  }
  for (let i = 0; i < 5; i++) {
    k.spike(IVORY, -0.36 + i * 0.18, 0.02, 0.84, 0.17, 0.09, Math.PI, 0, lid);
    k.spike(IVORY, -0.3 + i * 0.15, 0.44, 0.46, 0.15, 0.08);
  }
  for (const [x, z] of [
    [-0.3, -0.34],
    [0.32, -0.28],
    [0.1, -0.42],
  ]) {
    k.part('#8a9a35', 0.14, 0.14, 0.14, x, 0.48, z);
  }
}

/** A dead tree with a hole for a mouth. It runs at you with its branches. */
function hollowbark(k, bark, light2) {
  for (const side of [-1, 1]) {
    const foot = k.limb(side * 0.17, 0.46, 0);
    addPart(foot, bark, 0.2, 0.46, 0.22, side * 0.02, -0.2, 0);
    addPart(foot, '#2c211a', 0.14, 0.1, 0.5, side * 0.06, -0.4, 0.1);
    addPart(foot, '#2c211a', 0.36, 0.1, 0.12, side * 0.12, -0.4, 0);
  }
  k.part(bark, 0.5, 0.72, 0.46, 0, 0.8, 0);
  k.part('#4f3d30', 0.4, 0.7, 0.5, 0.06, 0.9, 0);
  k.part(bark, 0.42, 0.5, 0.4, -0.02, 1.34, 0);
  k.glow(light2, 0.22, 0.34, 0.05, 0.02, 0.9, 0.24);
  k.part('#120c10', 0.12, 0.2, 0.05, 0.02, 0.88, 0.27);
  k.lamps(light2, 1.34, 0.21, 0.09, 0.1);
  for (const side of [-1, 1]) {
    const arm = k.limb(side * 0.28, 1.16, 0);
    const branch = k.still(0, 0, 0, 0.5, 0, side * 0.5, arm);
    addPart(branch, bark, 0.13, 0.62, 0.13, 0, -0.28, 0);
    for (const spread of [-0.5, 0, 0.5]) {
      k.spike('#2c211a', 0, -0.54, 0, 0.44, 0.08, Math.PI, spread, branch);
    }
  }
  k.spike(bark, -0.12, 1.52, 0, 0.6, 0.13, 0, 0.5);
  k.spike(bark, 0.12, 1.54, 0, 0.72, 0.13, -0.2, -0.25);
  k.spike(bark, 0.3, 1.86, 0, 0.34, 0.08, 0, -1);
  k.spike(bark, -0.32, 1.78, 0, 0.34, 0.08, 0.2, -0.2);
  k.part('#8a9a35', 0.22, 0.05, 0.16, 0.44, 2.06, 0);
}

/** A torn moth with a skull, and the only one here that flies. */
function rotwing(k, dust, light2) {
  k.part('#4a3f36', 0.28, 0.28, 0.6, 0, 0.7, -0.14);
  k.part(dust, 0.4, 0.32, 0.26, 0, 0.78, 0.14);
  k.part(IVORY, 0.32, 0.3, 0.28, 0, 0.82, 0.38);
  k.part(IVORY, 0.2, 0.12, 0.2, 0, 0.64, 0.42);
  k.part(DARK, 0.1, 0.12, 0.05, -0.08, 0.84, 0.52);
  k.part(DARK, 0.1, 0.12, 0.05, 0.08, 0.84, 0.52);
  k.lamps(light2, 0.84, 0.55, 0.05, 0.08);
  for (const side of [-1, 1]) {
    const feeler = k.limb(side * 0.08, 0.96, 0.42, { sway: side });
    addPart(feeler, dust, 0.05, 0.36, 0.14, side * 0.06, 0.16, 0.06).rotation.set(0.5, 0, -side * 0.4);
    const wing = k.limb(side * 0.14, 0.84, 0, { w: side });
    addPart(wing, dust, 0.7, 0.04, 0.56, side * 0.36, 0, 0.12);
    addPart(wing, '#4a3f36', 0.46, 0.04, 0.44, side * 0.3, 0, -0.32);
    addPart(wing, dust, 0.22, 0.04, 0.26, side * 0.78, 0, 0.24);
    k.glow(light2, 0.2, 0.05, 0.2, side * 0.42, 0.01, 0.12, wing);
    addPart(wing, DARK, 0.1, 0.06, 0.1, side * 0.42, 0.01, 0.12);
  }
  for (let i = 0; i < 3; i++) {
    const thread = k.limb(-0.1 + i * 0.1, 0.56, -0.2, { sway: i });
    addPart(thread, '#6f7f2c', 0.04, 0.36 - (i % 2) * 0.1, 0.04, 0, -0.16, 0);
  }
}

// ---- Thornbloom: friendly ----

/** A flower with a face, on two leaves. */
function petalkin(k, green, pink) {
  k.leg('#4d8230', -0.12, 0, 0.3, 0.11, green);
  k.leg('#4d8230', 0.12, 0, 0.3, 0.11, green);
  k.part(green, 0.34, 0.5, 0.28, 0, 0.54, 0);
  k.part('#4d8230', 0.44, 0.12, 0.38, 0, 0.36, 0);
  for (const side of [-1, 1]) {
    const arm = k.limb(side * 0.18, 0.72, 0, { sway: side });
    addPart(arm, '#4d8230', 0.4, 0.06, 0.22, side * 0.24, 0.05, 0).rotation.z = side * 0.35;
  }
  for (let i = 0; i < 8; i++) {
    const petal = k.still(0, 1.14, -0.02, 0, 0, (i / 8) * TURN);
    addPart(petal, i % 2 ? pink : '#f7b3cd', 0.27, 0.36, 0.09, 0, 0.36, i % 2 ? 0 : -0.05);
  }
  k.part('#ffd75e', 0.46, 0.46, 0.24, 0, 1.14, 0.03);
  k.eyes(1.2, 0.16, 0.08, 0.1);
  k.part('#b4552d', 0.16, 0.05, 0.04, 0, 1.03, 0.16);
}

/** A small long-necked dinosaur with fern leaves along its back. */
function fernback(k, hide, fern) {
  k.four(hide, 0.22, 0.28, 0.4, 0.2, '#6b4f2f');
  k.part(hide, 0.58, 0.5, 0.9, 0, 0.64, -0.06);
  k.part('#c7a873', 0.46, 0.14, 0.8, 0, 0.42, -0.04);
  k.still(0, 0.76, 0.34, 0.55).add(k.part(hide, 0.26, 0.74, 0.28, 0, 0.3, 0));
  k.part(hide, 0.3, 0.28, 0.44, 0, 1.36, 0.82);
  k.eyes(1.44, 1.0, 0.07, 0.13);
  k.part('#6b4f2f', 0.2, 0.04, 0.04, 0, 1.28, 1.05);
  for (let i = 0; i < 6; i++) {
    const z = 0.52 - i * 0.24;
    const y = i ? 0.86 : 1.16;
    for (const side of [-1, 1]) {
      const leaf = k.still(side * 0.05, y, z, -0.3, 0, -side * 0.55);
      addPart(leaf, i % 2 ? fern : '#6cb95c', 0.13, 0.42 - Math.abs(i - 2) * 0.05, 0.17, 0, 0.2, 0);
    }
  }
  const tail = k.limb(0, 0.62, -0.48, { sway: 0 });
  addPart(tail, hide, 0.28, 0.26, 0.4, 0, -0.02, -0.14);
  addPart(tail, hide, 0.18, 0.16, 0.4, 0, -0.08, -0.46);
  addPart(tail, fern, 0.4, 0.06, 0.32, 0, -0.06, -0.74);
}

/** A round beetle whose wing cases are petals. */
function dewbug(k, body, red) {
  for (const x of [-0.36, 0.36]) {
    for (const z of [-0.28, 0, 0.28]) {
      const foot = k.limb(x, 0.22, z);
      addPart(foot, body, 0.2, 0.07, 0.08, Math.sign(x) * 0.06, 0, 0);
      addPart(foot, body, 0.08, 0.22, 0.08, Math.sign(x) * 0.14, -0.11, 0);
    }
  }
  k.part(body, 0.8, 0.26, 0.94, 0, 0.32, -0.02);
  for (const side of [-1, 1]) {
    k.part(red, 0.42, 0.44, 0.86, side * 0.215, 0.58, -0.08);
    k.part(red, 0.3, 0.18, 0.6, side * 0.16, 0.84, -0.08);
    for (const [y, z] of [
      [0.68, 0.16],
      [0.6, -0.2],
    ]) {
      k.part(WHITE, 0.05, 0.18, 0.18, side * 0.42, y, z);
    }
    k.part(WHITE, 0.16, 0.05, 0.16, side * 0.18, 0.92, -0.2 + side * 0.14);
  }
  k.part(body, 0.5, 0.38, 0.34, 0, 0.5, 0.5);
  k.eyes(0.58, 0.67, 0.1, 0.13);
  for (const side of [-1, 1]) {
    const feeler = k.limb(side * 0.12, 0.7, 0.56, { sway: side });
    addPart(feeler, body, 0.04, 0.3, 0.04, side * 0.04, 0.14, 0.04);
    addPart(feeler, '#ffd75e', 0.13, 0.13, 0.13, side * 0.05, 0.32, 0.05);
  }
  // Drops of dew.
  k.glow('#c9f6ff', 0.1, 0.1, 0.1, 0.12, 0.96, 0.12);
  k.glow('#c9f6ff', 0.08, 0.08, 0.08, -0.22, 0.95, -0.04);
}

/** Sits like a frog, and has two long leaves for ears. */
function hopleaf(k, green, belly) {
  for (const side of [-1, 1]) {
    k.leg(green, side * 0.18, 0.3, 0.22, 0.13, belly);
  }
  for (const side of [-1, 1]) {
    const thigh = k.limb(side * 0.34, 0.34, -0.16);
    addPart(thigh, green, 0.22, 0.42, 0.5, 0, 0, 0);
    addPart(thigh, belly, 0.18, 0.1, 0.56, side * 0.03, -0.28, 0.14);
  }
  k.still(0, 0.5, 0, -0.45).add(k.part(green, 0.52, 0.5, 0.72, 0, 0, 0));
  k.part(belly, 0.36, 0.36, 0.12, 0, 0.46, 0.34);
  k.part(green, 0.52, 0.42, 0.44, 0, 0.92, 0.34);
  k.eyes(0.98, 0.57, 0.1, 0.15);
  k.part('#f08ab0', 0.09, 0.07, 0.05, 0, 0.86, 0.57);
  k.part(WHITE, 0.1, 0.09, 0.04, 0, 0.77, 0.56);
  for (const side of [-1, 1]) {
    const ear = k.limb(side * 0.13, 1.1, 0.28, { sway: side });
    const leaf = k.still(0, 0, 0, -0.3, 0, -side * 0.22, ear);
    addPart(leaf, '#5f9a3a', 0.2, 0.62, 0.06, 0, 0.34, 0);
    addPart(leaf, belly, 0.05, 0.56, 0.08, 0, 0.32, 0.01);
    addPart(leaf, '#5f9a3a', 0.1, 0.14, 0.06, 0, 0.7, 0);
  }
  for (let i = 0; i < 4; i++) {
    const petal = k.still(0, 0.46, -0.44, -0.8, 0, (i / 4) * TURN);
    addPart(petal, '#f7b3cd', 0.18, 0.24, 0.06, 0, 0.14, 0);
  }
}

/** A bird on very long legs with a tulip for a head. */
function stemstrider(k, stem, bloom) {
  for (const side of [-1, 1]) {
    const leg = k.leg('#4d8230', side * 0.13, 0, 0.78, 0.08);
    addPart(leg, '#4d8230', 0.26, 0.05, 0.3, 0, -0.76, 0.08);
  }
  k.part(stem, 0.46, 0.38, 0.66, 0, 0.92, -0.04);
  for (const side of [-1, 1]) {
    const wing = k.limb(side * 0.24, 1.0, -0.04, { sway: side });
    addPart(wing, '#5f9a3a', 0.07, 0.3, 0.64, side * 0.03, -0.08, -0.08);
    addPart(wing, '#8cc763', 0.06, 0.18, 0.4, side * 0.06, -0.04, -0.24);
  }
  for (const spread of [-0.35, 0, 0.35]) {
    const feather = k.still(0, 1.0, -0.34, -0.9, spread, 0);
    addPart(feather, '#8cc763', 0.14, 0.5, 0.05, 0, 0.22, 0);
  }
  k.part(stem, 0.13, 0.36, 0.13, 0, 1.18, 0.3);
  k.part(stem, 0.12, 0.36, 0.12, 0, 1.44, 0.38);
  k.part(bloom, 0.36, 0.28, 0.36, 0, 1.68, 0.42);
  for (let i = 0; i < 5; i++) {
    const petal = k.still(0, 1.76, 0.42, 0.22, (i / 5) * TURN, 0);
    addPart(petal, i % 2 ? bloom : '#ffb35c', 0.2, 0.3, 0.07, 0, 0.12, 0.15);
  }
  k.eyes(1.7, 0.61, 0.07, 0.1);
  k.part('#ffd75e', 0.1, 0.08, 0.3, 0, 1.6, 0.7);
}

// ---- Thornbloom: hostile ----

/** A low hound woven out of brambles. You can look right through it. */
function bramblehound(k, vine, red) {
  k.four(vine, 0.24, 0.36, 0.42, 0.13, '#2b3f1e');
  for (const [x, y, turnZ] of [
    [-0.2, 0.52, 0],
    [0.2, 0.52, 0],
    [-0.2, 0.86, 0.3],
    [0.2, 0.86, -0.3],
  ]) {
    k.part(vine, 0.12, 0.12, 1.06, x, y, -0.04).rotation.z = turnZ;
  }
  for (let i = 0; i < 4; i++) {
    const rib = k.still(0, 0.69, 0.36 - i * 0.27, 0, 0, i % 2 ? 0.18 : -0.18);
    addPart(rib, '#54743a', 0.54, 0.09, 0.09, 0, 0.2, 0);
    addPart(rib, '#54743a', 0.54, 0.09, 0.09, 0, -0.2, 0);
    addPart(rib, '#54743a', 0.09, 0.4, 0.09, 0.25, 0, 0);
    addPart(rib, '#54743a', 0.09, 0.4, 0.09, -0.25, 0, 0);
    k.spike(red, 0, 0.22, 0, 0.32, 0.1, -0.5, 0, rib);
  }
  k.glow(red, 0.2, 0.2, 0.26, 0, 0.68, 0.06);
  k.part(vine, 0.4, 0.28, 0.42, 0, 0.98, 0.66);
  k.part('#54743a', 0.26, 0.13, 0.36, 0, 0.98, 0.98);
  const jaw = k.limb(0, 0.88, 0.7, { jaw: -1 });
  addPart(jaw, '#54743a', 0.24, 0.08, 0.44, 0, 0, 0.22);
  for (const x of [-0.08, 0.08]) {
    k.spike(IVORY, x, 0.02, 0.38, 0.15, 0.06, 0, 0, jaw);
  }
  k.lamps('#ff6a8a', 1.06, 0.88, 0.08, 0.13);
  for (const side of [-1, 1]) {
    k.spike(vine, side * 0.16, 1.08, 0.56, 0.34, 0.11, -0.7, -side * 0.3);
  }
  const tail = k.limb(0, 0.86, -0.56, { sway: 0 });
  k.spike(vine, 0, 0, 0, 0.66, 0.12, -1.2, 0, tail);
  addPart(tail, red, 0.2, 0.2, 0.2, 0, 0.22, -0.54);
}

/** A cactus with a flower for a gun. */
function thornspitter(k, green, pink) {
  k.leg(green, -0.16, 0, 0.18, 0.2);
  k.leg(green, 0.16, 0, 0.18, 0.2);
  k.part(green, 0.58, 1.1, 0.54, 0, 0.72, 0);
  k.part(green, 0.42, 0.2, 0.4, 0, 1.34, 0);
  for (const x of [-0.2, 0, 0.2]) {
    k.part('#47632a', 0.06, 1.06, 0.58, x, 0.72, 0);
  }
  for (const side of [-1, 1]) {
    k.part(green, 0.3, 0.2, 0.22, side * 0.42, side > 0 ? 0.76 : 0.96, 0);
    k.part(green, 0.2, side > 0 ? 0.48 : 0.34, 0.2, side * 0.52, side > 0 ? 1 : 1.1, 0);
    for (let i = 0; i < 4; i++) {
      k.spike(IVORY, side * 0.29, 0.4 + i * 0.26, 0.18 - (i % 2) * 0.3, 0.2, 0.05, 0, -side * 1.5);
    }
  }
  for (let i = 0; i < 6; i++) {
    const petal = k.still(0, 0.92, 0.36, 0, 0, (i / 6) * TURN);
    addPart(petal, i % 2 ? pink : '#f7809f', 0.18, 0.22, 0.08, 0, 0.18, 0).rotation.x = -0.5;
  }
  k.part('#3a1020', 0.18, 0.18, 0.28, 0, 0.92, 0.38);
  k.part('#ffd75e', 0.24, 0.24, 0.08, 0, 0.92, 0.28);
  k.lamps('#ffe28a', 1.22, 0.28, 0.1, 0.14);
  k.part(DARK, 0.18, 0.05, 0.05, -0.14, 1.3, 0.3).rotation.z = -0.4;
  k.part(DARK, 0.18, 0.05, 0.05, 0.14, 1.3, 0.3).rotation.z = 0.4;
}

/** A snake that stands up, with a hood of two leaves. It darts at you. */
function vinecoil(k, vine, red) {
  for (let i = 0; i < 5; i++) {
    const piece = k.limb(0, 0.16 + (i === 0 ? 0.02 : 0), 0.12 - i * 0.28, { slither: i });
    addPart(piece, i % 2 ? vine : '#7aa342', 0.34 - i * 0.05, 0.28 - i * 0.04, 0.34, 0, 0, 0);
  }
  k.still(0, 0.2, 0.16, 0.25).add(k.part(vine, 0.3, 0.6, 0.28, 0, 0.2, 0));
  k.part('#7aa342', 0.28, 0.5, 0.24, 0, 0.78, 0.22);
  k.part('#dfe8a8', 0.18, 0.86, 0.06, 0, 0.6, 0.36);
  for (const side of [-1, 1]) {
    const leaf = k.still(side * 0.2, 0.98, 0.18, 0, -side * 0.3, -side * 0.25);
    addPart(leaf, vine, 0.36, 0.66, 0.07, side * 0.1, 0, 0);
    addPart(leaf, red, 0.13, 0.3, 0.09, side * 0.1, 0.04, 0.01);
  }
  k.part(vine, 0.36, 0.24, 0.5, 0, 1.28, 0.36);
  k.lamps('#ffe28a', 1.34, 0.6, 0.08, 0.13);
  for (const side of [-1, 1]) {
    k.spike(IVORY, side * 0.1, 1.18, 0.56, 0.22, 0.06, Math.PI);
  }
  const tongue = k.limb(0, 1.2, 0.58, { sway: 1 });
  addPart(tongue, red, 0.05, 0.03, 0.26, 0, 0, 0.12);
  addPart(tongue, red, 0.16, 0.03, 0.05, 0, 0, 0.26);
}

/** A wasp that is half a rosebud. It shoots its sting. */
function stingbloom(k, body, pink) {
  k.part(body, 0.34, 0.32, 0.36, 0, 0.88, 0.14);
  k.part('#ffd75e', 0.36, 0.1, 0.38, 0, 0.9, 0.14);
  k.part(body, 0.34, 0.3, 0.28, 0, 0.94, 0.44);
  for (const side of [-1, 1]) {
    k.glow('#ff6a8a', 0.12, 0.2, 0.16, side * 0.15, 0.98, 0.52);
    k.part(body, 0.05, 0.3, 0.05, side * 0.08, 1.2, 0.5).rotation.z = -side * 0.3;
    k.spike(IVORY, side * 0.08, 0.8, 0.56, 0.16, 0.05, 2.6);
    const wing = k.limb(side * 0.12, 1.06, 0.08, { w: side });
    addPart(wing, '#e8fbe0', 0.72, 0.03, 0.26, side * 0.4, 0, 0.04);
    addPart(wing, '#cfeec0', 0.5, 0.03, 0.2, side * 0.3, 0, -0.18);
    for (let i = 0; i < 2; i++) {
      k.part('#2f3d1e', 0.05, 0.32, 0.05, side * 0.16, 0.6, 0.22 - i * 0.18).rotation.z = side * 0.3;
    }
  }
  // The rosebud hangs down, with the sting at its end.
  const bud = k.limb(0, 0.84, -0.06, { sway: 2 });
  const hang = k.still(0, 0, 0, 0.7, 0, 0, bud);
  addPart(hang, '#4d8230', 0.3, 0.12, 0.3, 0, -0.06, -0.04);
  addPart(hang, pink, 0.44, 0.34, 0.44, 0, -0.26, -0.04);
  addPart(hang, '#f7809f', 0.36, 0.3, 0.36, 0, -0.48, -0.04);
  k.spike('#3a1020', 0, -0.58, -0.04, 0.42, 0.13, Math.PI, 0, hang);
}

/** A burr full of hooks. Beaten, it falls into two small ones. */
function burrball(k, husk, hook) {
  k.part(husk, 0.84, 0.84, 0.84, 0, 0.54, 0);
  k.part('#6d8a3a', 0.66, 0.94, 0.66, 0, 0.54, 0);
  for (let i = 0; i < 26; i++) {
    // Spread evenly over a ball.
    const y = 1 - ((i + 0.5) / 26) * 2;
    const around = i * 2.4;
    const flat = Math.sqrt(1 - y * y);
    const [x, z] = [Math.cos(around) * flat, Math.sin(around) * flat];
    if (z > 0.72 && Math.abs(y) < 0.45) {
      continue;
    }
    const point = k.still(x * 0.36, 0.54 + y * 0.36, z * 0.36);
    point.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z));
    k.spike(i % 3 ? hook : '#d63a68', 0, 0, 0, 0.36, 0.1, 0, 0, point);
  }
  // One split across the front, with a mean look.
  k.part('#2b3f1e', 0.56, 0.3, 0.06, 0, 0.58, 0.42);
  k.lamps('#ffe28a', 0.62, 0.46, 0.11, 0.13);
  for (let i = 0; i < 4; i++) {
    k.part(IVORY, 0.07, 0.09, 0.05, -0.17 + i * 0.115, 0.46, 0.46);
  }
}

// ---- the bosses ----

/*
 * Each dimension has a gorilla, a knight and a snapping plant, in its own style. What they share is built by gorilla(), knight()
 * and maw(). Each boss has a function of its own below that says what is different.
 */

/** A row of mushrooms or flowers on a shoulder or back: [x, y, z, size]. */
function mushrooms(k, cap, places, parent = k.group) {
  for (const [x, y, z, size] of places) {
    addPart(parent, IVORY, size * 0.35, size * 0.8, size * 0.35, x, y, z);
    addPart(parent, cap, size, size * 0.35, size, x, y + size * 0.5, z);
    k.glow('#ffd36a', size * 0.3, 0.03, size * 0.3, x + size * 0.15, y + size * 0.69, z, parent);
  }
}

function flower(k, color, x, y, z, size, turnX = 0, parent = k.group) {
  const bloom = k.still(x, y, z, turnX, 0, 0, parent);
  for (let i = 0; i < 6; i++) {
    const petal = k.still(0, 0, 0, 0, 0, (i / 6) * TURN, bloom);
    addPart(
      petal,
      i % 2 ? color : '#f7b3cd',
      size * 0.44,
      size * 0.52,
      0.05,
      0,
      size * 0.4,
      i % 2 ? 0 : -0.03,
    );
  }
  addPart(bloom, '#ffd75e', size * 0.5, size * 0.5, 0.12, 0, 0, 0.03);
}

/** Knuckles on the ground and a head low between the shoulders. */
function gorilla(k, fur, { skin, back, lamp, onArm, onBody }) {
  for (const side of [-1, 1]) {
    const leg = k.limb(side * 0.24, 0.42, -0.2);
    addPart(leg, fur, 0.3, 0.38, 0.36, 0, -0.14, 0);
    addPart(leg, skin, 0.28, 0.12, 0.44, 0, -0.36, 0.07);
  }
  for (const side of [-1, 1]) {
    const arm = k.limb(side * 0.54, 1.06, 0.2, { raise: 1 });
    addPart(arm, fur, 0.36, 0.52, 0.38, side * 0.05, -0.22, 0);
    addPart(arm, fur, 0.42, 0.44, 0.42, side * 0.09, -0.62, 0.05);
    addPart(arm, skin, 0.36, 0.22, 0.4, side * 0.09, -0.94, 0.08);
    onArm(k, arm, side);
  }
  k.part(fur, 0.64, 0.4, 0.5, 0, 0.52, -0.18);
  k.still(0, 0.84, 0, 0.35).add(k.part(fur, 0.86, 0.72, 0.62, 0, 0.06, 0));
  k.part(skin, 0.62, 0.42, 0.1, 0, 0.86, 0.33);
  k.part(back, 0.7, 0.5, 0.12, 0, 0.94, -0.34).rotation.x = 0.35;
  k.part(fur, 0.46, 0.44, 0.44, 0, 1.32, 0.34);
  k.part(fur, 0.26, 0.2, 0.34, 0, 1.58, 0.28);
  k.part(skin, 0.38, 0.3, 0.1, 0, 1.28, 0.56);
  k.part(skin, 0.44, 0.09, 0.14, 0, 1.44, 0.56);
  k.lamps(lamp, 1.36, 0.62, 0.075, 0.1);
  k.part(skin, 0.34, 0.2, 0.2, 0, 1.18, 0.62);
  k.part(DARK, 0.05, 0.04, 0.03, -0.05, 1.27, 0.68);
  k.part(DARK, 0.05, 0.04, 0.03, 0.05, 1.27, 0.68);
  k.part('#120c10', 0.26, 0.06, 0.03, 0, 1.15, 0.72);
  for (const side of [-1, 1]) {
    k.spike(IVORY, side * 0.09, 1.12, 0.73, 0.12, 0.05);
    k.part(skin, 0.06, 0.12, 0.1, side * 0.25, 1.36, 0.36);
  }
  onBody(k);
}

/** Ice grew on its shoulders and arms. */
const frosttyrant = (k, fur, ice) =>
  gorilla(k, fur, {
    skin: '#33475a',
    back: '#dfe9ef',
    lamp: '#7df3ff',
    onArm: (_, arm, side) => {
      for (let i = 0; i < 3; i++) {
        k.spike(ice, side * 0.24, -0.5 - i * 0.12, -0.02, 0.34, 0.12, -0.2, -side * 1.1, arm);
      }
    },
    onBody: () => {
      for (const side of [-1, 1]) {
        k.spike(ice, side * 0.42, 1.18, 0.02, 0.5, 0.2, -0.3, -side * 0.5);
        k.spike('#8fd0ee', side * 0.56, 1.14, 0.12, 0.34, 0.17, 0.2, -side * 0.9);
        k.spike('#8fd0ee', side * 0.3, 1.2, -0.12, 0.36, 0.16, -0.8, -side * 0.2);
      }
    },
  });

/** Overgrown and rotten: mushrooms on its back, moss that hangs down, and one arm that is a tree trunk. */
const gloomape = (k, fur, moss) =>
  gorilla(k, fur, {
    skin: '#3b2f28',
    back: moss,
    lamp: '#ffb84a',
    onArm: (_, arm, side) => {
      for (let i = 0; i < 3; i++) {
        const strip = k.limb(side * (0.22 + i * 0.03), -0.3, 0.14 - i * 0.14, { sway: i }, arm);
        addPart(strip, i % 2 ? moss : '#a9b53c', 0.05, 0.5 - i * 0.08, 0.12, 0, -0.22, 0);
      }
      if (side > 0) {
        addPart(arm, '#5a3f2c', 0.56, 0.7, 0.56, 0.1, -0.6, 0.05);
        addPart(arm, '#c79a63', 0.44, 0.06, 0.44, 0.1, -0.97, 0.05);
        k.spike('#5a3f2c', 0.34, -0.42, 0.05, 0.4, 0.12, 0, -1, arm);
      }
      k.glow('#ffb84a', 0.05, 0.3, 0.04, side * 0.05, -0.2, 0.2, arm);
    },
    onBody: () => {
      mushrooms(k, '#c9622e', [
        [-0.36, 1.34, -0.08, 0.4],
        [0.06, 1.36, -0.24, 0.52],
        [0.42, 1.3, -0.04, 0.32],
        [-0.14, 1.2, -0.42, 0.3],
      ]);
      k.glow('#ffb84a', 0.05, 0.34, 0.03, -0.12, 0.86, 0.39);
      k.glow('#ffb84a', 0.22, 0.05, 0.03, -0.02, 0.92, 0.39);
      k.part(moss, 0.5, 0.1, 0.4, 0, 1.68, 0.26);
      k.part(moss, 0.26, 0.2, 0.06, 0, 1.0, 0.66);
    },
  });

/** Vines wound around its arms, thorns on its knuckles, a mane of leaves and a flower behind its ear. */
const thornape = (k, fur, red) =>
  gorilla(k, fur, {
    skin: '#5a4030',
    back: '#8cc763',
    lamp: '#ff6a8a',
    onArm: (_, arm, side) => {
      for (let i = 0; i < 4; i++) {
        addPart(arm, '#6cb95c', 0.46, 0.06, 0.48, side * 0.07, -0.08 - i * 0.22, 0.03).rotation.z =
          side * 0.25;
      }
      for (let i = -1; i <= 1; i++) {
        k.spike(red, side * 0.09 + i * 0.12, -0.92, 0.26, 0.4, 0.11, 1.57, 0, arm);
      }
      k.spike(red, side * 0.28, -0.34, 0, 0.36, 0.12, 0, -side * 1.3, arm);
    },
    onBody: () => {
      for (let i = 0; i < 11; i++) {
        const around = (i / 11) * TURN;
        const leaf = k.still(0, 1.34, 0.2, 0, 0, around);
        addPart(leaf, i % 2 ? '#6cb95c' : '#3f7a35', 0.17, 0.4, 0.06, 0, 0.36, 0).rotation.x = -0.4;
      }
      flower(k, red, 0.3, 1.58, 0.42, 0.34);
      flower(k, red, -0.36, 1.22, -0.36, 0.4, 2.6);
      flower(k, '#ffb35c', 0.2, 1.0, -0.44, 0.3, 2.9);
    },
  });

/** Legs, plates, a helmet with a slit, and the two arms. What it wears and holds comes from its style. */
function knight(k, plate, trim, { metal, lamp, cloak, crest, shield, weapon }) {
  for (const side of [-1, 1]) {
    const leg = k.limb(side * 0.17, 0.62, 0);
    addPart(leg, plate, 0.24, 0.34, 0.28, 0, -0.14, 0);
    addPart(leg, metal, 0.22, 0.14, 0.32, 0, -0.32, 0.02);
    addPart(leg, plate, 0.26, 0.24, 0.42, 0, -0.5, 0.05);
  }
  k.part('#2a2320', 0.5, 0.2, 0.34, 0, 0.66, 0);
  for (const x of [-0.2, 0, 0.2]) {
    k.part(metal, 0.18, 0.28, 0.42, x, 0.62, 0);
  }
  k.part(plate, 0.66, 0.5, 0.44, 0, 1.0, 0);
  k.part(metal, 0.5, 0.36, 0.5, 0, 1.04, 0);
  k.part(trim, 0.7, 0.07, 0.5, 0, 0.8, 0);
  k.glow(lamp, 0.12, 0.2, 0.05, 0, 1.06, 0.26);
  k.part(plate, 0.42, 0.44, 0.44, 0, 1.46, 0);
  k.part(metal, 0.46, 0.12, 0.48, 0, 1.6, 0);
  k.part(metal, 0.1, 0.4, 0.06, 0, 1.44, 0.23);
  k.part('#120c10', 0.36, 0.08, 0.05, 0, 1.48, 0.22);
  k.lamps(lamp, 1.48, 0.25, 0.07, 0.1);
  for (const side of [-1, 1]) {
    k.part(plate, 0.34, 0.24, 0.42, side * 0.44, 1.24, 0);
    k.part(metal, 0.36, 0.07, 0.46, side * 0.45, 1.14, 0);
  }
  for (let i = 0; i < 4; i++) {
    const strip = k.limb(-0.24 + i * 0.16, 1.2, -0.24, { sway: i });
    addPart(strip, cloak[i % 2], 0.17, 0.86 - (i % 2) * 0.16, 0.05, 0, -0.42, -0.04);
  }
  crest(k);
  const shieldArm = k.limb(-0.46, 1.16, 0.04, { guard: 1 });
  addPart(shieldArm, plate, 0.2, 0.5, 0.22, 0, -0.22, 0.04);
  const held = k.still(-0.02, -0.34, 0.34, 0, 0, 0, shieldArm);
  held.userData.breaks = true;
  shield(k, held);
  const weaponArm = k.limb(0.48, 1.18, 0, { raise: 1 });
  addPart(weaponArm, plate, 0.2, 0.56, 0.24, 0, -0.24, 0);
  addPart(weaponArm, metal, 0.24, 0.18, 0.28, 0, -0.52, 0.02);
  weapon(k, k.still(0.02, -0.54, 0.1, 1.15, 0, 0, weaponArm));
}

/** Black bark, a torn cloak, a crest of roots, a great sword and a shield as tall as itself. */
const gloomtyrant = (k, plate, trim) => {
  const STEEL = '#59636b';
  knight(k, plate, trim, {
    metal: STEEL,
    lamp: '#ffb84a',
    cloak: ['#3b481d', '#4a5a24'],
    crest: () => {
      for (let i = 0; i < 4; i++) {
        k.spike(trim, 0, 1.62, 0.16 - i * 0.12, 0.42 - i * 0.05, 0.1, -0.3 - i * 0.35);
      }
      for (const side of [-1, 1]) {
        k.spike(STEEL, side * 0.48, 1.32, 0, 0.3, 0.12, 0, -side * 0.5);
      }
    },
    shield: (_, held) => {
      addPart(held, plate, 0.7, 1.06, 0.1, 0, 0, 0);
      addPart(held, STEEL, 0.78, 0.1, 0.13, 0, 0.5, 0);
      addPart(held, STEEL, 0.5, 0.2, 0.1, 0, -0.6, 0);
      addPart(held, trim, 0.09, 1.1, 0.14, 0, 0, 0.01);
      addPart(held, trim, 0.66, 0.09, 0.14, 0, 0.12, 0.01);
      k.glow('#ffb84a', 0.2, 0.2, 0.1, 0, 0.12, 0.06, held);
      k.spike(STEEL, 0, 0.12, 0.08, 0.26, 0.12, 1.57, 0, held);
    },
    weapon: (_, hand) => {
      addPart(hand, '#4a3021', 0.08, 0.3, 0.08, 0, -0.06, 0);
      addPart(hand, trim, 0.42, 0.09, 0.14, 0, 0.12, 0);
      addPart(hand, STEEL, 0.19, 1.0, 0.07, 0, 0.64, 0);
      addPart(hand, '#aeb9bf', 0.07, 1.0, 0.09, 0, 0.64, 0);
      k.spike(STEEL, 0, 1.1, 0, 0.3, 0.15, 0, 0, hand);
    },
  });
};

/** Blue steel and white fur, two long horns, a halberd, and a shield that is one block of ice. */
const frostknight = (k, plate, ice) =>
  knight(k, plate, WHITE, {
    metal: '#a9c4d6',
    lamp: '#7df3ff',
    cloak: ['#e4eef4', '#c6d8e4'],
    crest: () => {
      for (const side of [-1, 1]) {
        k.part(ice, 0.24, 0.13, 0.13, side * 0.3, 1.58, 0);
        k.spike(ice, side * 0.4, 1.56, 0, 0.6, 0.14, 0.15, -side * 0.35);
        // A collar of fur, and icicles under the shoulders.
        k.part(WHITE, 0.44, 0.16, 0.54, side * 0.36, 1.36, 0);
        k.spike(ice, side * 0.54, 1.12, 0.12, 0.3, 0.09, Math.PI);
        k.spike(ice, side * 0.54, 1.12, -0.1, 0.24, 0.09, Math.PI);
      }
      for (let i = -1; i <= 1; i++) {
        k.spike(ice, i * 0.1, 1.24, 0.24, 0.26, 0.08, Math.PI);
      }
    },
    shield: (_, held) => {
      addPart(held, ice, 0.62, 0.62, 0.12, 0, 0, 0).rotation.z = Math.PI / 4;
      addPart(held, '#8fd0ee', 0.44, 0.44, 0.18, 0, 0, 0.02).rotation.z = Math.PI / 4;
      k.glow('#dffbff', 0.2, 0.2, 0.1, 0, 0, 0.09, held);
      for (let i = 0; i < 8; i++) {
        const ray = k.still(0, 0, 0, 0, 0, (i / 8) * TURN, held);
        k.spike(ice, 0, 0.3, 0, i % 2 ? 0.36 : 0.56, 0.16, 0, 0, ray);
      }
    },
    weapon: (_, hand) => {
      addPart(hand, '#5b7486', 0.08, 1.7, 0.08, 0, 0.36, 0);
      addPart(hand, ice, 0.1, 0.5, 0.4, 0, 1.0, 0.24);
      addPart(hand, ice, 0.08, 0.66, 0.16, 0, 1.0, 0.46);
      k.spike(ice, 0, 1.0, -0.04, 0.4, 0.13, -1.57, 0, hand);
      k.spike(ice, 0, 1.18, 0, 0.5, 0.14, 0, 0, hand);
    },
  });

/** Green and slender, with a skirt and a plume of petals, a lance, and a flower for a shield. */
const thornknight = (k, plate, red) =>
  knight(k, plate, '#ffd75e', {
    metal: '#86b85a',
    lamp: '#ffe28a',
    cloak: [red, '#f0709a'],
    crest: () => {
      for (let i = 0; i < 5; i++) {
        const plume = k.limb(0, 1.62, 0.1 - i * 0.09, { sway: i * 0.4 });
        addPart(
          plume,
          i % 2 ? red : '#f7b3cd',
          0.1,
          0.56 - i * 0.05,
          0.16,
          0,
          0.22,
          -0.05 - i * 0.05,
        ).rotation.x = -0.3 - i * 0.25;
      }
      for (let i = 0; i < 9; i++) {
        const petal = k.still(0, 0.76, 0, 0, (i / 9) * TURN, 0);
        addPart(petal, i % 2 ? red : '#f0709a', 0.24, 0.42, 0.05, 0, -0.14, 0.34).rotation.x = -0.35;
      }
      for (const side of [-1, 1]) {
        flower(k, red, side * 0.46, 1.36, 0.12, 0.3, -0.7);
        k.spike(IVORY, side * 0.6, 1.24, 0, 0.26, 0.08, 0, -side * 1.3);
      }
    },
    shield: (_, held) => {
      for (let i = 0; i < 8; i++) {
        const petal = k.still(0, 0, 0, 0, 0, (i / 8) * TURN, held);
        addPart(petal, i % 2 ? red : '#f7809f', 0.32, 0.38, 0.08, 0, 0.36, i % 2 ? 0 : -0.04);
      }
      addPart(held, '#ffd75e', 0.42, 0.42, 0.14, 0, 0, 0.02);
      addPart(held, '#b4552d', 0.22, 0.22, 0.16, 0, 0, 0.04);
    },
    weapon: (_, hand) => {
      addPart(hand, '#4d8230', 0.1, 0.6, 0.1, 0, -0.1, 0);
      addPart(hand, red, 0.36, 0.16, 0.36, 0, 0.22, 0);
      addPart(hand, IVORY, 0.24, 0.5, 0.24, 0, 0.5, 0);
      addPart(hand, IVORY, 0.17, 0.5, 0.17, 0, 0.96, 0);
      addPart(hand, IVORY, 0.09, 0.4, 0.09, 0, 1.36, 0);
      for (let i = 0; i < 5; i++) {
        addPart(hand, '#4d8230', 0.3 - i * 0.045, 0.05, 0.3 - i * 0.045, 0, 0.36 + i * 0.2, 0).rotation.z =
          0.35;
      }
    },
  });

/** A mouth of two halves full of teeth. Its hinge is where `head` is, and it opens to the front. */
function maw(k, head, { skin, rim, inside, teeth, lamp }) {
  for (const jaw of [1, -1]) {
    const half = k.limb(0, 0, 0, { jaw, gape: 1 }, head);
    addPart(half, skin, 0.86, 0.2, 0.8, 0, jaw * 0.12, 0.42);
    addPart(half, rim, 0.62, 0.16, 0.6, 0, jaw * 0.27, 0.38);
    addPart(half, inside, 0.72, 0.05, 0.68, 0, jaw * 0.01, 0.42);
    const down = jaw > 0 ? Math.PI : 0;
    for (let i = 0; i < 6; i++) {
      k.spike(teeth, -0.36 + i * 0.144, 0, 0.78, 0.24, 0.09, down, 0, half);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        k.spike(teeth, side * 0.4, 0, 0.62 - i * 0.2, 0.18, 0.08, down, 0, half);
      }
      if (jaw > 0) {
        addPart(half, rim, 0.2, 0.18, 0.2, side * 0.26, 0.38, 0.46);
        k.glow(lamp, 0.14, 0.12, 0.05, side * 0.26, 0.4, 0.57, half);
        addPart(half, DARK, 0.05, 0.12, 0.04, side * 0.26, 0.4, 0.6);
      }
    }
    if (jaw < 0) {
      addPart(half, '#e94f7f', 0.24, 0.05, 0.6, 0, 0.05, 0.5);
    }
  }
}

/** Four arms, each in three joints that wave after each other. */
function whips(k, colors, thorn, tip, lean = 1.1) {
  for (let i = 0; i < 4; i++) {
    const around = (i / 4) * TURN + 0.8;
    const root = k.still(Math.sin(around) * 0.2, 0.2, Math.cos(around) * 0.2, lean, around, 0);
    let joint = k.limb(0, 0, 0, { sway: i * 1.7, whip: 1 }, root);
    for (let step = 0; step < 3; step++) {
      const wide = 0.12 - step * 0.025;
      addPart(joint, colors[step % 2], wide, 0.44, wide, 0, 0.2, 0);
      k.spike(thorn, 0, 0.24, 0.03, 0.16, 0.06, 1.3, 0, joint);
      if (step < 2) {
        joint = k.limb(0, 0.4, 0, { sway: i * 1.7 + step + 1, whip: 1 }, joint);
      } else {
        addPart(joint, tip, 0.2, 0.26, 0.06, 0, 0.5, 0);
      }
    }
  }
}

/** One head with a collar of petals, on a bent stem. */
function thorntyrant(k, green, red) {
  const STEM = '#3f6826';
  for (let i = 0; i < 9; i++) {
    const leaf = k.still(0, 0.03, 0, 0, (i / 9) * TURN, 0);
    addPart(leaf, i % 2 ? '#5f9a3a' : '#4d8230', 0.3, 0.05, 0.62, 0, 0.1, 0.4).rotation.x = 0.28;
    addPart(leaf, i % 2 ? '#5f9a3a' : '#4d8230', 0.2, 0.05, 0.3, 0, 0.0, 0.76).rotation.x = -0.1;
  }
  k.part(STEM, 0.42, 0.3, 0.42, 0, 0.16, 0);
  k.part(STEM, 0.27, 0.42, 0.27, 0, 0.44, -0.1).rotation.x = -0.35;
  k.part(green, 0.24, 0.42, 0.24, 0, 0.78, -0.18);
  k.part(green, 0.22, 0.3, 0.3, 0, 1.0, -0.06).rotation.x = 0.7;
  for (const [y, z, side] of [
    [0.4, -0.02, 1],
    [0.62, -0.1, -1],
    [0.84, -0.14, 1],
  ]) {
    k.spike(red, side * 0.1, y, z, 0.26, 0.1, 0, -side * 1.3);
  }
  for (let i = 0; i < 9; i++) {
    const petal = k.still(0, 1.14, 0.02, 0, 0, (i / 9) * TURN);
    addPart(petal, i % 2 ? red : '#f0709a', 0.28, 0.4, 0.07, 0, 0.46, i % 2 ? 0 : -0.04).rotation.x = -0.35;
  }
  maw(k, k.still(0, 1.14, 0), {
    skin: green,
    rim: STEM,
    inside: '#a81f45',
    teeth: IVORY,
    lamp: '#ffe28a',
  });
  whips(k, [STEM, '#5f9a3a'], red, '#8cc763');
}

/** Frozen stiff: a mouth of four petals that opens like a star, on a stem of ice between crystals. */
function frostmaw(k, blue, ice) {
  for (let i = 0; i < 10; i++) {
    const around = (i / 10) * TURN;
    const far = i % 2 ? 0.52 : 0.34;
    const crystal = k.still(Math.sin(around) * far, 0, Math.cos(around) * far, 0, around, 0);
    k.spike(i % 3 ? ice : '#8fd0ee', 0, 0, 0, i % 2 ? 0.44 : 0.62, 0.2, 0.5, 0, crystal);
  }
  k.part('#3f6f96', 0.36, 0.3, 0.36, 0, 0.16, 0);
  k.part(blue, 0.26, 0.5, 0.26, 0, 0.5, -0.08).rotation.x = -0.2;
  k.part('#3f6f96', 0.22, 0.4, 0.24, 0, 0.86, -0.1);
  for (let i = 0; i < 3; i++) {
    k.spike(ice, 0, 0.5 + i * 0.2, -0.2, 0.32, 0.1, -1.2);
  }
  k.part('#3f6f96', 0.4, 0.4, 0.22, 0, 1.1, 0);
  k.glow('#7df3ff', 0.26, 0.26, 0.1, 0, 1.1, 0.14);
  for (let i = 0; i < 4; i++) {
    const turned = k.still(0, 1.1, 0.04, 0, 0, (i / 4) * TURN + Math.PI / 4);
    const petal = k.limb(0, 0.1, 0, { jaw: 1, gape: 1 }, turned);
    addPart(petal, blue, 0.5, 0.14, 0.5, 0, 0.1, 0.3);
    addPart(petal, blue, 0.32, 0.12, 0.36, 0, 0.1, 0.68);
    addPart(petal, '#cfeefa', 0.36, 0.05, 0.7, 0, 0.02, 0.42);
    k.spike(ice, 0, 0.08, 0.82, 0.34, 0.12, 1.57, 0, petal);
    for (const side of [-1, 1]) {
      k.spike(WHITE, side * 0.16, 0, 0.72, 0.22, 0.08, Math.PI, 0, petal);
      k.spike(WHITE, side * 0.21, 0, 0.5, 0.22, 0.08, Math.PI, 0, petal);
    }
    k.glow('#7df3ff', 0.1, 0.05, 0.1, 0, 0.18, 0.5, petal);
  }
  for (const side of [-1, 1]) {
    k.spike(ice, side * 0.12, 0.72, -0.04, 0.6, 0.13, 0.3, -side * 1.2);
  }
}

/** Three heads on three roots, between mushrooms. The middle one is the biggest. */
function gloommaw(k, bark, moss) {
  const ROOT = '#5a3f2c';
  for (let i = 0; i < 8; i++) {
    const root = k.still(0, 0, 0, 0, (i / 8) * TURN + 0.2, 0);
    addPart(root, ROOT, 0.16, 0.16, 0.5, 0, 0.1, 0.34).rotation.x = 0.25;
    addPart(root, '#4a3021', 0.1, 0.09, 0.4, 0, 0.04, 0.72);
  }
  k.part(ROOT, 0.6, 0.34, 0.5, 0, 0.2, 0);
  k.part(moss, 0.64, 0.08, 0.54, 0, 0.38, 0);
  mushrooms(k, '#c9622e', [
    [-0.42, 0.3, 0.3, 0.26],
    [0.46, 0.28, 0.24, 0.3],
    [0.3, 0.46, -0.3, 0.34],
  ]);
  for (const [x, y, z, size, turn, sway] of [
    [0, 1.12, 0.02, 0.74, 0, 0],
    [-0.58, 0.74, 0.12, 0.52, -0.5, 1],
    [0.58, 0.84, 0.08, 0.52, 0.5, 2],
  ]) {
    const neck = k.limb(x * 0.25, 0.34, -0.06, { sway });
    const tall = Math.hypot(x * 0.75, y - 0.34);
    const stem = k.still(0, 0, 0, 0, 0, -Math.atan2(x * 0.75, y - 0.34), neck);
    addPart(stem, ROOT, 0.2, tall, 0.2, 0, tall / 2, 0);
    addPart(stem, moss, 0.23, 0.08, 0.23, 0, tall * 0.4, 0);
    addPart(stem, moss, 0.22, 0.07, 0.22, 0, tall * 0.75, 0);
    const head = k.still(x * 0.75, y - 0.34, z, 0, turn, 0, neck);
    head.scale.setScalar(size);
    addPart(head, ROOT, 0.44, 0.4, 0.3, 0, 0, -0.06);
    maw(k, head, { skin: bark, rim: moss, inside: '#6a3a1c', teeth: IVORY, lamp: '#ffb84a' });
  }
}

const BUILDERS = {
  ...{ rimeling, frosthorn, waddlefrost, floekin, snowback },
  ...{ icefang, shardling, frostcoil, hailback, rimewalker },
  ...{ mosskin, rootling, capling, lanternsnail, stumpback },
  ...{ gloomcrawler, sporecaster, mudmaw, hollowbark, rotwing },
  ...{ petalkin, fernback, dewbug, hopleaf, stemstrider },
  ...{ bramblehound, thornspitter, vinecoil, stingbloom, burrball },
  ...{
    frosttyrant,
    frostknight,
    frostmaw,
    gloomape,
    gloomtyrant,
    gloommaw,
    thornape,
    thornknight,
    thorntyrant,
  },
};

/** key -> (group, limbs, body colour, second colour) => void */
export const BODIES = Object.fromEntries(
  Object.entries(BUILDERS).map(([key, build]) => [
    key,
    (group, limbs, body, accent) => build(makeKit(group, limbs), body, accent),
  ]),
);
