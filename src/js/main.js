/*
 * Boot and the main loop.
 *
 * What: wires every module together, starts the game on the menu, and runs one frame at a time.
 * How: boot happens once, in the order at the bottom of this file. Each animation frame calls
 *   step(dt), which does, in order:
 *     1. re-mesh a few changed chunks,
 *     2. simulate (unless paused): the clock, the player, projectiles, and then either creatures and
 *        timed blocks (host or single player) or gliding creatures to where the host says (client),
 *     3. animate creatures, friends and particles,
 *     4. place the camera (first person, third person, or the slow orbit behind the menu),
 *     5. update the sky and render.
 * Exports: nothing. Sets window.__nlc with the state objects and a few functions for automated tests.
 * Careful: dt is capped at 0.05 s so a slow frame cannot fling things through walls. Single player
 *   pauses while a dialog is open; with a friend in the world the game keeps running. Tests drive time by
 *   calling __nlc.step(dt) directly instead of waiting for frames.
 */
import { $ } from './core/utils.js';
import { playerId } from './core/identity.js';
import { store, persist } from './core/storage.js';
import { G, P, W, E, S, NET, isNight, pocketAt } from './core/state.js';
import { scene, camera, renderer, resizeView, setRenderScale } from './core/renderer.js';
import { BLOCKS } from './data/blocks.js';
import { WEAPONS } from './data/weapons.js';
import { SUITS } from './data/suits.js';
import { CREATURES } from './data/creatures.js';
import { getBlock, isSolid, middleOf } from './world/voxels.js';
import { rebuildDirtyChunks, updateRooms } from './world/chunks.js';
import { loadWorld } from './world/loader.js';
import { updateSky } from './world/sky.js';
import { setGraphics } from './world/graphics.js';
import { buildDomainBody, whirlAround } from './entities/domain-body.js';
import { removeModel } from './entities/models.js';
import { buildPersonModel } from './entities/person-model.js';
import { stepParticles } from './entities/particles.js';
import { spawnCreature, nearest } from './entities/creatures.js';
import { drawCreatures } from './entities/crowd.js';
import { stepSpawnQueue } from './entities/spawn-queue.js';
import { refreshShapes } from './entities/bumping.js';
import { stepCreature } from './entities/creature-ai.js';
import { shoot, stepShots } from './entities/projectiles.js';
import { spawnWildCreature, keepPopulated, spawnMenuCreatures } from './entities/population.js';
import { stepPlayer } from './player/movement.js';
import { showMineFrame } from './player/tools.js';
import { animateHand, handGroup, renderHand } from './player/hand.js';
import { stepAbilities } from './player/abilities.js';
import { isDemon, stepDemons } from './player/demon.js';
import { stepKeepPowers } from './ui/keep-powers.js';
import { stepCopies } from './player/copies.js';
import { stepLivingSuit } from './player/living-suit.js';
import { stepDropping } from './player/dropping.js';
import { stepDropped } from './entities/dropped-items.js';
import { drawItems } from './entities/lying-items.js';
import { stepForm } from './player/form.js';
import { bodyHeight, eyeHeight, wornSuit } from './player/body.js';
import { showOwnForm, swingLimbs } from './entities/form-model.js';
import { stepEffects } from './player/effects.js';
import { drawEffects, drawMarks } from './entities/singularity-look.js';
import { stepEye } from './player/eye.js';
import { ownSpeed, sharedSpeedAt, speedAt, stepSlowTime } from './player/slow-time.js';
import { stepChallenge } from './player/challenges.js';
import { stepDuel } from './player/duel.js';
import { stepTeachers } from './entities/teachers.js';
import { stepGloomroot } from './player/gloomroot.js';
import { stepSelecting } from './player/selecting.js';
import { stepSnow } from './player/snow-building.js';
import { snowcrownLevel, stepSnowcrown } from './player/snowcrown.js';
import { stepStorm } from './player/storm.js';
import { drawStorms } from './entities/storm-look.js';
import { mossGrowth, stepCorruption } from './player/corruption.js';
import { stepServants } from './entities/servants.js';
import { drawMoss } from './entities/servant-look.js';
import { stepPlants } from './player/plants.js';
import { stepAlchemy } from './player/alchemy.js';
import { stepVial } from './player/singularity.js';
import { stepGolden } from './player/golden.js';
import { stepCircles } from './entities/circles.js';
import { stepFists } from './entities/ground-fists.js';
import { drawGold } from './entities/gold.js';
import { stepSprouts } from './entities/garden-plants.js';
import { drawVines } from './entities/vines.js';
import { stepRealms } from './world/frost-realm.js';
import { drawSpaces } from './entities/space-look.js';
import { keepCreaturesOut } from './world/private-space.js';
import { stepPrivateSpace } from './player/private-space.js';
import { stepPockets } from './player/pockets.js';
import { drawPortals } from './entities/portal-look.js';
import { stepGearMoves } from './player/gear-moves.js';
import { boundBy, stepNativeGear } from './player/native-gear.js';
import { stepGearTraps } from './entities/gear-trap-look.js';
import { stepDomainPowers } from './player/domain-powers.js';
import { stepDomainBody } from './player/domain-body.js';
import { drawRealms, tintFog } from './entities/realm-look.js';
import { stepBalls } from './entities/flying-balls.js';
import { stepRockets } from './entities/rockets.js';
import { wearEnergyBall } from './entities/energy-ball.js';
import { wearGauntlets } from './entities/gauntlets.js';
import { ballInHand, stepEnergyBall } from './player/energy-ball.js';
import { rocketLevel, rocketSlot, stepRocketFists } from './player/rocket-fists.js';
import { stepCrownfalls } from './entities/crownfall.js';
import { wearCrown } from './entities/crown.js';
import { CORE_SECONDS, drawCore } from './entities/core-frost.js';
import { stepMoss } from './world/moss.js';
import { stepNatives } from './entities/natives.js';
import { stepMossGolems } from './entities/moss-golems.js';
import { stepLooks } from './entities/power-looks.js';
import { stepCasting } from './player/casting.js';
import { stepTempBlocks } from './world/temp-blocks.js';
import { stepBlooms } from './entities/bloom.js';
import { stepRootbursts } from './entities/rootburst.js';
import { initInput } from './player/input.js';
import { runCommand } from './commands/run.js';
import { checkLogin } from './net/account.js';
import { saveOnline, startOnlineTimer } from './net/away.js';
import { startOwnTimer } from './net/own-worlds.js';
import { everyone, friendsAreHere } from './net/link.js';
import { startFriends } from './net/friends.js';
import { startNetworkTimers } from './net/sync.js';
import { updateHudEveryFrame } from './ui/hud.js';
import { initCommandBar } from './ui/modal.js';
import { initHudButtons } from './ui/pause.js';
import { initMenu, showTab, drawTerrainChoices, MENU_SEED } from './ui/menu.js';
import { initMailbox } from './ui/mailbox.js';
import { openInviteLink } from './ui/join-screen.js';
import { saveWorld, playWorld, quitToMenu, travelTo, startAutosave } from './session.js';
import { updateMarkers } from './ui/markers.js';
import { updateBossBar } from './ui/boss-bar.js';
import { updateDuelHud } from './ui/duel-hud.js';
import { updatePowerHud } from './ui/power-hud.js';
import { initTouchControls, updateTouchControls } from './ui/touch-controls.js';
import { stepBossMoves } from './entities/boss-moves.js';

const MAX_NIGHT_MONSTERS = 10;
/** This many creatures near the player think every frame; the rest take turns. */
const BUSY_CREATURES = 160;
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;

let previousFrameTime = 0;
let nightSpawnTimer = 0;
let turnCounter = 0;
/** Seconds of animation for everything but the player. Hardly moves during slow motion. */
let clockAround = 0;
let pieCannonTimer = 0;

/** Every pie cannon throws a harmless pie at the nearest creature within 9 blocks. */
function firePieCannons() {
  for (const index of W.special) {
    const centre = middleOf(index);
    const target = nearest(centre, E.mobs, (creature) => creature.k !== 'tickler');
    if (target && target.p.distanceTo(centre) < 9) {
      const direction = target.p.clone();
      direction.y += 0.7;
      direction.sub(centre).normalize();
      shoot(centre.addScaledVector(direction, 1), direction, 15, { dmg: 0, fx: 'pie', col: '#fff4e6' });
    }
  }
}

/** Host and single player: run every creature, pie cannons and night monsters. */
function simulateWorld(dt) {
  const players = everyone();
  // In a crowd, creatures that are far away move less often but in bigger steps.
  const turns = Math.min(8, Math.ceil(E.mobs.length / BUSY_CREATURES));
  turnCounter++;
  for (const creature of E.mobs) {
    // A creature can be removed by an earlier one in the same frame.
    if (creature.gone) {
      continue;
    }
    if (turns === 1 || (creature.near && creature.g)) {
      stepCreature(creature, dt * sharedSpeedAt(creature.p), players);
    } else if ((creature.id + turnCounter) % turns === 0) {
      stepCreature(creature, Math.min(0.25, dt * turns) * sharedSpeedAt(creature.p), players);
    }
  }
  stepMossGolems(dt, players);
  stepNatives(dt, players);
  pieCannonTimer -= dt;
  if (pieCannonTimer < 0) {
    pieCannonTimer = 1.1;
    firePieCannons();
  }
  nightSpawnTimer -= dt;
  if (nightSpawnTimer < 0) {
    nightSpawnTimer = 4;
    keepPopulated(players);
    const monsters = E.mobs.filter(
      (creature) => creature.t.hos && creature.t.hos !== 3 && !creature.t.native,
    ).length;
    if (isNight() && G.set.nightMobs && G.mode !== 'creative' && monsters < MAX_NIGHT_MONSTERS) {
      spawnWildCreature(true);
    }
  }
}

/** Client: creatures glide towards the last position the host sent. */
function followHostCreatures(dt) {
  for (const creature of E.mobs) {
    if (!creature.to) {
      continue;
    }
    const blend = Math.min(1, dt * 7);
    const oldX = creature.p.x;
    const oldZ = creature.p.z;
    creature.p.x += (creature.to[0] - oldX) * blend;
    creature.p.y += (creature.to[1] - creature.p.y) * blend;
    creature.p.z += (creature.to[2] - oldZ) * blend;
    creature.v.x = (creature.p.x - oldX) / dt;
    creature.v.z = (creature.p.z - oldZ) / dt;
    creature.walk += Math.hypot(creature.v.x, creature.v.z) * dt * 5;
  }
}

/** On the menu the cast stands still, except the Mumbler and the Tickler, who dance. */
function animateMenuCreatures(dt) {
  const players = everyone();
  for (const creature of [...E.mobs]) {
    const dances = creature.k === 'zombie' || creature.k === 'tickler';
    creature.order = creature.order || { do: dances ? 'dance' : 'stay' };
    stepCreature(creature, dt, players);
  }
}

/** How much moss there is on somebody whom Gloomroot gear holds or infects. */
const mossOf = (bound) => (bound === 'snare' ? 1 : bound === 'infect' ? 0.6 : 0);

function animateFriends(dt) {
  for (const friend of NET.others.values()) {
    const blend = Math.min(1, dt * 10);
    if (pocketAt(friend.p) !== pocketAt(friend.to)) {
      // Into a private dimension or out of it is a jump, not a flight across the map.
      friend.p.copy(friend.to);
    }
    const distance = friend.p.distanceTo(friend.to);
    friend.p.lerp(friend.to, blend);
    if (friend.body) {
      const speed = (distance * blend) / (dt || 1);
      friend.still = distance > 0.03 ? 0 : friend.still + dt;
      friend.body.draw({ p: friend.p, yaw: friend.yaw, speed, still: friend.still }, dt, clockAround);
      drawGold(friend.g, friend.gold);
      continue;
    }
    whirlAround(friend.g, clockAround);
    wearCrown(friend.g, friend.crown > 0);
    wearGauntlets(friend.g, friend.rockets > 0 ? friend.fists : null);
    wearEnergyBall(friend.g, friend.ball, clockAround);
    const wound =
      friend.frost > 0 && friend.ivy
        ? 'ivy'
        : friend.bound === 'wrap'
          ? 'thorns'
          : friend.herbs
            ? 'herbs'
            : '';
    friend.vines = wound ? (friend.vines || 0) + dt : 0;
    drawVines(friend.g, wound, friend.vines);
    drawCore(friend.g, friend.frost > 0 && !friend.ivy ? 1.05 - friend.frost / CORE_SECONDS : 0);
    drawMoss(friend.g, Math.max(friend.moss || 0, mossOf(friend.bound)));
    drawEffects(friend.g, isDemon(friend.uid), friend.effects, clockAround);
    drawGold(friend.g, friend.gold);
    friend.g.position.copy(friend.p);
    friend.g.rotation.y = friend.yaw;
    friend.w += distance * blend * 4;
    swingLimbs(friend.g, friend.w, Math.min(0.8, distance * 2));
  }
}

/** The player's own body, as long as they have not changed shape (entities/form-model.js draws shapes). */
function drawOwnBody(dt) {
  if (S.me && P.domainBody && S.me.userData.gfx !== S.gfx) {
    removeModel(S.me);
    S.me = null;
  }
  if (!S.me) {
    const suit = wornSuit();
    S.me = P.domainBody ? buildDomainBody(P.domainBody) : buildPersonModel(suit ? suit.col : '#74b8c9', suit);
    S.me.userData.gfx = S.gfx;
  }
  whirlAround(S.me, S.clock);
  wearCrown(S.me, snowcrownLevel() > 0);
  wearGauntlets(S.me, rocketLevel() ? rocketSlot() : null);
  wearEnergyBall(S.me, ballInHand(), S.clock);
  const poisoned = P.fx.core > 0 && P.coreIvy;
  drawVines(S.me, poisoned ? 'ivy' : P.fx.wrap > 0 ? 'thorns' : P.fx.herbs > 0 ? 'herbs' : '');
  drawCore(S.me, P.fx.core > 0 && !poisoned ? 1.05 - P.fx.core / P.coreTime : 0);
  drawMoss(S.me, Math.max(mossGrowth(), mossOf(boundBy())));
  drawEffects(S.me, isDemon(playerId()), Object.keys(P.effects), S.clock);
  drawGold(S.me, !!P.gold);
  S.me.position.copy(P.p);
  S.me.rotation.y = P.yaw;
  const groundSpeed = P.storm ? 0 : Math.hypot(P.v.x, P.v.z);
  P.w = (P.w || 0) + groundSpeed * dt * 3;
  swingLimbs(S.me, P.w, Math.min(0.8, groundSpeed * 0.2));
}

/** Show the player's own body and pull the camera back until a block is in the way (4 blocks at most, more for big shapes). */
function thirdPersonView(eye, dt) {
  if (!P.form) {
    drawOwnBody(dt);
  }
  const backwards = new THREE.Vector3(0, 0, 1).applyEuler(camera.rotation);
  let distance = 0;
  const blockedAt = (reach) => {
    const cell = ['x', 'y', 'z'].map((axis) => Math.floor(eye[axis] + backwards[axis] * reach));
    return isSolid(...cell) && !P.passes?.(getBlock(...cell));
  };
  const furthest = 4 + Math.max(0, bodyHeight() - 1.7) * 2 + (P.storm ? 5 : 0);
  while (distance < furthest && !blockedAt(distance + 0.3)) {
    distance += 0.2;
  }
  eye.addScaledVector(backwards, distance);
}

function placeGameCamera(dt) {
  const eye = P.p.clone();
  eye.y += eyeHeight();
  camera.rotation.order = 'YXZ';
  camera.rotation.set(P.pitch, P.yaw + Math.PI, 0);
  const showBody = S.third && G.mode !== 'spectator' && !P.turned && !P.sunk;
  if (showBody || (S.third && P.sunk)) {
    // The view stays the same while you are in the ground.
    thirdPersonView(eye, dt);
  }
  if (S.me) {
    S.me.visible = showBody && !P.form && !P.blend;
  }
  showOwnForm(showBody && !P.wearer, dt, S.clock);
  camera.position.copy(eye);
  animateHand(dt, S.clock);
  camera.updateMatrixWorld();
  updateHudEveryFrame();
  updatePowerHud();
  updateTouchControls();
  updateDuelHud();
  updateBossBar();
  stepBossMoves(dt);
  updateMarkers();
}

function placeMenuCamera() {
  const angle = reducedMotion ? 0.6 : 0.6 + S.clock * 0.05;
  handGroup.visible = false;
  if (S.me) {
    S.me.visible = false;
  }
  showOwnForm(false);
  camera.position.set(49 + Math.sin(angle) * 22, 30, 49 + Math.cos(angle) * 22);
  camera.lookAt(49, 18, 49);
  G.time = 0.2;
}

/** Advance the whole game by dt seconds and draw it. */
function step(dt) {
  const view = G.on ? P.p : camera.position;
  rebuildDirtyChunks(G.on ? 6 : 36, view.x, view.z, view.y);
  updateRooms(view);
  refreshShapes();
  stepKeepPowers();
  const paused = G.on && !$('modal').hidden && !friendsAreHere();
  if (G.on && !paused) {
    // A full day lasts ten minutes. Clients advance their own clock between the host's updates.
    G.time = (G.time + dt / 600) % 1;
    stepEye(dt);
    stepSlowTime(dt);
    // While an energy eye slows down time, `own` is the player's time and `around` that of things near them.
    const own = dt * ownSpeed();
    const around = dt * speedAt(P.p);
    stepStorm(dt, own);
    stepGolden(dt);
    stepLivingSuit(dt);
    stepPlayer(own);
    stepCopies();
    stepDropping();
    stepEffects(own);
    stepDemons(dt);
    stepVial();
    stepAbilities(own);
    stepForm(own);
    stepChallenge(own);
    stepDuel(around);
    stepGloomroot(own);
    stepCasting(own);
    stepTempBlocks(dt);
    stepSelecting();
    stepSnow(own);
    stepSnowcrown(own);
    stepPrivateSpace();
    stepPockets();
    stepCorruption(own);
    stepPlants(own);
    stepAlchemy(dt);
    stepRealms(dt);
    stepDomainBody();
    stepDomainPowers(own);
    stepNativeGear(own);
    stepGearMoves(dt);
    stepCrownfalls(own, around);
    stepRocketFists();
    stepEnergyBall();
    stepRockets(dt);
    stepBalls(dt);
    stepShots(dt);
    if (!NET.client) {
      stepSpawnQueue(dt);
      simulateWorld(dt);
      // After they have moved, so that nobody ever sees one inside.
      W.realms.forEach(keepCreaturesOut);
      stepServants();
      stepMoss(dt);
    } else {
      followHostCreatures(dt);
    }
  } else if (!G.on) {
    animateMenuCreatures(dt);
  }
  const seen = G.on ? dt * speedAt(P.p) : dt;
  const ownSeen = G.on ? dt * ownSpeed() : dt;
  clockAround += seen;
  drawCreatures(seen, clockAround);
  animateFriends(dt);
  drawItems(seen, clockAround);
  stepDropped(seen, clockAround);
  stepTeachers(seen, clockAround);
  stepParticles(ownSeen);
  stepBlooms(ownSeen, seen);
  stepRootbursts(ownSeen);
  stepLooks(ownSeen, seen);
  stepSprouts(seen);
  stepGearTraps(dt);
  stepCircles(dt);
  stepFists(seen);
  drawRealms(dt);
  drawSpaces(dt);
  drawPortals(dt);
  drawStorms(seen);
  drawMarks(S.clock);
  if (G.on) {
    placeGameCamera(dt);
  } else {
    placeMenuCamera();
  }
  showMineFrame();
  const daylight = updateSky(seen, clockAround);
  tintFog();
  renderer.render(scene, camera);
  renderHand(daylight);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - previousFrameTime) / 1000 || 0);
  previousFrameTime = now;
  S.clock += dt;
  step(dt);
}

// ---- boot ----
initInput();
initTouchControls();
initCommandBar();
initHudButtons();
initMenu();
initMailbox();
startAutosave();
startOnlineTimer();
startOwnTimer();
startNetworkTimers();
addEventListener('resize', resizeView);
setRenderScale(G.set.renderScale);

loadWorld(MENU_SEED, 'isles');
spawnMenuCreatures();
drawTerrainChoices();
showTab('play');
openInviteLink();
checkLogin(() => !G.on && showTab('play')).then(startFriends);
setGraphics(G.set.story ? 1 : 0);
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
window.__nlc = {
  scene,
  G,
  P,
  W,
  E,
  S,
  NET,
  store,
  BLOCKS,
  WEAPONS,
  SUITS,
  CREATURES,
  persist,
  runCommand,
  step,
  spawn: spawnCreature,
  loadWorld,
  getB: getBlock,
  saveWorld,
  playWorld,
  quitToMenu,
  saveOnline,
  travelTo,
};
