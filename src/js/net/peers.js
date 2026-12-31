/*
 * Other players coming, going and moving.
 *
 * What: keeps NET.others, the list of friends in the room with their body models, up to date.
 * How: every player publishes a small "presence" about nine times a second (net/sync.js):
 *   { n nickname, p [x, y, z, yaw], a suit key, m game mode, h hidden by a cloak,
 *   u player id (core/identity.js), f the shape taken with Mimic (data/forms.js),
 *   c the kind of their own domain while they look like it (player/domain-body.js), w the powers that
 *   somebody who copies them may use, s level of an active Snowcrown, z seconds left of being frozen from inside,
 *   q [level of an active storm power, what they are riding, see STORM_STATES],
 *   t level of an active Thornbloom, y that freeze is poison ivy, b healing herbs are working,
 *   r level of active Rocket Fists, l the loaded kind of rocket or -1, e 1 while their energy eye slows down time,
 *   i level of Singularity, g level of active Alchemy, x 1 while they are a gold statue, o keys of the potions and curses they are under (data/effects.js),
 *   gb what dimension gear is doing to them: wrap, snare or infect (player/native-gear.js),
 *   v while their voice is on (net/voice.js),
 *   j [the peer they are on as a living suit, and what its keys say], k [the peer who is the suit or weapon they have, its hits left, seconds they are free] (player/living-suit.js),
 *   d how far Gloomroot's moss has covered them, 0 to 1. A servant of the moss is sent as a spectator, and so is who sank into the ground }.
 *   handlePeers() gets the room's full peer
 *   list whenever anything changes; it creates a model for a new friend, rebuilds it when their name
 *   or suit changes, stores where they are heading (drawn smoothly by main.js) and removes those who
 *   left. The host gives each newcomer their rank (net/away.js).
 * Exports: handlePeers.
 * Careful: presence comes from other browsers, so it is validated: four finite numbers, a known suit,
 *   a name cut to 16 characters. If the host leaves, clients are sent back to the menu. Spectators
 *   are kept in the list but hidden.
 */
import { clamp } from '../core/utils.js';
import { G, S, NET } from '../core/state.js';
import { SUITS } from '../data/suits.js';
import { cleanEffects } from '../data/effects.js';
import { MAX_LEVEL } from '../data/powers.js';
import { readForm } from '../data/forms.js';
import { removeModel, makeLabel } from '../entities/models.js';
import { buildDomainBody } from '../entities/domain-body.js';
import { REALM_KINDS } from '../world/frost-realm.js';
import { buildPersonModel } from '../entities/person-model.js';
import { buildFormBody } from '../entities/form-model.js';
import { CORE_SECONDS } from '../entities/core-frost.js';
import { burst } from '../entities/particles.js';
import { broadcastRoles } from '../ranks.js';
import { dropLent } from '../player/claims.js';
import { say } from '../ui/log.js';
import { showTab } from '../ui/menu.js';
import { joinNote } from './connection.js';
import { accountOf, followRun, newcomerRank } from './away.js';
import { isAccount, keyOf } from './online.js';
import { isBlocked, isOut, sendOut } from './removing.js';
import { readVoice, stepVoice } from './voice.js';
import { quitToMenu } from '../session.js';

function removeDeparted(leftPeers) {
  for (const peer of leftPeers) {
    const other = NET.others.get(peer.peer);
    if (other) {
      removeModel(other.g);
      NET.others.delete(peer.peer);
      if (NET.hosting && other.uid) {
        dropLent(other.uid);
      }
      if (G.on) {
        say(other.name + ' left.');
      }
    }
    if (NET.client && peer.peer === NET.hostId && G.on) {
      const { id, k: key, a: o, n, ow } = NET.joined || {};
      quitToMenu();
      const text = 'Your friend closed the world.';
      if (isAccount(o) && key === keyOf(o, id)) {
        followRun({ id, o, n: String(n).slice(0, 24), w: String(ow).slice(0, 16) }, text);
      } else {
        showTab('join');
        joinNote(text);
      }
    }
  }
}

function ownModel(name, suitKey, domain) {
  const model = domain
    ? buildDomainBody(domain)
    : buildPersonModel(suitKey ? SUITS[suitKey].col : '#74b8c9', SUITS[suitKey]);
  const label = makeLabel(name);
  label.position.y = 2.3;
  model.add(label);
  return model;
}

/** look is the form key of a friend who changed shape, or an empty text. Such a friend has no name label. */
function addPlayer(peerId, name, suitKey, position, look, domain) {
  const body = look ? buildFormBody(look, true) : null;
  const other = {
    id: peerId,
    name,
    a: suitKey,
    look,
    domain,
    gfx: S.gfx,
    body,
    still: 0,
    g: body ? body.g : ownModel(name, suitKey, domain),
    p: new THREE.Vector3(...position),
    to: new THREE.Vector3(),
    yaw: position[3],
    w: 0,
  };
  NET.others.set(peerId, other);
  if (NET.hosting && !G.roles[peerId]) {
    G.roles[peerId] = newcomerRank(peerId);
    broadcastRoles();
    say(`${name} joined as a ${G.roles[peerId]}.`);
  }
  return other;
}

/** [forward, strafe, bits, yaw, pitch] from a suit that controls its wearer, or null. */
function readSteer(row) {
  if (row.length !== 5 || !row.every(Number.isFinite)) {
    return null;
  }
  const [forward, strafe, bits, yaw, pitch] = row;
  return [Math.sign(forward), Math.sign(strafe), bits & 31, yaw, clamp(pitch, -1.54, 1.54)];
}

export function handlePeers(change) {
  removeDeparted(change.left);
  for (const peer of change.peers) {
    if (peer.sameTab || peer.kind === 'agent' || isOut(peer.peer)) {
      continue;
    }
    const presence = peer.presence || {};
    const valid = Array.isArray(presence.p) && presence.p.length === 4 && presence.p.every(Number.isFinite);
    if (!valid) {
      continue;
    }
    if (NET.hosting && isBlocked(G.world, presence.u, accountOf(peer.peer))) {
      sendOut(peer.peer);
      continue;
    }
    const position = presence.p;
    let other = NET.others.get(peer.peer);
    const name = String(presence.n || 'Someone').slice(0, 16);
    const suitKey = SUITS[presence.a] ? presence.a : null;
    const look = readForm(presence.f)?.key || '';
    const domain = !look && Object.hasOwn(REALM_KINDS, presence.c || '') ? presence.c : '';
    const staleBody = (other?.body || other?.domain) && other.gfx !== S.gfx;
    const changed = other && (other.look !== look || other.domain !== domain);
    if (other && (other.a !== suitKey || other.name !== name || changed || staleBody)) {
      // Name, suit or shape changed: throw the model away and build a new one below.
      // Who settles down to look like a block of their domain does it quietly (player/domain-powers.js).
      if (changed && !(other.domain && look)) {
        const { flakes } = REALM_KINDS[domain || other.domain] || {};
        burst(other.p, flakes || ['#c08ae0', '#f2d5ff', '#ffffff'], 40, 5);
      }
      removeModel(other.g);
      NET.others.delete(peer.peer);
      other = null;
    }
    if (!other) {
      other = addPlayer(peer.peer, name, suitKey, position, look, domain);
    }
    other.to.set(position[0], position[1], position[2]);
    other.yaw = position[3];
    other.uid = Number.isSafeInteger(presence.u) && presence.u > 0 ? presence.u : 0;
    other.powers = Array.isArray(presence.w) ? presence.w.slice(0, 16) : [];
    other.mode = presence.m;
    other.crown = Number.isInteger(presence.s) ? clamp(presence.s, 0, MAX_LEVEL) : 0;
    other.rockets = Number.isInteger(presence.r) ? clamp(presence.r, 0, MAX_LEVEL) : 0;
    other.fists = [0, 1, 2].includes(presence.l) ? presence.l : -1;
    other.frost = Number.isFinite(presence.z) ? clamp(presence.z, 0, CORE_SECONDS) : 0;
    other.plants = Number.isInteger(presence.t) ? clamp(presence.t, 0, MAX_LEVEL) : 0;
    other.ivy = !!presence.y;
    other.herbs = !!presence.b;
    other.moss = Number.isFinite(presence.d) ? clamp(presence.d, 0, 1) : 0;
    other.cloaked = !!presence.h;
    const [storm, riding] = Array.isArray(presence.q) ? presence.q : [];
    other.storm = Number.isInteger(storm) ? clamp(storm, 0, MAX_LEVEL) : 0;
    other.riding = Number.isInteger(riding) ? clamp(riding, 0, 4) : 0;
    other.slows = presence.e === 1;
    other.singular = Number.isInteger(presence.i) ? clamp(presence.i, 0, MAX_LEVEL) : 0;
    other.alchemy = Number.isInteger(presence.g) ? clamp(presence.g, 0, MAX_LEVEL) : 0;
    other.gold = presence.x === 1;
    other.ball = presence.eb === 1;
    other.bound = ['wrap', 'snare', 'infect'].includes(presence.gb) ? presence.gb : '';
    other.effects = cleanEffects(presence.o);
    const [on, ...steer] = Array.isArray(presence.j) ? presence.j : [];
    other.on = ['a', 'w'].includes(look[0]) && typeof on === 'string' ? on : '';
    other.steer = other.on ? readSteer(steer) : null;
    const [item, hits, free] = Array.isArray(presence.k) ? presence.k : [];
    other.wears = typeof item === 'string' ? item : '';
    other.durability = [hits, free].every(Number.isInteger) ? [hits, free] : null;
    other.voice = readVoice(presence.v);
    // Whoever is the eye of the storm is only a cloud, and a suit that is worn shows on its wearer.
    other.g.visible = presence.m !== 'spectator' && other.riding !== 2 && !other.on;
  }
  stepVoice();
}
