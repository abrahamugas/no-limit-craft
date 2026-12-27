/*
 * The power panel.
 *
 * What: shows the active power with its level and four moves, the powers that are always on, the time
 *   left on fruit powers and Snowcrown's boosts and realm, and the energy eye.
 * How: drawPowerHud() rebuilds the panel when the list of powers changes. updatePowerHud() runs every
 *   frame and only updates waiting times and fruit time. On touch screens the moves are buttons; a move
 *   with `hold` presses its key for as long as the finger stays down.
 * Exports: drawPowerHud, updatePowerHud.
 */
import { $, el, makeCanvas } from '../core/utils.js';
import { P, S } from '../core/state.js';
import { BOOSTS, MAX_LEVEL, powerInfo, xpForNextLevel } from '../data/powers.js';
import { burstText } from '../player/gloomroot.js';
import { rushText } from '../player/frost-rush.js';
import { isSlowByHand, slowText, toggleSlowTime } from '../player/eye.js';
import { rocketReload, rocketSlot, rocketText } from '../player/rocket-fists.js';
import { ownRealm, snowcrownLevel } from '../player/snowcrown.js';
import { sightText } from '../player/future-sight.js';
import { vialText } from '../player/singularity.js';
import { rideText } from '../player/storm.js';
import { openIceBox } from './ice-box.js';
import { activePower, cyclePower, hasPower, moveWait } from '../player/abilities.js';
import { useMove } from '../player/moves.js';
import { keysDown } from '../player/input.js';

const KEYS = ['Z', 'X', 'C', 'H'];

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
    if (!move.hold) {
      useMove(slot);
    }
    // Raising guardians is one tap, but holding that button does something else (player/golem-burst.js).
    if (!move.hold && move.kind !== 'raise') {
      return;
    }
    // Listen on the window, because the panel is drawn again whenever the power grows.
    const code = 'Key' + KEYS[slot];
    keysDown[code] = 1;
    const release = (up) => {
      if (up.pointerId === event.pointerId) {
        delete keysDown[code];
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
    content.push(drawEye(), button);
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
  if (snowcrownLevel()) {
    // Shown by updatePowerHud() while you stand in your own Frost Realm.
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
  if (P.form) {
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
  const moves = owned ? powerInfo(owned).moves : [];
  const rocket = rocketSlot();
  panel.querySelectorAll('.mv > i').forEach((bar, slot) => {
    const waiting = moveWait(owned, slot);
    const loaded = slot === rocket;
    bar.style.width = (loaded ? rocketReload() : Math.min(1, waiting / (moves[slot].wait || 1))) * 100 + '%';
    bar.parentElement.classList.toggle('loaded', loaded);
  });
  const fading = P.powers.filter((owned) => owned.left);
  const realm = ownRealm();
  const garden = ownRealm('garden');
  const gloom = ownRealm('gloom');
  const ice = panel.querySelector('.ice');
  if (ice) {
    ice.hidden = !realm;
  }
  const see = panel.querySelector('.see');
  if (see) {
    // In your own Frost Realm J alone is for the ice (player/input.js).
    see.querySelector('b').textContent = realm ? 'Shift + J' : 'J';
    see.querySelector('span').textContent = isSlowByHand() ? 'End slow time' : 'Slow down time';
    see.classList.toggle('slowing', isSlowByHand());
  }
  const minutes = ({ left }) => `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const text = [
    ...fading.map((owned) => `${powerInfo(owned).n}: ${Math.ceil(owned.left)} s`),
    realm ? `Frost Realm: ${minutes(realm)}` : '',
    garden ? `Plant domain: ${minutes(garden)}` : '',
    gloom ? 'Gloom Domain is open. P: tell the moss what to do. H: close it.' : '',
    slowText(),
    rushText(),
    burstText(),
    rideText(),
    rocketText(),
    sightText(),
    vialText(),
  ]
    .filter(Boolean)
    .join('\n');
  const left = panel.querySelector('.left');
  if (left.textContent !== text) {
    left.textContent = text;
  }
  panel.classList.toggle('danger', !!S.danger);
}
