/*
 * Writing a word in the sky with blocks.
 *
 * What: in the dream world, a wish the game cannot build is spelled out in big rainbow letters.
 * How: the word is drawn with the browser's font onto a tiny hidden canvas; every dark enough pixel
 *   becomes one block on a vertical wall 14 blocks in front of the speaker, coloured in bands.
 * Exports: writeWordInSky.
 * Careful: at most nine letters fit. The result depends on the browser's default sans-serif font, so
 *   letters can look slightly different between devices. The build can be undone.
 */
import { WORLD_Y } from '../core/constants.js';
import { makeCanvas } from '../core/utils.js';
import { RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, PINK } from '../data/blocks.js';
import { voxelIndex, inWorld } from '../world/voxels.js';
import { placeWithUndo } from '../world/edits.js';

const CANVAS_WIDTH = 120;
const CANVAS_HEIGHT = 16;
const BAND_COLORS = [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, PINK];

export function writeWordInSky(word, speaker) {
  const canvas = makeCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.font = 'bold 13px sans-serif';
  context.textBaseline = 'middle';
  word = word.slice(0, 9).toUpperCase();
  context.fillText(word, 1, 9);
  const width = Math.min(86, Math.ceil(context.measureText(word).width) + 2);
  const pixels = context.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT).data;

  const forwardX = Math.sin(speaker.yaw);
  const forwardZ = Math.cos(speaker.yaw);
  const facesAlongZ = Math.abs(forwardX) < Math.abs(forwardZ);
  // Mirror the text when needed so it reads left to right from where the speaker stands.
  const readingDirection = facesAlongZ ? -Math.sign(forwardZ) : Math.sign(forwardX);
  const baseX = Math.round(speaker.p.x + (facesAlongZ ? 0 : Math.sign(forwardX) * 14));
  const baseZ = Math.round(speaker.p.z + (facesAlongZ ? Math.sign(forwardZ) * 14 : 0));
  const baseY = Math.min(WORLD_Y - 15, Math.floor(speaker.p.y) + 3);

  const edits = [];
  for (let column = 0; column < width; column++) {
    for (let row = 0; row < CANVAS_HEIGHT; row++) {
      const alpha = pixels[(row * CANVAS_WIDTH + column) * 4 + 3];
      if (alpha > 110) {
        const offset = Math.round((column - width / 2) * readingDirection);
        const x = facesAlongZ ? baseX + offset : baseX;
        const z = facesAlongZ ? baseZ : baseZ + offset;
        const y = baseY + 14 - row;
        if (inWorld(x, y, z)) {
          edits.push([voxelIndex(x, y, z), BAND_COLORS[Math.floor(column / 8) % 7]]);
        }
      }
    }
  }
  placeWithUndo(edits);
}
