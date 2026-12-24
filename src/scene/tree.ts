import {
  BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, SphereGeometry, SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREE, treeRadius } from '../data/layout.ts';
import { createRandom } from './random.ts';

const SNOW = new Color('#8fa5d6').multiply(new Color(1.11, 1.08, 1.03));

/** 솔잎이 촘촘한 잔가지 하나. +Z로 뻗고 길이는 1이며, 윗면과 끝에 눈이 앉아 있다. */
function sprigGeometry(): BufferGeometry {
  const random = createRandom(7);
  const positions: number[] = [];
  const colors: number[] = [];
  const green = new Color('#ffffff');
  const snow = new Color('#ffffff');
  const NEEDLES = 40;
  for (let i = 0; i < NEEDLES; i++) {
    const t = i / NEEDLES;
    const z = 0.04 + t * 0.86;
    const roll = i * 2.4 + random() * 0.5;
    const length = 0.3 * (1 - t * 0.55);
    const [dx, dy] = [Math.cos(roll), Math.sin(roll) * 0.62];
    const tip = [dx * length, dy * length, z + 0.2];
    const w = 0.022;
    positions.push(-dy * w, dx * w, z, dy * w, -dx * w, z, tip[0], tip[1], tip[2]);
    // 흰색보다 밝은 값은 인스턴스의 초록을 눈처럼 밝힌다
    const frost = Math.max(0, dy) * 1.5 * (0.35 + t);
    const shade = 0.55 + t * 0.6;
    for (const f of [0.3, 0.3, 1]) {
      const c = green.clone().multiplyScalar(shade).lerp(snow.clone().multiplyScalar(6), Math.min(1, frost * f) * 0.6);
      colors.push(c.r, c.g * 0.98, c.b * (1 + frost * f));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  g.computeVertexNormals();
  // 솔잎마다 빛이 튀지 않도록 가지가 뻗는 방향으로 법선을 눕힌다
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.62, 0.78);
  return g;
}

function branches(): InstancedMesh {
  const random = createRandom(24);
  const spots: { y: number; angle: number; length: number; droop: number; reach: number }[] = [];
  const TIERS = 21;
  for (let tier = 0; tier < TIERS; tier++) {
    const y = TREE.bottom - 0.1 + (tier / (TIERS - 1)) * (TREE.top - TREE.bottom);
    const r = treeRadius(y);
    // 바깥 가지 뒤에 안쪽 가지를 겹쳐 속이 비어 보이지 않게 한다
    for (const [depth, density] of [[0, 9], [0.42, 7]]) {
      const count = Math.max(6, Math.round(r * density * 2.2));
      for (let i = 0; i < count; i++) {
        spots.push({
          y: y + (random() - 0.5) * 0.3 + depth * 0.25,
          angle: ((i + random() * 0.8) / count) * Math.PI * 2,
          length: Math.min(1.25, 0.55 + r * 0.22) * (0.8 + random() * 0.4),
          droop: 0.22 + random() * 0.3,
          reach: r + 0.05 - depth * r * 0.45 + (random() - 0.5) * 0.16,
        });
      }
    }
  }
  const mesh = new InstancedMesh(
    sprigGeometry(),
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, color: new Color(1.28, 1.06, 1.11) }),
    spots.length,
  );
  const o = new Object3D();
  o.rotation.order = 'YXZ';
  const color = new Color();
  spots.forEach((s, i) => {
    const start = Math.max(0, s.reach - s.length);
    o.position.set(Math.sin(s.angle) * start, s.y + s.length * s.droop * 0.6, Math.cos(s.angle) * start);
    o.rotation.set(s.droop, s.angle + (random() - 0.5) * 0.35, 0);
    o.scale.set(s.length * 1.15, s.length, s.length);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, color.setHSL(0.365 + random() * 0.05, 0.42 + random() * 0.14, 0.12 + random() * 0.07));
  });
  return mesh;
}

export function createTree(): Group {
  const group = new Group();
  const height = TREE.top - TREE.bottom;
  const core = new Mesh(
    new ConeGeometry(TREE.bottomRadius * 0.74, height * 0.98, 40, 1, true),
    new MeshLambertMaterial({ color: '#0b2320' }),
  );
  core.position.y = TREE.bottom + height * 0.47;
  const trunk = new Mesh(
    new CylinderGeometry(0.38, 0.5, 1.9, 14),
    new MeshLambertMaterial({ color: '#4a3527' }),
  );
  trunk.position.y = 0.75;
  group.add(core, trunk, branches());
  return group;
}

function radialTexture(stops: [number, string][]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, color] of stops) g.addColorStop(at, color);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** 멀리 보이는 나무. 세 겹 원뿔이고 높이와 반지름이 1이다 */
function pineGeometry(): BufferGeometry {
  const tier = (radius: number, height: number, y: number) => new ConeGeometry(radius, height, 8).translate(0, y, 0);
  return mergeGeometries([tier(1, 0.5, -0.25), tier(0.76, 0.46, 0.02), tier(0.5, 0.42, 0.29)]);
}

/** 눈 쌓인 땅과 멀리 보이는 숲 */
export function createGround(): Group {
  const group = new Group();
  const ground = new Mesh(
    new CircleGeometry(140, 72).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ color: SNOW }),
  );
  const mound = new Mesh(
    new SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new MeshLambertMaterial({ color: SNOW }),
  );
  mound.scale.set(16, 0.5, 16);
  mound.position.y = -0.06;
  // 트리 밑 그림자와 전구 불빛이 눈에 번진 자국
  const glow = new Mesh(
    new CircleGeometry(9, 48).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      transparent: true, depthWrite: false,
      map: radialTexture([[0, 'rgba(12,18,44,.75)'], [0.3, 'rgba(24,28,60,.5)'], [0.46, 'rgba(255,190,120,.24)'], [1, 'rgba(255,190,120,0)']]),
    }),
  );
  glow.position.y = 0.46;
  group.add(ground, mound, glow);

  const random = createRandom(90);
  const forest = new InstancedMesh(pineGeometry(), new MeshLambertMaterial({ flatShading: true }), 170);
  const o = new Object3D();
  const color = new Color();
  for (let i = 0; i < forest.count; i++) {
    const angle = random() * Math.PI * 2;
    const far = 66 + random() * 18;
    const h = 7 + random() * 9;
    o.position.set(Math.sin(angle) * far, h / 2 - 0.2, Math.cos(angle) * far);
    o.scale.set(h * 0.27, h, h * 0.27);
    o.rotation.y = random() * 6;
    o.updateMatrix();
    forest.setMatrixAt(i, o.matrix);
    forest.setColorAt(i, color.setHSL(0.61, 0.34, 0.09 + random() * 0.05));
  }
  group.add(forest);
  return group;
}
