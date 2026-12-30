/*
 * K on another player: let them in, or make them immune to your next domain.
 *
 * What: whoever waits at the portal of your domain is let in (player/pockets.js). Anybody else you look at, anywhere, becomes
 *   immune to your next domain, or isn't any more if they were. You need a power that opens a domain.
 * How: a friend's game asks the host with immune { p peer id }, and the host or a single player does it at once. What
 *   immune means is in world/immunity.js. Both players read what has changed.
 * Exports: letInOrSpare, letInWord, handleImmuneRequest.
 */
import { G, NET, P } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { actor, everyone, netSend, nickname } from '../net/link.js';
import { tellPlayer } from '../entities/guardians.js';
import { sendRealms } from '../world/frost-realm.js';
import { switchImmunity } from '../world/immunity.js';
import { hasPower } from './abilities.js';
import { ownsPower } from './claims.js';
import { isJudging } from './gear-moves.js';
import { isControlled } from './living-suit.js';
import { POWER_OF, isAnybodyAsking, isAsking, letInLooked } from './pockets.js';
import { aimPlayer } from './tools.js';

const REACH = 64;
/** Host: friends are seen a little late. */
const LATE = 16;
/** Does `has(key)` hold for a power that opens a domain? */
const hasDomain = (has) => Object.values(POWER_OF).some(has);

/** The player to make immune: whoever is under the crosshair, or undefined. */
const aimed = () =>
  G.role !== 'visitor' && G.mode !== 'spectator' && !P.turned && !isControlled() && hasDomain(hasPower)
    ? aimPlayer(REACH, 0.02)?.m
    : undefined;

/** Host: the maker { id, uid, p, name } switches the immunity of the player with this peer id. */
function spare(maker, peerId) {
  const other = everyone().find(({ id }) => id === peerId);
  if (!other?.uid || other.uid === maker.uid || other.p.distanceTo(maker.p) > REACH + LATE) {
    return;
  }
  const name = peerId === NET.me ? nickname() : NET.others.get(peerId).name;
  const isImmune = switchImmunity(maker.uid, other.uid);
  if (isImmune === null) {
    tellPlayer(maker.id, 'So many players are immune already. Take it back from somebody first.');
    return;
  }
  sendRealms();
  tellPlayer(
    maker.id,
    isImmune
      ? `${name} is immune to your domain, for one time. Press K on them again to take it back.`
      : `${name} is not immune to your domain any more.`,
  );
  tellPlayer(
    peerId,
    isImmune
      ? `${maker.name} made you immune to their domain, for one time. It can\u2019t catch or hurt you, and you can walk in and out.`
      : `You are not immune to ${maker.name}\u2019s domain any more.`,
  );
}

/** K, when no card on the screen wants an answer. */
export function letInOrSpare() {
  // Nobody is let in or spared by a K that was meant to kill.
  if (isJudging() || letInLooked()) {
    return;
  }
  const other = aimed();
  // Somebody who waits at the portal but is too far away to be let in should not become immune by mistake.
  if (!other || isAsking(other.id)) {
    return;
  }
  tone(520, 0.3, 'sine', 780);
  if (NET.client) {
    netSend({ k: 'immune', p: other.id });
  } else {
    spare({ ...actor(), uid: playerId(), name: nickname() }, other.id);
  }
}

/** For the button on a touch screen: what K would do now, or an empty text. */
export function letInWord() {
  const other = aimed();
  if (isAnybodyAsking() && (!other || isAsking(other.id))) {
    return 'Let in';
  }
  return other ? 'Immune on or off' : '';
}

/** Host: { k 'immune' } from a friend. */
export function handleImmuneRequest(from, message) {
  const sender = NET.others.get(from);
  if (sender?.uid && sender.mode !== 'spectator' && hasDomain((key) => ownsPower(sender, key))) {
    spare({ id: from, uid: sender.uid, p: sender.p, name: sender.name }, message.p);
  }
}
