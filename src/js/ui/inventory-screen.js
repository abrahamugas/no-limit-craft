/*
 * The Items screen (E).
 *
 * What: E first shows your chest; click it to see your things. In creative and spectator mode that is a
 *   catalogue of everything, in tabs with a search box; otherwise the player's bag. Survival adds
 *   crafting, and players who may build and use commands get the "Invent a block" box.
 * How: picking an item puts it in the hotbar slot being held (or selects the slot that already has it)
 *   and closes the screen. A recipe button is enabled when the bag holds every ingredient; crafting
 *   spends them and adds the result.
 * Exports: openChestOfThings, openInventory.
 * Careful: visitors cannot open this screen at all. The catalogue hides blocks marked `hide` (the extra
 *   door ids). The screen re-opens itself after a tab change or a craft to redraw.
 */
import { el } from '../core/utils.js';
import { G, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, EFFECT_TEXT } from '../data/blocks.js';
import { LIBRARY_GROUPS } from '../data/block-library.js';
import { WEAPONS, isFree } from '../data/weapons.js';
import { SUITS } from '../data/suits.js';
import { CREATURES, creatureKind } from '../data/creatures.js';
import { RECIPES } from '../data/recipes.js';
import { canBuild, canUseCommands } from '../ranks.js';
import { itemName, isInfinite, gainItem, spendItem } from '../player/inventory.js';
import { inventBlock } from '../commands/invent.js';
import { say } from './log.js';
import { drawHud } from './hud.js';
import { makeIcon } from './icons.js';
import { showModal, closeModal, backButton } from './modal.js';

const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;

let currentTab = 'Blocks';
let currentGroup = 'Basics';
let searchText = '';

/** Item cards added at a time. The rest appear when the list is scrolled to its end. */
const PAGE = 72;
const BLOCK_GROUPS = ['Basics', 'Special', 'Fruit', ...LIBRARY_GROUPS];

const blockKeys = (filter) =>
  BLOCKS.map((block, id) => (block && filter(block) ? 'b:' + id : 0)).filter(Boolean);

const CATALOGUE = {
  'My things': () => Object.keys(P.inv).filter((itemKey) => P.inv[itemKey] > 0 && itemName(itemKey)),
  Blocks: () =>
    blockKeys(
      (block) => !block.hide && !block.trap && !block.custom && (block.cat || 'Basics') === currentGroup,
    ),
  Traps: () => blockKeys((block) => block.trap),
  Weapons: () =>
    Object.keys(WEAPONS)
      .filter(isFree)
      .map((key) => 'w:' + key),
  Suits: () => Object.keys(SUITS).map((key) => 'a:' + key),
  Creatures: () =>
    Object.keys(CREATURES)
      .filter((key) => !CREATURES[key].owned)
      .map((key) => 'm:' + key),
  'My blocks': () => blockKeys((block) => block.custom),
};

/** Everything whose name contains all the typed words. */
function searchEverything(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const everything = [
    ...blockKeys((block) => !block.hide),
    ...CATALOGUE.Weapons(),
    ...CATALOGUE.Suits(),
    ...CATALOGUE.Creatures(),
  ];
  return everything.filter((itemKey) => {
    const name = itemName(itemKey).toLowerCase();
    return words.every((word) => name.includes(word));
  });
}

function itemCard(itemKey, creative) {
  const id = itemKey.slice(2);
  const blockEffects = itemKey[0] === 'b' && BLOCKS[+id].fx.length ? BLOCKS[+id].fx : null;
  const hint = blockEffects
    ? blockEffects.map((effect) => EFFECT_TEXT[effect]).join(', ')
    : SUITS[id]?.note || '';
  const card = el(
    'button',
    {
      title: hint,
      onclick() {
        const slot = P.bar.indexOf(itemKey);
        if (slot >= 0) {
          P.sel = slot;
        } else {
          P.bar[P.sel] = itemKey;
        }
        drawHud();
        closeModal();
      },
    },
    makeIcon(itemKey),
    itemName(itemKey),
    itemKey[0] === 'm' ? el('small', { textContent: creatureKind(CREATURES[id]) }) : '',
  );
  if (!creative && P.inv[itemKey] > 1) {
    card.append(el('span', { className: 'ct', textContent: P.inv[itemKey] }));
  }
  return card;
}

function recipeButton([resultKey, amount, needs]) {
  const affordable = Object.entries(needs).every(([itemKey, count]) => (P.inv[itemKey] || 0) >= count);
  const ingredients = Object.entries(needs)
    .filter((need) => need[1])
    .map(([itemKey, count]) => count + ' ' + itemName(itemKey))
    .join(', ');
  return el('button', {
    disabled: !affordable,
    style: 'min-height:88px;font-size:14px;line-height:1.25' + (affordable ? '' : ';opacity:.55'),
    onclick() {
      for (const itemKey in needs) {
        if (needs[itemKey]) {
          spendItem(itemKey, needs[itemKey]);
        }
      }
      gainItem(resultKey, amount);
      openInventory();
    },
    textContent: `${itemName(resultKey)}${amount > 1 ? ' x' + amount : ''}: ${ingredients}`,
  });
}

function inventBlockForm() {
  const input = el('input', {
    id: 'mk',
    maxLength: 120,
    placeholder: 'a purple block that launches me and glows',
    style: 'flex:1 1 240px',
  });
  return [
    el('h3', { textContent: 'Invent a block' }),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          if (!input.value.trim()) {
            return;
          }
          const wish = /\bblock\b/i.test(input.value) ? input.value : input.value + ' block';
          say(inventBlock('make ' + wish));
          closeModal();
        },
      },
      input,
      el('button', { className: 'go', textContent: 'Invent it' }),
    ),
    el('p', {
      style: 'margin:0',
      textContent:
        'Say a color and what it does: launch, bounce, speed, slip, heal, hurt, tickle, spin, freeze, float, slow, explode, teleport, spawn a creature, glow, see-through or walk through.',
    }),
  ];
}

/** Fill the grid page by page while it is scrolled, so that thousands of items stay quick. */
function fillGrid(grid, itemKeys, creative, emptyText) {
  let shown = 0;
  const watcher = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      addPage();
    }
  });
  function addPage() {
    watcher.disconnect();
    grid.append(...itemKeys.slice(shown, shown + PAGE).map((itemKey) => itemCard(itemKey, creative)));
    shown += PAGE;
    if (shown < itemKeys.length) {
      watcher.observe(grid.lastElementChild);
    }
  }
  if (itemKeys.length) {
    grid.replaceChildren();
    addPage();
  } else {
    grid.replaceChildren(el('p', { textContent: emptyText }));
  }
}

const tabButton = (name, isCurrent, choose) =>
  el('button', {
    textContent: name,
    'aria-pressed': isCurrent,
    onclick() {
      choose(name);
      searchText = '';
      openInventory();
    },
  });

function catalogueParts(grid) {
  const search = el('input', {
    id: 'seek',
    value: searchText,
    maxLength: 40,
    placeholder: 'Search every block and item',
    'aria-label': 'Search every block and item',
    autocomplete: 'off',
    style: 'flex:1 1 220px',
    oninput() {
      searchText = search.value;
      showItems();
    },
  });
  function showItems() {
    const found = searchText.trim() ? searchEverything(searchText) : CATALOGUE[currentTab]();
    const empty = searchText.trim()
      ? 'Nothing has that name.'
      : currentTab === 'My blocks'
        ? 'No invented blocks yet.'
        : 'Nothing here yet.';
    fillGrid(grid, found, true, empty);
  }
  showItems();
  const tabs = el(
    'div',
    { className: 'row' },
    ...Object.keys(CATALOGUE).map((name) =>
      tabButton(name, name === currentTab, (chosen) => {
        currentTab = chosen;
      }),
    ),
    search,
  );
  const groups = el(
    'div',
    { className: 'row small' },
    ...BLOCK_GROUPS.map((name) =>
      tabButton(name, name === currentGroup, (chosen) => {
        currentGroup = chosen;
      }),
    ),
  );
  return currentTab === 'Blocks' ? [tabs, groups] : [tabs];
}

/** E: a chest. Clicking it opens your things. */
export function openChestOfThings() {
  if (G.role === 'visitor') {
    say('Visitors can only open doors.');
    return;
  }
  const chest = el(
    'button',
    {
      id: 'mychest',
      'aria-label': 'Open your chest',
      onclick() {
        chest.classList.add('open');
        tone(400, 0.15, 'triangle', 600);
        setTimeout(openInventory, reducedMotion ? 0 : 260);
      },
    },
    el('i', { className: 'lid' }),
    el('i', { className: 'box' }),
    el('i', { className: 'lock' }),
  );
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Your chest' }), backButton()),
    chest,
    el('p', { style: 'margin:0;text-align:center', textContent: 'Click the chest to see your things.' }),
  );
  chest.focus();
}

export function openInventory() {
  if (G.role === 'visitor') {
    say('Visitors can only open doors.');
    return;
  }
  const creative = isInfinite();
  const grid = el('div', { id: 'grid' });
  const content = [
    el('div', { className: 'row' }, el('h2', { textContent: creative ? 'Items' : 'Your bag' }), backButton()),
  ];
  if (creative) {
    content.push(...catalogueParts(grid), grid);
    content.push(
      el('p', { textContent: 'Pick an item to put it in the slot you are holding.', style: 'margin:0' }),
    );
  } else {
    fillGrid(
      grid,
      CATALOGUE['My things'](),
      false,
      'Nothing here yet. Hold the mouse on blocks to gather them.',
    );
    content.push(grid);
  }
  if (G.mode === 'survival') {
    content.push(el('h3', { textContent: 'Craft' }), el('div', { id: 'rec' }, ...RECIPES.map(recipeButton)));
  }
  if (canBuild() && (creative || canUseCommands())) {
    content.push(...inventBlockForm());
  }
  showModal(...content);
}
