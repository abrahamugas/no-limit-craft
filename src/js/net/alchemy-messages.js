/*
 * The messages of the alchemy power.
 *
 * What: what a friend's game may ask the host for, what the host answers, and what everybody shows.
 * How: from a client to the host:
 *     pound { l peer ids }        fists of earth came up under these players
 *     mend { p }                  my mending circle is here
 *     gild { p }                  my golden circle spreads from here
 *     chip { p peer id }          I hit this golden player (anybody may send this)
 *     free { p peer id or 0 }     wake this player, or everybody and all creatures
 *   from the host:
 *     pounded { to, n name, d damage }   mending { p, l level, b who drew it }   gilded { to, n name, p }
 *     chipped { to, n name }             freed { to, or nobody for everybody }
 *   from anyone, only the look of it:
 *     circle { p, r radius, d seconds, g seconds to spread }
 *     fists { b block, p, h height, y yaw, l [[x, y, z], ...] spikes }
 * Exports: ALCHEMY_REQUESTS, handleAlchemyRequest, handleAlchemyAnswer, showFriendsCircle, showFriendsFists.
 * Careful: the sender's claim on the power is checked against the host's own list (ownsPower), and their level is the
 *   one in their presence. messages.js has already checked that the sender is at least a member, and that answers come
 *   from the host.
 */
import { clamp } from '../core/utils.js';
import { BLOCKS } from '../data/blocks.js';
import { G, NET } from '../core/state.js';
import { MAX_LEVEL } from '../data/powers.js';
import { showCircle } from '../entities/circles.js';
import { showFists } from '../entities/ground-fists.js';
import {
  GILD_REACH,
  beGilded,
  bePounded,
  gildForPlayer,
  mendForPlayer,
  poundForPlayer,
  startMending,
} from '../player/alchemy.js';
import { ownsPower } from '../player/claims.js';
import { chipForPlayer, chipMe, freeForPlayer, freeMe } from '../player/golden.js';

export const ALCHEMY_REQUESTS = ['pound', 'mend', 'gild', 'chip', 'free'];
/** Shortest time between two requests of one friend, in milliseconds. */
const PAUSE = { pound: 1000, mend: 5000, gild: 25000, chip: 200, free: 300 };
/** How far from where the host last saw them a player's circle may be. */
const NEAR = 20;
const MOST_SPIKES = 16;

const isPoint = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const nameOf = (value) => String(value || 'Somebody').slice(0, 16);

function tooSoon(sender, what) {
  const now = performance.now();
  sender.asked = sender.asked || {};
  if (now - (sender.asked[what] ?? -1e9) < PAUSE[what]) {
    return true;
  }
  sender.asked[what] = now;
  return false;
}

export function handleAlchemyRequest(from, message, role) {
  const sender = NET.others.get(from);
  if (!sender?.uid || sender.mode === 'spectator' || tooSoon(sender, message.k)) {
    return;
  }
  const who = { id: from, uid: sender.uid, name: sender.name, p: sender.p.clone() };
  if (message.k === 'chip') {
    if (!sender.gold) {
      chipForPlayer(who, String(message.p));
    }
    return;
  }
  const owns = ownsPower(sender, 'alchemy');
  if (message.k === 'free') {
    const isKnown = message.p === NET.me || NET.others.has(message.p);
    if ((role === 'headmaster' || (owns && message.p !== from)) && (!message.p || isKnown)) {
      freeForPlayer(message.p || 0);
    }
    return;
  }
  // Statues use no powers.
  if (!owns || !sender.alchemy || sender.gold) {
    return;
  }
  if (message.k === 'pound' && Array.isArray(message.l)) {
    poundForPlayer(who, message.l.slice(0, 20), sender.alchemy);
    return;
  }
  const p = isPoint(message.p) ? new THREE.Vector3(...message.p) : null;
  if (!p || p.distanceTo(who.p) > NEAR) {
    return;
  }
  if (message.k === 'mend') {
    mendForPlayer(who, p, sender.alchemy);
  }
  if (message.k === 'gild' && sender.alchemy >= MAX_LEVEL) {
    gildForPlayer(who, p);
  }
}

export function handleAlchemyAnswer(message) {
  if (!G.on) {
    return;
  }
  if (message.k === 'freed') {
    freeMe();
  }
  if (message.k === 'mending' && isPoint(message.p) && message.b !== NET.me) {
    startMending(new THREE.Vector3(...message.p), clamp(+message.l || 1, 1, MAX_LEVEL));
  }
  if (message.to !== NET.me) {
    return;
  }
  if (message.k === 'pounded' && Number.isFinite(message.d)) {
    bePounded(nameOf(message.n), clamp(message.d, 0, 10));
  }
  if (message.k === 'gilded' && isPoint(message.p)) {
    beGilded(nameOf(message.n), new THREE.Vector3(...message.p));
  }
  if (message.k === 'chipped') {
    chipMe(nameOf(message.n));
  }
}

export function showFriendsCircle({ p, r, d, g }) {
  if (isPoint(p) && [r, d, g].every(Number.isFinite)) {
    showCircle({
      p: new THREE.Vector3(...p),
      r: clamp(r, 1, GILD_REACH),
      seconds: clamp(d, 0.3, 30),
      grow: clamp(g, 0.05, 5),
    });
  }
}

export function showFriendsFists({ b, p, h, y, l }) {
  const known = Number.isInteger(b) && BLOCKS[b];
  if (known && isPoint(p) && Number.isFinite(h) && Number.isFinite(y) && Array.isArray(l)) {
    showFists({
      block: b,
      p: new THREE.Vector3(...p),
      height: clamp(h, 2, 14),
      yaw: y,
      spikes: l.slice(0, MOST_SPIKES).filter(isPoint),
    });
  }
}
