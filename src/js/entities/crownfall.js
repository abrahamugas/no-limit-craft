/*
 * The look of Crownfall, the huge move of Snowcrown.
 *
 * What: a crown of snow as wide as a house drops out of the sky, stands for a moment and falls apart.
 * How: showCrownfall(p, radius, onLand) hangs a big copy of the power's crown above the spot. stepCrownfalls()
 *   lets it fall, calls onLand() once when it hits the ground, and bursts it into snow afterwards.
 * Exports: showCrownfall, stepCrownfalls, clearCrownfalls.
 * Careful: only a picture. player/snowcrown.js decides who is hit. Friends draw it from a "crownfall" message.
 */
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { buildCrown } from './crown.js';
import { burst } from './particles.js';
import { removeModel } from './models.js';

const HEIGHT = 34;
const FALL_SECONDS = 1;
const STAND_SECONDS = 2.4;
const FLAKES = ['#ffffff', '#f6f2ec', '#a82f4c', '#ffd79a'];

let falling = [];

export function showCrownfall(p, radius, onLand) {
  const crown = buildCrown();
  crown.scale.setScalar(radius * 1.8);
  scene.add(crown);
  falling.push({ crown, p: p.clone(), radius, age: 0, onLand, landed: false });
  tone(1200, FALL_SECONDS, 'sine', 160);
}

/** own and around: how much time went by for the player, and for what is around them. */
export function stepCrownfalls(own, around) {
  for (const fall of [...falling]) {
    // Only the player's own crown has something to do when it lands.
    fall.age += fall.onLand ? own : around;
    const drop = Math.min(1, fall.age / FALL_SECONDS);
    const sink = Math.max(0, fall.age - FALL_SECONDS - STAND_SECONDS * 0.7) * 3;
    fall.crown.position.set(fall.p.x, fall.p.y + HEIGHT * (1 - drop * drop) - sink, fall.p.z);
    fall.crown.rotation.y = (1 - drop) * 2.4;
    if (drop === 1 && !fall.landed) {
      fall.landed = true;
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const edge = fall.p.clone();
        edge.x += Math.sin(angle) * fall.radius * 0.85;
        edge.z += Math.cos(angle) * fall.radius * 0.85;
        burst(edge, FLAKES, 16, 7);
      }
      tone(80, 0.9, 'sawtooth', 30);
      tone(300, 0.5, 'triangle', 60);
      fall.onLand?.();
    }
    if (fall.age > FALL_SECONDS + STAND_SECONDS) {
      burst(fall.p, FLAKES, 60, 8);
      removeModel(fall.crown);
      falling = falling.filter((other) => other !== fall);
    }
  }
}

export function clearCrownfalls() {
  falling.forEach((fall) => removeModel(fall.crown));
  falling = [];
}
