/*
 * The messages of the storm power.
 *
 * What: what a friend's game may ask the host for, and what the host answers.
 * How: from a client to the host:
 *     twist { p, v [x, z], b out of the cloud }   send a tornado off
 *     zap { t peer id } or { p point }            my lightning hits this player, or everybody near this point
 *     dread {}                                    Shock and fear around me
 *   from the host:
 *     twists { l rows }                  tornadoes that started or grew, see world/tornadoes.js
 *     zapped { to, n name }              somebody's lightning hit you
 *     scared { to, n name, x immune }    somebody used Shock and fear near you
 *     shaken { to, l peer ids }          you frightened these, so your hits hurt them for a while
 *   from anyone: bolt { f from, p to }, only the look of lightning.
 * Exports: STORM_REQUESTS, handleStormRequest, handleStormAnswer, showFriendsBolt.
 * Careful: a request only counts from somebody whose active power is the storm (seen in their presence), when nobody
 *   else has claimed it, who is not spectating, near enough, and not faster than the power allows. messages.js
 *   has already checked that the sender is at least a member, and that answers come from the host.
 */
import { NET, P } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { showBolt } from '../entities/storm-look.js';
import { applyTwistRows } from '../world/tornadoes.js';
import { holderFor, powerNames } from '../player/claims.js';
import { DREAD_SECONDS, shake } from '../player/dread.js';
import {
  RIDE,
  beScared,
  beZapped,
  dreadForPlayer,
  isFullCloud,
  twistForPlayer,
  zapForPlayer,
} from '../player/storm.js';
import { netSend } from './link.js';

export const STORM_REQUESTS = ['twist', 'zap', 'dread'];
/** Shortest time between two requests of one friend, in milliseconds. */
const PAUSE = { twist: 2000, zap: 350, dread: 5000 };
const FAR = 130;
const SERPENT_REACH = 40;

const isPoint = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

function tooSoon(sender, what) {
  const now = performance.now();
  sender.asked = sender.asked || {};
  if (now - (sender.asked[what] ?? -1e9) < PAUSE[what]) {
    return true;
  }
  sender.asked[what] = now;
  return false;
}

export function handleStormRequest(from, message) {
  const sender = NET.others.get(from);
  const mayUse =
    sender?.uid &&
    sender.storm > 0 &&
    sender.mode !== 'spectator' &&
    !holderFor(sender.uid, powerNames({ key: 'storm' }));
  if (!mayUse) {
    return;
  }
  const who = { id: from, uid: sender.uid, p: sender.p.clone() };
  if (message.k === 'twist' && isPoint(message.p) && Array.isArray(message.v)) {
    const [x, z] = message.v;
    const p = new THREE.Vector3(...message.p);
    const big = !!message.b;
    const allowed = big ? isFullCloud(sender) : p.distanceTo(who.p) < 12;
    if (Number.isFinite(x) && Number.isFinite(z) && allowed && p.distanceTo(who.p) < FAR) {
      if (!tooSoon(sender, 'twist')) {
        twistForPlayer(who, p, { x, z }, big);
      }
    }
  }
  if (message.k === 'zap' && sender.riding) {
    const p = isPoint(message.p) ? new THREE.Vector3(...message.p) : null;
    const victim = message.t === NET.me ? P.p : NET.others.get(message.t)?.p;
    const inReach = victim && victim.distanceTo(who.p) < SERPENT_REACH;
    if (p && isFullCloud(sender) && p.distanceTo(who.p) < FAR && !tooSoon(sender, 'zap')) {
      zapForPlayer(who, sender.name, { p });
    } else if (!p && sender.riding === RIDE.serpent && inReach && !tooSoon(sender, 'zap')) {
      zapForPlayer(who, sender.name, { peerId: message.t });
    }
  }
  if (message.k === 'dread' && !tooSoon(sender, 'dread')) {
    const scared = dreadForPlayer(who, sender.name);
    if (scared.length) {
      netSend({ k: 'shaken', to: from, l: scared });
    }
  }
}

export function handleStormAnswer(message) {
  if (message.k === 'twists') {
    applyTwistRows(message.l);
  }
  if (message.to !== NET.me) {
    return;
  }
  const name = String(message.n || 'Somebody').slice(0, 16);
  if (message.k === 'zapped') {
    beZapped(name);
  }
  if (message.k === 'scared') {
    beScared(name, !!message.x);
  }
  if (message.k === 'shaken' && Array.isArray(message.l)) {
    message.l.slice(0, 40).forEach((id) => shake(playerId(), String(id), DREAD_SECONDS));
  }
}

export function showFriendsBolt({ f, p }) {
  if (isPoint(f) && isPoint(p)) {
    showBolt(new THREE.Vector3(...f), new THREE.Vector3(...p));
  }
}
