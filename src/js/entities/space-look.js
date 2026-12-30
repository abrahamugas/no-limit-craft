/*
 * The look of a private space (world/private-space.js): walls and a lid of warm light with bright edges.
 *
 * What: one box for the space of every open domain. While you choose the corners there is a frame instead
 *   (drawCorners in player/private-space.js).
 * How: drawSpaces() keeps the boxes in `looks`, by the id of the domain. The shader paints a line around every block,
 *   the edges, and a bright foot where the ground of the lower corner is.
 * Exports: drawSpaces.
 * Careful: a picture only.
 */
import { W } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { drawCorners } from '../player/private-space.js';
import { SPACE_DEEP } from '../world/private-space.js';

const geometry = new THREE.BoxGeometry(1, 1, 1);
const looks = new Map();
const OPEN_SECONDS = 0.6;

function buildWalls() {
  const walls = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        color: { value: new THREE.Color('#ffcf70') },
        size: { value: new THREE.Vector3() },
        foot: { value: SPACE_DEEP },
        time: { value: 0 },
      },
      vertexShader:
        'varying vec3 q;varying vec3 side;void main(){q=position+.5;side=abs(normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // `at` is in blocks. Along the direction a wall faces there is nothing to draw.
      fragmentShader: `uniform vec3 color;uniform vec3 size;uniform float foot;uniform float time;varying vec3 q;varying vec3 side;
        float most(vec3 v){return max(v.x,max(v.y,v.z));}
        void main(){
          vec3 at=q*size;
          vec3 flat_=1.-side;
          float joint=step(.45,most(abs(fract(at)-.5)*flat_));
          float edge=1.-smoothstep(.1,.35,min(min(mix(99.,min(at.x,size.x-at.x),flat_.x),mix(99.,min(at.y,size.y-at.y),flat_.y)),mix(99.,min(at.z,size.z-at.z),flat_.z)));
          float ground=(1.-side.y)*(1.-smoothstep(0.,1.2,abs(at.y-foot)));
          float wave=.5+.5*sin(at.y*1.3-time*2.);
          float a=.1+joint*(.1+.08*wave)+.45*ground+.6*edge;
          gl_FragColor=vec4(mix(color,vec3(1.),.3*max(ground,edge)),min(a,.8));}`,
    }),
  );
  walls.renderOrder = 4;
  scene.add(walls);
  return { walls, age: 0 };
}

function draw(key, { from, to }, dt) {
  if (!looks.has(key)) {
    looks.set(key, buildWalls());
  }
  const look = looks.get(key);
  look.age += dt;
  const { walls } = look;
  const size = from.map((n, i) => to[i] + 1 - n);
  // The walls rise out of the ground.
  size[1] *= Math.min(1, 0.05 + look.age / OPEN_SECONDS);
  walls.scale.set(...size);
  walls.position.set(...from.map((n, i) => n + size[i] / 2));
  walls.material.uniforms.size.value.set(...size);
  walls.material.uniforms.time.value = look.age;
}

export function drawSpaces(dt) {
  drawCorners();
  for (const [key, { walls }] of looks) {
    if (!W.realms.some(({ id, space }) => id === key && space)) {
      scene.remove(walls);
      walls.material.dispose();
      looks.delete(key);
    }
  }
  for (const { id, space } of W.realms) {
    if (space) {
      draw(id, space, dt);
    }
  }
}
