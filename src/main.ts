import {
  Box3, DirectionalLight, Fog, Group, InstancedMesh, Matrix4, NeutralToneMapping, PMREMGenerator, Raycaster, Scene,
  SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import ornamentData from './data/ornaments.json';
import arranged from './data/placements.json';
import type { Ornament } from './data/types.ts';
import { createBalls, createBulbs, createLights } from './scene/lights.ts';
import { loadOrnaments, type Asset } from './scene/ornaments.ts';
import { Quality } from './scene/quality.ts';
import { createSky, createSnow } from './scene/snow.ts';
import { createGround, createTree } from './scene/tree.ts';
import { View } from './scene/view.ts';
import { createCuller } from './scene/visible.ts';
import { createDetail } from './ui/detail.ts';
import { createMeter } from './ui/meter.ts';
import { isTap, type Press } from './ui/picking.ts';
import { setupShare } from './ui/share.ts';

const { scale, placements } = arranged;
const list = (ornamentData as Ornament[]).map((o) => (o.topper ? o : { ...o, size: o.size * scale }));
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

setupShare(document.getElementById('share') as HTMLButtonElement, document.getElementById('toast')!);

function createRenderer() {
  try {
    return new WebGLRenderer({ canvas, antialias: true });
  } catch {
    document.getElementById('fallback')!.hidden = false;
    return undefined;
  }
}

const renderer = createRenderer();
if (renderer) start(renderer);

async function loadAsset(o: Ornament): Promise<Asset> {
  const url = `${import.meta.env.BASE_URL}ornaments/${o.file}`;
  if (o.kind === 'model') {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    return (await new GLTFLoader().loadAsync(url)).scene;
  }
  const texture = await new TextureLoader().loadAsync(url);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function start(renderer: WebGLRenderer) {
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new Scene();
  const fog = new Fog('#2c3b70');
  scene.fog = fog;
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  pmrem.dispose();

  const view = new View(canvas, reduced);
  const key = new DirectionalLight('#fff1e2', 1.5);
  key.position.set(-2, 3, 2);
  key.target.position.set(0, 0, -10);
  view.camera.add(key, key.target);

  const snow = createSnow(reduced);
  const bulbs = createBulbs();
  scene.add(view.camera, createSky(), createGround(), createTree(), createLights(), createBalls(list, placements), bulbs.object, snow.object);

  let goods = new Group();
  let topper: Object3D | undefined;
  let cull: Awaited<ReturnType<typeof createCuller>> | undefined;
  loadOrnaments(list, placements, loadAsset).then(async (result) => {
    ({ group: goods, topper } = result);
    scene.add(goods);
    renderer.compile(scene, view.camera);
    cull = await createCuller(goods);
    if (result.failed.length) console.warn('불러오지 못한 굿즈:', result.failed.join(', '));
    document.body.dataset.ready = 'true';
  });

  const detail = createDetail(close);
  function close() {
    detail.hide();
    view.back();
  }

  const raycaster = new Raycaster();
  function pick(x: number, y: number) {
    raycaster.setFromCamera(new Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), view.camera);
    for (const hit of raycaster.intersectObject(goods, true)) {
      let object: Object3D | null = hit.object;
      while (object && !object.userData.ornamentId) object = object.parent;
      const ornament = object && list.find((o) => o.id === object!.userData.ornamentId);
      if (object && ornament) return { object, ornament, instanceId: hit.instanceId };
    }
    return undefined;
  }

  function open({ object, ornament, instanceId }: NonNullable<ReturnType<typeof pick>>) {
    const world = new Matrix4();
    const center = new Vector3();
    if (object instanceof InstancedMesh && instanceId !== undefined) {
      object.getMatrixAt(instanceId, world);
      world.premultiply(object.matrixWorld);
      center.setFromMatrixPosition(world);
    } else {
      world.copy(object.matrixWorld);
      new Box3().setFromObject(object).getCenter(center);
    }
    const normal = object === topper
      ? view.camera.position.clone().sub(center).setY(0).normalize()
      : new Vector3(0, 0, 1).transformDirection(world);
    view.focus(center, normal, ornament.size);
    detail.show(ornament);
  }

  let down: Press | undefined;
  let pointers = 0;
  const press = (e: PointerEvent): Press => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  canvas.addEventListener('pointerdown', (e) => { down = ++pointers === 1 ? press(e) : undefined; });
  addEventListener('pointercancel', () => { pointers = 0; down = undefined; });
  addEventListener('pointerup', (e) => {
    pointers = Math.max(0, pointers - 1);
    if (!down || e.target !== canvas || !isTap(down, press(e))) return;
    down = undefined;
    const hit = pick(e.clientX, e.clientY);
    if (hit) open(hit);
    else if (view.focused) close();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) canvas.classList.toggle('pointing', !!pick(e.clientX, e.clientY));
  });

  const quality = new Quality(Math.min(devicePixelRatio, 2));
  const resize = () => {
    renderer.setPixelRatio(quality.ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    view.resize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  // 주소 끝에 ?fps를 붙이면 속도를 보여준다
  const meter = new URLSearchParams(location.search).has('fps') ? createMeter() : undefined;
  let last = performance.now();
  renderer.setAnimationLoop((now: number) => {
    const ms = now - last;
    const dt = Math.min(0.1, ms / 1000);
    last = now;
    if (cull && quality.sample(ms)) resize();
    meter?.(ms, quality.ratio);
    view.update(dt);
    snow.update(dt);
    if (!reduced) bulbs.update(dt);
    if (topper?.userData.facesCamera) topper.rotation.y = Math.atan2(view.camera.position.x, view.camera.position.z);
    // 안개는 배경에만 끼도록 트리 뒤에서 시작한다
    const away = view.camera.position.length();
    fog.near = away + 8;
    fog.far = away + 85;
    view.camera.updateMatrixWorld();
    cull?.(view.camera);
    renderer.render(scene, view.camera);
  });

  if (import.meta.env.DEV) Object.assign(window, { __tree: { view, renderer, scene, goods: () => goods, pick, open, close, cull: () => cull } });
}
