/*
 * What power moves look like.
 *
 * What: the flames, waves, whirlwinds, beams and falling things of every move, made of small cubes.
 * How: showLook(look) adds cubes to one shared InstancedMesh. LOOKS has a function per type that says where
 *   each cube is while its life goes from 0 to 1. A look is
 *     { t type, p [x, y, z], v [x, y, z] direction, s size in blocks, d seconds, c [two colours] }
 *   and `follow` (anything with a position p) makes it move along with a player.
 *   Friends get the same look in a "look" message (net/messages.js), so everybody sees the move.
 * Exports: LOOK_TYPES, showLook, stepLooks, clearLooks.
 * Careful: only pictures. player/move-kinds.js decides who gets hurt. Cubes are recycled, so a great many
 *   looks at once only cut the oldest ones short.
 */
import { rnd, pick } from '../core/utils.js';
import { scene } from '../core/renderer.js';
import { cubeGeometry } from './models.js';

const CUBES = 1500;
const TURN = Math.PI * 2;

const mesh = new THREE.InstancedMesh(cubeGeometry, new THREE.MeshBasicMaterial({ toneMapped: false }), CUBES);
mesh.frustumCulled = false;
mesh.visible = false;
scene.add(mesh);

const cubes = Array.from({ length: CUBES }, () => ({ life: 0 }));
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const color = new THREE.Color();
let next = 0;

const swell = (age) => Math.sin(Math.PI * Math.min(1, age * 0.9 + 0.1));

/**
 * One entry per type: how many cubes, and a function that makes one cube. It gets the look's size s,
 * seconds d and sideways and forward directions, and returns { wait, life, size, at(age, out) }, where at()
 * writes the place relative to the look into out and may return a size factor.
 */
const LOOKS = {
  cone: {
    count: 90,
    cube({ s, ahead }) {
      const reach = s * rnd(0.4, 1);
      const spread = [rnd(-0.32, 0.32), rnd(-0.16, 0.24), rnd(-0.32, 0.32)];
      return {
        wait: rnd(0, 0.3),
        life: rnd(0.35, 0.6),
        size: rnd(0.14, 0.42),
        at(age, out) {
          out.set(ahead.x + spread[0], ahead.y + spread[1], ahead.z + spread[2]).multiplyScalar(reach * age);
        },
      };
    },
  },
  ring: {
    count: 130,
    cube({ s }) {
      const angle = rnd(0, TURN);
      const high = rnd(0.1, 0.9);
      return {
        life: rnd(0.5, 0.75),
        size: rnd(0.2, 0.5),
        at(age, out) {
          const out2 = s * (1 - (1 - age) * (1 - age));
          out.set(Math.cos(angle) * out2, high * swell(age), Math.sin(angle) * out2);
        },
      };
    },
  },
  wave: {
    count: 190,
    cube({ s, d, flat, side }) {
      const across = rnd(-1, 1);
      const high = rnd(0, 1);
      const lag = rnd(0, 1.6) + high * -0.8;
      return {
        life: d,
        size: rnd(0.35, 0.75),
        at(age, out) {
          const crest = 2.6 * (1 - across * across * 0.5) * Math.min(1, age * 5);
          out.copy(flat).multiplyScalar(age * s - lag);
          out.addScaledVector(side, across * 4.8);
          out.y = high * crest + Math.sin(age * 20 + across * 5) * 0.12;
          return Math.min(1, (1 - age) * 5);
        },
      };
    },
  },
  swell: {
    count: 300,
    cube({ s, d }) {
      const angle = rnd(0, TURN);
      const high = Math.random();
      const lag = rnd(0, 1.4);
      return {
        life: d,
        size: rnd(0.45, 0.95),
        at(age, out) {
          const radius = Math.max(0, age * s - lag - high * 0.6);
          out.set(Math.cos(angle) * radius, high * 3.4 * Math.min(1, age * 4), Math.sin(angle) * radius);
          return Math.min(1, (1 - age) * 4);
        },
      };
    },
  },
  spikes: {
    count: 90,
    cube({ s, flat, side }) {
      const along = rnd(0.06, 1);
      const across = rnd(-0.8, 0.8);
      const high = rnd(0.4, 2.6) * (1 - Math.abs(across) * 0.6);
      return {
        wait: along * 0.35,
        life: rnd(0.7, 0.95),
        size: rnd(0.3, 0.55),
        tall: 2.2,
        still: true,
        at(age, out) {
          out
            .copy(flat)
            .multiplyScalar(along * s)
            .addScaledVector(side, across);
          out.y = high * Math.min(1, age * 6) - Math.max(0, age - 0.7) * 8;
        },
      };
    },
  },
  field: {
    count: 120,
    cube({ s, d }) {
      const angle = rnd(0, TURN);
      const out2 = s * Math.sqrt(Math.random());
      const high = rnd(0.5, 1.7);
      const beats = Math.max(1, Math.round(d / 0.7));
      const phase = Math.random();
      return {
        life: d,
        size: rnd(0.2, 0.5),
        at(age, out) {
          const beat = (age * beats + phase) % 1;
          out.set(Math.cos(angle) * out2, high * beat, Math.sin(angle) * out2);
          return Math.sin(Math.PI * beat) * Math.min(1, (1 - age) * 8);
        },
      };
    },
  },
  rain: {
    count: 150,
    cube({ s, d }) {
      const angle = rnd(0, TURN);
      const out2 = s * Math.sqrt(Math.random());
      const beats = Math.max(1, Math.round(d / 0.6));
      const phase = Math.random();
      return {
        life: d,
        size: rnd(0.14, 0.34),
        tall: 1.8,
        still: true,
        at(age, out) {
          const beat = (age * beats + phase) % 1;
          out.set(Math.cos(angle) * out2, 9 * (1 - beat), Math.sin(angle) * out2);
          return Math.min(1, (1 - age) * 8);
        },
      };
    },
  },
  swirl: {
    count: 170,
    cube({ s, d, flat, speed }) {
      const high = Math.random();
      const phase = rnd(0, TURN);
      const wide = s * (0.25 + high * 0.85) * rnd(0.8, 1.1);
      return {
        life: d,
        size: rnd(0.2, 0.5),
        at(age, out) {
          const angle = phase + age * d * (9 - high * 4);
          out.copy(flat).multiplyScalar(speed * age * d);
          out.x += Math.cos(angle) * wide;
          out.z += Math.sin(angle) * wide;
          out.y = high * s * 1.7;
          return Math.min(1, age * 8, (1 - age) * 8);
        },
      };
    },
  },
  dome: {
    count: 130,
    cube({ s, d }) {
      const high = Math.random();
      const phase = rnd(0, TURN);
      const flatRadius = s * Math.sqrt(1 - high * high);
      return {
        life: d,
        size: rnd(0.12, 0.3),
        at(age, out) {
          const angle = phase + age * d * 0.8;
          out.set(Math.cos(angle) * flatRadius, high * s, Math.sin(angle) * flatRadius);
          return Math.min(1, age * 10, (1 - age) * 8);
        },
      };
    },
  },
  orbit: {
    count: 60,
    cube({ s, d }) {
      const arm = Math.floor(rnd(0, 6));
      const loose = [rnd(-0.2, 0.2), rnd(0.7, 1.2), rnd(-0.2, 0.2)];
      return {
        life: d,
        size: rnd(0.18, 0.4),
        at(age, out) {
          const angle = (arm / 6) * TURN + age * d * 5;
          out.set(Math.cos(angle) * s + loose[0], loose[1], Math.sin(angle) * s + loose[2]);
          return Math.min(1, age * 10, (1 - age) * 8);
        },
      };
    },
  },
  beam: {
    count: 70,
    cube({ s, d, ahead }) {
      const along = Math.random() * s;
      const loose = [rnd(-0.14, 0.14), rnd(-0.14, 0.14), rnd(-0.14, 0.14)];
      return {
        life: d,
        size: rnd(0.12, 0.3),
        at(age, out) {
          out.copy(ahead).multiplyScalar(along);
          out.x += loose[0];
          out.y += loose[1];
          out.z += loose[2];
          return 1 - age * 0.6;
        },
      };
    },
  },
  /** A thick beam that shoots outwards, for the huge ones. */
  ray: {
    count: 240,
    cube({ s, d, ahead }) {
      const start = Math.random() * s;
      const loose = [rnd(-0.55, 0.55), rnd(-0.55, 0.55), rnd(-0.55, 0.55)];
      return {
        life: d,
        size: rnd(0.25, 0.7),
        at(age, out) {
          out.copy(ahead).multiplyScalar(start + age * 5);
          out.x += loose[0];
          out.y += loose[1];
          out.z += loose[2];
          return 1 - age * 0.6;
        },
      };
    },
  },
  fountain: {
    count: 200,
    cube({ s, d }) {
      const angle = rnd(0, TURN);
      const out2 = s * rnd(0.2, 1);
      const high = rnd(5, 11);
      return {
        wait: rnd(0, Math.max(0.1, d - 1.3)),
        life: rnd(1, 1.4),
        size: rnd(0.3, 0.75),
        at(age, out) {
          out.set(
            Math.cos(angle) * out2 * age,
            4 * high * age * (1 - age) - 5 * age * age,
            Math.sin(angle) * out2 * age,
          );
        },
      };
    },
  },
  drop: {
    count: 160,
    cube({ s, d }) {
      const spot = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))
        .normalize()
        .multiplyScalar(s * rnd(0.6, 1));
      const tail = Math.random() < 0.3 ? rnd(1, 7) : 0;
      return {
        life: d,
        size: rnd(0.4, 1),
        at(age, out) {
          out.copy(spot);
          out.y += s + 26 * (1 - age * age) + tail;
        },
      };
    },
  },
  pull: {
    count: 120,
    cube({ s, d }) {
      const phase = rnd(0, TURN);
      const beats = Math.max(1, Math.round(d / 0.7));
      const start = Math.random();
      return {
        life: d,
        size: rnd(0.18, 0.42),
        at(age, out) {
          const beat = (age * beats + start) % 1;
          const angle = phase + beat * 4;
          const out2 = s * (1 - beat);
          out.set(Math.cos(angle) * out2, 0.3 + beat * 0.8, Math.sin(angle) * out2);
          return Math.min(1, beat * 5, (1 - age) * 8);
        },
      };
    },
  },
};

export const LOOK_TYPES = Object.keys(LOOKS);

/** `theirs`: by somebody else, so slow motion holds it back (player/slow-time.js). */
export function showLook({ t, p, v = [0, 0, 1], s, d = 0.6, c, speed = 5 }, follow, theirs = false) {
  const type = LOOKS[t];
  const ahead = new THREE.Vector3(...v);
  const flat = new THREE.Vector3(v[0], 0, v[2]);
  if (flat.lengthSq()) {
    flat.normalize();
  }
  const side = new THREE.Vector3(flat.z, 0, -flat.x);
  const origin = new THREE.Vector3(...p);
  // Wide looks need more cubes to stay dense.
  const count = Math.round(type.count * (s > 12 && t !== 'beam' && t !== 'ray' ? 1.7 : 1));
  for (let i = 0; i < count; i++) {
    const cube = type.cube({ s, d, ahead, flat, side, speed: flat.lengthSq() ? speed : 0 });
    cubes[next] = {
      wait: 0,
      tall: 1,
      spin: cube.still ? 0 : rnd(-6, 6),
      ...cube,
      max: cube.life,
      origin,
      follow,
      theirs,
    };
    mesh.setColorAt(next, color.set(pick(c)).convertSRGBToLinear());
    next = (next + 1) % CUBES;
  }
  mesh.instanceColor.needsUpdate = true;
  mesh.visible = true;
}

export function clearLooks() {
  cubes.forEach((cube) => {
    cube.life = 0;
  });
}

/** own and around: how much time went by for the player, and for what is around them. */
export function stepLooks(own, around) {
  if (!mesh.visible) {
    return;
  }
  let alive = false;
  cubes.forEach((cube, i) => {
    const dt = cube.theirs ? around : own;
    let size = 0;
    if (cube.life > 0) {
      alive = true;
      if (cube.wait > 0) {
        cube.wait -= dt;
      } else {
        cube.life -= dt;
        const age = Math.min(1, 1 - cube.life / cube.max);
        position.set(0, 0, 0);
        const factor = cube.at(age, position) ?? swell(age);
        size = cube.life > 0 ? cube.size * Math.max(0, factor) : 0;
        position.add(cube.follow?.p || cube.origin);
        turn.setFromEuler(euler.set(cube.spin * age, cube.spin * age * 0.7, 0));
      }
    }
    mesh.setMatrixAt(i, matrix.compose(position, turn, scale.set(size, size * (cube.tall || 1), size)));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = alive;
}
