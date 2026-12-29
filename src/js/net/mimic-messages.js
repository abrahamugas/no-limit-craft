/*
 * The messages about Mimic's copies and living suits.
 *
 * What: weapons and suits that lie in the world (entities/lying-items.js): laying them down, picking them up.
 * How: the host decides, so that no two players get the same one.
 *     copy { p [x, y, z], y yaw, f form key }   to the host: leave one more of me here
 *     pick { i id }                   to the host: I pick this one up
 *     copies { l [[id, form key, x, y, z, yaw], ...] }   from the host: these lie here
 *     uncopy { i id, t whom }         from the host: this one is gone, t has it
 *   "wear" and "steer" go straight between a suit and its wearer, see player/living-suit.js.
 * Exports: askForCopy, askToPickUp, sendCopiesTo, handleCopyRequest, handleCopyAnswer, COPY_REQUESTS.
 * Careful: the host only copies what the sender looks like in its own eyes. Somebody who changed shape just now may
 *   not look like it yet, because presence takes its own time, so the host waits a moment for that.
 */
import { G, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { clamp } from '../core/utils.js';
import { readForm } from '../data/forms.js';
import { MOST_LYING, layItem, lyingItems, removeItem } from '../entities/lying-items.js';
import { gainItem, itemName } from '../player/inventory.js';
import { say } from '../ui/log.js';
import { netSend } from './link.js';

export const COPY_REQUESTS = ['copy', 'pick'];
/** The host sees friends a little late, so this is more than their own game allows. */
const REACH = 14;

let nextId = 1;

const rowOf = ({ id, key, p, yaw }) => [id, key, ...[p.x, p.y, p.z, yaw].map((value) => +value.toFixed(2))];
const isPlace = (list) => Array.isArray(list) && list.length === 3 && list.every(Number.isFinite);

function receive(item) {
  gainItem(item.key, 1);
  tone(520, 0.12, 'triangle', 900);
  say(`You picked up: ${itemName(item.key)}.`);
}

/** Host or single player. */
function lay(key, position, yaw) {
  if (lyingItems.size >= MOST_LYING) {
    take(lyingItems.keys().next().value, null);
  }
  const id = nextId++;
  layItem(id, key, position, yaw);
  netSend({ k: 'copies', l: [rowOf(lyingItems.get(id))] });
}

/** Host or single player: `whom` gets it, or nobody. */
function take(id, whom) {
  const item = removeItem(id);
  if (!item) {
    return;
  }
  netSend({ k: 'uncopy', i: id, t: whom });
  if (whom === NET.me) {
    receive(item);
  }
}

export function askForCopy(key, position, yaw) {
  if (NET.client) {
    netSend({
      k: 'copy',
      f: key,
      p: position.toArray().map((value) => +value.toFixed(2)),
      y: +yaw.toFixed(2),
    });
  } else {
    lay(key, position.toArray(), yaw);
  }
}

export function askToPickUp(item) {
  if (NET.client) {
    netSend({ k: 'pick', i: item.id });
  } else {
    take(item.id, NET.me);
  }
}

/** Host: everything that lies here, for a newcomer. */
export function sendCopiesTo(peerId) {
  const rows = [...lyingItems.values()].map(rowOf);
  if (rows.length) {
    netSend({ k: 'copies', to: peerId, l: rows });
  }
}

/** Host: a friend who may build asks for something. */
export function handleCopyRequest(from, message, tries = 8) {
  const sender = NET.others.get(from);
  if (!sender || sender.mode === 'spectator') {
    return;
  }
  if (message.k === 'copy' && sender.look !== message.f) {
    if (tries > 0) {
      setTimeout(() => G.on && NET.hosting && handleCopyRequest(from, message, tries - 1), 80);
    }
    return;
  }
  if (message.k === 'copy' && isPlace(message.p) && Number.isFinite(message.y)) {
    const [x, y, z] = message.p;
    // A copy falls to the ground, so it may be further down than away.
    const isNear = Math.hypot(x - sender.p.x, z - sender.p.z) < REACH && Math.abs(y - sender.p.y) < 30;
    if (['w', 'a'].includes(sender.look[0]) && isNear) {
      lay(sender.look, message.p, message.y);
    }
  }
  if (message.k === 'pick') {
    const item = lyingItems.get(message.i);
    if (item && item.p.distanceTo(sender.p) < REACH) {
      take(message.i, from);
    }
  }
}

/** Client: from the host. */
export function handleCopyAnswer(message) {
  if (message.k === 'copies' && Array.isArray(message.l)) {
    for (const row of message.l.slice(0, MOST_LYING)) {
      const form = Array.isArray(row) && ['w', 'a'].includes(row[1]?.[0]) && readForm(row[1]);
      if (form && Number.isSafeInteger(row[0]) && isPlace(row.slice(2, 5)) && Number.isFinite(row[5])) {
        // A weapon that this browser doesn't know is a sword here.
        layItem(row[0], `${form.kind}:${form.id}`, row.slice(2, 5), clamp(row[5], -1000, 1000));
      }
    }
  }
  if (message.k === 'uncopy') {
    const item = removeItem(message.i);
    if (item && message.t === NET.me) {
      receive(item);
    }
  }
}
