import { MeshoptSimplifier } from 'meshoptimizer';
import { PerspectiveCamera, SphereGeometry, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { treeRadius } from '../data/layout.ts';
import { frustumOf, isSeen, simplified } from './visible.ts';

function camera(position: [number, number, number], target: [number, number, number]) {
  const c = new PerspectiveCamera(32, 0.46, 0.3, 400);
  c.position.set(...position);
  c.lookAt(...target);
  c.updateMatrixWorld(true);
  return c;
}
const front = camera([0, 6, 40], [0, 5.7, 0]);
const seen = (at: Vector3, c = front) => isSeen(at, 0.5, c.position, frustumOf(c));
const y = 4;
const r = treeRadius(y) + 0.3;

test('앞쪽과 옆 윤곽에 걸린 굿즈는 그린다', () => {
  expect(seen(new Vector3(0, y, r))).toBe(true);
  expect(seen(new Vector3(r, y, 0))).toBe(true);
  expect(seen(new Vector3(r * 0.9, y, -r * 0.43))).toBe(true);
});

test('트리 바로 뒤에 가려진 굿즈는 그리지 않는다', () => {
  expect(seen(new Vector3(0, y, -r))).toBe(false);
});

test('다가갔을 때 화면 밖에 있는 굿즈는 그리지 않는다', () => {
  const close = camera([0, y, r + 4], [0, y, r]);
  expect(seen(new Vector3(0, y, r), close)).toBe(true);
  expect(seen(new Vector3(0, y + 5, treeRadius(y + 5)), close)).toBe(false);
});

test('멀리서 쓰는 모양은 삼각형이 훨씬 적고 정점은 원본과 함께 쓴다', async () => {
  await MeshoptSimplifier.ready;
  const full = new SphereGeometry(1, 48, 32);
  const far = simplified(full);
  expect(far.index!.count).toBeLessThan(full.index!.count * 0.35);
  expect(far.attributes.position).toBe(full.attributes.position);
});
