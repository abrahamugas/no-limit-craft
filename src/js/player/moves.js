/*
 * Using a power (Z, X, C and H).
 *
 * What: performs one of the four moves of the active power.
 * How: useMove(slot) looks up the move (data/powers.js), checks its waiting time (moveWait in
 *   player/abilities.js, every power has its own) and runs the function for its kind from player/move-kinds.js
 *   or player/huge-moves.js. Everything grows with the power's level: damage, reach and time go up and waiting
 *   goes down. Slot 3 is the huge move and needs the top level. Each use earns one point and each creature hit earns three, for five creatures at most.
 *   A kind that has nothing to do, such as a grab without a creature, returns a message: the player sees it
 *   and can try again at once.
 *   Moves with `hold` do nothing here. The Gloomroot moves are in player/gloomroot.js, the shadow hands in
 *   player/shadow-hands.js, Mimic's in
 *   player/form.js, Snowcrown's in player/snowcrown.js, the storm's in player/storm.js, those of the plant
 *   power in player/plants.js, those of Rocket Fists in player/rocket-fists.js and Singularity's in
 *   player/singularity.js. Alchemy's are in player/alchemy.js and player/snow-building.js. In your own Frost Realm
 *   waits are halved.
 *   C first lets in a friend who knocked at the portal of your domain, if you look at them (player/pockets.js).
 *   In somebody else's domain nothing works (world/domain-rule.js).
 *   During Target practice every move throws a spark instead, so that each power can pass it.
 * Exports: useMove.
 * Careful: creatures are hurt through hitCreatures(), so this works for friends too. The host limits one
 *   hit to 25 damage.
 */
import { G, P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import { MAX_LEVEL, powerInfo } from '../data/powers.js';
import { shoot } from '../entities/projectiles.js';
import { CANCELED, isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { openSnowBox } from '../ui/snow-box.js';
import { openShapeBox } from '../ui/shape-box.js';
import { openDemonBox, openMarkBox, openPotionBox } from '../ui/singularity-boxes.js';
import { activePower, gainXp, moveWait, startWait } from './abilities.js';
import { countMove, isAiming } from './challenges.js';
import { noteUse } from './duel.js';
import { futureSight } from './future-sight.js';
import { goldenCircle, groundFist, mendingCircle } from './alchemy.js';
import { isControlled } from './living-suit.js';
import { isDiving } from './domain-powers.js';
import { isGolden } from './golden.js';
import { shadowHands } from './shadow-hands.js';
import { bloomburst, gloomDomain, raise } from './gloomroot.js';
import { changeBack, copyLooked } from './form.js';
import { giantRocket, loadRocket } from './rocket-fists.js';
import { coreFrost, crownfall, frostRealm, realmPower } from './snowcrown.js';
import { dread, endRide, serpent, stormeye, stormtwist } from './storm.js';
import { medicine, plantDomain, poisonIvy } from './plants.js';
import { KINDS } from './move-kinds.js';
import { HUGE_KINDS } from './huge-moves.js';
import { makeCast } from './casting.js';
import { letInLooked } from './pockets.js';

const C_SLOT = 2;
const HUGE_SLOT = 3;
const RETRY = 0.3;

/** Level 1 is about three quarters of the listed numbers, level 10 double. */
const strength = (level) => 0.6 + level * 0.14;

const OWN_KINDS = {
  bloom: bloomburst,
  // Looked up when used, like those of the plant power.
  hands: (cast) => shadowHands(cast),
  raise,
  // Looked up when used, like those of the plant power.
  gloomdomain: (cast) => gloomDomain(cast),
  copy({ owned }) {
    if (!copyLooked(owned)) {
      return '';
    }
    gainXp(owned, 2);
  },
  shape: () => openShapeBox(),
  snowbuild: () => openSnowBox(),
  corefrost: coreFrost,
  realm: () => frostRealm(),
  crownfall,
  stormtwist,
  serpent,
  dread,
  stormeye,
  // Looked up when used, because player/plants.js may load after this file.
  ivy: (cast) => poisonIvy(cast),
  plantbuild: () => openSnowBox('plants'),
  medicine,
  garden: plantDomain,
  loadquick: loadRocket,
  loadmiddle: loadRocket,
  loadheavy: loadRocket,
  giantrocket: giantRocket,
  potions: () => openPotionBox(),
  marks: () => openMarkBox(),
  foresight: (cast) => futureSight(cast),
  // The waiting time starts when somebody was chosen, see player/singularity.js.
  demon() {
    openDemonBox();
    return '';
  },
  alchemake: () => openSnowBox('alchemy'),
  // Looked up when used, like those of the plant power.
  groundfist: (cast) => groundFist(cast),
  mendcircle: (cast) => mendingCircle(cast),
  goldcircle: (cast) => goldenCircle(cast),
  revert() {
    say(changeBack());
  },
};

const ALL_KINDS = { ...KINDS, ...HUGE_KINDS, ...OWN_KINDS };

function throwSpark(info, owned, slot) {
  startWait(owned, slot, 0.45);
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const from = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(direction, S.third ? 4.6 : 0.9);
  // The bubble effect makes it fly almost straight.
  shoot(from, direction, 40, { dmg: 0, fx: 'fan', col: info.c, size: 1.3 });
}

export function useMove(slot) {
  if (isControlled()) {
    return;
  }
  if (slot === C_SLOT && letInLooked()) {
    return;
  }
  const owned = activePower();
  if (!owned) {
    say('You have no powers yet. Choose one at the PowerSchool.');
    return;
  }
  // The key that called the serpent or the cloud also sends it away.
  if (endRide(slot)) {
    return;
  }
  if (
    moveWait(owned, slot) > 0 ||
    G.mode === 'spectator' ||
    G.role === 'visitor' ||
    isGolden() ||
    isDiving() ||
    P.fx.freeze > 0 ||
    P.fx.dread > 0
  ) {
    return;
  }
  if (isCanceled()) {
    say(CANCELED);
    return;
  }
  const info = powerInfo(owned);
  const move = info.moves[slot];
  if (move.hold) {
    // Works for as long as the key is down, see player/gloomroot.js.
    return;
  }
  if (slot === HUGE_SLOT && owned.level < MAX_LEVEL) {
    say(`${move.n} opens at level ${MAX_LEVEL}. ${info.n} is level ${owned.level}.`);
    return;
  }
  S.swing = 1;
  tone(240 + slot * 90, 0.25, 'triangle', 700 + slot * 150);
  if (isAiming()) {
    throwSpark(info, owned, slot);
    return;
  }
  const power = strength(owned.level);
  const problem = ALL_KINDS[move.kind](makeCast({ move, info, owned, power }));
  if (problem !== undefined) {
    startWait(owned, slot, Math.min(RETRY, move.wait));
    if (problem) {
      say(problem);
    }
    return;
  }
  countMove(slot);
  noteUse(owned);
  startWait(owned, slot, (move.wait * (1.1 - owned.level * 0.05)) / realmPower());
  if (slot === HUGE_SLOT) {
    tone(70, 0.9, 'sawtooth', 35);
    say(`${move.n}!`);
  }
  gainXp(owned, 1);
}
