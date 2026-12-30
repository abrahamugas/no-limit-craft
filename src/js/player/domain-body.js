/*
 * Turning into your own domain.
 *
 * What: Q inside your own open domain, or in your own private dimension, turns you into what it is made of, and Q again back into yourself.
 * How: P.domainBody is the kind of domain you look like (REALM_KINDS in world/frost-realm.js), or an empty text.
 *   entities/domain-body.js draws it, and friends see it through presence field c (net/sync.js). Size, health,
 *   powers and items stay the same, and player/domain-powers.js adds what each kind can do. You see yourself from behind, as with Mimic.
 *   stepDomainBody() ends it when you leave the domain, when the domain closes, or when you become something else.
 * Exports: myPlace, toggleDomainBody, stepDomainBody, domainBodyWord.
 * Careful: anywhere else Q still hits (player/input.js). It isn't saved.
 */
import { G, P, S, pocketAt } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { burst } from '../entities/particles.js';
import { REALM_KINDS } from '../world/frost-realm.js';
import { say } from '../ui/log.js';
import { refreshBody } from './inventory.js';
import { POWERS_TEXT, endDomainPowers, leaveBlocks, startDomainPowers } from './domain-powers.js';
import { myDomain } from './private-space.js';
import { unstickPlayer } from './status.js';

/** Your own domain or private dimension while you are in it, or null. */
export function myPlace() {
  const pocket = pocketAt(P.p);
  return pocket ? (pocket.uid === playerId() ? pocket : null) : myDomain();
}

/** Did you see yourself from behind before you turned? */
let viewBefore = false;

function change(kind) {
  const { flakes } = REALM_KINDS[kind || P.domainBody];
  P.domainBody = kind;
  if (kind) {
    startDomainPowers(kind);
  } else {
    endDomainPowers();
    if (!P.wearer && !P.turned && G.mode !== 'spectator') {
      // They may be in the middle of a wall.
      if (!leaveBlocks()) {
        unstickPlayer();
      }
    }
  }
  S.handKey = '';
  refreshBody();
  burst(P.p, flakes, 60, 5);
  tone(kind ? 240 : 760, 0.5, 'sine', kind ? 820 : 260);
}

function turnBack() {
  if (P.form) {
    // Mimic pulled the camera back as well, and puts it where it was.
    P.form.view = viewBefore;
  } else {
    S.third = viewBefore;
  }
  change('');
}

/** Q. Returns false when you are not in a domain of your own, so that the key can do something else. */
export function toggleDomainBody() {
  const realm = G.mode === 'spectator' ? null : myPlace();
  if (!realm) {
    return false;
  }
  if (P.domainBody) {
    turnBack();
    say('You are yourself again.');
  } else if (P.form || P.worn || P.wearer || P.gold) {
    say('You are something else already. Change back first, then press Q.');
  } else {
    viewBefore = S.third;
    S.third = true;
    change(realm.kind);
    say(
      `You turned into ${REALM_KINDS[realm.kind].made}. ${POWERS_TEXT[realm.kind]} Press Q again to be yourself.`,
    );
  }
  return true;
}

/** Every frame. */
export function stepDomainBody() {
  if (!P.domainBody) {
    return;
  }
  const stays = myPlace()?.kind === P.domainBody && G.mode !== 'spectator';
  if (!stays || P.form || P.worn || P.wearer || P.turned) {
    turnBack();
    if (!stays) {
      say('You are out of your domain, so you are yourself again.');
    }
  }
}

/** What the button for it says. */
export const domainBodyWord = (realm) =>
  P.domainBody ? 'Be yourself again' : `Turn into ${REALM_KINDS[realm.kind].made}`;
