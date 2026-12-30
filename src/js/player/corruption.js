/*
 * Being corrupted by somebody else's Gloomroot.
 *
 * What: moss that somebody aims at you holds you, and after ROT_SECONDS in it, or in a Gloom Domain, you are their
 *   servant: you see through the eyes of a moss body and can't do anything until it is broken or they let you go.
 *   Nothing helps against it: no energy eye, Future Sight, Demon, unseen or creative mode, and being knocked out
 *   doesn't start the time again. Only a headmaster in creative mode never turns, and ghosts (spectators) are never held.
 * How: this is the side of the player it happens to, and entities/servants.js is the host's side.
 *     P.moss    null, or { cell, trap, pin, name } of the cage that holds you
 *     P.rot     seconds the moss has been working on you
 *     P.turned  null, or { id of your body among the creatures, name of your master }
 *   While P.turned is set the player's position follows the body, playerIsTarget() is false, and friends see
 *   a spectator (net/sync.js), so nothing aims at you. player/input.js and commands/run.js stop your actions.
 * Exports: beSnared, beMossed, beTurned, beFree, stepCorruption, mossGrowth.
 *   The seconds go by the clock, because a frame counts for at most 0.05 seconds: on a slow computer it took longer.
 * Careful: health and being caught are always worked out in the player's own game, so this is too. The host still
 *   checks that moss holds you before it makes a body.
 */
import { E, G, P, W, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { netSend } from '../net/link.js';
import { burst } from '../entities/particles.js';
import { ROT_SECONDS, holdPlayer, rotShare, turnPlayer } from '../entities/servants.js';
import { isSheltered } from '../world/private-space.js';
import { isSafeHeadmaster } from '../ranks.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { breakForm } from './form.js';
import { releaseInput } from './input.js';
import { beCursed, isDemonNamed } from './demon.js';
import { caughtKind } from './snowcrown.js';
import { goToSpawn, unstickPlayer } from './status.js';
import { clearStorm } from './storm.js';

const COLORS = ['#7f8f35', '#a9b53c', '#ffb84a'];
/** Blocks arrive a little later than the message about them. */
const CAGE_GRACE = 5;
/** After travelling the creatures take a moment to arrive. */
const BODY_GRACE = 8;
const REST_SECONDS = 15;

/** Moss touches you, and closes around you where you are now. This doesn't ask player/eye.js: nobody can dodge it. */
export function beSnared(name) {
  if (G.mode === 'spectator' || P.turned || P.moss) {
    return;
  }
  if (isDemonNamed(name)) {
    beCursed(name);
  }
  if (NET.client) {
    netSend({ k: 'snared' });
  } else {
    holdPlayer(NET.me, P.p);
  }
}

/** The cage has grown. */
export function beMossed({ cell, trap, pin, name }) {
  // Out of a storm cloud or off a serpent first.
  clearStorm();
  P.fly = false;
  P.moss = { cell, trap, pin, name, seen: false, waited: 0 };
  P.p.copy(pin);
  P.v.set(0, 0, 0);
  burst(P.p, COLORS, 24, 3);
  tone(130, 0.3, 'triangle', 70);
  say(`${name} trapped you in moss!`);
}

export function beTurned(id, name) {
  P.turned = { id, name, waited: 0 };
  P.moss = null;
  P.caught = 0;
  P.rot = 0;
  P.fx.core = 0;
  P.gold = null;
  P.fly = false;
  clearStorm();
  if (P.form) {
    breakForm('moss');
  }
  releaseInput();
  tone(70, 1.4, 'triangle', 140);
  drawHud();
  say(
    `You are ${name}\u2019s servant now. You see what your moss body sees, until ${name} lets you go or somebody breaks it with the Sparkstone pickaxe.`,
  );
}

/** let: 1 the master let you go, 0 the body was broken. */
export function beFree(let_) {
  if (!P.turned) {
    return;
  }
  const inside = W.realms.find((realm) => realm.kind === 'gloom' && realm.p.distanceTo(P.p) < realm.r);
  P.turned = null;
  P.rot = 0;
  P.hp = 20;
  if (let_ && inside) {
    // Letting go would mean nothing if the domain caught you again.
    P.freed = inside.id;
  }
  P.fx.breath = REST_SECONDS;
  goToSpawn();
  unstickPlayer();
  drawHud();
  say(let_ ? 'You are free again.' : 'Your moss body is broken, and you are yourself again.');
}

function stepHeld(dt) {
  const { moss } = P;
  const there = W.moss.get(moss.cell)?.t === moss.trap;
  moss.seen = moss.seen || there;
  moss.waited += dt;
  if (!there && (moss.seen || moss.waited > CAGE_GRACE)) {
    P.moss = null;
    say('The moss lets go of you.');
    return;
  }
  P.p.copy(moss.pin);
  P.v.set(0, 0, 0);
  P.fx.freeze = Math.max(P.fx.freeze || 0, 0.2);
}

function stepTurned(dt) {
  const { turned } = P;
  const body = E.mobs.find((creature) => creature.id === turned.id);
  if (!body) {
    turned.waited += dt;
    if (turned.waited > BODY_GRACE) {
      beFree(0);
    }
    return;
  }
  turned.waited = 0;
  P.p.copy(body.p);
  P.v.set(0, 0, 0);
}

let asked = 0;
let lastStep = 0;

export function stepCorruption(dt) {
  const now = performance.now();
  const passed = Math.max(dt, Math.min(2, (now - lastStep) / 1000));
  lastStep = now;
  if (P.turned) {
    stepTurned(dt);
    return;
  }
  if (P.moss) {
    stepHeld(dt);
  }
  const isHeld = P.moss || (P.caught && caughtKind() === 'gloom' && !isSheltered(P.p) && !(P.fx.knock > 0));
  if (!isHeld || G.mode === 'spectator' || isSafeHeadmaster(NET.me)) {
    P.rot = Math.max(0, (P.rot || 0) - dt * 2);
    return;
  }
  if (!P.rot) {
    say(`Moss creeps over you. In ${ROT_SECONDS} seconds you are a servant.`);
  }
  P.rot = (P.rot || 0) + passed;
  asked -= passed;
  if (P.rot >= ROT_SECONDS && asked <= 0) {
    asked = 2;
    if (NET.client) {
      netSend({ k: 'turned' });
    } else {
      turnPlayer(NET.me, P.p, P.yaw);
    }
  }
}

/** How much moss is on you, 0 to 1. */
export const mossGrowth = () => rotShare(P.rot);
