/*
 * The power panel.
 *
 * What: shows the active power with its level and four moves, the powers that are always on, the time
 *   left on Snowcrown's boosts and realm, and the energy eye.
 * How: drawPowerHud() rebuilds the panel when the list of powers changes. updatePowerHud() runs every
 *   frame and only updates waiting times and time left. The moves can be clicked while the mouse is free;
 *   a move with `hold` presses its key for as long as the button stays down. On touch screens the moves have bigger
 *   buttons of their own (ui/touch-controls.js), and the panel gets the keys I and P as buttons,
 *   and K while it does something.
 * Exports: drawPowerHud, updatePowerHud, pressMove, waitingPart.
 */
import { $, el, makeCanvas } from '../core/utils.js';
import { P, S } from '../core/state.js';
import { BOOSTS, MAX_LEVEL, powerInfo, xpForNextLevel } from '../data/powers.js';
import { burstText } from '../player/gloomroot.js';
import { rushText } from '../player/frost-rush.js';
import { isSlowByHand, slowText, toggleSlowTime } from '../player/eye.js';
import { ballText } from '../player/energy-ball.js';
import { rocketReload, rocketSlot, rocketText } from '../player/rocket-fists.js';
import { ownRealm } from '../player/snowcrown.js';
import { ownPlace } from '../world/order-place.js';
import { sightText } from '../player/future-sight.js';
import { vialText } from '../player/singularity.js';
import { domainBodyWord, myPlace, toggleDomainBody } from '../player/domain-body.js';
import { myDomain, spaceText } from '../player/private-space.js';
import { rideText } from '../player/storm.js';
import { lendControl } from '../player/living-suit.js';
import { openIceBox, openMossBox, openPlantBox } from './ice-box.js';
import { openSpaceBox } from './space-box.js';
import { openEffectBox } from './effect-box.js';
import { openFinder } from './finder.js';
import { forTouch, isTouch } from './touch-words.js';
import { activePower, cyclePower, hasPower, moveWait } from '../player/abilities.js';
import { useMove } from '../player/moves.js';
import { keysDown } from '../player/input.js';
import { letInOrSpare, letInWord } from '../player/immunity.js';

const KEYS = ['Z', 'X', 'C', 'H'];

/** Use a move with a button. Returns what to do when the button is let go, if anything. */
export function pressMove(slot) {
  const owned = activePower();
  const move = owned && powerInfo(owned).moves[slot];
  if (!move?.hold) {
    useMove(slot);
  }
  // Raising guardians is one tap, but holding that button does something else (player/golem-burst.js).
  if (!move || (!move.hold && move.kind !== 'raise')) {
    return null;
  }
  const code = 'Key' + KEYS[slot];
  keysDown[code] = 1;
  return () => delete keysDown[code];
}

/** How much of a move's waiting time is left, 0 to 1, and whether it is a rocket that is loaded. */
export function waitingPart(owned, slot) {
  const loaded = slot === rocketSlot();
  const wait = powerInfo(owned).moves[slot].wait || 1;
  return { part: loaded ? rocketReload() : Math.min(1, moveWait(owned, slot) / wait), loaded };
}

function moveButton(move, slot, level) {
  const locked = move.big && level < MAX_LEVEL;
  const name = locked ? `${move.n} at level ${MAX_LEVEL}` : move.n;
  const button = el(
    'button',
    { className: 'mv' + (move.big ? ' big' : '') + (locked ? ' locked' : '') },
    el('b', { textContent: KEYS[slot] }),
    name,
    el('i'),
  );
  button.onpointerdown = (event) => {
    event.preventDefault();
    const letGo = pressMove(slot);
    if (!letGo) {
      return;
    }
    // Listen on the window, because the panel is drawn again whenever the power grows.
    const release = (up) => {
      if (up.pointerId === event.pointerId) {
        letGo();
        removeEventListener('pointerup', release);
        removeEventListener('pointercancel', release);
      }
    };
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
  };
  return button;
}

/** The eye: an energy pupil surrounded by Gloomroot. */
function drawEye() {
  const canvas = makeCanvas(64, 40);
  const context = canvas.getContext('2d');
  canvas.id = 'eye';
  context.fillStyle = '#0d2a30';
  context.beginPath();
  context.moveTo(2, 20);
  context.quadraticCurveTo(32, -12, 62, 20);
  context.quadraticCurveTo(32, 52, 2, 20);
  context.fill();
  context.strokeStyle = '#8d9a35';
  context.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    context.beginPath();
    context.moveTo(32 + Math.cos(angle) * 11, 20 + Math.sin(angle) * 11);
    context.quadraticCurveTo(
      32 + Math.cos(angle + 0.4) * 17,
      20 + Math.sin(angle + 0.4) * 13,
      32 + Math.cos(angle) * 23,
      20 + Math.sin(angle) * 13,
    );
    context.stroke();
  }
  const glow = context.createRadialGradient(32, 20, 1, 32, 20, 11);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.4, '#b8fff0');
  glow.addColorStop(1, '#38e0c8');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(32, 20, 10, 0, 7);
  context.fill();
  return canvas;
}

/** A button instead of a key, for touch screens only. */
const touchButton = (name, textContent, onclick, hidden = false) =>
  isTouch() ? [el('button', { className: 'mv more ' + name, textContent, onclick, hidden })] : [];

export function drawPowerHud() {
  const panel = $('pow');
  const owned = activePower();
  const boosts = P.powers.filter((other) => BOOSTS[other.key]);
  panel.hidden = !P.powers.length;
  const content = [];
  if (hasPower('eye')) {
    const button = el('button', { className: 'mv see' }, el('b', { textContent: 'J' }), el('span'));
    button.onpointerdown = (event) => {
      event.preventDefault();
      toggleSlowTime();
    };
    content.push(drawEye(), button, ...touchButton('find', 'Find', openFinder));
  }
  if (owned) {
    const info = powerInfo(owned);
    const progress = owned.level >= MAX_LEVEL ? 1 : owned.xp / xpForNextLevel(owned.level);
    const several = P.powers.filter((other) => powerInfo(other).moves.length).length > 1;
    panel.style.setProperty('--power', info.c);
    content.push(
      el(
        'button',
        { className: 'pn', onpointerdown: cyclePower },
        `${info.n} ${owned.level >= MAX_LEVEL ? 'full power' : 'level ' + owned.level}`,
        several ? el('b', { textContent: 'B' }) : '',
      ),
      el('div', { className: 'xp' }, el('i', { style: `width:${progress * 100}%` })),
      ...info.moves.map((move, slot) => moveButton(move, slot, owned.level)),
    );
  }
  if (hasPower('snowcrown')) {
    // Shown by updatePowerHud() while you stand in your own Frost Realm or Frost Dimension.
    const button = el(
      'button',
      { className: 'mv ice', hidden: true },
      el('b', { textContent: 'J' }),
      'Tell the ice',
    );
    button.onpointerdown = (event) => {
      event.preventDefault();
      openIceBox();
    };
    content.push(button);
  }
  if (hasPower('gloomroot')) {
    // Shown by updatePowerHud() inside your own Gloom Domain or Gloom Dimension, and the next one for plants.
    content.push(...touchButton('moss', 'Tell the moss', openMossBox, true));
  }
  if (hasPower('plant')) {
    content.push(...touchButton('garden', 'Tell the plants', openPlantBox, true));
  }
  if (['snowcrown', 'plant', 'gloomroot'].some(hasPower)) {
    // Shown by updatePowerHud() while a friend waits at the portal of your domain, or you look at a player.
    content.push(...touchButton('letin', 'Let in', letInOrSpare, true));
    // Shown by updatePowerHud() inside your own domain, whichever power is active.
    const button = el(
      'button',
      { className: 'mv ice space', hidden: true },
      el('b', { textContent: 'O' }),
      'Private space',
    );
    button.onpointerdown = (event) => {
      event.preventDefault();
      openSpaceBox();
    };
    const turn = el(
      'button',
      { className: 'mv more turn', hidden: true },
      el('b', { textContent: 'Q' }),
      el('span'),
    );
    turn.onpointerdown = (event) => {
      event.preventDefault();
      toggleDomainBody();
    };
    content.push(turn, button);
  }
  if (P.form) {
    // Shown by updatePowerHud() while somebody wears or carries you.
    content.push(...touchButton('fx', 'Give an effect', openEffectBox, true));
    content.push(...touchButton('lend', 'Give control', lendControl, true));
    content.push(el('small', { className: 'form', textContent: `You look like: ${P.form.n}` }));
  }
  if (boosts.length) {
    content.push(el('small', { textContent: boosts.map((boost) => powerInfo(boost).n).join(', ') }));
  }
  content.push(el('small', { className: 'left' }));
  panel.replaceChildren(...content);
}

export function updatePowerHud() {
  const panel = $('pow');
  if (panel.hidden) {
    return;
  }
  const owned = activePower();
  panel.querySelectorAll('.mv > i').forEach((bar, slot) => {
    const { part, loaded } = waitingPart(owned, slot);
    bar.style.width = part * 100 + '%';
    bar.parentElement.classList.toggle('loaded', loaded);
  });
  const realm = ownRealm();
  const garden = ownRealm('garden');
  const gloom = ownRealm('gloom');
  const ice = panel.querySelector('.ice:not(.space)');
  const around = ownPlace();
  const obeys = { frost: 'snowcrown', garden: 'plant', gloom: 'gloomroot' }[around?.kind];
  const listens = obeys && hasPower(obeys) ? around.kind : '';
  if (ice) {
    ice.hidden = listens !== 'frost';
  }
  const moss = panel.querySelector('.moss');
  if (moss) {
    moss.hidden = listens !== 'gloom';
  }
  const plants = panel.querySelector('.garden');
  if (plants) {
    plants.hidden = listens !== 'garden';
  }
  const guest = panel.querySelector('.letin');
  if (guest) {
    const word = letInWord();
    guest.hidden = !word;
    if (word && guest.textContent !== word) {
      guest.textContent = word;
    }
  }
  const space = panel.querySelector('.space');
  const turn = panel.querySelector('.turn');
  if (space) {
    const domain = myDomain();
    space.hidden = !domain;
    const place = myPlace();
    turn.hidden = !place;
    const word = place ? domainBodyWord(place) : '';
    if (turn.lastChild.textContent !== word) {
      turn.lastChild.textContent = word;
    }
  }
  const effect = panel.querySelector('.fx');
  if (effect) {
    effect.hidden = !P.wearer;
  }
  const lend = panel.querySelector('.lend');
  if (lend) {
    lend.hidden = !P.wearer?.control;
    const word = P.wearer?.lent ? 'Take control' : 'Give control';
    if (lend.textContent !== word) {
      lend.textContent = word;
    }
  }
  const see = panel.querySelector('.see');
  if (see) {
    // Where the ice listens J alone is for the ice (player/input.js).
    see.querySelector('b').textContent = listens === 'frost' ? 'Shift + J' : 'J';
    see.querySelector('span').textContent = isSlowByHand() ? 'End slow time' : 'Slow down time';
    see.classList.toggle('slowing', isSlowByHand());
  }
  const minutes = ({ left }) => `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const lines = [
    realm ? `Frost Realm: ${minutes(realm)}` : '',
    garden ? `Plant domain: ${minutes(garden)}` : '',
    listens === 'garden' ? 'P: tell the plants what to do.' : '',
    around?.isPocket && listens === 'gloom' ? 'P: tell the moss what to do.' : '',
    around?.isPocket && listens === 'frost' ? 'J: tell the ice what to do.' : '',
    gloom?.heals ? 'The cairn heals you.' : '',
    gloom ? 'Gloom Domain is open. P: tell the moss what to do. H: close it.' : '',
    spaceText(),
    slowText(),
    rushText(),
    burstText(),
    rideText(),
    rocketText(),
    ballText(),
    sightText(),
    vialText(),
  ]
    .filter(Boolean)
    .join('\n');
  const text = forTouch(lines);
  const left = panel.querySelector('.left');
  if (left.textContent !== text) {
    left.textContent = text;
  }
  panel.classList.toggle('danger', !!S.danger);
}
