/*
 * Drawing weapons.
 *
 * What: the picture of every weapon, and the solid model made from that same picture.
 * How: paintWeapon() draws a weapon once, tip up, on a 100 x 100 grid scaled to any canvas size, with
 *   metal, wood, leather and cloth shading. Icons use the picture directly. buildWeaponMesh() turns the
 *   picture into one solid piece:
 *     pixel look      a 32 px picture, every pixel a little box (like cut-out pixel art with depth),
 *     realistic look  a 112 px picture, rounded so that it is thickest in the middle, with shiny metal.
 *   Because a weapon is one picture and one mesh, its parts can never have gaps between them or
 *   flicker into stripes where they meet.
 * Exports: paintWeapon, buildWeaponMesh.
 * Careful: parts must overlap in the picture (a blade starts inside its guard). Invented weapons use the
 *   same shapes, so an unknown shape falls back to a mace. Guns are drawn pointing right.
 */
import { makeCanvas } from '../core/utils.js';

const WOOD = '#7b5534';
const LEATHER = '#4a3021';
const BRASS = '#b08a45';
const STEEL = '#8f979f';
const DARK = '#2c2f34';

const channels = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const toHex = (rgb) =>
  '#' +
  rgb
    .map((value) =>
      Math.max(0, Math.min(255, Math.round(value)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const mix = (a, b, amount) => {
  const from = channels(a);
  const to = channels(b);
  return toHex(from.map((value, i) => value + (to[i] - value) * amount));
};
/** The weapon's colour as a real metal: mostly steel with a tint. */
const asMetal = (hex) => mix(hex, STEEL, 0.42);

/** Drawing helpers on a 100 x 100 grid. A gradient always runs across a part, from lit left to dark right. */
function makePen(context) {
  const across = (x0, x1, stops) => {
    const gradient = context.createLinearGradient(x0, 0, x1, 0);
    stops.forEach(([at, color]) => gradient.addColorStop(at, color));
    return gradient;
  };
  const metalFill = (hex, x0, x1) =>
    across(x0, x1, [
      [0, mix(hex, '#ffffff', 0.38)],
      [0.3, mix(hex, '#000000', 0.06)],
      [0.52, mix(hex, '#000000', 0.26)],
      [0.56, mix(hex, '#ffffff', 0.25)],
      [1, mix(hex, '#000000', 0.45)],
    ]);
  const roundFill = (hex, x0, x1) =>
    across(x0, x1, [
      [0, mix(hex, '#000000', 0.25)],
      [0.35, mix(hex, '#ffffff', 0.2)],
      [1, mix(hex, '#000000', 0.45)],
    ]);
  const shape = (points, fill) => {
    context.fillStyle = fill;
    context.beginPath();
    points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.closePath();
    context.fill();
  };
  const metal = (hex, points) => {
    const xs = points.map(([x]) => x);
    shape(points, metalFill(hex, Math.min(...xs), Math.max(...xs)));
  };
  const rod = (hex, x, top, bottom, width) => {
    context.fillStyle = roundFill(hex, x - width / 2, x + width / 2);
    context.fillRect(x - width / 2, top, width, bottom - top);
  };
  const ball = (hex, x, y, radius) => {
    const gradient = context.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.4,
      radius * 0.1,
      x,
      y,
      radius,
    );
    gradient.addColorStop(0, mix(hex, '#ffffff', 0.6));
    gradient.addColorStop(0.45, hex);
    gradient.addColorStop(1, mix(hex, '#000000', 0.5));
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, 7);
    context.fill();
  };
  const curve = (hex, width, draw) => {
    context.lineCap = 'round';
    for (const [inset, color] of [
      [0, mix(hex, '#000000', 0.35)],
      [0.45, hex],
      [0.78, mix(hex, '#ffffff', 0.35)],
    ]) {
      context.strokeStyle = color;
      context.lineWidth = width * (1 - inset);
      context.beginPath();
      draw(context);
      context.stroke();
    }
  };
  /** Grip, pommel and guard of a sword. The blade must start at or below y = 68. */
  const hilt = (guardHex, guardWidth, guardHeight = 7) => {
    rod(LEATHER, 50, 70, 94, 8);
    ball(guardHex, 50, 94, 5.5);
    context.fillStyle = metalFill(guardHex, 50 - guardWidth / 2, 50 + guardWidth / 2);
    context.fillRect(50 - guardWidth / 2, 66, guardWidth, guardHeight);
  };
  return { context, shape, metal, rod, ball, curve, hilt, metalFill };
}

/** Lightning caught in a splinter of Sparkstone: a white-hot line in a coloured glow. */
function drawBolt({ context }, glow, points) {
  for (const [hex, width] of [
    [glow, 4.5],
    ['#f2feff', 1.8],
  ]) {
    context.strokeStyle = hex;
    context.lineWidth = width;
    context.lineCap = 'butt';
    context.lineJoin = 'miter';
    context.beginPath();
    points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.stroke();
  }
}
const SPARK_GLASS = '#30355e';
const COPPER = '#b5713c';

const DRAW = {
  blade(pen, c) {
    pen.metal(c, [
      [44, 71],
      [44, 14],
      [50, 4],
      [56, 14],
      [56, 71],
    ]);
    pen.hilt(BRASS, 28);
  },
  short(pen, c) {
    pen.metal(c, [
      [44.5, 71],
      [44.5, 34],
      [50, 22],
      [55.5, 34],
      [55.5, 71],
    ]);
    pen.hilt(STEEL, 22, 6);
  },
  big(pen, c) {
    pen.metal(c, [
      [40, 71],
      [39, 16],
      [50, 2],
      [61, 16],
      [60, 71],
    ]);
    pen.hilt(STEEL, 38, 8);
  },
  thin(pen, c) {
    pen.metal(c, [
      [47, 71],
      [47.5, 12],
      [50, 2],
      [52.5, 12],
      [53, 71],
    ]);
    pen.hilt(BRASS, 22, 6);
  },
  /** Splinters of dark glass on both sides of a copper clamp, with a bolt running through them. */
  sparkpick(pen, c) {
    const stone = SPARK_GLASS;
    pen.rod('#c9b48c', 50, 22, 97, 7);
    pen.rod(LEATHER, 50, 74, 90, 9);
    pen.metal(stone, [
      [52, 14],
      [38, 9],
      [24, 17],
      [6, 44],
      [22, 33],
      [27, 38],
      [36, 28],
      [52, 33],
    ]);
    pen.metal(stone, [
      [48, 14],
      [60, 5],
      [66, 14],
      [80, 13],
      [96, 30],
      [79, 27],
      [70, 35],
      [62, 28],
      [48, 33],
    ]);
    drawBolt(pen, c, [
      [12, 36],
      [25, 24],
      [31, 29],
      [40, 18],
      [50, 25],
      [59, 14],
      [66, 24],
      [76, 18],
      [90, 26],
    ]);
    pen.metal(COPPER, [
      [44, 9],
      [56, 9],
      [57, 17],
      [54, 40],
      [46, 40],
      [43, 17],
    ]);
    pen.ball(c, 50, 22, 4.5);
  },
  /** One long chipped splinter in a copper guard. */
  sparksword(pen, c) {
    pen.metal(SPARK_GLASS, [
      [43, 71],
      [40, 52],
      [43, 45],
      [39, 28],
      [44, 17],
      [52, 2],
      [57, 20],
      [61, 32],
      [57, 43],
      [60, 56],
      [57, 71],
    ]);
    drawBolt(pen, c, [
      [50, 68],
      [46, 56],
      [54, 46],
      [46, 34],
      [54, 24],
      [51, 9],
    ]);
    pen.hilt(COPPER, 32, 7);
    pen.ball(c, 50, 69.5, 4);
  },
  /** A leaf of dark glass bound to a pale shaft with copper. */
  sparkspear(pen, c) {
    pen.rod('#c9b48c', 50, 30, 98, 6);
    pen.metal(SPARK_GLASS, [
      [46, 38],
      [37, 26],
      [43, 14],
      [51, 1],
      [57, 13],
      [63, 25],
      [54, 38],
    ]);
    drawBolt(pen, c, [
      [50, 35],
      [45, 26],
      [55, 18],
      [51, 6],
    ]);
    pen.rod(COPPER, 50, 34, 44, 10);
    pen.rod(LEATHER, 50, 62, 74, 8);
    pen.ball(c, 50, 39, 3.5);
  },
  /** A blade grown out of clear ice, with a splinter on each side. */
  icesword(pen, c) {
    for (const side of [-1, 1]) {
      pen.metal(mix(c, '#ffffff', 0.35), [
        [50 + side * 2, 70],
        [50 + side * 17, 44],
        [50 + side * 9, 50],
        [50 + side * 5, 40],
      ]);
    }
    pen.metal(c, [
      [43, 71],
      [42, 24],
      [50, 2],
      [58, 24],
      [57, 71],
    ]);
    pen.rod('#f2fdff', 50, 16, 66, 3);
    pen.hilt('#4f8fc4', 34, 7);
  },
  icepick(pen, c) {
    pen.rod('#4f8fc4', 50, 20, 97, 8);
    pen.metal(c, [
      [50, 8],
      [28, 13],
      [6, 40],
      [28, 28],
      [50, 30],
      [72, 28],
      [94, 40],
      [72, 13],
    ]);
    pen.ball('#f2fdff', 50, 20, 6);
  },
  /** Roots twisted into a blade, with lit seeds. */
  rootsword(pen, c) {
    const root = '#5a3a26';
    pen.metal(root, [
      [42, 71],
      [38, 50],
      [43, 36],
      [40, 22],
      [52, 2],
      [60, 24],
      [56, 38],
      [62, 52],
      [58, 71],
    ]);
    pen.curve(c, 5, (p) => {
      p.moveTo(50, 70);
      p.bezierCurveTo(34, 54, 66, 40, 48, 26);
      p.quadraticCurveTo(46, 16, 52, 8);
    });
    pen.ball('#ffb84a', 43, 52, 3.5);
    pen.ball('#ffb84a', 56, 34, 3);
    pen.hilt(c, 34, 8);
  },
  rootpick(pen, c) {
    pen.rod('#5a3a26', 50, 18, 97, 9);
    pen.curve('#5a3a26', 11, (p) => {
      p.moveTo(8, 40);
      p.bezierCurveTo(24, 10, 76, 10, 92, 40);
    });
    pen.curve(c, 4, (p) => {
      p.moveTo(12, 36);
      p.bezierCurveTo(28, 8, 72, 16, 88, 36);
    });
    pen.ball('#ffb84a', 50, 19, 6);
  },
  /** A green blade full of thorns, with a flower for a guard. */
  thornsword(pen, c) {
    for (const [y, side] of [
      [58, -1],
      [50, 1],
      [40, -1],
      [32, 1],
      [22, -1],
    ]) {
      pen.metal('#d63a68', [
        [50 + side * 4, y + 6],
        [50 + side * 18, y - 5],
        [50 + side * 4, y - 3],
      ]);
    }
    pen.metal(c, [
      [44, 71],
      [43, 26],
      [50, 2],
      [57, 26],
      [56, 71],
    ]);
    pen.hilt('#3f5a2c', 22, 6);
    for (const [x, y] of [
      [40, 70],
      [60, 70],
      [50, 62],
      [50, 78],
    ]) {
      pen.ball('#e56f9c', x, y, 7);
    }
    pen.ball('#ffe28a', 50, 70, 5);
  },
  thornpick(pen, c) {
    pen.rod('#6b4a2c', 50, 18, 97, 8);
    pen.metal(c, [
      [50, 10],
      [30, 12],
      [6, 42],
      [30, 27],
      [50, 30],
      [70, 27],
      [94, 42],
      [70, 12],
    ]);
    for (const x of [26, 74]) {
      pen.metal('#d63a68', [
        [x - 5, 17],
        [x, 3],
        [x + 5, 17],
      ]);
    }
    pen.ball('#e56f9c', 50, 20, 8);
    pen.ball('#ffe28a', 50, 20, 4);
  },
  /** A fist of ice on a bone, bound with fur. */
  apemaul(pen, c) {
    pen.rod('#d9cfb4', 50, 40, 97, 9);
    pen.ball('#d9cfb4', 50, 95, 7);
    pen.context.fillStyle = '#56697a';
    pen.context.fillRect(40, 44, 20, 12);
    pen.metal(c, [
      [18, 18],
      [32, 8],
      [68, 8],
      [82, 18],
      [84, 36],
      [70, 48],
      [30, 48],
      [16, 36],
    ]);
    for (const x of [26, 42, 58, 74]) {
      pen.ball(mix(c, '#ffffff', 0.35), x, 20, 9);
    }
    for (const [x, y] of [
      [14, 6],
      [50, 0],
      [86, 6],
    ]) {
      pen.metal('#e9fbff', [
        [x, y],
        [x + 6, y + 18],
        [x - 6, y + 18],
      ]);
    }
  },
  shield(pen, c) {
    const outline = (inset) => [
      [16 + inset, 8 + inset],
      [50, 2 + inset],
      [84 - inset, 8 + inset],
      [84 - inset, 56],
      [50, 98 - inset * 1.4],
      [16 + inset, 56],
    ];
    pen.metal('#8f979f', outline(0));
    pen.metal(c, outline(7));
    pen.rod('#8a9a35', 50, 10, 84, 7);
    pen.context.fillStyle = '#8a9a35';
    pen.context.fillRect(23, 34, 54, 7);
    pen.ball('#ffb84a', 50, 38, 11);
    for (const [x, y] of [
      [24, 16],
      [76, 16],
      [24, 54],
      [76, 54],
    ]) {
      pen.ball('#8f979f', x, y, 4);
    }
  },
  /** Two jaws on a stem with leaves. */
  snapjaw(pen, c) {
    pen.curve('#3f6826', 8, (p) => {
      p.moveTo(50, 97);
      p.bezierCurveTo(40, 80, 60, 66, 50, 46);
    });
    for (const side of [-1, 1]) {
      pen.metal('#5f9a3a', [
        [50, 80],
        [50 + side * 14, 64],
        [50 + side * 32, 66],
        [50 + side * 18, 78],
      ]);
      pen.metal(c, [
        [50, 54],
        [50 + side * 26, 44],
        [50 + side * 38, 22],
        [50 + side * 30, 3],
        [50 + side * 16, 24],
        [50, 42],
      ]);
      pen.metal('#d63a68', [
        [50, 50],
        [50 + side * 20, 36],
        [50 + side * 28, 10],
        [50 + side * 13, 28],
        [50, 41],
      ]);
      for (const [x, y] of [
        [25, 12],
        [18, 24],
        [10, 34],
      ]) {
        pen.metal('#efe9d2', [
          [50 + side * (x + 3), y - 4],
          [50 + side * (x - 9), y + 1],
          [50 + side * (x + 1), y + 6],
        ]);
      }
    }
  },
  /** An axe blade and a point of ice on a long pole. */
  halberdice(pen, c) {
    pen.rod('#5b7486', 46, 14, 98, 7);
    pen.metal('#e9fbff', [
      [46, 0],
      [53, 24],
      [39, 24],
    ]);
    pen.metal(c, [
      [46, 24],
      [66, 14],
      [86, 8],
      [92, 32],
      [84, 56],
      [66, 46],
      [46, 42],
    ]);
    pen.metal('#e9fbff', [
      [80, 10],
      [96, 6],
      [98, 32],
      [88, 60],
      [86, 32],
    ]);
    pen.metal(c, [
      [46, 26],
      [18, 32],
      [46, 40],
    ]);
  },
  /** A flower of ice with a light in it. */
  breathbloom(pen, c) {
    pen.curve('#3f6f96', 8, (p) => {
      p.moveTo(50, 97);
      p.quadraticCurveTo(42, 74, 50, 44);
    });
    for (const [x, y, wide] of [
      [8, 26, 12],
      [92, 26, 12],
      [26, 4, 12],
      [74, 4, 12],
      [50, -2, 13],
    ]) {
      pen.metal(x === 50 ? '#e9fbff' : c, [
        [50 - wide, 48],
        [x, y],
        [50 + wide, 48],
        [50, 60],
      ]);
    }
    pen.ball('#7df3ff', 50, 44, 11);
    pen.metal('#8fd0ee', [
      [48, 82],
      [22, 66],
      [30, 82],
    ]);
  },
  /** A fist of rotten wood with a mushroom on it. */
  rotfist(pen, c) {
    pen.rod('#3b2f28', 50, 50, 97, 13);
    pen.metal(c, [
      [22, 24],
      [34, 14],
      [70, 14],
      [80, 26],
      [80, 50],
      [68, 62],
      [32, 62],
      [20, 48],
    ]);
    for (const x of [28, 42, 57, 71]) {
      pen.ball('#7a5a40', x, 24, 9);
    }
    pen.rod('#efe9d2', 34, 6, 18, 6);
    pen.metal('#c9622e', [
      [18, 10],
      [26, 0],
      [42, 0],
      [50, 10],
    ]);
    pen.ball('#ffb84a', 60, 44, 6);
    pen.context.fillStyle = '#8a9a35';
    pen.context.fillRect(20, 54, 60, 7);
    pen.context.fillRect(26, 58, 7, 14);
    pen.context.fillRect(62, 58, 7, 20);
  },
  /** A bulb with a row of teeth, and roots under it. */
  mawbulb(pen, c) {
    for (const x of [28, 42, 58, 72]) {
      pen.curve('#4a3021', 5, (p) => {
        p.moveTo(50, 66);
        p.quadraticCurveTo(x, 78, x - 3, 97);
      });
    }
    pen.ball(c, 50, 44, 32);
    pen.metal('#8a9a35', [
      [40, 18],
      [28, 0],
      [50, 10],
      [70, 0],
      [60, 18],
    ]);
    pen.context.fillStyle = '#2a120c';
    pen.context.fillRect(24, 42, 52, 14);
    for (let i = 0; i < 5; i++) {
      const x = 29 + i * 10.5;
      for (const [y, tip] of [
        [41, 50],
        [57, 49],
      ]) {
        pen.metal('#efe9d2', [
          [x - 5, y],
          [x + 5, y],
          [x, tip],
        ]);
      }
    }
    pen.ball('#ffb84a', 38, 30, 5);
    pen.ball('#ffb84a', 62, 30, 5);
  },
  /** Two gloves of vines with thorns. */
  bramblefists(pen, c) {
    for (const [x, y] of [
      [32, 58],
      [68, 40],
    ]) {
      pen.rod('#5a4030', x, y, y + 38, 18);
      for (const side of [-1, 0, 1]) {
        pen.metal('#d63a68', [
          [x + side * 12 - 5, y - 14],
          [x + side * 14, y - 38],
          [x + side * 12 + 5, y - 14],
        ]);
      }
      pen.ball(c, x, y, 20);
      pen.context.fillStyle = '#6cb95c';
      pen.context.fillRect(x - 17, y + 2, 34, 6);
      pen.context.fillRect(x - 11, y + 20, 22, 6);
    }
  },
  /** A lance out of a rose, with a vine around it. */
  roselance(pen, c) {
    pen.rod('#4d8230', 50, 70, 98, 8);
    pen.metal(c, [
      [50, 0],
      [60, 68],
      [40, 68],
    ]);
    pen.curve('#4d8230', 4, (p) => {
      p.moveTo(42, 64);
      p.quadraticCurveTo(66, 56, 46, 44);
      p.quadraticCurveTo(38, 36, 54, 28);
    });
    for (const [x, y] of [
      [30, 66],
      [70, 66],
      [36, 78],
      [64, 78],
      [50, 62],
    ]) {
      pen.ball('#d63a68', x, y, 11);
    }
    pen.ball('#f7b3cd', 50, 71, 10);
    pen.ball('#ffd75e', 50, 71, 5);
  },
  axe(pen, c) {
    pen.rod(WOOD, 46, 8, 96, 8);
    pen.metal(c, [
      [42, 14],
      [58, 14],
      [76, 6],
      [84, 26],
      [76, 46],
      [58, 36],
      [42, 36],
    ]);
    pen.rod(DARK, 46, 13, 37, 9);
  },
  hammer(pen, c) {
    pen.rod(WOOD, 50, 20, 96, 8);
    pen.metal(c, [
      [22, 10],
      [78, 10],
      [80, 14],
      [80, 34],
      [78, 38],
      [22, 38],
      [20, 34],
      [20, 14],
    ]);
    pen.rod(DARK, 50, 8, 40, 12);
  },
  mace(pen, c) {
    pen.rod(WOOD, 50, 30, 96, 8);
    for (const [x, y] of [
      [50, 4],
      [31, 12],
      [69, 12],
      [28, 30],
      [72, 30],
    ]) {
      pen.metal(c, [
        [50 + (x - 50) * 0.4 - 5, 24],
        [x, y],
        [50 + (x - 50) * 0.4 + 5, 24],
      ]);
    }
    pen.ball(c, 50, 24, 16);
    pen.rod(LEATHER, 50, 76, 96, 9);
  },
  pole(pen, c) {
    pen.rod(WOOD, 50, 22, 98, 6);
    pen.metal(c, [
      [44, 27],
      [43, 18],
      [50, 2],
      [57, 18],
      [56, 27],
    ]);
    pen.rod(BRASS, 50, 24, 30, 9);
  },
  fork(pen, c) {
    pen.rod(WOOD, 50, 36, 98, 7);
    pen.metal(c, [
      [46, 42],
      [46, 4],
      [50, 0],
      [54, 4],
      [54, 42],
    ]);
    pen.metal(c, [
      [27, 34],
      [27, 12],
      [30, 6],
      [34, 12],
      [34, 28],
      [66, 28],
      [66, 12],
      [70, 6],
      [73, 12],
      [73, 34],
    ]);
    pen.rod(BRASS, 50, 33, 45, 11);
  },
  scythe(pen, c) {
    pen.rod(WOOD, 40, 8, 98, 7);
    pen.metal(c, [
      [34, 10],
      [58, 8],
      [78, 16],
      [92, 36],
      [76, 26],
      [58, 21],
      [34, 23],
    ]);
    pen.rod(DARK, 40, 8, 25, 9);
  },
  fish(pen, c) {
    pen.shape(
      [
        [50, 74],
        [30, 96],
        [50, 90],
        [70, 96],
      ],
      mix(c, '#000000', 0.3),
    );
    pen.metal(c, [
      [50, 2],
      [66, 18],
      [70, 42],
      [60, 68],
      [52, 84],
      [48, 84],
      [40, 68],
      [30, 42],
      [34, 18],
    ]);
    pen.shape(
      [
        [42, 34],
        [58, 38],
        [44, 52],
      ],
      mix(c, '#000000', 0.25),
    );
    pen.ball('#f2f0e6', 58, 18, 4);
    pen.ball('#15181c', 58.5, 18, 2);
  },
  bow(pen, c) {
    pen.curve('#d8d2c2', 1.8, (p) => {
      p.moveTo(34, 5);
      p.lineTo(34, 95);
    });
    pen.curve(mix(c, WOOD, 0.4), 7, (p) => {
      p.moveTo(33, 5);
      p.bezierCurveTo(50, 12, 68, 26, 66, 50);
      p.bezierCurveTo(68, 74, 50, 88, 33, 95);
    });
    pen.rod(LEATHER, 66, 40, 60, 9);
  },
  gun(pen, c) {
    const body = asMetal(c);
    const flat = (hex, x, y, width, height) => {
      const gradient = pen.context.createLinearGradient(0, y, 0, y + height);
      gradient.addColorStop(0, mix(hex, '#ffffff', 0.4));
      gradient.addColorStop(0.4, hex);
      gradient.addColorStop(1, mix(hex, '#000000', 0.45));
      pen.context.fillStyle = gradient;
      pen.context.fillRect(x, y, width, height);
    };
    pen.shape(
      [
        [22, 52],
        [40, 52],
        [34, 84],
        [18, 84],
      ],
      LEATHER,
    );
    flat(DARK, 40, 54, 4, 14);
    flat(DARK, 40, 65, 14, 4);
    flat(DARK, 60, 38, 36, 12);
    flat(body, 14, 32, 58, 24);
    flat(mix(body, '#000000', 0.35), 30, 24, 26, 10);
    flat(body, 88, 35, 8, 18);
    pen.ball(c, 46, 44, 6);
  },
  claw(pen, c) {
    for (const x of [28, 50, 72]) {
      pen.metal(c, [
        [x - 5, 72],
        [x - 5, 30],
        [x + 3, 8],
        [x + 5, 30],
        [x + 5, 72],
      ]);
    }
    pen.shape(
      [
        [18, 64],
        [82, 64],
        [80, 88],
        [20, 88],
      ],
      LEATHER,
    );
    pen.shape(
      [
        [18, 64],
        [82, 64],
        [82, 69],
        [18, 69],
      ],
      mix(LEATHER, '#ffffff', 0.2),
    );
  },
  disc(pen, c) {
    pen.rod(LEATHER, 50, 58, 97, 9);
    pen.ball(c, 50, 36, 32);
    pen.ball(mix(c, '#000000', 0.18), 50, 36, 24);
    pen.ball(STEEL, 50, 36, 7);
  },
  orb(pen, c) {
    pen.ball(c, 50, 50, 32);
  },
  book(pen, c) {
    pen.shape(
      [
        [22, 14],
        [78, 14],
        [78, 88],
        [22, 88],
      ],
      mix(c, '#000000', 0.25),
    );
    pen.shape(
      [
        [72, 18],
        [82, 18],
        [82, 84],
        [72, 84],
      ],
      '#e6dcc2',
    );
    pen.metal(mix(c, '#5a3a24', 0.3), [
      [18, 12],
      [74, 12],
      [74, 86],
      [18, 86],
    ]);
    pen.ball(BRASS, 46, 48, 11);
    pen.rod(mix(c, '#000000', 0.45), 21, 12, 86, 6);
  },
  tool(pen, c) {
    pen.metal(STEEL, [
      [40, 46],
      [30, 22],
      [36, 6],
      [44, 10],
      [48, 34],
      [52, 34],
      [56, 10],
      [64, 6],
      [70, 22],
      [60, 46],
    ]);
    pen.metal(STEEL, [
      [62, 44],
      [84, 26],
      [90, 30],
      [68, 56],
    ]);
    pen.metal(STEEL, [
      [38, 44],
      [14, 34],
      [12, 41],
      [34, 56],
    ]);
    pen.shape(
      [
        [34, 42],
        [48, 42],
        [48, 94],
        [36, 94],
      ],
      mix(c, '#ffffff', 0.12),
    );
    pen.shape(
      [
        [52, 42],
        [66, 42],
        [64, 94],
        [52, 94],
      ],
      mix(c, '#000000', 0.18),
    );
    pen.shape(
      [
        [46, 42],
        [54, 42],
        [54, 90],
        [46, 90],
      ],
      mix(c, '#000000', 0.5),
    );
    pen.ball(STEEL, 50, 45, 6);
  },
  paddle(pen, c) {
    pen.rod(c, 50, 34, 94, 6);
    pen.shape(
      [
        [40, 40],
        [36, 24],
        [38, 6],
        [50, 2],
        [62, 6],
        [64, 24],
        [60, 40],
        [52, 46],
        [48, 46],
      ],
      c,
    );
    pen.rod(mix(c, '#000000', 0.2), 50, 6, 44, 4);
    pen.rod(c, 50, 90, 96, 18);
  },
  staff(pen, c) {
    pen.rod(WOOD, 50, 26, 98, 7);
    pen.curve(WOOD, 5, (p) => {
      p.moveTo(50, 40);
      p.quadraticCurveTo(28, 26, 38, 8);
      p.moveTo(50, 40);
      p.quadraticCurveTo(72, 26, 62, 8);
    });
    pen.ball(c, 50, 20, 13);
  },
};
/** Shapes whose colour is not metal. */
const PLAIN = [
  'sparkpick',
  'sparksword',
  'sparkspear',
  'icesword',
  'icepick',
  'rootsword',
  'rootpick',
  'thornsword',
  'thornpick',
  'apemaul',
  'shield',
  'snapjaw',
  'halberdice',
  'breathbloom',
  'rotfist',
  'mawbulb',
  'bramblefists',
  'roselance',
  'tool',
  'paddle',
  'fish',
  'bow',
  'gun',
  'orb',
  'book',
  'staff',
];

/** Draw a weapon record on a square canvas of `size` pixels. */
export function paintWeapon(weapon, size) {
  const canvas = makeCanvas(size);
  const context = canvas.getContext('2d');
  context.scale(size / 100, size / 100);
  const draw = DRAW[weapon.shape] || DRAW.mace;
  draw(makePen(context), PLAIN.includes(weapon.shape) ? weapon.col : asMetal(weapon.col));
  return canvas;
}

const toLinear = (value) => Math.pow(value / 255, 2.2);

/** One mesh, 1 unit tall, centred, tip up and facing the viewer. */
export function buildWeaponMesh(weapon, realistic) {
  const size = realistic ? 112 : 32;
  const data = paintWeapon(weapon, size).getContext('2d').getImageData(0, 0, size, size).data;
  const filled = (x, y) => x >= 0 && y >= 0 && x < size && y < size && data[(y * size + x) * 4 + 3] > 110;
  const positions = [];
  const colors = [];
  const normals = [];
  const at = (x, y) => [x / size - 0.5, 0.5 - y / size];
  const quad = (corners, normal, rgb, brightness) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]);
      normals.push(...(Array.isArray(normal[0]) ? normal[i] : normal));
      colors.push(rgb[0] * brightness, rgb[1] * brightness, rgb[2] * brightness);
    }
  };

  // Distance of every pixel to the outline, which gives the realistic model its rounded thickness.
  const depth = new Float32Array((size + 1) * (size + 1));
  if (realistic) {
    const reach = 7;
    for (let y = 0; y <= size; y++) {
      for (let x = 0; x <= size; x++) {
        let nearest = reach;
        for (let dy = -reach; dy < reach; dy++) {
          for (let dx = -reach; dx < reach; dx++) {
            if (!filled(x + dx, y + dy)) {
              nearest = Math.min(nearest, Math.hypot(dx + 0.5, dy + 0.5));
            }
          }
        }
        const t = Math.max(0, nearest - 0.7) / reach;
        depth[y * (size + 1) + x] = Math.sqrt(1 - (1 - t) * (1 - t)) * 0.042;
      }
    }
  }
  const flat = 0.032;
  const depthAt = (x, y) =>
    realistic ? depth[Math.max(0, Math.min(size, y)) * (size + 1) + Math.max(0, Math.min(size, x))] : flat;
  const normalAt = (x, y, side) => {
    const slopeX = (depthAt(x - 1, y) - depthAt(x + 1, y)) * size * 0.5;
    const slopeY = (depthAt(x, y + 1) - depthAt(x, y - 1)) * size * 0.5;
    const length = Math.hypot(slopeX, slopeY, 1);
    return [slopeX / length, slopeY / length, side / length];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!filled(x, y)) {
        continue;
      }
      const pixel = (y * size + x) * 4;
      const rgb = [toLinear(data[pixel]), toLinear(data[pixel + 1]), toLinear(data[pixel + 2])];
      const corners = [
        [x, y + 1],
        [x + 1, y + 1],
        [x + 1, y],
        [x, y],
      ];
      const front = corners.map(([cx, cy]) => [...at(cx, cy), depthAt(cx, cy)]);
      const back = corners.map(([cx, cy]) => [...at(cx, cy), -depthAt(cx, cy)]).reverse();
      if (realistic) {
        quad(
          front,
          corners.map(([cx, cy]) => normalAt(cx, cy, 1)),
          rgb,
          1,
        );
        quad(back, corners.map(([cx, cy]) => normalAt(cx, cy, -1)).reverse(), rgb, 1);
        continue;
      }
      quad(front, [0, 0, 1], rgb, 1);
      quad(back, [0, 0, -1], rgb, 0.9);
      const [left, top] = at(x, y);
      const [right, bottom] = at(x + 1, y + 1);
      const z = flat;
      if (!filled(x - 1, y)) {
        quad(
          [
            [left, bottom, -z],
            [left, bottom, z],
            [left, top, z],
            [left, top, -z],
          ],
          [-1, 0, 0],
          rgb,
          0.8,
        );
      }
      if (!filled(x + 1, y)) {
        quad(
          [
            [right, bottom, z],
            [right, bottom, -z],
            [right, top, -z],
            [right, top, z],
          ],
          [1, 0, 0],
          rgb,
          0.7,
        );
      }
      if (!filled(x, y - 1)) {
        quad(
          [
            [left, top, z],
            [right, top, z],
            [right, top, -z],
            [left, top, -z],
          ],
          [0, 1, 0],
          rgb,
          1,
        );
      }
      if (!filled(x, y + 1)) {
        quad(
          [
            [left, bottom, -z],
            [right, bottom, -z],
            [right, bottom, z],
            [left, bottom, z],
          ],
          [0, -1, 0],
          rgb,
          0.55,
        );
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = realistic
    ? new THREE.MeshPhongMaterial({
        vertexColors: true,
        shininess: 60,
        specular: '#8a8f96',
        side: THREE.DoubleSide,
      })
    : new THREE.MeshLambertMaterial({ vertexColors: true });
  if (weapon.shape.startsWith('spark')) {
    // A faint light of its own at night. Too much shine would hide the bolt in it.
    material.emissive.set('#02070a');
    material.specular?.set('#2a2c30');
  }
  return new THREE.Mesh(geometry, material);
}
