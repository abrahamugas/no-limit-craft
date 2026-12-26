/*
 * The crafting table's screen.
 *
 * What: nine crafting spots, what they make, the materials the player has, and every shape there is.
 * How: pick a material, then click spots to put it there; clicking a filled spot empties it. Clicking a
 *   shape in the list fills the table with it. What the player doesn't have yet is shown faintly, so the
 *   shape can still be read. Everything is redrawn after each click from `spots`, `faint` and `chosen`.
 *   What a shape makes and what it costs is worked out in player/crafting.js.
 * Exports: openCraftingTable.
 * Careful: nothing leaves the bag until "Make it" is clicked. Buttons keep the keyboard focus across a
 *   redraw through their data-spot, so the table also works without a mouse.
 */
import { el } from '../core/utils.js';
import { tone } from '../core/audio.js';
import { RECIPES } from '../data/recipes.js';
import { canBuild } from '../ranks.js';
import { itemName } from '../player/inventory.js';
import { SPOTS, canFill, craft, fillFor, findRecipe, itemsOwned, materialKeys } from '../player/crafting.js';
import { makeIcon } from './icons.js';
import { say } from './log.js';
import { showModal, backButton } from './modal.js';

/** Item keys on the table. */
let spots = [];
/** Item keys of a shape the player can't pay for yet. */
let faint = [];
let chosen = null;

const clearTable = () => {
  spots = Array(SPOTS).fill(null);
  faint = Array(SPOTS).fill(null);
};
const left = (key) => itemsOwned(key) - spots.filter((spot) => spot === key).length;

function clickSpot(i) {
  if (spots[i]) {
    spots[i] = null;
  } else if (chosen && left(chosen) > 0) {
    spots[i] = chosen;
    tone(260, 0.05, 'triangle', 320);
  }
  faint = Array(SPOTS).fill(null);
  draw(`[data-spot="${i}"]`);
}

function spotButton(i) {
  const key = spots[i] || faint[i];
  const row = ['Top', 'Middle', 'Bottom'][Math.floor(i / 3)];
  const column = ['left', 'middle', 'right'][i % 3];
  const content = spots[i] ? itemName(spots[i]) : faint[i] ? itemName(faint[i]) + ', missing' : 'empty';
  return el(
    'button',
    {
      className: spots[i] ? 'spot' : 'spot faint',
      'data-spot': i,
      'aria-label': `${row} ${column}: ${content}`,
      onclick: () => clickSpot(i),
    },
    key ? makeIcon(key) : '',
  );
}

function resultPart() {
  const recipe = findRecipe(spots);
  const planned = faint.some(Boolean) ? findRecipe(faint) : null;
  const shown = recipe || planned;
  const label = shown
    ? `${itemName(shown.key)}${shown.amount > 1 ? ' x' + shown.amount : ''}`
    : spots.some(Boolean)
      ? 'That shape makes nothing yet.'
      : 'Put materials on the table.';
  return el(
    'div',
    { id: 'result' },
    shown ? makeIcon(shown.key) : '',
    el('p', { textContent: label, role: 'status' }),
    planned ? el('p', { textContent: 'You need ' + missingText(faint) + '.' }) : '',
    el('button', {
      className: 'go',
      'data-spot': 'make',
      textContent: 'Make it',
      disabled: !recipe || !canFill(spots),
      onclick: make,
    }),
  );
}

function make() {
  const made = craft(spots);
  // Blocks are often made several times in a row. Nobody should make a second sword by clicking twice.
  if (made?.key[0] !== 'b' || !canFill(spots)) {
    clearTable();
  }
  draw('[data-spot="make"]');
}

function missingText(wanted) {
  return [...new Set(wanted.filter(Boolean))]
    .map((key) => [key, wanted.filter((spot) => spot === key).length - itemsOwned(key)])
    .filter(([, amount]) => amount > 0)
    .map(([key, amount]) => `${amount} more ${itemName(key)}`)
    .join(' and ');
}

function chooseRecipe(recipe) {
  const wanted = fillFor(recipe);
  clearTable();
  if (canFill(wanted)) {
    spots = wanted;
  } else {
    faint = wanted;
  }
  draw(`[data-spot="${recipe.key}"]`);
  document.getElementById('table').scrollIntoView({ block: 'nearest' });
}

function materialButton(key) {
  const amount = left(key);
  return el(
    'button',
    {
      'aria-pressed': key === chosen,
      'data-spot': 'use ' + key,
      onclick() {
        chosen = key;
        draw(`[data-spot="use ${key}"]`);
      },
    },
    makeIcon(key),
    itemName(key),
    amount === Infinity ? '' : el('span', { className: 'ct', textContent: amount }),
  );
}

function recipeButton(recipe) {
  const shape = fillFor(recipe);
  return el(
    'button',
    {
      className: canFill(shape) ? 'recipe' : 'recipe poor',
      'data-spot': recipe.key,
      onclick: () => chooseRecipe(recipe),
    },
    el('span', { className: 'shape' }, ...shape.map((key) => (key ? makeIcon(key) : el('i')))),
    el('span', {
      textContent: `${itemName(recipe.key)}${recipe.amount > 1 ? ' x' + recipe.amount : ''}`,
    }),
  );
}

function draw(focus) {
  const scroll = document.querySelector('#modal .panel')?.scrollTop || 0;
  const keys = materialKeys();
  if (!keys.includes(chosen)) {
    chosen = keys[0] || null;
  }
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Crafting table' }), backButton()),
    el(
      'div',
      { id: 'table' },
      el('div', { id: 'spots' }, ...spots.map((_, i) => spotButton(i))),
      resultPart(),
    ),
    el('h3', { textContent: 'Your materials' }),
    keys.length
      ? el('div', { id: 'grid', className: 'materials' }, ...keys.map(materialButton))
      : el('p', { textContent: 'Nothing to craft with yet. Wood and stone are a good start.' }),
    el('h3', { textContent: 'Shapes' }),
    el('div', { id: 'shapes' }, ...RECIPES.map(recipeButton)),
  );
  const panel = document.querySelector('#modal .panel');
  if (focus) {
    panel.querySelector(focus)?.focus({ preventScroll: true });
    panel.scrollTop = scroll;
  }
}

export function openCraftingTable() {
  if (!canBuild()) {
    say('You can\u2019t craft here.');
    return;
  }
  clearTable();
  tone(300, 0.12, 'triangle', 420);
  draw();
}
