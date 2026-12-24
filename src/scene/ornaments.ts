import {
  Box3, BufferGeometry, Color, CylinderGeometry, Euler, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshStandardMaterial,
  Object3D, PlaneGeometry, Quaternion, Texture, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREE, position } from '../data/layout.ts';
import type { Ornament, Placement } from '../data/types.ts';

export type Asset = Texture | Object3D;
export type Loader = (o: Ornament) => Promise<Asset>;

const FINISH = {
  matte: { roughness: 0.75, metalness: 0, edge: '#d9dce4' },
  metal: { roughness: 0.42, metalness: 0.35, edge: '#c3c8d2' },
  acrylic: { roughness: 0.42, metalness: 0, edge: '#eaf4ff' },
};
const LEAN = -0.14;

/** 가지 바깥에 매달린 굿즈의 중심. 트리는 아래로 갈수록 넓어지므로 긴 굿즈일수록 더 내민다. */
function hangingMatrix(p: Placement, height: number): Matrix4 {
  const angle = (p.angle * Math.PI) / 180;
  const at = position(p);
  const out = 0.16 + height * 0.16;
  const wobble = Math.sin(p.index * 7.3 + p.y * 5.1) * 0.07;
  return new Matrix4().compose(
    new Vector3(at.x + Math.sin(angle) * out, at.y, at.z + Math.cos(angle) * out),
    new Quaternion().setFromEuler(new Euler(LEAN, angle, wobble, 'YXZ')),
    new Vector3(1, 1, 1),
  );
}

/** 같은 윤곽의 판을 여러 겹 쌓아 두께를 만든다. 그룹 0은 앞면, 1은 옆면, 2는 뒷면. */
function slabGeometry(width: number, height: number, depth: number): BufferGeometry {
  const layers = Math.max(4, Math.ceil(depth / 0.012));
  const plane = (z: number) => new PlaneGeometry(width, height).translate(0, 0, z) as BufferGeometry;
  const sides = Array.from({ length: layers - 1 }, (_, i) => plane(depth / 2 - ((i + 1) * depth) / layers));
  const back = new PlaneGeometry(width, height).rotateY(Math.PI);
  const uv = back.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return mergeGeometries([plane(depth / 2), mergeGeometries(sides), back.translate(0, 0, -depth / 2)], true);
}

/** 사진의 윤곽만 쓰고 색은 단색으로 칠한다. */
function silhouette(material: MeshStandardMaterial): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      'diffuseColor.a *= texture2D(map, vMapUv).a;',
    );
  };
  return material;
}

export function photoSize(o: Ornament, texture: Texture): { width: number; height: number } {
  const { width: w, height: h } = texture.image as { width: number; height: number };
  const scale = o.size / Math.max(w, h);
  return { width: w * scale, height: h * scale };
}

export function photoMesh(o: Ornament, texture: Texture, count: number): InstancedMesh {
  const { width, height } = photoSize(o, texture);
  const { edge, ...surface } = FINISH[o.finish ?? 'matte'];
  const shared = { map: texture, alphaTest: 0.5, alphaToCoverage: true, ...surface };
  const plush = (o.depth ?? 0) > 0.1; // 두꺼운 것은 인형이므로 옆면도 사진 색을 잇는다
  // 사진에는 이미 조명이 담겨 있으므로 원래 색을 대부분 그대로 내고, 장면의 빛은 살짝만 얹는다
  const front = new MeshStandardMaterial({
    ...shared, color: new Color(0.1, 0.1, 0.1), emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0.8,
    toneMapped: false,
  });
  const side = new MeshStandardMaterial({ ...shared, color: plush ? '#c4c4c4' : edge });
  const back = silhouette(new MeshStandardMaterial({ ...shared, color: edge }));
  const mesh = new InstancedMesh(
    slabGeometry(width, height, o.depth ?? 0.05), [front, plush ? side : silhouette(side), back], count,
  );
  mesh.userData.ornamentId = o.id;
  return mesh;
}

/**
 * 긴 쪽을 size에 맞추고 높이의 가운데를 원점에 둔다. 좌우와 앞뒤는 모델이 정한 중심을 지켜서,
 * 꼬리처럼 한쪽으로 튀어나온 부분이 있어도 몸통이 트리에 붙는다. 중심이 모델 밖이면 가운데로 옮긴다.
 */
function fitModel(o: Ornament, model: Object3D): { model: Object3D; height: number } {
  const box = new Box3().setFromObject(model);
  const extent = box.getSize(new Vector3());
  const scale = o.size / Math.max(extent.x, extent.y);
  const holder = new Group().add(model);
  const center = box.getCenter(new Vector3());
  if (box.min.x < 0 && box.max.x > 0) center.x = 0;
  if (box.min.z < 0 && box.max.z > 0) center.z = 0;
  model.position.sub(center);
  holder.scale.setScalar(scale);
  return { model: holder, height: extent.y * scale };
}

type Part = { geometry: BufferGeometry; material: Material | Material[] };
type Ready = { o: Ornament; height: number; parts: Part[] };

/** 모델을 굿즈 크기에 맞춘 조각들로 펼친다. 몇 개를 달아도 조각마다 한 번에 그린다. */
function modelParts(model: Object3D): Part[] {
  const parts: Part[] = [];
  model.updateMatrixWorld(true);
  model.traverse((part) => {
    if (part instanceof Mesh) parts.push({ geometry: (part.geometry as BufferGeometry).clone().applyMatrix4(part.matrixWorld), material: part.material });
  });
  return parts;
}

const STRING: Part = {
  geometry: new CylinderGeometry(0.009, 0.009, 0.34, 5).translate(0, 0.17, 0),
  material: new MeshStandardMaterial({ color: new Color('#f3d9a4'), roughness: 0.4, metalness: 0.4 }),
};

function instances({ geometry, material }: Part, matrices: Matrix4[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  return mesh;
}

/** 굿즈를 불러와 트리에 단다. 못 불러온 굿즈는 빼고 id를 failed로 알려준다. arrange로 언제든 다시 달 수 있다. */
export async function loadOrnaments(list: Ornament[], placements: Placement[], load: Loader) {
  const group = new Group();
  const failed: string[] = [];
  const ready = new Map<string, Ready>();
  let topper: Object3D | undefined;

  const wanted = list.filter((o) => o.count > 0);
  const loaded = await Promise.allSettled(wanted.map((o) => load(o)));
  loaded.forEach((result, i) => {
    const o = wanted[i];
    if (result.status === 'rejected') {
      failed.push(o.id);
      return;
    }
    const asset = result.value;
    const isPhoto = asset instanceof Texture;
    const fitted = isPhoto ? undefined : fitModel(o, asset);
    const height = fitted ? fitted.height : photoSize(o, asset as Texture).height;
    if (!o.topper) {
      ready.set(o.id, { o, height, parts: fitted ? modelParts(fitted.model) : [photoMesh(o, asset as Texture, 1)] });
      return;
    }
    const object = fitted ? fitted.model : photoMesh(o, asset as Texture, 1);
    if (object instanceof InstancedMesh) object.setMatrixAt(0, new Matrix4());
    topper = new Group().add(object);
    topper.position.y = TREE.top - 0.6 + height / 2;
    topper.userData = { ornamentId: o.id, facesCamera: isPhoto };
    group.add(topper);
  });

  let hung: InstancedMesh[] = [];
  function arrange(next: Placement[]) {
    group.remove(...hung);
    for (const mesh of hung) mesh.dispose();
    hung = [];
    const tops: Matrix4[] = [];
    for (const { o, height, parts } of ready.values()) {
      const matrices = next.filter((p) => p.id === o.id).map((p) => hangingMatrix(p, height));
      if (!matrices.length) continue;
      for (const m of matrices)
        tops.push(m.clone().multiply(new Matrix4().compose(
          new Vector3(0, height / 2 - 0.03, 0),
          new Quaternion().setFromEuler(new Euler(-0.75, 0, 0)),
          new Vector3(1, 1, 1),
        )));
      for (const part of parts) {
        const mesh = instances(part, matrices);
        mesh.userData.ornamentId = o.id;
        hung.push(mesh);
      }
    }
    if (tops.length) hung.push(instances(STRING, tops));
    if (hung.length) group.add(...hung);
  }
  arrange(placements);
  return { group, failed, topper, arrange, heightOf: (id: string) => ready.get(id)?.height ?? 1 };
}
