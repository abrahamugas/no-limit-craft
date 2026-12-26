/*
 * The look of a Frost Realm.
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
const DUSK = new THREE.Color('#8a5a48');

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
      uniforms: { time: { value: 0 }, size: { value: realm.r }, eye: { value: new THREE.Vector3() } },
      vertexShader:
        'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // Dusk plum at the top, warm copper near the ground, with slow bands of light like frozen curtains.
      // Over that, the barrier: blocks of ice 2 wide, each its own shade, with light in the joints.
      fragmentShader: `uniform float time;uniform float size;uniform vec3 eye;varying vec3 q;
        float dice(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){
          float up=clamp(q.y,0.,1.);float turn=atan(q.x,q.z);
          float band=sin(turn*9.+sin(q.y*6.+time*.35)*1.6+time*.12)*.5+.5;
          vec3 c=mix(vec3(.62,.33,.24),vec3(.2,.08,.2),smoothstep(0.,.7,up));
          c+=vec3(.5,.75,.68)*pow(band,5.)*(1.-up)*.45;
          float a=.5+.12*band*(1.-up);
          vec2 wall=vec2(turn*size,q.y*size)/2.;
          float shade=dice(floor(wall));
          vec2 inBlock=abs(fract(wall)-.5);
          float near=1.-smoothstep(10.,70.,distance(eye,q*size));
          float joint=smoothstep(.44,.5,max(inBlock.x,inBlock.y))*near;
          float top=26.+10.*sin(turn*23.)+6.*dice(vec2(floor(wall.x),7.));
          float low=1.-smoothstep(top*.35,top,q.y*size);
          vec3 ice=mix(vec3(.42,.66,.66),vec3(.8,.94,.92),shade)+joint*vec3(.25,.2,.12);
          ice+=.18*pow(sin(wall.x*.09+wall.y*.2-time*.9)*.5+.5,8.);
          float strong=low*(.55+.3*near)+near*.25*(1.-low);
          gl_FragColor=vec4(mix(c,ice,clamp(strong+joint*.3,0.,1.)),clamp(a+strong*.42,0.,.93));}`,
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
    drawSnow(here, looks.get(here.id).age);
  }
}

/** Far hills take the colour of the dome behind them. */
export function tintFog() {
  const here = around();
  const age = here ? looks.get(here.id)?.age || 0 : 0;
  if (age) {
    scene.fog.color.lerp(DUSK, 0.75 * Math.min(1, age / OPEN_SECONDS));
  }
}
