/*
 * Seeded noise.
 *
 * What: repeatable pseudo-random numbers for a position, used to shape terrain and fill chests.
 * How: hash2() scrambles two integers, the world seed and a salt into a number from 0 to 1. noise2()
 *   blends the hashes of the four surrounding grid points; fractalNoise() sums three octaves of it.
 * Exports: hash2, noise2, fractalNoise.
 * Careful: these read W.seed at call time. The exact integer maths decides what every saved world
 *   looks like, so any change here moves the terrain under players' buildings.
 */
import { W } from '../core/state.js';

export function hash2(x, z, salt = 0) {
  let n = Math.imul((x * 374761393) ^ (z * 668265263) ^ ((W.seed + salt) * 1274126177), 1103515245);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

export function noise2(x, z, salt) {
  const cellX = Math.floor(x);
  const cellZ = Math.floor(z);
  const u = smooth(x - cellX);
  const v = smooth(z - cellZ);
  const near = hash2(cellX, cellZ, salt) * (1 - u) + hash2(cellX + 1, cellZ, salt) * u;
  const far = hash2(cellX, cellZ + 1, salt) * (1 - u) + hash2(cellX + 1, cellZ + 1, salt) * u;
  return near * (1 - v) + far * v;
}

export const fractalNoise = (x, z, salt) =>
  noise2(x, z, salt) * 0.6 +
  noise2(x * 2.1, z * 2.1, salt + 7) * 0.28 +
  noise2(x * 4.3, z * 4.3, salt + 13) * 0.12;
