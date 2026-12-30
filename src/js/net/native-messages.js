/*
 * The messages of the creatures of the private dimensions, and of the gear they drop.
 *
 * What: what a friend's game may ask the host for, and what the host tells friends.
 * How: from a client to the host:
 *     nativejob { i creature id, t text, b both }   tell a friendly creature, or all close by, what to do
 *     poke { p peer id, f freeze or slow }          I hit this player with ice or Gloomroot
 *   From the host:
 *     treasure { m creature key }                   you beat it and it dropped something
 *     poked { f freeze or slow, n name }            somebody hit you with ice or Gloomroot
 *     spit { i creature id, v [[x, y, z], ...] }    it shot in these directions
 *     bossmove { i creature id, m move, p [x, y, z], v [x, y, z], l [[x, y, z], ...] }   a boss struck (boss-moves.js)
 *     bossbar { i creature id, h 0 to 1 }           how much health a boss has left
 * Exports: NATIVE_REQUESTS, handleNativeRequest, handleNativeAnswer.
 * Careful: messages.js has already checked that the sender is at least a member, and that an answer is from the host.
 *   Whose dimension it is, is checked in tellHelpers().
 */
import { clamp } from '../core/utils.js';
import { E, G, NET } from '../core/state.js';
import { RANK } from '../core/constants.js';
import { CREATURES } from '../data/creatures.js';
import { playBossMove } from '../entities/boss-moves.js';
import { spitAt, tellHelpers } from '../entities/natives.js';
import { tellPlayer } from '../entities/guardians.js';
import { bePoked, pokeForPlayer, receiveTreasure } from '../player/native-gear.js';

export const NATIVE_REQUESTS = ['nativejob', 'poke'];
const POKE_PAUSE = 200;

export function handleNativeRequest(from, message, role) {
  const sender = NET.others.get(from);
  if (!sender?.uid || sender.mode === 'spectator') {
    return;
  }
  const who = { id: from, uid: sender.uid, p: sender.p.clone(), yaw: sender.yaw, role, name: sender.name };
  if (message.k === 'nativejob' && typeof message.t === 'string') {
    who.mayCommand = RANK[role] >= 2 || !!G.allow[from];
    const answer = tellHelpers(who, message.i, message.t.slice(0, 200), !!message.b);
    if (answer) {
      tellPlayer(from, answer);
    }
  }
  const now = performance.now();
  if (message.k === 'poke' && now - (sender.pokedAt ?? -1e9) > POKE_PAUSE) {
    sender.pokedAt = now;
    pokeForPlayer(who, message.p, message.f);
  }
}

const isDirection = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

export function handleNativeAnswer(message) {
  const isForMe = message.to === NET.me;
  if (message.k === 'treasure' && isForMe && CREATURES[message.m]?.native) {
    receiveTreasure(message.m);
  }
  if (message.k === 'poked' && isForMe && ['freeze', 'slow'].includes(message.f)) {
    bePoked(message.f, String(message.n ?? '').slice(0, 16));
  }
  if (!['spit', 'bossbar', 'bossmove'].includes(message.k)) {
    return;
  }
  const creature = E.mobs.find(({ id }) => id === message.i);
  if (!creature?.t.native) {
    return;
  }
  if (message.k === 'spit' && Array.isArray(message.v)) {
    const directions = message.v.slice(0, 5).filter(isDirection);
    spitAt(
      creature,
      directions.map((direction) => new THREE.Vector3(...direction).normalize()),
    );
  }
  if (message.k === 'bossmove' && isDirection(message.p) && isDirection(message.v)) {
    const spots = Array.isArray(message.l) ? message.l.slice(0, 8).filter(isDirection) : [];
    playBossMove(
      creature,
      message.m,
      new THREE.Vector3(...message.p),
      new THREE.Vector3(...message.v).normalize(),
      spots.map((spot) => new THREE.Vector3(...spot)),
    );
  }
  if (message.k === 'bossbar' && Number.isFinite(message.h)) {
    creature.share = clamp(message.h, 0, 1);
  }
}
