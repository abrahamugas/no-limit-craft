/*
 * The heads-up display.
 *
 * What: the hotbar, the name of the held item, the health bar, the world info in the corner, the
 *   red flash when hurt, the frost around the screen (Snowcrown) and the potions and curses you are under.
 * How: drawHud() rebuilds the nine hotbar buttons from P.bar and is called whenever the inventory,
 *   selection, mode or rank changes. updateHudEveryFrame() only touches the cheap, always-changing
 *   bits (info text, health width, hurt flash).
 *   The Items screen shows the same slots (slotButton) and sets hudWatch.changed to hear about every change.
 * Exports: drawHud, hudWatch, slotButton, updateHudEveryFrame.
 * Careful: drawHud() does nothing while the menu is showing (G.on is false). Item counts are hidden in
 *   creative mode and for weapons and suits. The health bar is only shown when the player can be hurt.
 */
import { $, el } from '../core/utils.js';
import { G, P, playerIsTarget } from '../core/state.js';
import { EFFECTS } from '../data/effects.js';
import { otherPlayers } from '../net/link.js';
import { itemName, isInfinite } from '../player/inventory.js';
import { refreshHand } from '../player/hand.js';
import { demonTime } from '../player/demon.js';
import { livingText } from '../player/living-suit.js';
import { shownEffects } from '../player/effects.js';
import { challengeStatus } from '../player/challenges.js';
import { mineSize, sizeName } from '../player/mining-size.js';
import { SPARK_PICK } from '../world/sparkstone.js';
import { makeIcon } from './icons.js';
import { forTouch } from './touch-words.js';
import { caughtKind } from '../player/snowcrown.js';

/** `changed` is called whenever the hotbar is drawn again. */
export const hudWatch = { changed: null };

/** One slot of the hotbar, with its picture and amount. */
export function slotButton(slot, onclick) {
  const button = document.createElement('button');
  const itemKey = P.bar[slot];
  button.setAttribute('aria-pressed', slot === P.sel);
  button.setAttribute('aria-label', itemKey ? itemName(itemKey) : 'Empty slot ' + (slot + 1));
  if (itemKey) {
    button.append(makeIcon(itemKey));
    if (!isInfinite() && itemKey[0] !== 'w' && itemKey[0] !== 'a') {
      const count = document.createElement('span');
      count.className = 'ct';
      count.textContent = P.inv[itemKey] || 0;
      button.append(count);
    }
  }
  button.onclick = onclick;
  return button;
}

const hotbarButton = (slot) =>
  slotButton(slot, () => {
    P.sel = slot;
    drawHud();
  });

/** The Sparkstone pickaxe also says how much it mines. */
function heldName() {
  const itemKey = P.bar[P.sel];
  return itemKey === SPARK_PICK
    ? forTouch(`${itemName(itemKey)}, ${sizeName(mineSize())} (right-click to change)`)
    : itemName(itemKey);
}

export function drawHud() {
  if (!G.on) {
    return;
  }
  $('bar').replaceChildren(...Array.from({ length: 9 }, (unused, slot) => hotbarButton(slot)));
  $('held').textContent = heldName();
  $('hp').hidden = !playerIsTarget();
  $('cross').hidden = false;
  refreshHand();
  hudWatch.changed?.();
}

let shownList = '';

/** The potions and curses on the player, at the top right. Only drawn again when a text changes. */
function drawEffectList() {
  const rows = shownEffects().map((key) => {
    const left = P.effects[key];
    return [key, left > 0 ? `${EFFECTS[key].n} ${Math.ceil(left)} s` : EFFECTS[key].n];
  });
  const demon = demonTime();
  const list = JSON.stringify([demon, rows]);
  if (list === shownList) {
    return;
  }
  shownList = list;
  $('effects').replaceChildren(
    ...(demon ? [el('b', { textContent: `Demon ${demon}: every good effect` })] : []),
    ...rows.map(([key, textContent]) =>
      el('span', { className: EFFECTS[key].good ? '' : 'bad', style: `--c:${EFFECTS[key].c}`, textContent }),
    ),
  );
}

export function updateHudEveryFrame() {
  const friends = otherPlayers().length;
  const modeName = G.mode[0].toUpperCase() + G.mode.slice(1);
  const playersLine = friends ? `\n${friends + 1} players` : '';
  const living = forTouch(livingText());
  $('info').textContent =
    `${G.world?.name || 'World'}\n${modeName}, ${G.role}${playersLine}${living ? '\n' + living : ''}`;
  $('hp').firstElementChild.style.width = (P.form ? (P.form.hp / P.form.max) * 100 : P.hp * 5) + '%';
  const goal = challengeStatus();
  $('goal').hidden = !goal;
  $('goal').textContent = goal;
  const byPlants = P.fx.core > 0 ? P.coreIvy : P.caught && caughtKind() !== 'frost';
  $('frost').classList.toggle('ivy', !!byPlants);
  $('frost').style.opacity = P.fx.core > 0 ? 1.1 - (P.fx.core / P.coreTime) * 0.6 : P.caught ? 0.35 : 0;
  $('dread').style.opacity = P.fx.dread > 0 ? Math.min(1, P.fx.dread) : 0;
  $('blind').style.opacity = P.effects.blind > 0 ? Math.min(1, P.effects.blind) : 0;
  drawEffectList();
  $('hurt').style.opacity = Math.max(0, P.fx.red || 0) * 0.8;
}
