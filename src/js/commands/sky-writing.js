/*
 * Writing a word in the sky with blocks.
 *
 * What: in the dream world, a wish the game cannot build is spelled out in big rainbow letters.
 * How: the word is drawn with the browser's font onto a tiny hidden canvas; every dark enough pixel
 *   becomes one block on a vertical wall 14 blocks in front of the speaker, coloured in bands.
 *   letterPixels() is shared with the Snowcrown power, which writes words in snow.
 * Exports: writeWordInSky, letterPixels.
 * Careful: at most nine letters fit. The result depends on the browser's default sans-serif font, so
 *   letters can look slightly different between devices. The build can be undone.
 */
import { WORLD_TOP } from '../core/constants.js';
import { makeCanvas } from '../core/utils.js';
import { RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, PINK } from '../data/blocks.js';
import { voxelIndex, inWorld } from '../world/voxels.js';
import { placeWithUndo } from '../world/edits.js';

const CANVAS_WIDTH = 120;
const CANVAS_HEIGHT = 16;
const BAND_COLORS = [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, PINK];

/** The filled pixels of a word as [column from the middle, height above the bottom row, column]. */
export function letterPixels(word) {
  const canvas = makeCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.font = 'bold 13px sans-serif';
  context.textBaseline = 'middle';
  word = word.slice(0, 9).toUpperCase();
  context.fillText(word, 1, 9);
  const width = Math.min(86, Math.ceil(context.measureText(word).width) + 2);
  const pixels = context.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT).data;
  const filled = [];
  for (let column = 0; column < width; column++) {
    for (let row = 0; row < CANVAS_HEIGHT; row++) {
      if (pixels[(row * CANVAS_WIDTH + column) * 4 + 3] > 110) {
        filled.push([column - width / 2, 14 - row, column]);
      }
    }
  }
  return filled;
}

export function writeWordInSky(word, speaker) {
  const forwardX = Math.sin(speaker.yaw);
  const forwardZ = Math.cos(speaker.yaw);
  const facesAlongZ = Math.abs(forwardX) < Math.abs(forwardZ);
  // Mirror the text when needed so it reads left to right from where the speaker stands.
  const readingDirection = facesAlongZ ? -Math.sign(forwardZ) : Math.sign(forwardX);
  const baseX = Math.round(speaker.p.x + (facesAlongZ ? 0 : Math.sign(forwardX) * 14));
  const baseZ = Math.round(speaker.p.z + (facesAlongZ ? Math.sign(forwardZ) * 14 : 0));
  const baseY = Math.min(WORLD_TOP - 15, Math.floor(speaker.p.y) + 3);

  const edits = [];
  for (const [fromMiddle, up, column] of letterPixels(word)) {
    const offset = Math.round(fromMiddle * readingDirection);
    const x = facesAlongZ ? baseX + offset : baseX;
    const z = facesAlongZ ? baseZ : baseZ + offset;
    const y = baseY + up;
    if (inWorld(x, y, z)) {
      edits.push([voxelIndex(x, y, z), BAND_COLORS[Math.floor(column / 8) % 7]]);
    }
  }
  placeWithUndo(edits);
}
