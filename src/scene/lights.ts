import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, HemisphereLight, InstancedMesh, MeshStandardMaterial,
  Object3D, PointLight, Points, ShaderMaterial, SphereGeometry,
} from 'three';
import { TREE, fillers, treeRadius } from '../data/layout.ts';
import type { Ornament, Placement } from '../data/types.ts';

const GLOW = {
  vertexShader: `
    attribute vec3 tint; attribute vec2 look; uniform float time; uniform float scale;
    uniform vec3 theme; uniform float themed; uniform float cheer; uniform float rainbow;
    varying vec3 color; varying float power; varying float white;
    void main() {
      float crown = step(3.0, look.x);
      float wave = 0.5 + 0.5 * sin(position.y * 1.5 - time * 4.2);
      float mine = max(crown, step(0.5, fract(look.y * 7.0)));
      color = mix(tint, theme, max(themed * mine, cheer));
      vec3 hue = clamp(abs(mod((position.y * 0.09 - time * 0.22) * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
      color = mix(color, mix(vec3(1.0), hue, 0.75), rainbow);
      power = 0.72 + 0.28 * sin(time * (0.8 + look.y) + look.y * 50.0);
      power = mix(power, mix(0.35 + 0.95 * wave, 1.0, crown), cheer);
      white = 1.0 - 0.6 * cheer;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = scale * look.x * (1.0 + cheer * mix(0.3 + wave * 0.9, 0.35, crown)) / -mv.z;
    }`,
  fragmentShader: `
    varying vec3 color; varying float power; varying float white;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float halo = pow(max(0.0, 1.0 - d), 2.6);
      float core = smoothstep(0.16, 0.06, d);
      gl_FragColor = vec4(mix(color, vec3(1.0, 0.97, 0.88), core * white), (halo * 0.55 + core) * power);
    }`,
};

/** 장면 전체 조명. 굿즈가 늘 잘 보이도록 주광은 카메라에 따로 붙인다. */
export function createLights() {
  const group = new Group();
  group.add(new HemisphereLight('#a9bdf0', '#3c3a56', 0.75));
  const warms: PointLight[] = [];
  for (const [x, z] of [[3.4, 6.4], [-7.2, -0.6], [3.8, -6.2]]) {
    const warm = new PointLight('#ffb968', 13, 13, 1.7);
    warm.position.set(x, 5, z);
    group.add(warm);
    warms.push(warm);
  }
  const crown = new PointLight('#ff6fae', 16, 9, 1.8);
  crown.position.set(0, TREE.top + 3.2, 0);
  group.add(crown);
  return { group, crown, warms };
}

/** 전구 줄과 꼭대기 응원봉의 분홍빛 */
export function createBulbs() {
  const spots: number[] = [];
  const tints: number[] = [];
  const looks: number[] = [];
  const warm = new Color('#ffb45e');
  const add = (p: number[], c: Color, size: number, seed: number) => {
    spots.push(...p);
    tints.push(c.r, c.g, c.b);
    looks.push(size, seed);
  };
  const TURNS = 8.5;
  const COUNT = 230;
  for (let i = 0; i < COUNT; i++) {
    const t = 1 - Math.sqrt(1 - (i / COUNT) * 0.985);
    const y = TREE.bottom + 0.15 + t * (TREE.top - TREE.bottom - 0.5);
    const a = t * TURNS * Math.PI * 2;
    const r = treeRadius(y) + 0.14;
    add([Math.sin(a) * r, y + Math.sin(i * 1.7) * 0.07, Math.cos(a) * r], warm, 0.62, (i * 0.618) % 1);
  }
  add([0, TREE.top + 1.35, 0], new Color('#ff5fa2'), 5.4, 0.1);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
  g.setAttribute('tint', new BufferAttribute(new Float32Array(tints), 3));
  g.setAttribute('look', new BufferAttribute(new Float32Array(looks), 2));
  const material = new ShaderMaterial({
    ...GLOW, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: {
      time: { value: 0 }, scale: { value: 1 },
      theme: { value: new Color('#ff5fa2') }, themed: { value: 0 }, cheer: { value: 0 }, rainbow: { value: 0 },
    },
  });
  const points = new Points(g, material);
  points.onBeforeRender = (renderer) => {
    material.uniforms.scale.value = renderer.domElement.height * 1.6;
  };
  return { object: points, uniforms: material.uniforms, update: (dt: number) => { material.uniforms.time.value += dt; } };
}

/** 굿즈 사이를 채우는 유리 볼 */
export function createBalls(list: Ornament[], placements: Placement[]): InstancedMesh {
  const spots = fillers(list, placements, 90, 0.16);
  const mesh = new InstancedMesh(
    new SphereGeometry(0.17, 16, 12),
    new MeshStandardMaterial({ roughness: 0.18, metalness: 0.75 }),
    spots.length,
  );
  const palette = ['#f2a3c3', '#a9c8ee', '#e9edf6', '#e8c583', '#d84f86'].map((c) => new Color(c));
  const o = new Object3D();
  spots.forEach((p, i) => {
    const r = Math.hypot(p.x, p.z) || 1;
    const out = 1 + 0.06 / r;
    o.position.set(p.x * out, p.y, p.z * out);
    o.scale.setScalar(0.8 + ((i * 0.618) % 1) * 0.5);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, palette[i % palette.length]);
  });
  return mesh;
}

