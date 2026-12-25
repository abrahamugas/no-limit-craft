/*
 * Item icons.
 *
 * What: draws the small picture for any item key (hotbar, Items screen, chests).
 * How: a fresh 32 x 32 canvas per icon. Blocks paint their pixel face once and keep it; weapons draw
 *   the same picture their model is made of, tilted; suits draw a little chest plate; creature eggs draw a spotted egg.
 * Exports: makeIcon.
 * Careful: block icons show the top tile, except for turf and blocks with a custom box (doors,
 *   chests), which show the side because that is the recognisable face.
 */
import { makeCanvas } from '../core/utils.js';
import { BLOCKS } from '../data/blocks.js';
import { WEAPONS } from '../data/weapons.js';
import { SUITS } from '../data/suits.js';
import { CREATURES } from '../data/creatures.js';
import { paintFace } from '../world/textures.js';
import { paintWeapon } from '../entities/weapon-art.js';

/** block record -> its 16 px picture, so opening the Items screen twice is fast */
const blockPictures = new Map();
const SIDE_ICON = new Set(['turf', 'books', 'bell']);

function drawBlock(context, id) {
  const block = BLOCKS[+id];
  if (!block) {
    return;
  }
  const face = SIDE_ICON.has(block.pat) || block.box ? 0 : 1;
  let picture = blockPictures.get(block);
  if (!picture) {
    picture = makeCanvas(16);
    paintFace(picture.getContext('2d'), 0, 0, 16, +id, face);
    blockPictures.set(block, picture);
  }
  if (block.fruit) {
    context.beginPath();
    context.arc(16, 17, 12, 0, 7);
    context.clip();
  }
  context.drawImage(picture, 0, 0, 16, 16, 3, 3, 26, 26);
}

function drawWeapon(context, id) {
  const weapon = WEAPONS[id];
  context.translate(16, 16);
  context.rotate(weapon.shape === 'gun' ? 0 : 0.7);
  context.drawImage(paintWeapon(weapon, 38), -19, -19);
}

function drawSuit(context, id) {
  const suit = SUITS[id];
  context.fillStyle = suit.col;
  context.fillRect(9, 8, 14, 18);
  context.fillRect(3, 8, 26, 8);
  context.fillStyle = suit.c2 || '#0004';
  context.fillRect(9, 17, 14, 3);
  context.fillRect(3, 14, 5, 3);
  context.fillRect(24, 14, 5, 3);
  context.fillStyle = '#fff9';
  context.fillRect(11, 10, 3, 6);
}

function drawEgg(context, id) {
  const creature = CREATURES[id];
  context.fillStyle = creature.c;
  context.beginPath();
  context.ellipse(16, 17, 11, 13, 0, 0, 7);
  context.fill();
  context.fillStyle = creature.c2;
  context.fillRect(9, 20, 5, 4);
  context.fillRect(18, 9, 5, 3);
  context.fillStyle = '#1c102a';
  context.fillRect(11, 14, 3, 4);
  context.fillRect(18, 14, 3, 4);
}

export function makeIcon(itemKey) {
  const canvas = makeCanvas(32);
  const context = canvas.getContext('2d');
  canvas.className = 'ic';
  context.imageSmoothingEnabled = false;
  const id = itemKey.slice(2);
  if (itemKey[0] === 'b') {
    drawBlock(context, id);
  } else if (itemKey[0] === 'w') {
    drawWeapon(context, id);
  } else if (itemKey[0] === 'a') {
    drawSuit(context, id);
  } else {
    drawEgg(context, id);
  }
  return canvas;
}
