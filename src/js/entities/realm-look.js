/*
 * The look of a Frost Realm, and of the domains: the same dome in greens, with a wall of hedge and falling petals
 *   for plants, and covered with moss all over, with glowing buds and spores, for Gloomroot.
 *
 * What: the barrier around it: a wall of glowing ice blocks that thins out into a dusk-coloured dome, and slow
 *   snow around whoever is inside. The castle is real blocks, see world/frost-realm.js.
 * How: drawRealms() keeps one dome per entry of W.realms, adds new ones and removes old ones. The ice blocks are
 *   painted on the dome by its shader, brightest low down and close to the viewer, so a realm of any size costs
 *   the same to draw. The dome grows out of the castle in OPEN_SECONDS.
 *   From inside, tintFog() gives the distance the colour of the dome, so that far hills fade into it.
 *   All flakes share one InstancedMesh and stay in a box around the camera, however big the realm is.
 * Exports: drawRealms, tintFog.
 * Careful: a picture only. Seen from inside, the dome hides the sky, so its colour is kept see-through.
 *   tintFog() has to run after updateSky(), which sets the fog anew every frame.
 */
import { W } from '../core/state.js';
import { camera, scene } from '../core/renderer.js';
import { cubeGeometry } from './models.js';

const OPEN_SECONDS = 2.5;
const FLAKES = 220;
/** Side of the box of snow around the camera, in blocks. */
const SNOW_BOX = 44;
const looks = new Map();
const domeGeometry = new THREE.SphereGeometry(1, 96, 48);
const DUSK = {
  frost: new THREE.Color('#8a5a48'),
  garden: new THREE.Color('#6f8f4c'),
  gloom: new THREE.Color('#4c5426'),
};
/** Colours of the dome's shader: ground, top, curtains of light, and the barrier dark, light and joints. */
const COLORS = {
  frost: [
    [0.62, 0.33, 0.24],
    [0.2, 0.08, 0.2],
    [0.5, 0.75, 0.68],
    [0.42, 0.66, 0.66],
    [0.8, 0.94, 0.92],
    [0.25, 0.2, 0.12],
  ],
  garden: [
    [0.5, 0.55, 0.22],
    [0.1, 0.24, 0.14],
    [0.75, 0.7, 0.35],
    [0.12, 0.27, 0.08],
    [0.32, 0.5, 0.17],
    [-0.06, -0.12, -0.04],
  ],
  gloom: [
    [0.27, 0.29, 0.1],
    [0.09, 0.11, 0.05],
    [0.35, 0.3, 0.08],
    [0.15, 0.18, 0.06],
    [0.42, 0.47, 0.16],
    [-0.07, -0.08, -0.03],
  ],
};
const FALLING = { frost: '#fff6ee', garden: '#e58fb0', gloom: '#ffc45e' };
/** How much of the dome is covered by the barrier, instead of only its foot. */
const COVER = { frost: 0, garden: 0, gloom: 1 };

const snow = new THREE.InstancedMesh(cubeGeometry, new THREE.MeshBasicMaterial({ color: '#fff6ee' }), FLAKES);
snow.frustumCulled = false;
snow.visible = false;
scene.add(snow);

function buildLook(realm) {
  const dome = new THREE.Mesh(
    domeGeometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        tint: { value: COLORS[realm.kind].map((rgb) => new THREE.Vector3(...rgb)) },
        time: { value: 0 },
        size: { value: realm.r },
        eye: { value: new THREE.Vector3() },
        cover: { value: COVER[realm.kind] },
      },
      vertexShader:
        'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);}',
      // The far side of a wide dome is beyond what the camera draws, so its depth is held back a little.
      // Dusk plum at the top, warm copper near the ground, with slow bands of light like frozen curtains.
      // Over that, the barrier: blocks of ice 2 wide, each its own shade, with light in the joints.
      fragmentShader: `uniform vec3 tint[6];uniform float time;uniform float size;uniform vec3 eye;uniform float cover;varying vec3 q;
        float dice(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){
          float up=clamp(q.y,0.,1.);float turn=atan(q.x,q.z);
          float band=sin(turn*9.+sin(q.y*6.+time*.35)*1.6+time*.12)*.5+.5;
          vec3 c=mix(tint[0],tint[1],smoothstep(0.,.7,up));
          c+=tint[2]*pow(band,5.)*(1.-up)*.45;
          float a=.5+.12*band*(1.-up);
          vec2 wall=vec2(turn*size,q.y*size)/2.;
          float shade=dice(floor(wall));
          vec2 inBlock=abs(fract(wall)-.5);
          float near=1.-smoothstep(10.,70.,distance(eye,q*size));
          float joint=smoothstep(.44,.5,max(inBlock.x,inBlock.y))*near;
          float top=26.+10.*sin(turn*23.)+6.*dice(vec2(floor(wall.x),7.));
          float low=1.-smoothstep(top*.35,top,q.y*size);
          // Moss hangs over the whole dome in thick and thin patches.
          float patch_=sin(turn*31.+q.y*17.)*sin(q.y*43.-turn*11.)*.5+.5;
          low=max(low,cover*(.8+.2*patch_));
          vec3 ice=mix(tint[3],tint[4],shade)+joint*tint[5];
          ice+=.18*pow(sin(wall.x*.09+wall.y*.2-time*.9)*.5+.5,8.);
          ice*=1.-cover*.45*patch_;
          ice+=cover*vec3(1.,.62,.18)*step(.985,shade)*(.55+.35*sin(time*1.3+shade*900.));
          float strong=low*(.55+.3*near)+near*.25*(1.-low);
          gl_FragColor=vec4(mix(c,ice,clamp(strong+joint*.3,0.,1.)),clamp(a+strong*.42,0.,.93+.05*cover));}`,
    }),
  );
  dome.renderOrder = 3;
  dome.position.copy(realm.p);
  scene.add(dome);
  return { dome, age: 0 };
}

const matrix = new THREE.Matrix4();
const wrap = (value) => ((value % SNOW_BOX) + SNOW_BOX) % SNOW_BOX;

/** Flakes have a fixed place in the world, repeated every SNOW_BOX blocks. */
function drawSnow(realm, age) {
  const eye = camera.position;
  const spot = new THREE.Vector3();
  for (let i = 0; i < FLAKES; i++) {
    const drift = Math.sin(age * 0.4 + i) * 0.6;
    spot.set(i * 17.3 + drift, i * 7.7 - age * (0.8 + (i % 5) * 0.2), i * 29.9);
    for (const axis of ['x', 'y', 'z']) {
      const start = eye[axis] - SNOW_BOX / 2;
      spot[axis] = start + wrap(spot[axis] - start);
    }
    const size = spot.distanceTo(realm.p) < realm.r ? 0.05 + (i % 4) * 0.02 : 0;
    matrix.makeScale(size, size, size).setPosition(spot);
    snow.setMatrixAt(i, matrix);
  }
  snow.instanceMatrix.needsUpdate = true;
}

const around = () => W.realms.find((realm) => realm.p.distanceTo(camera.position) < realm.r);

export function drawRealms(dt) {
  for (const [id, look] of looks) {
    if (!W.realms.some((realm) => realm.id === id)) {
      scene.remove(look.dome);
      look.dome.material.dispose();
      looks.delete(id);
    }
  }
  for (const realm of W.realms) {
    if (!looks.has(realm.id)) {
      looks.set(realm.id, buildLook(realm));
    }
    const look = looks.get(realm.id);
    look.age += dt;
    const open = Math.min(1, look.age / OPEN_SECONDS);
    look.dome.scale.setScalar(realm.r * Math.max(0.01, open * (2 - open)));
    look.dome.material.uniforms.time.value = look.age;
    look.dome.material.uniforms.eye.value.copy(camera.position).sub(realm.p);
  }
  const here = around();
  snow.visible = !!here;
  if (here) {
    snow.material.color.set(FALLING[here.kind]);
    drawSnow(here, looks.get(here.id).age);
  }
}

/** Far hills take the colour of the dome behind them. */
export function tintFog() {
  const here = around();
  const age = here ? looks.get(here.id)?.age || 0 : 0;
  if (age) {
    scene.fog.color.lerp(DUSK[here.kind], 0.75 * Math.min(1, age / OPEN_SECONDS));
  }
}
