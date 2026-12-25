/*
 * The look of a Frost Realm.
 *
 * What: a dusk-coloured dome with a lit rim on the ground and slow snow inside. The castle is real blocks,
 *   see world/frost-realm.js.
 * How: drawRealms() keeps one group per entry of W.realms, adds new ones, removes old ones, and moves the
 *   flakes, which share one InstancedMesh per realm. The dome opens from the ground up in one second.
 * Exports: drawRealms.
 * Careful: a picture only. Seen from inside, the dome hides the sky, so its colour is kept see-through.
 */
import { W } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { cubeGeometry } from './models.js';

const FLAKES = 220;
const looks = new Map();
const domeGeometry = new THREE.SphereGeometry(1, 40, 20);
const rimGeometry = new THREE.TorusGeometry(1, 0.008, 6, 80);

function buildLook(realm) {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(
    domeGeometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { time: { value: 0 } },
      vertexShader:
        'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // Dusk plum at the top, warm copper near the ground, with slow bands of light like frozen curtains.
      fragmentShader: `uniform float time;varying vec3 q;void main(){
        float up=clamp(q.y,0.,1.);float turn=atan(q.x,q.z);
        float band=sin(turn*9.+sin(q.y*6.+time*.35)*1.6+time*.12)*.5+.5;
        vec3 c=mix(vec3(.62,.33,.24),vec3(.2,.08,.2),smoothstep(0.,.7,up));
        c+=vec3(.5,.75,.68)*pow(band,5.)*(1.-up)*.45;
        gl_FragColor=vec4(c,.5+.12*band*(1.-up));}`,
    }),
  );
  dome.scale.setScalar(realm.r);
  dome.renderOrder = 3;
  const rim = new THREE.Mesh(
    rimGeometry,
    new THREE.MeshBasicMaterial({ color: '#ffd79a', toneMapped: false }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.scale.setScalar(realm.r);
  rim.position.y = 0.1;
  const snow = new THREE.InstancedMesh(
    cubeGeometry,
    new THREE.MeshBasicMaterial({ color: '#fff6ee' }),
    FLAKES,
  );
  snow.frustumCulled = false;
  group.add(dome, rim, snow);
  group.position.copy(realm.p);
  scene.add(group);
  return { group, dome, rim, snow, age: 0 };
}

const matrix = new THREE.Matrix4();

function drawSnow(look, radius) {
  for (let i = 0; i < FLAKES; i++) {
    const angle = i * 2.4 + Math.sin(look.age * 0.2 + i) * 0.1;
    const out = radius * 0.95 * Math.sqrt((i + 0.5) / FLAKES);
    const top = Math.sqrt(radius * radius - out * out);
    const y = top - ((look.age * (0.8 + (i % 5) * 0.2) + i * 1.7) % top);
    const size = 0.05 + (i % 4) * 0.02;
    matrix.makeScale(size, size, size).setPosition(Math.sin(angle) * out, y, Math.cos(angle) * out);
    look.snow.setMatrixAt(i, matrix);
  }
  look.snow.instanceMatrix.needsUpdate = true;
}

export function drawRealms(dt) {
  for (const [id, look] of looks) {
    if (!W.realms.some((realm) => realm.id === id)) {
      scene.remove(look.group);
      [look.dome, look.rim, look.snow].forEach((mesh) => mesh.material.dispose());
      look.snow.dispose();
      looks.delete(id);
    }
  }
  for (const realm of W.realms) {
    if (!looks.has(realm.id)) {
      looks.set(realm.id, buildLook(realm));
    }
    const look = looks.get(realm.id);
    look.age += dt;
    const open = Math.min(1, look.age);
    look.group.scale.set(open, Math.max(0.01, open * open), open);
    look.dome.material.uniforms.time.value = look.age;
    drawSnow(look, realm.r);
  }
}
