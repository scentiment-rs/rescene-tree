import { MeshoptSimplifier } from 'meshoptimizer';
import { BufferAttribute, BufferGeometry, Frustum, InstancedMesh, Matrix4, Mesh, Sphere, Vector3, type Camera, type Object3D } from 'three';
import { treeRadius } from '../data/layout.ts';

export function frustumOf(camera: Camera): Frustum {
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

const sphere = new Sphere();

/** 화면 안에 있고 트리 속 원뿔에 완전히 가려지지 않았는가. 애매하면 보이는 것으로 친다. */
export function isSeen(at: Vector3, radius: number, eye: Vector3, frustum: Frustum): boolean {
  sphere.set(at, radius);
  if (!frustum.intersectsSphere(sphere)) return false;
  const far = Math.hypot(eye.x, eye.z) || 1;
  const toward = (at.x * eye.x + at.z * eye.z) / far;
  if (toward > 0) return true;
  const aside = Math.abs(at.x * eye.z - at.z * eye.x) / far;
  return aside + radius * 0.7 > treeRadius(at.y + radius * 0.7) * 0.9;
}

const NEAR = 13;

/** 간단한 모양을 만드는 도구가 준비되면 끝난다 */
export const simplifierReady = MeshoptSimplifier.ready;
const made = new WeakMap<BufferGeometry, BufferGeometry>();

/** 멀리서 볼 때 쓰는 간단한 모양. 정점은 원본과 함께 쓰고 삼각형 목록만 줄인다. */
export function simplified(full: BufferGeometry): BufferGeometry {
  let far = made.get(full);
  if (!far) made.set(full, far = simplify(full));
  return far;
}

function simplify(full: BufferGeometry): BufferGeometry {
  const { position } = full.attributes;
  if (!full.index || !(position.array instanceof Float32Array) || full.index.count < 900) return full;
  const from = new Uint32Array(full.index.array);
  const [index] = MeshoptSimplifier.simplify(from, position.array, 3, Math.floor(from.length * 0.06) * 3, 0.025, ['Permissive']);
  if (index.length > from.length * 0.8) return full;
  const far = new BufferGeometry();
  for (const [name, attribute] of Object.entries(full.attributes)) far.setAttribute(name, attribute);
  far.setIndex(new BufferAttribute(index, 1));
  far.boundingSphere = full.boundingSphere;
  return far;
}

export type Culler = ReturnType<typeof createCuller>;

/** 보이는 굿즈만, 멀면 간단한 모양으로 그리게 한다. 보이는 목록이 바뀔 때만 GPU로 다시 보낸다. */
export function createCuller(goods: Object3D) {
  const items = goods.children
    .filter((c): c is InstancedMesh => c instanceof InstancedMesh && !!c.userData.ornamentId)
    .map((mesh) => {
      mesh.computeBoundingSphere(); // 줄이기 전에 전체 범위를 구해 둔다
      mesh.boundingSphere!.radius += 0.5; // 흔들리거나 폴짝 뛸 여유
      mesh.geometry.computeBoundingSphere();
      const { center, radius } = mesh.geometry.boundingSphere!;
      const spots = Array.from({ length: mesh.count }, (_, i) => {
        const matrix = new Matrix4();
        mesh.getMatrixAt(i, matrix);
        return { matrix, home: matrix.clone(), at: new Vector3().setFromMatrixPosition(matrix) };
      });
      return { mesh, near: mesh.geometry, far: simplified(mesh.geometry), spots, radius: center.length() + radius, shown: [] as number[], dirty: true };
    });
  // 꼭대기 응원봉처럼 하나뿐인 굿즈는 모양만 바꾼다
  const single: { mesh: Mesh; near: BufferGeometry; far: BufferGeometry }[] = [];
  goods.children.filter((c) => c.userData.ornamentId && !(c instanceof InstancedMesh)).forEach((c) => c.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const near: BufferGeometry = mesh.userData.near ??= mesh.geometry;
    single.push({ mesh, near, far: simplified(near) });
  }));
  const at = new Vector3();
  const of = (id: string) => items.filter((item) => item.mesh.userData.ornamentId === id);

  return {
    /** fine이면 멀어도 정밀한 모양으로 그린다 */
    update(camera: Camera, fine = false) {
      for (const { mesh, near, far } of single) {
        mesh.geometry = fine || at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position) < NEAR ? near : far;
      }
      const frustum = frustumOf(camera);
      for (const item of items) {
        const shown: number[] = [];
        let close = fine;
        item.spots.forEach((s, i) => {
          if (!isSeen(s.at, item.radius, camera.position, frustum)) return;
          shown.push(i);
          close ||= s.at.distanceTo(camera.position) < NEAR;
        });
        item.mesh.geometry = close ? item.near : item.far;
        if (!item.dirty && shown.length === item.shown.length && shown.every((n, i) => n === item.shown[i])) continue;
        item.shown = shown;
        item.dirty = false;
        shown.forEach((n, i) => item.mesh.setMatrixAt(i, item.spots[n].matrix));
        item.mesh.count = shown.length;
        item.mesh.visible = shown.length > 0;
        item.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    /** 지금 그려진 순서를 같은 굿즈 가운데 몇 번째인지로 바꾼다 */
    which: (mesh: Object3D, instance: number) => items.find((item) => item.mesh === mesh)?.shown[instance],
    homes: (id: string) => of(id)[0]?.spots.map((s) => s.home) ?? [],
    /** 굿즈 하나를 제자리에서 움직인다. local을 빼면 제자리로 돌아온다 */
    move(id: string, index: number, local?: Matrix4) {
      for (const item of of(id)) {
        const spot = item.spots[index];
        if (!spot) continue;
        spot.matrix.copy(spot.home);
        if (local) spot.matrix.multiply(local);
        item.dirty = true;
      }
    },
  };
}
