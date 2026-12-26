/*
 * What grows in the middle of a plant domain.
 *
 * What: a ring of hedge with four gates, giant flowers around it, vines that arch over the courtyard, and a
 *   pavilion under a hanging blossom, where the glowing heart is.
 * How: gardenCells() gives [x, y, z, block] around the middle, drawn once. world/frost-realm.js grows it and
 *   takes it away again, the same way as the ice castle. `middle` is where the pavilion stands on the z axis.
 * Exports: gardenCells.
 * Careful: stay within CASTLE_REACH of world/frost-realm.js.
 */
import { LIVEHEDGE, VINEWOOD, PETALS, SUNPETALS, GLOWBUD } from '../data/blocks.js';

const WALL = 13;
const FLOWERS = 8;
const ARCHES = 6;
const TURN = Math.PI * 2;

let garden = null;

/** A flower as tall as a house: a leaning stem, two leaves and a wide bowl of petals. */
function flower(set, angle, out, height, petals) {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  for (let y = 0; y <= height; y++) {
    const lean = out + Math.sin((y / height) * Math.PI) * 1.2;
    set(sin * lean, y, cos * lean, VINEWOOD);
    set(sin * lean + 1, y, cos * lean, y < height * 0.6 ? VINEWOOD : 0);
  }
  for (const side of [-1, 1]) {
    for (let step = 1; step <= 3; step++) {
      set(sin * out + side * cos * step, height * 0.4 + step * 0.6, cos * out - side * sin * step, LIVEHEDGE);
    }
  }
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) {
      const distance = Math.hypot(dx, dz);
      const lobe = 3 + 1.1 * Math.cos(Math.atan2(dx, dz) * 5);
      if (distance <= lobe) {
        const middle = distance < 1.5;
        set(sin * out + dx, height + 1 + Math.floor(distance / 2), cos * out + dz, middle ? GLOWBUD : petals);
      }
    }
  }
}

export function gardenCells(middle) {
  if (garden) {
    return garden;
  }
  const cells = new Map();
  const set = (x, y, z, block) => {
    const cell = [Math.round(x), Math.round(y), Math.round(z), block];
    if (block) {
      cells.set(cell.slice(0, 3).join(), cell);
    }
  };
  for (let i = 0; i < FLOWERS; i++) {
    flower(set, ((i + 0.5) / FLOWERS) * TURN, 18, 9 + ((i * 3) % 5), i % 2 ? PETALS : SUNPETALS);
  }
  // The hedge rolls up and down, with blossoms in it, and has four gates.
  for (let x = -WALL - 1; x <= WALL + 1; x++) {
    for (let z = -WALL - 1; z <= WALL + 1; z++) {
      if (Math.abs(Math.hypot(x, z) - WALL) > 0.9 || Math.min(Math.abs(x), Math.abs(z)) <= 1) {
        continue;
      }
      const top = 4 + Math.round(1.4 * Math.sin(Math.atan2(x, z) * 9));
      for (let y = 0; y <= top; y++) {
        const dot = (x * 7 + y * 5 + z * 11) % 13 === 0;
        set(x, y, z, dot ? PETALS : LIVEHEDGE);
      }
    }
  }
  // Vines climb out of the hedge and meet high above the courtyard.
  for (let i = 0; i < ARCHES; i++) {
    const angle = ((i + 0.25) / ARCHES) * TURN;
    for (let step = 0; step <= 40; step++) {
      const t = step / 40;
      const out = WALL * Math.cos((t * Math.PI) / 2);
      const y = 17 * Math.sin((t * Math.PI) / 2);
      const twist = angle + t * 0.7;
      set(Math.sin(twist) * out, y, Math.cos(twist) * out, VINEWOOD);
      set(Math.sin(twist) * out, y + 1, Math.cos(twist) * out, step % 4 ? LIVEHEDGE : PETALS);
      if (step % 10 === 5) {
        set(Math.sin(twist) * out, y - 1, Math.cos(twist) * out, GLOWBUD);
      }
    }
  }
  // The pavilion: four thorny posts under a blossom that hangs upside down.
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const distance = Math.hypot(dx, dz);
      if (distance < 3.3) {
        set(dx, 0, middle + dz, distance < 1.5 ? VINEWOOD : LIVEHEDGE);
      }
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) {
        for (let y = 1; y < 6; y++) {
          set(dx, y, middle + dz, VINEWOOD);
        }
      }
      for (let y = 0; y < 5; y++) {
        if (distance <= 3.4 - y * 0.75 && distance > 2.2 - y * 0.75) {
          set(dx, 6 + y, middle + dz, y < 1 ? SUNPETALS : PETALS);
        }
      }
    }
  }
  set(0, 11, middle, GLOWBUD);
  set(0, 1, middle, VINEWOOD);
  garden = [...cells.values()];
  return garden;
}
