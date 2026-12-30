/*
 * The look of the portals to private dimensions: a glowing swirl that turns in the ring of blocks.
 *
 * What: one swirl in the portal of every domain, and one in the portal back while you are in a private dimension.
 * How: drawPortals() keeps a flat square per portal in `looks`. Its shader paints arms that wind into the middle, in
 *   square steps in pixel graphics, in three colours: dark, light and the glow of the edge and the middle. It
 *   grows out of its middle in OPEN_SECONDS, and sparks are drawn into it.
 * Exports: drawPortals.
 * Careful: a picture only. The portals themselves are in world/portal-ring.js and player/pockets.js.
 */
import { rnd, pick } from '../core/utils.js';
import { G, P, S, W, pocketAt } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { pocketDoor } from '../world/pocket-land.js';
import { PORTAL_RADIUS, doorMiddle } from '../world/portal-ring.js';
import { cubeGeometry } from './models.js';

const OPEN_SECONDS = 2.2;
/** Half the side of the square. What is outside the opening is a faint glow over the ring. */
const REACH = 4;
const SPARKS = 26;
const FAR = 150;
/** Dark, light, glow. */
const COLORS = {
  gloom: ['#1a2008', '#8f9f2e', '#ffc04a'],
  frost: ['#0f3a5c', '#8fd8ee', '#ffffff'],
  garden: ['#1d4a22', '#e07fa6', '#ffe27a'],
};
const geometry = new THREE.PlaneGeometry(REACH * 2, REACH * 2);
const looks = new Map();
const matrix = new THREE.Matrix4();

const material = (kind) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      dark: { value: new THREE.Color(COLORS[kind][0]) },
      light: { value: new THREE.Color(COLORS[kind][1]) },
      glow: { value: new THREE.Color(COLORS[kind][2]) },
      age: { value: 0 },
      open: { value: 0 },
      pixel: { value: 1 },
    },
    vertexShader:
      'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 dark,light,glow;uniform float age,open,pixel;varying vec2 q;
      void main(){
        vec2 p=pixel>.5?(floor(q*8.)+.5)/8.:q;
        float r=length(p)/(${PORTAL_RADIUS.toFixed(1)}*max(open,.01));
        float turn=atan(p.y,p.x);
        // The arms wind up more towards the middle, and everything flows inwards.
        float wind=turn*3.+7./(r+.35)+age*2.6;
        float arm=.5+.5*sin(wind);
        float thin=.5+.5*sin(turn*5.-9./(r+.4)-age*4.1);
        if(pixel>.5){arm=floor(arm*5.)/4.;thin=floor(thin*4.)/3.;}
        vec3 c=mix(dark,light,clamp(arm*.85+.25*thin*arm,0.,1.));
        float heart=smoothstep(.42,.05,r)*(.8+.2*sin(age*5.));
        float rim=smoothstep(.72,1.,r);
        c=mix(c,glow,clamp(heart+rim*(.35+.65*arm)+.5*step(.95,arm*thin),0.,1.));
        float inside=step(r,1.04);
        float halo=(1.-inside)*.34*smoothstep(1.5,1.,r);
        float a=inside*(.86+.14*arm)+halo;
        if(a*open<.01)discard;
        gl_FragColor=vec4(mix(c,glow,1.-inside),a*min(1.,open*2.));}`,
  });

function build(kind) {
  const group = new THREE.Group();
  const swirl = new THREE.Mesh(geometry, material(kind));
  swirl.renderOrder = 3;
  const sparks = new THREE.InstancedMesh(
    cubeGeometry,
    new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }),
    SPARKS,
  );
  sparks.frustumCulled = false;
  const flying = Array.from({ length: SPARKS }, (_, i) => {
    sparks.setColorAt(i, new THREE.Color(pick(COLORS[kind].slice(1))));
    return { angle: rnd(0, Math.PI * 2), away: rnd(0, 1), side: rnd(-1, 1), speed: rnd(0.2, 0.5) };
  });
  group.add(swirl, sparks);
  scene.add(group);
  return { group, swirl, sparks, flying, age: 0 };
}

/** Sparks spiral in from both sides and vanish in the middle. */
function drawSparks({ sparks, flying }, dt, open) {
  flying.forEach((spark, i) => {
    spark.away -= spark.speed * dt;
    if (spark.away <= 0) {
      Object.assign(spark, { away: 1, angle: rnd(0, Math.PI * 2), side: rnd(-1, 1) });
    }
    spark.angle += dt * (1.2 + 2 * (1 - spark.away));
    const reach = spark.away * 3.4 * open;
    const size = 0.05 + 0.07 * (1 - Math.abs(spark.away * 2 - 1));
    matrix
      .makeScale(size, size, size)
      .setPosition(
        Math.cos(spark.angle) * reach,
        Math.sin(spark.angle) * reach,
        spark.side * spark.away * 1.8,
      );
    sparks.setMatrixAt(i, matrix);
  });
  sparks.instanceMatrix.needsUpdate = true;
}

function portals() {
  if (!G.on) {
    return [];
  }
  const pocket = pocketAt(P.p);
  return [
    ...W.realms.filter(({ door }) => door).map(({ id, kind, door }) => ({ key: `in ${id}`, kind, door })),
    ...(pocket
      ? [{ key: `out ${pocket.number}`, kind: pocket.kind, door: pocketDoor(pocket), isOpen: true }]
      : []),
  ];
}

export function drawPortals(dt) {
  if (!looks.size && !W.realms.length && !W.pockets.length) {
    return;
  }
  const wanted = portals();
  for (const [key, { group, swirl, sparks }] of looks) {
    if (!wanted.some((portal) => portal.key === key)) {
      scene.remove(group);
      swirl.material.dispose();
      sparks.material.dispose();
      sparks.dispose();
      looks.delete(key);
    }
  }
  for (const { key, kind, door, isOpen } of wanted) {
    if (!looks.has(key)) {
      looks.set(key, build(kind));
    }
    const look = looks.get(key);
    look.age += dt;
    const middle = doorMiddle(door);
    look.group.visible = middle.distanceTo(P.p) < FAR;
    if (!look.group.visible) {
      continue;
    }
    look.group.position.copy(middle);
    look.group.rotation.y = door.axis === 'x' ? Math.PI / 2 : 0;
    const open = isOpen ? 1 : Math.min(1, look.age / OPEN_SECONDS);
    const { uniforms } = look.swirl.material;
    uniforms.age.value = look.age;
    uniforms.open.value = open * open * (3 - 2 * open);
    uniforms.pixel.value = S.gfx ? 0 : 1;
    drawSparks(look, dt, open);
  }
}
