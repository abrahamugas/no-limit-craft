/*
 * The look of a private space (world/private-space.js): a dome of warm light with a bright foot.
 *
 * What: one dome for the space of every open domain, and one that follows your look while you choose where yours goes.
 *   That one is red where it doesn't fit.
 * How: drawSpaces() keeps the domes in `looks`, by the id of the domain, or 'waiting'. The shader paints squares of light
 *   on the dome, brightest at its rim and low down, so that you can see through the middle from both sides.
 * Exports: drawSpaces.
 * Careful: a picture only.
 */
import { W } from '../core/state.js';
import { camera, scene } from '../core/renderer.js';
import { waitingSpace } from '../player/private-space.js';

const geometry = new THREE.SphereGeometry(1, 64, 32);
const looks = new Map();
const WARM = new THREE.Color('#ffcf70');
const WRONG = new THREE.Color('#ff5a4a');
const OPEN_SECONDS = 0.6;

function buildDome() {
  const dome = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        color: { value: WARM.clone() },
        size: { value: 1 },
        time: { value: 0 },
        eye: { value: new THREE.Vector3() },
      },
      vertexShader:
        'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 color;uniform float size;uniform float time;uniform vec3 eye;varying vec3 q;
        void main(){
          vec3 at=q*size;
          float rim=1.-abs(dot(normalize(q),normalize(eye-at)));
          float turns=floor(6.2832*size);
          vec2 cell=vec2(atan(q.x,q.z)/6.2832*turns,at.y);
          vec2 inCell=abs(fract(cell)-.5);
          float joint=step(.44,max(inCell.x,inCell.y));
          float wave=.5+.5*sin(at.y*1.3-time*2.);
          float foot=1.-smoothstep(0.,1.6,abs(at.y));
          float a=.07+.3*pow(rim,3.)+joint*(.1+.08*wave)+.45*foot;
          gl_FragColor=vec4(mix(color,vec3(1.),.35*foot+.2*rim),min(a,.75));}`,
    }),
  );
  dome.renderOrder = 4;
  scene.add(dome);
  return { dome, age: 0 };
}

function draw(key, { p, r }, color, dt) {
  if (!looks.has(key)) {
    looks.set(key, buildDome());
  }
  const look = looks.get(key);
  look.age += dt;
  const { dome } = look;
  const size = key === 'waiting' ? r : r * Math.min(1, 0.05 + look.age / OPEN_SECONDS);
  dome.position.copy(p);
  dome.scale.setScalar(size);
  const { uniforms } = dome.material;
  uniforms.color.value.copy(color);
  uniforms.size.value = size;
  uniforms.time.value = look.age;
  uniforms.eye.value.copy(camera.position).sub(p);
}

export function drawSpaces(dt) {
  const waiting = waitingSpace();
  for (const [key, { dome }] of looks) {
    if (key === 'waiting' ? !waiting : !W.realms.some(({ id, space }) => id === key && space)) {
      scene.remove(dome);
      dome.material.dispose();
      looks.delete(key);
    }
  }
  for (const { id, space } of W.realms) {
    if (space) {
      draw(id, space, WARM, dt);
    }
  }
  if (waiting) {
    draw('waiting', waiting, waiting.fits ? WARM : WRONG, dt);
  }
}
