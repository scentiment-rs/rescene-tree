import {
  Box3, DirectionalLight, Fog, type Material, NeutralToneMapping, type Object3D, type PerspectiveCamera, PMREMGenerator,
  Raycaster, Scene, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import ornamentData from './data/ornaments.json';
import arranged from './data/placements.json';
import { aim } from './data/hang.ts';
import { bringForward } from './data/members.ts';
import { cleanName, decodeTree, encodeTree } from './data/treecode.ts';
import type { Ornament, Placement } from './data/types.ts';
import { createBalls, createBulbs, createLights } from './scene/lights.ts';
import { createMood } from './scene/mood.ts';
import { loadOrnaments, type Asset } from './scene/ornaments.ts';
import { Quality } from './scene/quality.ts';
import { createReactions } from './scene/react.ts';
import { createSky, createSnow } from './scene/snow.ts';
import { createGround, createTree } from './scene/tree.ts';
import { View } from './scene/view.ts';
import { createCuller, simplifierReady, type Culler } from './scene/visible.ts';
import { createDetail } from './ui/detail.ts';
import { createDex } from './ui/dex.ts';
import { $, button, say, sheet, store } from './ui/dom.ts';
import { createEditor } from './ui/editor.ts';
import { createFavorite } from './ui/favorite.ts';
import { createMeter } from './ui/meter.ts';
import { PHOTO, createPhoto } from './ui/photo.ts';
import { isTap, type Press } from './ui/picking.ts';
import { shareLink } from './ui/share.ts';

const { scale, placements } = arranged;
const list = (ornamentData as Ornament[]).map((o) => (o.topper ? o : { ...o, size: o.size * scale }));
const byId = new Map(list.map((o) => [o.id, o]));
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const lights = createLights();
  const mood = createMood(lights, bulbs, snow);
  let balls = createBalls(list, placements);
  scene.add(view.camera, createSky(), createGround(), createTree(), lights.group, balls, bulbs.object, snow.object);

  // 지금 트리에 달린 것
  let hung = placements;
  let custom = readLink();
  let goods: Awaited<ReturnType<typeof loadOrnaments>> | undefined;
  let culler: Culler | undefined;
  const reactions = createReactions((id) => goods?.heightOf(id) ?? 1);

  function show(next: Placement[]) {
    hung = next;
    reactions.clear();
    goods?.arrange(next);
    if (goods) culler = createCuller(goods.group);
    const old = balls;
    balls = createBalls(list, next);
    scene.add(balls);
    scene.remove(old);
    old.geometry.dispose();
    (old.material as Material).dispose();
    old.dispose();
  }

  const detail = createDetail(close);
  function close() {
    detail.hide();
    view.back();
  }

  const favorite = createFavorite(list, (member) => {
    mood.favor(member?.color);
    if (!custom) show(standard());
    const doll = member && hung.find((p) => p.id.startsWith('doll-') && byId.get(p.id)?.member === member.id);
    if (doll) view.turnTo(doll.angle, () => wiggle(doll));
    else view.turnTo(0);
  });
  mood.favor(favorite.current?.color);
  /** 처음 보이는 트리. 최애가 있으면 그 멤버의 굿즈가 앞에 온다 */
  function standard() { return favorite.current ? bringForward(list, placements, favorite.current.id) : placements; }

  const dex = createDex(list, (o) => {
    if (o.topper) { look(o); return; }
    const nearest = hung.filter((p) => p.id === o.id).sort((a, b) => away(a.angle) - away(b.angle))[0];
    if (nearest) view.turnTo(nearest.angle, () => look(o, slot(nearest)));
    else say('지금 트리에는 달려 있지 않아요');
  }, () => {
    close();
    mood.celebrate();
    say('도감을 모두 채웠어요! 축하해요');
  });
  const away = (angle: number) => 180 - Math.abs(180 - ((((angle - view.azimuth) % 360) + 360) % 360));

  const slot = (p: Placement) => hung.filter((q) => q.id === p.id).indexOf(p);
  const wiggle = (p: Placement) => { if (!reduced) reactions.play(p.id, slot(p), p.id.startsWith('doll-')); };

  /** 굿즈로 다가가 이름을 보여준다 */
  function look(o: Ornament, index = 0) {
    const center = new Vector3();
    let normal: Vector3;
    if (o.topper) {
      if (!goods?.topper) return;
      new Box3().setFromObject(goods.topper).getCenter(center);
      normal = view.camera.position.clone().sub(center).setY(0).normalize();
    } else {
      const matrix = culler?.homes(o.id)[index];
      if (!matrix) return;
      center.setFromMatrixPosition(matrix);
      normal = new Vector3(0, 0, 1).transformDirection(matrix);
      const p = hung.filter((q) => q.id === o.id)[index];
      if (p) wiggle(p);
    }
    view.focus(center, normal, o.size);
    detail.show(o);
    dex.add(o);
  }

  function cheer() {
    mood.cheer(!mood.cheering);
    button('cheer').setAttribute('aria-pressed', String(mood.cheering));
  }
  button('cheer').addEventListener('click', cheer);

  // 내 트리와 링크
  function readLink() {
    const code = /^#tree=(.+)$/s.exec(location.hash)?.[1];
    return code ? decodeTree(code, list) : undefined;
  }
  const home = () => location.origin + location.pathname;
  const link = () => (custom ? `${home()}#tree=${encodeTree(custom)}` : home());
  const title = () => (custom ? `${custom.name || '누군가'}의 트리` : 'RESCENE 굿즈 트리');
  function present() {
    $('title').textContent = title();
    button('original').hidden = !custom;
    history.replaceState(null, '', location.pathname + location.search + (custom ? `#tree=${encodeTree(custom)}` : ''));
    show(custom ? custom.placements : standard());
    roomBelow();
  }
  addEventListener('hashchange', () => { if (!editor.active) { close(); custom = readLink(); present(); } });
  button('original').addEventListener('click', () => { custom = undefined; present(); });
  button('share').addEventListener('click', () => shareLink(title(), link()));

  const footer = document.querySelector('footer')!;
  const header = document.querySelector('header')!;
  const roomBelow = () => view.setInset(editor.active ? editor.height : footer.offsetHeight, header.offsetHeight - 8);
  const editor = createEditor(list, placements, {
    show,
    wiggle,
    facing: () => view.azimuth,
    cancel: () => { view.still = false; present(); roomBelow(); },
    finish: (made) => {
      view.still = false;
      custom = { name: store.get('name') ?? '', placements: made };
      keep();
      roomBelow();
      finishName.value = custom.name;
      finishSheet.showModal();
    },
  });
  function keep() {
    store.set('mine', encodeTree(custom!));
    present();
  }
  button('edit').addEventListener('click', () => {
    const mine = store.get('mine');
    view.still = true;
    editor.open(mine ? decodeTree(mine, list)?.placements ?? [] : []);
    roomBelow();
  });
  const finishSheet = sheet('finish-sheet');
  const finishName = $<HTMLInputElement>('finish-name');
  const rename = () => {
    if (!custom) return;
    custom = { ...custom, name: cleanName(finishName.value) };
    store.set('name', custom.name);
    keep();
  };
  finishName.addEventListener('change', rename);
  button('finish-share').addEventListener('click', () => { rename(); void shareLink(title(), link()); });

  createPhoto(() => {
    const shot = document.createElement('canvas');
    [shot.width, shot.height] = [PHOTO.width, PHOTO.height];
    const camera = view.photo(PHOTO.width / PHOTO.height);
    const rig = [key, key.target];
    camera.add(...rig); // 주광은 카메라에 붙어 있으므로 잠시 옮긴다
    scene.add(camera);
    camera.updateMatrixWorld(true);
    renderer.setPixelRatio(1);
    renderer.setSize(PHOTO.width, PHOTO.height, false);
    draw(camera, true);
    shot.getContext('2d')!.drawImage(canvas, 0, 0);
    scene.remove(camera);
    view.camera.add(...rig);
    resize();
    draw(view.camera);
    return shot;
  }, () => custom?.name ?? '');

  loadOrnaments(list, hung, loadAsset).then(async (result) => {
    if (result.failed.length) console.warn('불러오지 못한 굿즈:', result.failed.join(', '));
    await simplifierReady;
    goods = result;
    scene.add(goods.group);
    if (!editor.active) present();
    else show(hung);
    renderer.compile(scene, view.camera);
    document.body.dataset.ready = 'true';
  });

  const raycaster = new Raycaster();
  const cast = (x: number, y: number) =>
    raycaster.setFromCamera(new Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), view.camera);
  function pick(x: number, y: number) {
    if (!goods) return undefined;
    cast(x, y);
    for (const hit of raycaster.intersectObject(goods.group, true)) {
      let object: Object3D | null = hit.object;
      while (object && !object.userData.ornamentId) object = object.parent;
      const ornament = object && byId.get(object.userData.ornamentId);
      if (!object || !ornament) continue;
      return { ornament, index: hit.instanceId === undefined ? 0 : culler?.which(object, hit.instanceId) ?? 0 };
    }
    return undefined;
  }

  function tap(x: number, y: number) {
    const hit = pick(x, y);
    if (editor.active) {
      const good = hit && !hit.ornament.topper ? hung.filter((p) => p.id === hit.ornament.id)[hit.index] : undefined;
      cast(x, y);
      editor.tap({ good, pin: aim(raycaster.ray.origin, raycaster.ray.direction) });
    } else if (hit?.ornament.topper && !view.focused) {
      cheer();
      dex.add(hit.ornament);
    } else if (hit) look(hit.ornament, hit.index);
    else if (view.focused) close();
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
    tap(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) canvas.classList.toggle('pointing', !!pick(e.clientX, e.clientY));
  });

  const quality = new Quality(Math.min(devicePixelRatio, 2));
  const resize = () => {
    renderer.setPixelRatio(quality.ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    roomBelow();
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
    if (culler && !editor.active && quality.sample(ms)) resize();
    meter?.(ms, quality.ratio);
    view.update(dt);
    snow.update(dt);
    mood.update(dt, reduced);
    if (!reduced) bulbs.update(dt);
    if (culler) reactions.update(dt, culler);
    draw(view.camera);
  });

  function draw(camera: PerspectiveCamera, fine = false) {
    const topper = goods?.topper;
    if (topper?.userData.facesCamera) topper.rotation.y = Math.atan2(camera.position.x, camera.position.z);
    // 안개는 배경에만 끼도록 트리 뒤에서 시작한다
    const distance = camera.position.length();
    fog.near = distance + 8;
    fog.far = distance + 85;
    camera.updateMatrixWorld();
    culler?.update(camera, fine);
    renderer.render(scene, camera);
  }

  if (import.meta.env.DEV) Object.assign(window, { __tree: { list, view, renderer, scene, mood, goods: () => goods, hung: () => hung, culler: () => culler, pick, look, dex } });
}
