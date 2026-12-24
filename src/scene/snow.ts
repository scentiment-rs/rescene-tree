import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, Group, Mesh, NormalBlending, Points,
  ShaderMaterial, SphereGeometry,
} from 'three';
import { createRandom } from './random.ts';

const HEIGHT = 18;

/** 내리는 눈. 움직임은 셰이더에서 계산한다. */
export function createSnow(reduced: boolean) {
  const random = createRandom(3);
  const count = reduced ? 160 : 800;
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(random()) * 17;
    const a = random() * Math.PI * 2;
    position.set([Math.cos(a) * r, random() * HEIGHT, Math.sin(a) * r], i * 3);
    seed.set([random(), random()], i * 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('seed', new BufferAttribute(seed, 2));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: NormalBlending,
    uniforms: { time: { value: 0 }, scale: { value: 1 }, gold: { value: 0 } },
    vertexShader: `
      attribute vec2 seed; uniform float time; uniform float scale; uniform float gold; varying float fade;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * (0.45 + seed.x * 0.55), ${HEIGHT.toFixed(1)});
        p.x += sin(time * 0.5 + seed.y * 40.0) * 0.4;
        p.z += cos(time * 0.4 + seed.x * 40.0) * 0.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(scale * (0.05 + seed.y * 0.07) * (1.0 + gold * 0.9) / -mv.z, 30.0);
        fade = smoothstep(0.0, 1.5, p.y) * smoothstep(${HEIGHT.toFixed(1)}, ${(HEIGHT - 2).toFixed(1)}, p.y) * smoothstep(2.0, 6.0, -mv.z);
      }`,
    fragmentShader: `
      varying float fade; uniform float gold;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5);
        float dotted = smoothstep(0.5, 0.1, length(p));
        float star = smoothstep(0.62, 0.3, sqrt(p.x) + sqrt(p.y));
        gl_FragColor = vec4(mix(vec3(0.94, 0.97, 1.0), vec3(1.0, 0.82, 0.4), gold), mix(dotted, star, gold) * 0.8 * fade);
      }`,
  });
  const points = new Points(g, material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => {
    material.uniforms.scale.value = renderer.domElement.height * 1.6;
  };
  return { object: points, uniforms: material.uniforms, update: (dt: number) => { material.uniforms.time.value += dt * (reduced ? 0.4 : 1); } };
}

/** 위는 짙은 남색, 지평선은 푸르스름한 밤하늘과 별 */
export function createSky(): Group {
  const group = new Group();
  const dome = new Mesh(
    new SphereGeometry(150, 32, 24),
    new ShaderMaterial({
      side: BackSide, depthWrite: false,
      uniforms: { top: { value: new Color('#060b20') }, middle: { value: new Color('#101c44') }, low: { value: new Color('#2c3b70') } },
      vertexShader: 'varying vec3 dir; void main() { dir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 top; uniform vec3 middle; uniform vec3 low; varying vec3 dir;
        void main() {
          float h = normalize(dir).y;
          vec3 c = mix(mix(low, middle, smoothstep(-0.02, 0.2, h)), top, smoothstep(0.15, 0.7, h));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const random = createRandom(11);
  const stars = new Float32Array(420 * 3);
  for (let i = 0; i < 420; i++) {
    const y = 0.12 + random() * 0.88;
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    stars.set([Math.cos(a) * r * 140, y * 140, Math.sin(a) * r * 140], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(stars, 3));
  group.add(dome, new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying float b; void main() { b = 0.35 + 0.65 * fract(position.x * 12.9); gl_PointSize = 1.5 + 2.5 * fract(position.z * 7.1); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float b; void main() { gl_FragColor = vec4(0.85, 0.9, 1.0, b * smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5))); }',
  })));
  group.renderOrder = -1;
  return group;
}
