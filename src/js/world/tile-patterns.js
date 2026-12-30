/*
 * Block texture patterns.
 *
 * What: flat signs and pictures drawn on top of a block's surface (arrows, faces, doors, chests, ...).
 *   Natural surfaces such as brick and bark are in relief-patterns.js.
 * How: PATTERNS maps a pattern name (a block's `pat`) to a painter. Each painter gets a brush:
 *     rect(x, y, w, h, fill)  fills a rectangle on a 16 x 16 grid, whatever the real tile size is,
 *     dark, light             the block colour shaded down and up,
 *     block                   the block record,
 *     face                    0 for a side, 1 for the top.
 * Exports: PATTERNS.
 */
const RAINBOW_BANDS = ['#ff5f7a', '#ff9436', '#ffd83d', '#3fc46a', '#3f8cff', '#a05cff'];

export const PATTERNS = {
  frame({ rect, dark, light }) {
    rect(0, 0, 16, 1, light);
    rect(0, 0, 1, 16, light);
    rect(0, 15, 16, 1, dark);
    rect(15, 0, 1, 16, dark);
    rect(3, 3, 3, 1, '#fff9');
  },
  stripe({ rect }) {
    for (let i = -16; i < 16; i += 6) {
      for (let y = 0; y < 16; y++) {
        rect(i + y, y, 3, 1, '#fff');
      }
    }
  },
  rainbow({ rect }) {
    RAINBOW_BANDS.forEach((band, i) => rect(0, i * 2.67, 16, 2.7, band));
  },
  chest({ rect, dark }) {
    rect(0, 6, 16, 1, dark);
    rect(0, 0, 16, 1, dark);
    rect(0, 15, 16, 1, dark);
    rect(6, 5, 4, 4, '#7a4a2c');
    rect(7, 6, 2, 2, '#fff4b0');
  },
  /** A chest with bands of gold and a gold lock. */
  goldchest({ rect, dark, face }) {
    rect(0, 0, 16, 1, dark);
    rect(0, 15, 16, 1, dark);
    rect(2, 0, 2, 16, '#f0c23c');
    rect(12, 0, 2, 16, '#f0c23c');
    rect(3, 0, 1, 16, '#c08f1e');
    rect(13, 0, 1, 16, '#c08f1e');
    if (face) {
      return;
    }
    rect(0, 6, 16, 1, '#f0c23c');
    rect(5, 4, 6, 6, '#f0c23c');
    rect(5, 9, 6, 1, '#c08f1e');
    rect(7, 5, 2, 2, '#3a2412');
    rect(7, 7, 2, 1, '#3a2412');
  },
  /** A workbench: nine shallow trays on top, a drawer and a strip of iron around the sides. */
  crafttable({ rect, dark, light, face }) {
    if (face) {
      rect(0, 0, 16, 1, light);
      rect(0, 15, 16, 1, dark);
      for (let i = 0; i < 9; i++) {
        const x = 1 + (i % 3) * 5;
        const y = 1 + Math.floor(i / 3) * 5;
        rect(x, y, 4, 4, '#3f2a1a');
        rect(x + 1, y + 1, 3, 3, '#6b4a2d');
      }
      return;
    }
    rect(0, 0, 16, 2, light);
    rect(0, 2, 16, 1, '#4d5259');
    rect(1, 2, 1, 1, '#b9c0c8');
    rect(14, 2, 1, 1, '#b9c0c8');
    rect(3, 5, 10, 5, dark);
    rect(4, 6, 8, 3, '#7a5533');
    rect(7, 7, 2, 1, '#c5a052');
    rect(0, 3, 2, 13, dark);
    rect(14, 3, 2, 13, dark);
  },
  door({ rect, dark }) {
    rect(0, 0, 1, 16, dark);
    rect(15, 0, 1, 16, dark);
    rect(3, 2, 10, 5, dark);
    rect(3, 9, 10, 5, dark);
    rect(12, 7, 2, 2, '#7a3f2c');
  },
  up({ rect }) {
    for (let i = 0; i < 5; i++) {
      rect(7 - i, 3 + i, 2 + i * 2, 1, '#fff');
    }
    rect(6, 8, 4, 5, '#fff');
  },
  face({ rect }) {
    rect(3, 4, 3, 3, '#4a2450');
    rect(10, 4, 3, 3, '#4a2450');
    rect(3, 9, 10, 2, '#4a2450');
    rect(5, 11, 6, 2, '#ff5f7a');
  },
  cross({ rect, block }) {
    rect(6, 2, 4, 12, block.tint || '#fff');
    rect(2, 6, 12, 4, block.tint || '#fff');
  },
  swirl({ rect }) {
    rect(2, 2, 12, 2, '#d8383f');
    rect(12, 2, 2, 12, '#d8383f');
    rect(4, 12, 10, 2, '#d8383f');
    rect(4, 6, 2, 8, '#d8383f');
    rect(4, 6, 6, 2, '#d8383f');
  },
  ring({ rect, light }) {
    rect(3, 3, 10, 10, '#26222b');
    rect(5, 5, 6, 6, light);
  },
};
