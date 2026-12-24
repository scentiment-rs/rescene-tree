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

/** 멀리서 볼 때 쓰는 간단한 모양. 정점은 원본과 함께 쓰고 삼각형 목록만 줄인다. */
export function simplified(full: BufferGeometry): BufferGeometry {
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

/** 보이는 굿즈만, 멀면 간단한 모양으로 그리게 한다. 보이는 목록이 바뀔 때만 GPU로 다시 보낸다. */
export async function createCuller(goods: Object3D): Promise<(camera: Camera) => void> {
  await MeshoptSimplifier.ready;
  const items = goods.children
    .filter((c): c is InstancedMesh => c instanceof InstancedMesh && !!c.userData.ornamentId)
    .map((mesh) => {
      mesh.computeBoundingSphere(); // 줄이기 전에 전체 범위를 구해 둔다
      mesh.geometry.computeBoundingSphere();
      const { center, radius } = mesh.geometry.boundingSphere!;
      const spots = Array.from({ length: mesh.count }, (_, i) => {
        const matrix = new Matrix4();
        mesh.getMatrixAt(i, matrix);
        return { matrix, at: new Vector3().setFromMatrixPosition(matrix) };
      });
      return { mesh, near: mesh.geometry, far: simplified(mesh.geometry), spots, radius: center.length() + radius, shown: (1 << spots.length) - 1 };
    });
  // 꼭대기 응원봉처럼 하나뿐인 굿즈는 모양만 바꾼다
  const single: { mesh: Mesh; near: BufferGeometry; far: BufferGeometry }[] = [];
  goods.children.filter((c) => c.userData.ornamentId && !(c instanceof InstancedMesh)).forEach((c) => c.traverse((mesh) => {
    if (mesh instanceof Mesh) single.push({ mesh, near: mesh.geometry, far: simplified(mesh.geometry) });
  }));
  const at = new Vector3();
  return (camera) => {
    for (const { mesh, near, far } of single) {
      mesh.geometry = at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position) < NEAR ? near : far;
    }
    const frustum = frustumOf(camera);
    for (const item of items) {
      let shown = 0;
      let close = false;
      item.spots.forEach((s, i) => {
        if (!isSeen(s.at, item.radius, camera.position, frustum)) return;
        shown |= 1 << i;
        close ||= s.at.distanceTo(camera.position) < NEAR;
      });
      item.mesh.geometry = close ? item.near : item.far;
      if (shown === item.shown) continue;
      item.shown = shown;
      let n = 0;
      item.spots.forEach((s, i) => { if (shown & (1 << i)) item.mesh.setMatrixAt(n++, s.matrix); });
      item.mesh.count = n;
      item.mesh.visible = n > 0;
      item.mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
