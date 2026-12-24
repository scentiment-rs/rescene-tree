import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, Texture } from 'three';
import { expect, test } from 'vitest';
import type { Ornament, Placement } from '../data/types.ts';
import { loadOrnaments, type Asset } from './ornaments.ts';

const photo = (id: string, count: number): Ornament =>
  ({ id, name: id, kind: 'photo', file: `${id}.webp`, size: 1, count });
const spots = (id: string, n: number): Placement[] =>
  Array.from({ length: n }, (_, index) => ({ id, index, y: 3 + index, angle: 40 * index }));

const texture = () => {
  const t = new Texture();
  t.image = { width: 200, height: 100 };
  return t;
};
const load = async (o: Ornament): Promise<Asset> => {
  if (o.id === 'broken') throw new Error('404');
  return texture();
};

test('하나를 못 불러와도 나머지는 달린다', async () => {
  const list = [photo('a', 2), photo('broken', 1), photo('b', 1)];
  const { group, failed } = await loadOrnaments(list, [...spots('a', 2), ...spots('broken', 1), ...spots('b', 1)], load);
  expect(failed).toEqual(['broken']);
  expect(group.children.map((c) => c.userData.ornamentId).filter(Boolean).sort()).toEqual(['a', 'b']);
});

test('같은 사진 굿즈는 하나의 InstancedMesh를 공유한다', async () => {
  const { group } = await loadOrnaments([photo('a', 3)], spots('a', 3), load);
  const mesh = group.children.find((c) => c.userData.ornamentId === 'a') as InstancedMesh;
  expect(mesh).toBeInstanceOf(InstancedMesh);
  expect(mesh.count).toBe(3);
});

test('같은 3D 굿즈는 하나의 InstancedMesh를 공유하고, 가운데가 원점이며, 긴 쪽이 size에 맞는다', async () => {
  const part = new Mesh(new BoxGeometry(4, 8, 2), new MeshBasicMaterial());
  part.position.set(0, 5, 0);
  const list: Ornament[] = [{ ...photo('m', 2), kind: 'model', file: 'm.glb', size: 1.5 }];
  const { group } = await loadOrnaments(list, spots('m', 2), async () => new Group().add(part));
  const meshes = group.children.filter((c) => c.userData.ornamentId === 'm') as InstancedMesh[];
  expect(meshes).toHaveLength(1);
  expect(meshes[0]).toBeInstanceOf(InstancedMesh);
  expect(meshes[0].count).toBe(2);
  meshes[0].geometry.computeBoundingBox();
  const { min, max } = meshes[0].geometry.boundingBox!;
  expect(max.y - min.y).toBeCloseTo(1.5);
  expect(max.y + min.y).toBeCloseTo(0);
});
