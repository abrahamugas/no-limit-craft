/*
 * Energy balls that were thrown.
 *
 * What: the ball of Energy in the air, your own and those of friends, and how it bursts.
 * How: launchBall({ p, v direction, touch }) lets one fly straight ahead. stepBalls() moves them in steps of at
 *   most 0.35 blocks. touch(point) belongs to the game of whoever threw it (player/energy-ball.js): it hurts who is
 *   there and returns true, and then the ball bursts. A friend's copy has no touch(), so it only shows.
 *   A ball also bursts on a block, at the edge of somebody's private space, and after LIFE seconds.
 * Exports: launchBall, showThrownBall, stepBalls, clearBalls, flying.
 * Careful: it stays within the 64 blocks in which the host lets a power hit players (player/smite.js). It never
 *   changes a block. In slow motion it hangs in the air like every other shot.
 */
import { S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { playerId } from '../core/identity.js';
import { scene } from '../core/renderer.js';
import { POWERS } from '../data/powers.js';
import { isSolid } from '../world/voxels.js';
import { stopsShot } from '../world/private-space.js';
import { shotSpeed } from '../player/slow-time.js';
import { buildEnergyBall, turnEnergyBall } from './energy-ball.js';
import { burst } from './particles.js';

const SPEED = 30;
const LIFE = 1.8;
const STEP = 0.35;
const MOST_BALLS = 30;
const COLORS = [POWERS.energy.c, POWERS.energy.c2, '#a8fff0'];

let balls = [];

export const flying = () => balls;

export function launchBall({ p, v, touch = null }) {
  if (balls.length >= MOST_BALLS) {
    scene.remove(balls.shift().m);
  }
  const m = buildEnergyBall();
  m.scale.setScalar(1.6);
  m.position.copy(p);
  scene.add(m);
  balls.push({ p: p.clone(), v: v.clone().normalize().multiplyScalar(SPEED), left: LIFE, m, touch });
  tone(300, 0.35, 'sawtooth', 900);
}

/** A friend threw one: the lists come from a message. */
export function showThrownBall(p, v) {
  const direction = new THREE.Vector3(...v);
  if (direction.lengthSq() > 0.01) {
    launchBall({ p: new THREE.Vector3(...p), v: direction });
  }
}

export function clearBalls() {
  balls.forEach((ball) => scene.remove(ball.m));
  balls = [];
}

/** One frame of one ball. Returns whether it burst. */
function moveBall(ball, dt) {
  ball.left -= dt;
  const steps = Math.ceil((SPEED * dt) / STEP);
  for (let i = 0; i < steps; i++) {
    const from = ball.p.clone();
    ball.p.addScaledVector(ball.v, dt / steps);
    if (ball.touch && stopsShot(ball, from, ball.p, playerId())) {
      ball.p.copy(from);
      return true;
    }
    if (isSolid(Math.floor(ball.p.x), Math.floor(ball.p.y), Math.floor(ball.p.z)) || ball.touch?.(ball.p)) {
      return true;
    }
  }
  return ball.left <= 0;
}

export function stepBalls(frameTime) {
  balls = balls.filter((ball) => {
    const isOver = moveBall(ball, frameTime * shotSpeed(ball));
    if (isOver) {
      burst(ball.p, COLORS, 40, 7);
      tone(140, 0.3, 'sawtooth', 45);
      scene.remove(ball.m);
      return false;
    }
    ball.m.position.copy(ball.p);
    turnEnergyBall(ball.m, S.clock * 3);
    return true;
  });
}
