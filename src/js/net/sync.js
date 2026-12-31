/*
 * The multiplayer heartbeat.
 *
 * What: four timers that keep friends in step.
 * How: startNetworkTimers() starts them once at boot; each does nothing while no room is open.
 *     every 75 ms   send the next queued message (so bursts of edits cannot flood the room),
 *     every 110 ms  publish where the local player is (presence),
 *     every 280 ms  the host sends creature positions: 36 per message, up to four messages each time.
 *                   With more than 144 creatures one full pass takes several rounds.
 *     every 250 ms  tell each other who has which power, if that changed (player/claims.js).
 * Exports: startNetworkTimers.
 * Careful: a creature row is [id, type key, x, y, z, yaw, size, flags, owner, soul]; flag bit 32 means "angry"
 *   and owner is only there for guardians and servants, and soul (a player's name) for moss bodies.
 *   Chunks carry `o` (offset of the first row) and `l` (true on the last chunk) so clients can remove
 *   creatures that were not mentioned in a full pass. An empty world still sends one empty chunk.
 */
import { G, P, E, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { isHidden } from '../player/body.js';
import { lendablePowers } from '../player/form.js';
import { plantLevel } from '../player/plants.js';
import { snowcrownLevel } from '../player/snowcrown.js';
import { stormLevel, stormState } from '../player/storm.js';
import { mossGrowth } from '../player/corruption.js';
import { ballInHand } from '../player/energy-ball.js';
import { rocketLevel, rocketSlot } from '../player/rocket-fists.js';
import { stepClaims } from '../player/claims.js';
import { stepContracts } from '../player/contracts.js';
import { singularityLevel } from '../player/singularity.js';
import { alchemyLevel } from '../player/alchemy.js';
import { wearPresence } from '../player/living-suit.js';
import { isGolden } from '../player/golden.js';
import { isSlowing } from '../player/slow-time.js';
import { boundBy } from '../player/native-gear.js';
import { nickname } from './link.js';
import { voicePresence } from './voice.js';
import { stepSteals } from './steal-messages.js';
import { stepChests } from './chest-messages.js';

const CREATURES_PER_MESSAGE = 36;
const MESSAGES_PER_ROUND = 4;

/** Rows of the pass being sent, and how many of them have gone out. */
let passRows = [];
let passSent = 0;

function sendNextQueuedMessage() {
  const message = NET.queue.shift();
  if (message && NET.room) {
    NET.room.emit('g', message).catch(() => {});
  }
}

function publishPresence() {
  if (NET.room && G.on) {
    NET.room
      .presence({
        n: nickname(),
        p: [P.p.x, P.p.y, P.p.z, P.yaw].map((value) => +value.toFixed(2)),
        a: P.worn?.suit || P.armor,
        m: P.turned || P.sunk ? 'spectator' : G.mode,
        d: +mossGrowth().toFixed(1),
        h: isHidden() ? 1 : 0,
        u: playerId(),
        f: P.form?.key || P.blend,
        c: P.blend ? '' : P.domainBody,
        w: lendablePowers(),
        s: snowcrownLevel(),
        q: [stormLevel(), stormState()],
        t: plantLevel(),
        r: rocketLevel(),
        l: rocketSlot(),
        z: Math.max(0, +(P.fx.core || 0).toFixed(1)),
        y: P.fx.core > 0 && P.coreIvy ? 1 : 0,
        b: P.fx.herbs > 0 ? 1 : 0,
        e: isSlowing() ? 1 : 0,
        i: singularityLevel(),
        g: alchemyLevel(),
        x: isGolden() ? 1 : 0,
        o: Object.keys(P.effects),
        v: voicePresence(),
        gb: boundBy(),
        eb: ballInHand() ? 1 : 0,
        ...wearPresence(),
      })
      .catch(() => {});
  }
}

function broadcastCreatures() {
  if (!NET.hosting || !G.on || !NET.others.size) {
    return;
  }
  if (passSent >= passRows.length) {
    passSent = 0;
    passRows = [...E.mobs];
  }
  const rowOf = (creature) => [
    creature.id,
    creature.k,
    +creature.p.x.toFixed(1),
    +creature.p.y.toFixed(1),
    +creature.p.z.toFixed(1),
    +creature.yaw.toFixed(1),
    +creature.s.toFixed(2),
    (creature.flags || 0) | (creature.mad > 0 ? 32 : 0),
    ...(creature.owner ? [creature.owner] : []),
    ...(creature.soul ? [creature.soul] : []),
  ];
  let messages = 0;
  do {
    const batch = passRows.slice(passSent, passSent + CREATURES_PER_MESSAGE);
    const offset = passSent;
    passSent += CREATURES_PER_MESSAGE;
    NET.room
      .emit('g', {
        k: 'mobs',
        o: offset,
        l: passSent >= passRows.length,
        // A creature removed since the pass began is left out, so that friends drop it.
        m: batch.filter((creature) => !creature.gone).map(rowOf),
      })
      .catch(() => {});
    messages++;
  } while (passSent < passRows.length && messages < MESSAGES_PER_ROUND);
}

export function startNetworkTimers() {
  setInterval(sendNextQueuedMessage, 75);
  setInterval(publishPresence, 110);
  setInterval(broadcastCreatures, 280);
  setInterval(stepClaims, 250);
  setInterval(stepContracts, 250);
  setInterval(stepSteals, 500);
  setInterval(stepChests, 500);
}
