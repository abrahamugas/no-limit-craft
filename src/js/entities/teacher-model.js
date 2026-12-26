/*
 * What the teachers look like.
 *
 * What: a blocky person with their own colours, hair and clothes for every teacher, and the signs over the
 *   classroom doors.
 * How: buildTeacher(look, power colours) reads the `look` of a class in data/classes.js: skin, hair, coat, legs and
 *   trim colours, and a style, which picks the hat, hair or beard from STYLES. The face looks along +z.
 *   group.userData.legs lists the four limbs like in person-model.js, so swingLimbs() can move them.
 *   buildSign() paints a plate with two lines of text.
 * Exports: buildTeacher, buildSign, removeSign.
 * Careful: remove a teacher with removeModel(), like every model made of parts, and a sign with removeSign(),
 *   which also frees its picture. New styles must be drawn from scratch: no characters from other stories.
 */
import { makeCanvas } from '../core/utils.js';
import { scene } from '../core/renderer.js';
import { addPart } from './models.js';

const hairCap = (g, { hair }) => {
  addPart(g, hair, 0.46, 0.14, 0.46, 0, 1.77, 0);
  addPart(g, hair, 0.46, 0.36, 0.1, 0, 1.58, -0.2);
};

const STYLES = {
  bun(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.22, 0.2, 0.22, 0, 1.92, -0.1);
    addPart(g, look.trim, 0.24, 0.05, 0.24, 0, 1.84, -0.1);
  },
  cap(g, look) {
    hairCap(g, look);
    addPart(g, look.coat, 0.5, 0.14, 0.5, 0, 1.82, 0);
    addPart(g, look.trim, 0.44, 0.05, 0.2, 0, 1.78, 0.3);
    addPart(g, look.hair, 0.3, 0.07, 0.06, 0, 1.44, 0.22);
  },
  hat(g, look) {
    hairCap(g, look);
    addPart(g, look.coat, 0.8, 0.06, 0.74, 0, 1.82, 0);
    addPart(g, look.coat, 0.44, 0.22, 0.44, 0, 1.95, 0);
    addPart(g, look.trim, 0.46, 0.06, 0.46, 0, 1.88, 0);
  },
  scarf(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.16, 0.12, 0.3, 0.12, 1.88, 0.06);
    addPart(g, look.trim, 0.5, 0.14, 0.44, 0, 1.31, 0);
    addPart(g, look.trim, 0.14, 0.55, 0.06, -0.16, 1.05, -0.2);
  },
  hood(g, look) {
    addPart(g, look.coat, 0.54, 0.16, 0.5, 0, 1.8, -0.02);
    addPart(g, look.coat, 0.54, 0.5, 0.12, 0, 1.55, -0.24);
    for (const x of [-0.25, 0.25]) {
      addPart(g, look.coat, 0.08, 0.5, 0.44, x, 1.55, -0.04);
    }
    addPart(g, look.trim, 0.12, 0.12, 0.04, 0, 1.24, 0.19);
  },
  glasses(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.16, 0.2, 0.16, -0.18, 1.88, 0.04);
    addPart(g, look.hair, 0.16, 0.24, 0.16, 0.06, 1.9, -0.02);
    addPart(g, look.trim, 0.4, 0.04, 0.03, 0, 1.6, 0.235);
    for (const x of [-0.1, 0.1]) {
      addPart(g, look.trim, 0.15, 0.03, 0.03, x, 1.49, 0.235);
    }
  },
  crown(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.42, 0.5, 0.1, 0, 1.25, -0.22);
    addPart(g, look.trim, 0.42, 0.06, 0.42, 0, 1.87, 0);
    for (const [x, tall] of [
      [-0.16, 0.12],
      [0, 0.2],
      [0.16, 0.12],
    ]) {
      addPart(g, look.trim, 0.07, tall, 0.05, x, 1.9 + tall / 2, 0.19);
    }
  },
  beard(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.4, 0.34, 0.12, 0, 1.3, 0.2);
    addPart(g, look.hair, 0.26, 0.2, 0.1, 0, 1.08, 0.2);
    addPart(g, look.trim, 0.09, 0.09, 0.09, 0.2, 1.88, 0.1);
  },
  mask(g, look) {
    hairCap(g, look);
    addPart(g, look.trim, 0.44, 0.16, 0.04, 0, 1.57, 0.215);
    addPart(g, look.legs, 0.22, 0.44, 0.02, 0.11, 1.52, 0.205);
    addPart(g, look.trim, 0.14, 0.62, 0.34, -0.21, 1, 0);
  },
  goggles(g, look) {
    hairCap(g, look);
    addPart(g, look.legs, 0.48, 0.08, 0.48, 0, 1.72, 0);
    for (const x of [-0.11, 0.11]) {
      addPart(g, look.trim, 0.17, 0.13, 0.06, x, 1.72, 0.25);
    }
    for (const side of [-1, 1]) {
      addPart(g, look.trim, 0.5, 0.12, 0.05, side * 0.45, 1.28, -0.22);
      addPart(g, look.trim, 0.32, 0.12, 0.05, side * 0.38, 1.13, -0.22);
    }
  },
  band(g, look) {
    hairCap(g, look);
    addPart(g, look.trim, 0.47, 0.08, 0.47, 0, 1.68, 0);
    addPart(g, look.trim, 0.09, 0.1, 0.05, 0.1, 1.12, 0.19);
    addPart(g, look.trim, 0.57, 0.06, 0.34, 0, 0.98, 0);
  },
  pigtails(g, look) {
    hairCap(g, look);
    for (const side of [-1, 1]) {
      addPart(g, look.trim, 0.08, 0.1, 0.1, side * 0.26, 1.66, -0.04);
      addPart(g, look.hair, 0.12, 0.36, 0.14, side * 0.34, 1.5, -0.04);
    }
  },
  helmet(g, look) {
    addPart(g, look.hair, 0.5, 0.2, 0.5, 0, 1.79, 0);
    addPart(g, look.trim, 0.08, 0.1, 0.52, 0, 1.92, 0);
    addPart(g, look.hair, 0.3, 0.08, 0.05, 0, 1.43, 0.22);
    for (const x of [-0.4, 0.4]) {
      addPart(g, look.trim, 0.3, 0.14, 0.36, x, 1.32, 0);
    }
  },
  quill(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.5, 0.2, 0.34, 0, 1.62, -0.14);
    addPart(g, look.trim, 0.05, 0.4, 0.09, 0.26, 1.9, 0);
    addPart(g, look.trim, 0.3, 0.05, 0.03, 0, 1.6, 0.235);
  },
  petals(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.14, 0.6, 0.12, 0.16, 1.25, 0.2);
    addPart(g, look.coat, 0.5, 0.06, 0.5, 0, 1.76, 0);
    for (const [x, z] of [
      [-0.2, 0.2],
      [0, 0.25],
      [0.2, 0.2],
      [-0.26, 0],
      [0.26, 0],
    ]) {
      addPart(g, look.trim, 0.13, 0.13, 0.07, x, 1.82, z);
      addPart(g, '#ffe08a', 0.05, 0.05, 0.09, x, 1.82, z);
    }
  },
  stormy(g, look) {
    hairCap(g, look);
    for (const [x, tall, z] of [
      [-0.17, 0.26, 0],
      [0, 0.34, -0.08],
      [0.17, 0.24, 0.06],
      [0.06, 0.2, 0.16],
    ]) {
      addPart(g, look.hair, 0.12, tall, 0.12, x, 1.82 + tall / 2, z);
    }
    addPart(g, look.trim, 0.09, 0.16, 0.03, 0.17, 1.16, 0.18);
    addPart(g, look.trim, 0.09, 0.16, 0.03, 0.12, 1.04, 0.18);
    addPart(g, look.coat, 0.62, 0.5, 0.08, 0, 0.6, -0.17);
  },
  welder(g, look) {
    hairCap(g, look);
    addPart(g, look.legs, 0.5, 0.2, 0.12, 0, 1.86, 0.2);
    addPart(g, look.trim, 0.32, 0.06, 0.03, 0, 1.87, 0.27);
    for (const x of [-0.37, 0.37]) {
      addPart(g, look.trim, 0.27, 0.24, 0.3, x, 0.98, 0);
    }
  },
  // A brass ring with small planets around a bun, and a row of flasks on the belt.
  orrery(g, look) {
    hairCap(g, look);
    addPart(g, look.hair, 0.2, 0.18, 0.2, 0, 1.92, -0.06);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const [x, z] = [Math.cos(angle) * 0.42, Math.sin(angle) * 0.42];
      addPart(g, look.trim, 0.13, 0.035, 0.13, x, 1.98 + x * 0.25, z);
      if (i % 4 === 1) {
        addPart(g, ['#7a5cff', '#e0785a', '#6fc0b8'][(i - 1) / 4], 0.15, 0.15, 0.15, x, 2.03 + x * 0.25, z);
      }
    }
    addPart(g, look.trim, 0.57, 0.06, 0.34, 0, 0.76, 0);
    [-0.18, 0, 0.18].forEach((x, i) => {
      addPart(g, ['#7fae3c', '#ff8fb4', '#7fe3ff'][i], 0.11, 0.14, 0.09, x, 0.68, 0.2);
    });
  },
  // Flat cap, a stick of chalk behind the ear, chalky gloves and an apron with a small brass circle on it.
  chalk(g, look) {
    hairCap(g, look);
    addPart(g, '#4a3a30', 0.52, 0.1, 0.56, 0, 1.83, 0.04);
    addPart(g, '#f4efe4', 0.05, 0.05, 0.24, 0.25, 1.62, 0.06);
    addPart(g, look.hair, 0.34, 0.1, 0.05, 0, 1.4, 0.22);
    addPart(g, '#c9b48c', 0.44, 0.72, 0.03, 0, 0.86, 0.19);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      addPart(g, look.trim, 0.05, 0.05, 0.03, Math.cos(angle) * 0.13, 1.02 + Math.sin(angle) * 0.13, 0.21);
    }
    for (const x of [-0.37, 0.37]) {
      addPart(g, '#f4efe4', 0.22, 0.05, 0.25, x, 0.76, 0);
    }
  },
};

export function buildTeacher(look) {
  const group = new THREE.Group();
  const limbs = [];
  const addLimb = (x, y, color, end) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    addPart(pivot, color, 0.2, 0.6, 0.23, 0, -0.29, 0);
    addPart(pivot, end, 0.18, 0.12, 0.24, 0, -0.62, 0.01);
    group.add(pivot);
    limbs.push(pivot);
  };
  addLimb(-0.13, 0.7, look.legs, '#2a2422');
  addLimb(0.13, 0.7, look.legs, '#2a2422');
  addPart(group, look.coat, 0.55, 0.62, 0.32, 0, 1, 0);
  addPart(group, look.trim, 0.1, 0.5, 0.02, 0, 1.02, 0.17);
  addPart(group, look.skin, 0.42, 0.42, 0.42, 0, 1.52, 0);
  addPart(group, look.skin, 0.08, 0.08, 0.06, 0, 1.49, 0.23);
  addLimb(-0.37, 1.28, look.coat, look.skin);
  addLimb(0.37, 1.28, look.coat, look.skin);
  for (const x of [-0.1, 0.1]) {
    addPart(group, '#1c1a22', 0.07, 0.08, 0.04, x, 1.56, 0.205);
  }
  STYLES[look.style](group, look);
  group.userData.legs = limbs;
  scene.add(group);
  return group;
}

/** A plate that faces -z. */
export function buildSign(title, subtitle, color, width = 5.2) {
  const canvas = makeCanvas(512, 120);
  const context = canvas.getContext('2d');
  context.fillStyle = '#20262c';
  context.fillRect(0, 0, 512, 120);
  context.fillStyle = color;
  context.fillRect(0, 0, 512, 8);
  context.fillRect(0, 112, 512, 8);
  context.textAlign = 'center';
  context.fillStyle = '#ffffff';
  context.font = '800 52px Nunito,sans-serif';
  context.fillText(title, 256, 62, 490);
  context.font = '700 30px Nunito,sans-serif';
  context.fillStyle = '#d7dde2';
  context.fillText(subtitle, 256, 98, 490);
  const texture = new THREE.CanvasTexture(canvas);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * 120) / 512),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  sign.rotation.y = Math.PI;
  scene.add(sign);
  return sign;
}

export function removeSign(sign) {
  scene.remove(sign);
  sign.geometry.dispose();
  sign.material.map.dispose();
  sign.material.dispose();
}
