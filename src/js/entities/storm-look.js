/*
 * What the storm power looks like.
 *
 * What: tornadoes, the lightning serpent, the storm cloud, lightning, the roots that hold the energy eye's owner,
 *   and the trembling of somebody who is scared.
 * How: drawStorms() runs every frame. A tornado is two see-through funnels, whose shader paints streaks of dust
 *   (in square steps in pixel graphics, smooth in realistic graphics), with bits of earth flying around them.
 *   The serpent is a chain of glowing blocks that follows the path of whoever rides it, with a head of its own.
 *   The cloud is a ring of puffs with a hole in the middle, so that whoever is the storm can look down through it.
 *   showBolt(from, to) draws one jagged flash of lightning that fades within half a second.
 *   What to draw comes from W.tornadoes, stormState() for the local player and `riding` of each friend.
 * Exports: showBolt, drawStorms, clearStormLooks.
 * Careful: only pictures. Everything that is added to the scene here is taken out and its own materials are disposed.
 */
import { rnd } from '../core/utils.js';
import { G, P, S, W, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { camera, scene } from '../core/renderer.js';
import { STORM_STATES, stormState } from '../player/storm.js';
import { cubeGeometry, roundedGeometry, addPart, removeModel } from './models.js';

const TURN = Math.PI * 2;
const matrix = new THREE.Matrix4();
const place = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

function put(mesh, index, p, sx, sy, sz, rotation = null) {
  if (rotation) {
    turn.copy(rotation);
  } else {
    turn.identity();
  }
  mesh.setMatrixAt(index, matrix.compose(p, turn, size.set(sx, sy, sz)));
}

function many(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  return mesh;
}

/** How wide a tornado is at a height from 0 to 1, as a share of its radius. */
const funnel = (high) => 0.2 + 1.15 * Math.pow(high, 1.35);

// ---- tornadoes ----

const FUNNEL_HEIGHT = 3.1;
const DEBRIS = 90;
const funnelGeometry = new THREE.CylinderGeometry(1, 1, 1, 40, 24, true);
const debrisMaterial = new THREE.MeshLambertMaterial({ color: '#ffffff' });
const DEBRIS_COLORS = ['#5b4632', '#77644c', '#4d5a34', '#8d8674', '#3f3a35'];

const funnelMaterial = (inner) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { spin: { value: 0 }, age: { value: 0 }, show: { value: 0 }, pixel: { value: 1 } },
    // The straight cylinder is bent into a funnel that sways, more towards the top.
    vertexShader: `uniform float age;varying vec2 q;
      void main(){
        q=uv;float up=uv.y;vec3 p=position;
        p.xz*=(.2+1.15*pow(up,1.35))*${inner ? '.62' : '1.'};
        p.x+=sin(age*1.7+up*3.2)*.2*up;p.z+=cos(age*1.3+up*2.6)*.2*up;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float spin;uniform float show;uniform float pixel;varying vec2 q;
      float dice(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        float w=24.;
        return mix(mix(dice(mod(i,w)),dice(mod(i+vec2(1.,0.),w)),f.x),mix(dice(mod(i+vec2(0.,1.),w)),dice(mod(i+vec2(1.),w)),f.x),f.y);}
      void main(){
        vec2 g=vec2(q.x*24.,q.y*20.);
        if(pixel>.5)g=floor(g*4.)/4.;
        // Streaks lean, because the wind climbs while it turns.
        vec2 s=vec2(g.x+spin*3.8+g.y*.55,g.y*1.1);
        float n=pixel>.5?dice(floor(mod(vec2(s.x,s.y*2.),24.)))*.6+soft(s)*.4:soft(s)*.65+soft(s*2.)*.35;
        float low=1.-smoothstep(0.,.35,q.y);
        vec3 c=mix(vec3(.27,.28,.31),vec3(.66,.67,.68),n);
        c=mix(c,vec3(.42,.34,.25)*(.6+n*.7),low*.75);
        float a=(.45+.6*n)*smoothstep(1.,.82,q.y)*${inner ? '.95' : '.62'};
        gl_FragColor=vec4(c,clamp(a*show,0.,1.));}`,
  });

function buildTornado() {
  const group = new THREE.Group();
  const shells = [true, false].map((inner) => new THREE.Mesh(funnelGeometry, funnelMaterial(inner)));
  shells.forEach((shell, i) => {
    shell.frustumCulled = false;
    shell.renderOrder = 4 + i;
  });
  const debris = many(cubeGeometry, debrisMaterial, DEBRIS);
  const color = new THREE.Color();
  const bits = Array.from({ length: DEBRIS }, (_, i) => {
    debris.setColorAt(i, color.set(DEBRIS_COLORS[i % DEBRIS_COLORS.length]).convertSRGBToLinear());
    return {
      phase: rnd(0, TURN),
      high: Math.pow(Math.random(), 1.6),
      out: rnd(0.95, 1.35),
      size: rnd(0.08, 0.3),
      rise: rnd(0.04, 0.16),
    };
  });
  group.add(...shells, debris);
  scene.add(group);
  return { group, shells, debris, bits, r: 0.4 };
}

const removeTornado = ({ group, shells, debris }) => {
  scene.remove(group);
  shells.forEach((shell) => shell.material.dispose());
  debris.dispose();
};

function drawTornado(look, tornado, dt) {
  // Grow smoothly to the size it really has.
  look.r += (tornado.r - look.r) * Math.min(1, dt * 3);
  const show = Math.min(1, tornado.age * 2, tornado.left * 1.6);
  const height = look.r * FUNNEL_HEIGHT;
  look.group.position.copy(tornado.p);
  for (const shell of look.shells) {
    shell.scale.set(look.r, height, look.r);
    shell.position.y = height / 2;
    const { uniforms } = shell.material;
    uniforms.spin.value = tornado.turn;
    uniforms.age.value = tornado.age;
    uniforms.show.value = Math.max(0, show);
    uniforms.pixel.value = S.gfx ? 0 : 1;
  }
  look.bits.forEach((bit, i) => {
    bit.high = (bit.high + bit.rise * dt) % 1;
    const angle = bit.phase + tornado.turn * (1.3 - bit.high * 0.5);
    const out = funnel(bit.high) * look.r * bit.out + 0.2;
    place.set(Math.cos(angle) * out, bit.high * height * 0.9, Math.sin(angle) * out);
    const side = bit.size * show * (0.6 + look.r * 0.12);
    put(look.debris, i, place, side, side, side, turn.setFromEuler(euler.set(angle * 2, angle, 0)));
  });
  look.debris.instanceMatrix.needsUpdate = true;
}

// ---- lightning ----

const glowMaterial = (color, opacity) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
const coreMaterial = new THREE.MeshBasicMaterial({ color: '#f4fbff', toneMapped: false });
const haloMaterial = glowMaterial('#4f7dff', 0.34);
/** The serpent's glow is much thinner, because its pieces overlap. */
const auraMaterial = glowMaterial('#3f6dff', 0.1);
const BOLT_SECONDS = 0.45;
const BOLT_PARTS = 90;
let bolts = [];

/** A jagged line from a to b as a list of points. */
function jagged(a, b, steps, wild) {
  const points = [a.clone()];
  for (let i = 1; i < steps; i++) {
    const point = a.clone().lerp(b, i / steps);
    point.x += rnd(-wild, wild);
    point.y += rnd(-wild, wild) * 0.5;
    point.z += rnd(-wild, wild);
    points.push(point);
  }
  points.push(b.clone());
  return points;
}

const direction = new THREE.Vector3();
const between = new THREE.Vector3();
const lean = new THREE.Quaternion();

/** One stretch of light from a to b. */
function putLine(mesh, index, a, b, thick) {
  direction.copy(b).sub(a);
  const length = direction.length() || 0.001;
  lean.setFromUnitVectors(UP, direction.divideScalar(length));
  put(mesh, index, between.copy(a).lerp(b, 0.5), thick, length + thick * 0.6, thick, lean);
}

export function showBolt(from, to) {
  if (!G.on) {
    return;
  }
  const length = from.distanceTo(to);
  const steps = Math.max(4, Math.min(22, Math.round(length / 1.8)));
  const trunk = jagged(from, to, steps, Math.min(1.6, 0.25 + length * 0.03));
  const lines = trunk.slice(1).map((point, i) => [trunk[i], point, 0.16]);
  // Branches point the same way as the trunk and end in the air.
  for (let i = 0; i < 5 && steps > 5; i++) {
    const start = trunk[Math.floor(rnd(1, steps - 2))];
    const end = start.clone().addScaledVector(to.clone().sub(from), rnd(0.08, 0.2));
    end.x += rnd(-3, 3);
    end.z += rnd(-3, 3);
    const branch = jagged(start, end, 4, 0.5);
    branch.slice(1).forEach((point, j) => lines.push([branch[j], point, 0.08]));
  }
  const core = many(cubeGeometry, coreMaterial.clone(), BOLT_PARTS);
  const halo = many(cubeGeometry, haloMaterial.clone(), BOLT_PARTS);
  core.material.transparent = true;
  core.count = Math.min(BOLT_PARTS, lines.length);
  halo.count = core.count;
  lines.slice(0, BOLT_PARTS).forEach(([a, b, thick], i) => {
    putLine(core, i, a, b, thick);
    putLine(halo, i, a, b, thick * 4.5);
  });
  scene.add(core, halo);
  bolts.push({ core, halo, left: BOLT_SECONDS });
  if (camera.position.distanceTo(to) < 90) {
    tone(1700, 0.12, 'sawtooth', 160);
    tone(70, 0.7, 'sawtooth', 30);
  }
}

function dropBolt({ core, halo }) {
  for (const mesh of [core, halo]) {
    scene.remove(mesh);
    mesh.material.dispose();
    mesh.dispose();
  }
}

function drawBolts(dt) {
  for (const bolt of bolts) {
    bolt.left -= dt;
    // Two flickers, then out.
    const age = 1 - bolt.left / BOLT_SECONDS;
    const light = Math.max(0, 1 - age) * (age > 0.22 && age < 0.34 ? 0.25 : 1);
    bolt.core.material.opacity = light;
    bolt.halo.material.opacity = light * 0.4;
  }
  bolts.filter((bolt) => bolt.left <= 0).forEach(dropBolt);
  bolts = bolts.filter((bolt) => bolt.left > 0);
}

// ---- the lightning serpent ----

const SEGMENTS = 34;
const GAP = 0.85;
const ARCS = 26;

const HIDE = '#24346f';
const eyeMaterial = new THREE.MeshBasicMaterial({ color: '#ffd257', toneMapped: false });

/** The head, looking along +z: a wedge with a heavy brow, open jaws, fangs and swept-back spines of light. */
function buildSerpentHead() {
  const head = new THREE.Group();
  const light = (w, h, d, x, y, z, material = coreMaterial) => {
    const mesh = new THREE.Mesh(cubeGeometry, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    head.add(mesh);
    return mesh;
  };
  addPart(head, HIDE, 1.1, 0.5, 1.1, 0, 0.15, 0);
  addPart(head, '#1b2857', 0.86, 0.34, 0.9, 0, 0.12, 0.85);
  addPart(head, HIDE, 0.6, 0.24, 0.4, 0, 0.1, 1.4);
  addPart(head, '#30458c', 0.9, 0.14, 0.7, 0, 0.42, 0.1);
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.14, 0.2);
  head.add(jaw);
  addPart(jaw, '#1b2857', 0.78, 0.18, 1.25, 0, -0.08, 0.6);
  for (const side of [-1, 1]) {
    addPart(head, '#16204a', 0.24, 0.16, 0.62, side * 0.44, 0.4, 0.5).rotation.z = side * -0.3;
    light(0.12, 0.13, 0.24, side * 0.5, 0.26, 0.56, eyeMaterial);
    const fang = light(0.09, 0.42, 0.09, side * 0.28, -0.18, 1.32);
    fang.rotation.x = 0.18;
    light(0.07, 0.24, 0.07, side * 0.2, -0.08, 0.95);
    for (let i = 0; i < 3; i++) {
      const spine = light(0.07, 0.07, 0.8 - i * 0.14, side * (0.42 + i * 0.12), 0.4 - i * 0.2, -0.75);
      spine.rotation.set(0.35 - i * 0.2, side * -0.4, 0);
    }
  }
  head.scale.setScalar(1.5);
  head.userData.jaw = jaw;
  return head;
}

function buildSerpent() {
  const group = new THREE.Group();
  const hide = many(S.gfx ? roundedGeometry : cubeGeometry, new THREE.MeshLambertMaterial(), SEGMENTS);
  const color = new THREE.Color();
  for (let i = 0; i < SEGMENTS; i++) {
    hide.setColorAt(i, color.set(i % 3 === 1 ? '#3b55a6' : HIDE).convertSRGBToLinear());
  }
  hide.material.emissive = new THREE.Color('#2c4fd0').convertSRGBToLinear();
  hide.material.emissiveIntensity = 0.6;
  const spine = many(cubeGeometry, coreMaterial, SEGMENTS + ARCS);
  const halo = many(cubeGeometry, auraMaterial, SEGMENTS);
  const head = buildSerpentHead();
  group.add(hide, spine, halo, head);
  scene.add(group);
  return { group, hide, spine, halo, head, path: [], ahead: new THREE.Vector3(0, 0, 1), gfx: S.gfx };
}

function removeSerpent({ group, hide, spine, halo }) {
  removeModel(group);
  hide.material.dispose();
  [hide, spine, halo].forEach((mesh) => mesh.dispose());
}

const aim = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);

function drawSerpent(look, p, yaw, dt) {
  const at = p.clone();
  at.y -= 0.85;
  if (!look.path.length) {
    // It comes out of the ground behind its caller.
    for (let i = 0; i < SEGMENTS + 2; i++) {
      look.path.push(
        at.clone().add(place.set(-Math.sin(yaw) * i * GAP, -i * 0.12, -Math.cos(yaw) * i * GAP)),
      );
    }
  }
  const moved = aim.copy(at).sub(look.path[0]);
  if (moved.length() > 40) {
    look.path = [];
    return;
  }
  const facing =
    moved.length() > 0.05 ? moved.clone().normalize() : place.set(Math.sin(yaw), 0, Math.cos(yaw));
  look.ahead.lerp(facing, Math.min(1, dt * 7)).normalize();
  // The body is a rope: every piece is pulled along by the one in front of it.
  look.path[0].copy(at);
  for (let i = 1; i < look.path.length; i++) {
    const pull = aim.copy(look.path[i]).sub(look.path[i - 1]);
    const length = pull.length() || 0.001;
    look.path[i].copy(look.path[i - 1]).addScaledVector(pull, GAP / length);
  }
  look.head.position.copy(at).addScaledVector(look.ahead, 0.9);
  look.head.quaternion.setFromUnitVectors(FORWARD, look.ahead);
  // Keep the top of the head up.
  look.head.lookAt(place.copy(look.head.position).add(look.ahead));
  look.head.userData.jaw.rotation.x = 0.32 + Math.sin(S.clock * 7) * 0.1;
  const wave = (i) => {
    const sway = Math.sin(S.clock * 6 - i * 0.55) * Math.min(1, i / 6) * 0.38;
    return look.path[i].clone().add(place.set(look.ahead.z * sway, sway * 0.4, -look.ahead.x * sway));
  };
  let previous = wave(0);
  for (let i = 0; i < SEGMENTS; i++) {
    const next = wave(i + 1);
    const thick = 1.3 * Math.pow(1 - i / (SEGMENTS + 3), 0.6);
    putLine(look.hide, i, previous, next, thick);
    putLine(look.halo, i, previous, next, thick * (1.5 + Math.sin(S.clock * 20 + i) * 0.2));
    // A ridge of light along the back.
    const back = between
      .copy(previous)
      .lerp(next, 0.5)
      .setY((previous.y + next.y) / 2 + thick * 0.52);
    put(look.spine, i, back.clone(), thick * 0.24, thick * 0.4, 0.3, lean.identity());
    previous = next;
  }
  // Sparks jump from one place on the body to another.
  for (let i = 0; i < ARCS; i++) {
    const from = look.path[Math.floor(rnd(1, SEGMENTS - 4))].clone();
    const to = from.clone();
    from.x += rnd(-0.7, 0.7);
    from.y += rnd(-0.5, 0.8);
    from.z += rnd(-0.7, 0.7);
    to.x += rnd(-0.9, 0.9);
    to.y += rnd(-0.7, 0.9);
    to.z += rnd(-0.9, 0.9);
    putLine(look.spine, SEGMENTS + i, from, to, 0.045);
  }
  [look.hide, look.spine, look.halo].forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
}

// ---- the eye of the storm ----

const PUFFS = 210;

function buildCloud() {
  const puffs = many(
    S.gfx ? roundedGeometry : cubeGeometry,
    new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.93 }),
    PUFFS,
  );
  const color = new THREE.Color();
  const spots = Array.from({ length: PUFFS }, (_, i) => {
    const out = 5 + 13 * Math.pow(Math.random(), 0.8);
    const edge = Math.abs(out - 10) / 8;
    // Dark underneath, lighter on top.
    const high = rnd(-0.5, 1) * (1 - edge * 0.6);
    const grey = 0.2 + (high + 0.5) * 0.26 + rnd(-0.03, 0.03);
    puffs.setColorAt(i, color.setRGB(grey * 0.92, grey * 0.96, grey * 1.1).convertSRGBToLinear());
    return { angle: rnd(0, TURN), out, high: high * 3.4, size: rnd(1.8, 4.4) * (1 - edge * 0.4) };
  });
  scene.add(puffs);
  return { puffs, spots, flash: 1, gfx: S.gfx };
}

function removeCloud({ puffs }) {
  scene.remove(puffs);
  puffs.material.dispose();
  puffs.dispose();
}

function drawCloud(look, p, dt) {
  look.flash -= dt;
  if (look.flash < -0.12) {
    look.flash = rnd(0.5, 2.4);
  }
  look.puffs.material.emissive.setRGB(0.5, 0.6, 1).multiplyScalar(look.flash < 0 ? 0.55 : 0);
  look.spots.forEach((spot, i) => {
    // The inside turns faster than the outside.
    const angle = spot.angle + (S.clock * 1.6) / (0.6 + spot.out * 0.18);
    place.set(p.x + Math.cos(angle) * spot.out, p.y + 1.8 + spot.high, p.z + Math.sin(angle) * spot.out);
    put(
      look.puffs,
      i,
      place,
      spot.size,
      spot.size * 0.62,
      spot.size,
      turn.setFromAxisAngle(UP, S.gfx ? -angle : 0),
    );
  });
  look.puffs.instanceMatrix.needsUpdate = true;
}

// ---- holding on ----

const BARK = ['#5a3524', '#6b4a2e', '#7f8f35'];

function buildRoots() {
  const roots = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const side = new THREE.Group();
    side.rotation.y = (i / 8) * TURN + rnd(-0.2, 0.2);
    // Out of the ground at some distance, over the feet and up the legs.
    const steps = [
      [0.95, -0.05, 0.2],
      [0.72, 0.18, 0.18],
      [0.48, 0.3, 0.16],
      [0.36, 0.55, 0.13],
      [0.33, 0.85 + (i % 3) * 0.14, 0.1],
    ];
    steps.slice(1).forEach(([out, up, thick], j) => {
      const [lastOut, lastUp] = steps[j];
      const length = Math.hypot(out - lastOut, up - lastUp);
      const part = addPart(
        side,
        BARK[(i + j) % 3 === 2 ? 2 : i % 2],
        thick,
        length + 0.08,
        thick,
        0,
        (up + lastUp) / 2,
        (out + lastOut) / 2,
      );
      part.rotation.x = Math.atan2(out - lastOut, up - lastUp);
    });
    roots.add(side);
  }
  scene.add(roots);
  return { roots, grown: 0 };
}

function drawRoots(look, p, dt) {
  look.grown = Math.min(1, look.grown + dt * 4);
  look.roots.position.copy(p);
  look.roots.scale.set(1, Math.max(0.05, look.grown), 1);
}

// ---- everything together ----

/** What is in the scene now: kind + id -> { kind, look } */
const shown = new Map();
const PARTS = {
  tornado: [buildTornado, removeTornado],
  serpent: [buildSerpent, removeSerpent],
  cloud: [buildCloud, removeCloud],
  roots: [buildRoots, ({ roots }) => removeModel(roots)],
};

function lookFor(kind, id, wanted) {
  const key = kind + id;
  wanted.add(key);
  let entry = shown.get(key);
  if (entry && entry.look.gfx !== undefined && entry.look.gfx !== S.gfx) {
    PARTS[kind][1](entry.look);
    entry = null;
  }
  if (!entry) {
    entry = { kind, look: PARTS[kind][0]() };
    shown.set(key, entry);
  }
  return entry.look;
}

export function drawStorms(dt) {
  const wanted = new Set();
  if (G.on) {
    for (const tornado of W.tornadoes) {
      drawTornado(lookFor('tornado', tornado.id, wanted), tornado, dt);
    }
    const players = [
      { id: NET.me, p: P.p, yaw: P.yaw, riding: stormState(), g: S.me },
      ...NET.others.values(),
    ];
    for (const { id, p, yaw, riding, g } of players) {
      if (riding === STORM_STATES.serpent) {
        drawSerpent(lookFor('serpent', id, wanted), p, yaw, dt);
      } else if (riding === STORM_STATES.cloud) {
        drawCloud(lookFor('cloud', id, wanted), p, dt);
      } else if (riding === STORM_STATES.rooted) {
        drawRoots(lookFor('roots', id, wanted), p, dt);
      } else if (riding === STORM_STATES.scared && g) {
        g.position.x += Math.sin(S.clock * 55) * 0.035;
        g.position.z += Math.cos(S.clock * 47) * 0.035;
      }
    }
  }
  for (const [key, { kind, look }] of shown) {
    if (!wanted.has(key)) {
      PARTS[kind][1](look);
      shown.delete(key);
    }
  }
  drawBolts(dt);
}

export function clearStormLooks() {
  bolts.forEach(dropBolt);
  bolts = [];
  for (const { kind, look } of shown.values()) {
    PARTS[kind][1](look);
  }
  shown.clear();
}
