import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { motion } from './react.ts';

test('움직임은 제자리에서 시작해 제자리로 돌아온다', () => {
  for (const soft of [true, false]) for (const t of [0, 1.5]) {
    const p = new Vector3(0.3, 0.4, 0.1).applyMatrix4(motion(t, 1.75, soft));
    expect(p.distanceTo(new Vector3(0.3, 0.4, 0.1))).toBeLessThan(0.001);
  }
});
test('흔들리는 굿즈는 줄에 매달린 꼭대기가 움직이지 않는다', () => {
  expect(new Vector3(0, 0.5, 0).applyMatrix4(motion(0.1, 1, false)).distanceTo(new Vector3(0, 0.5, 0))).toBeLessThan(1e-6);
});
