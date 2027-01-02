/*
 * The Items screen (E).
 *
 * What: E first shows your chest; click it to see your things. In creative and spectator mode that is a
 *   catalogue of everything, in tabs with a search box; otherwise the player's bag. Survival says
 *   how to make a crafting table (ui/crafting-screen.js), and players who may build and use commands get the "Invent a block" box.
 *   The hotbar is at the bottom of the screen, and the bag shows only what is not in it.
 * How: a click picks a thing up and the next click puts it down: in a slot, or back among your things. `carried` says
 *   what was picked up. Nothing moves until it is put down, so closing the screen half way loses nothing.
 *   Shift-click moves a thing straight across, and 1 to 9 put down what is carried or choose the slot to hold.
 *   The moving itself is in player/inventory.js.
 * Exports: openChestOfThings, openInventory.
 * Careful: visitors cannot open this screen at all. The catalogue hides blocks marked `hide` (the extra
 *   door ids). The screen redraws itself after a tab change.
 *   With friends the game goes on behind it: refresh() runs at every change of the hotbar or the bag, and lets go of
 *   what is carried when it is no longer there.
 */
import { $, el } from '../core/utils.js';
import { G, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, EFFECT_TEXT } from '../data/blocks.js';
import { LIBRARY_GROUPS } from '../data/block-library.js';
import { WEAPONS, isFree } from '../data/weapons.js';
import { SUITS, isFreeSuit } from '../data/suits.js';
import { CREATURES, creatureKind } from '../data/creatures.js';
import { canBuild, canUseCommands } from '../ranks.js';
import { itemName, isInfinite, moveToBag, moveToSlot, swapSlots } from '../player/inventory.js';
import { inventBlock } from '../commands/invent.js';
import { say } from './log.js';
import { drawHud, hudWatch, slotButton } from './hud.js';
import { makeIcon } from './icons.js';
import { showModal, closeModal, backButton } from './modal.js';
import { forTouch } from './touch-words.js';

const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;

let currentTab = 'Blocks';
let currentGroup = 'Basics';
let searchText = '';

/** What was picked up: { key, slot, mine }. Slot -1: not from the hotbar. `mine`: it has to be in the bag. */
let carried = null;
/** The screen as it is now: { grid, slots, ghost, showItems }. */
let screen = null;
let pointer = { x: 0, y: 0 };

/** Item cards added at a time. The rest appear when the list is scrolled to its end. */
const PAGE = 72;
const BLOCK_GROUPS = ['Basics', 'Special', ...LIBRARY_GROUPS];

const blockKeys = (filter) =>
  BLOCKS.map((block, id) => (block && filter(block) ? 'b:' + id : 0)).filter(Boolean);

const CATALOGUE = {
  'My things': () =>
    Object.keys(P.inv).filter(
      (itemKey) => P.inv[itemKey] > 0 && itemName(itemKey) && !P.bar.includes(itemKey),
    ),
  Blocks: () =>
    blockKeys(
      (block) => !block.hide && !block.trap && !block.custom && (block.cat || 'Basics') === currentGroup,
    ),
  Traps: () => blockKeys((block) => block.trap),
  Weapons: () =>
    Object.keys(WEAPONS)
      .filter(isFree)
      .map((key) => 'w:' + key),
  Suits: () =>
    Object.keys(SUITS)
      .filter(isFreeSuit)
      .map((key) => 'a:' + key),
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

const isOpen = () => !!screen && !$('modal').hidden && screen.slots.isConnected;

/** Is what was picked up still there? Something else can have taken it in the meantime. */
const stillThere = () =>
  carried.slot >= 0
    ? P.bar[carried.slot] === carried.key
    : !carried.mine || (P.inv[carried.key] > 0 && !P.bar.includes(carried.key));

function moveGhost() {
  if (screen) {
    screen.ghost.style.transform = `translate(${pointer.x + 6}px, ${pointer.y + 6}px)`;
  }
}

/** Draw the slots again, and the things if they changed. */
function refresh() {
  if (!isOpen()) {
    return;
  }
  if (carried && !stillThere()) {
    carried = null;
  }
  const { grid, slots, ghost } = screen;
  const focused = [...slots.children].indexOf(document.activeElement);
  slots.replaceChildren(
    ...Array.from({ length: 9 }, (unused, slot) => {
      const button = slotButton(slot, (event) => clickSlot(slot, event.shiftKey));
      button.title = itemName(P.bar[slot]);
      button.classList.toggle('carried', carried?.slot === slot);
      return button;
    }),
  );
  if (focused >= 0) {
    slots.children[focused].focus({ preventScroll: true });
  }
  screen.showItems();
  for (const card of grid.children) {
    card.classList.toggle('carried', carried?.slot === -1 && card.dataset.key === carried.key);
  }
  grid.classList.toggle('open', carried?.slot >= 0);
  ghost.hidden = !carried;
  ghost.replaceChildren(...(carried ? [makeIcon(carried.key)] : []));
  moveGhost();
}

/** Put what is carried in this slot. */
function putInSlot(slot) {
  const { key, slot: from } = carried;
  carried = null;
  if (from >= 0) {
    swapSlots(from, slot);
  } else {
    moveToSlot(key, slot);
  }
}

function holdSlot(slot) {
  P.sel = slot;
  drawHud();
}

function clickSlot(slot, straight) {
  if (straight && P.bar[slot]) {
    carried = null;
    moveToBag(slot);
  } else if (carried?.slot === slot) {
    // Put down where it was: that is the one to hold.
    carried = null;
    holdSlot(slot);
  } else if (carried) {
    putInSlot(slot);
  } else if (P.bar[slot]) {
    carried = { key: P.bar[slot], slot };
    refresh();
  } else {
    holdSlot(slot);
  }
}

/** Put what came from the hotbar among the other things. */
function putAway() {
  if (carried?.slot >= 0) {
    const { slot } = carried;
    carried = null;
    moveToBag(slot);
  }
}

/** Straight to the hotbar: where it is already, an empty slot, or the one being held. */
function sendToBar(key) {
  carried = null;
  const has = P.bar.indexOf(key);
  const empty = [...Array(9).keys()].find((slot) => !P.bar[slot]);
  const slot = has >= 0 ? has : (empty ?? P.sel);
  if (has < 0) {
    moveToSlot(key, slot);
  }
  holdSlot(slot);
}

function clickThing(key, straight) {
  if (straight) {
    sendToBar(key);
  } else if (carried?.slot >= 0) {
    if (isInfinite()) {
      // The catalogue has no free spots to click on, so all of it takes things back.
      putAway();
    } else {
      const { slot } = carried;
      carried = null;
      moveToSlot(key, slot);
    }
  } else {
    const isSame = carried?.key === key;
    carried = isSame ? null : { key, slot: -1, mine: !isInfinite() || currentTab === 'My things' };
    refresh();
  }
}

addEventListener('pointermove', (event) => {
  pointer = { x: event.clientX, y: event.clientY };
  if (carried && isOpen()) {
    moveGhost();
  }
});

addEventListener('keydown', (event) => {
  const digit = /^Digit([1-9])$/.exec(event.code);
  if (
    !digit ||
    !isOpen() ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.target.matches?.('input')
  ) {
    return;
  }
  const slot = digit[1] - 1;
  if (carried) {
    putInSlot(slot);
  } else {
    holdSlot(slot);
  }
});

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
      'data-key': itemKey,
      onclick(event) {
        event.stopPropagation();
        clickThing(itemKey, event.shiftKey);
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
  // In a bag there is always a free spot to put things down.
  grid.replaceChildren(
    ...(creative ? [] : [el('button', { className: 'free', textContent: 'Put it here', onclick: putAway })]),
  );
  if (itemKeys.length) {
    addPage();
  } else {
    grid.append(el('p', { textContent: emptyText }));
  }
}

const tabButton = (name, isCurrent, choose) =>
  el('button', {
    textContent: name,
    'aria-pressed': isCurrent,
    onclick() {
      choose(name);
      searchText = '';
      drawScreen();
    },
  });

/** What fills the grid, but only when there is something new to show. */
function gridFiller(grid, creative, find) {
  let shown = null;
  return () => {
    const [found, emptyText] = find();
    const now = JSON.stringify([found, creative ? 0 : found.map((itemKey) => P.inv[itemKey])]);
    if (now === shown) {
      return;
    }
    shown = now;
    const panel = $('modal').firstElementChild;
    const { scrollTop } = panel;
    fillGrid(grid, found, creative, emptyText);
    panel.scrollTop = scrollTop;
  };
}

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
      refresh();
    },
  });
  const showItems = gridFiller(grid, true, () => {
    const found = searchText.trim() ? searchEverything(searchText) : CATALOGUE[currentTab]();
    const empty = searchText.trim()
      ? 'Nothing has that name.'
      : currentTab === 'My blocks'
        ? 'No invented blocks yet.'
        : 'Nothing here yet.';
    return [found, empty];
  });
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
  return { showItems, parts: currentTab === 'Blocks' ? [tabs, groups] : [tabs] };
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
  carried = null;
  drawScreen();
}

function drawScreen() {
  const creative = isInfinite();
  const grid = el('div', { id: 'grid', onclick: putAway });
  const slots = el('div', { className: 'slots' });
  const ghost = el('div', { id: 'carried', hidden: true });
  let showItems;
  const content = [
    el(
      'div',
      { className: 'row' },
      el('h2', { textContent: creative ? 'Items' : 'Your inventory' }),
      backButton(),
    ),
  ];
  if (creative) {
    const catalogue = catalogueParts(grid);
    showItems = catalogue.showItems;
    content.push(...catalogue.parts, grid);
  } else {
    showItems = gridFiller(grid, false, () => [
      CATALOGUE['My things'](),
      P.bar.some(Boolean)
        ? 'Everything you have is in your hotbar.'
        : forTouch('Nothing here yet. Hold the mouse on blocks to gather them.'),
    ]);
    content.push(grid);
  }
  if (G.mode === 'survival') {
    content.push(
      el('p', {
        style: 'margin:0',
        textContent:
          'To craft, put down one Trunk away from other wood and right click it. It turns into a crafting table.',
      }),
    );
  }
  if (canBuild() && (creative || canUseCommands())) {
    content.push(...inventBlockForm());
  }
  content.push(
    el(
      'div',
      { id: 'mybar' },
      el('b', { textContent: 'Your hotbar' }),
      el('small', {
        textContent: 'Pick a thing, then the spot where it goes. The bright slot is what you hold.',
      }),
      slots,
    ),
    ghost,
  );
  screen = { grid, slots, ghost, showItems };
  hudWatch.changed = refresh;
  showModal(...content);
  refresh();
}
