import { expect, test } from 'vitest';
import type { Ornament } from './types.ts';
import { validate } from './validate.ts';

const ok: Ornament = { id: 'badge', name: 'Badge', kind: 'photo', file: 'badge.webp', size: 0.7, count: 2 };
const files = new Set(['badge.webp', 'doll.glb']);
const check = (...list: Partial<Ornament>[]) => validate(list.map((o) => ({ ...ok, ...o })), files);

test('올바른 목록은 오류가 없다', () => {
  expect(check({}, { id: 'doll', kind: 'model', file: 'doll.glb' })).toEqual([]);
});

test.each<[string, Partial<Ornament>[]]>([
  ['중복 id', [{}, {}]],
  ['없는 파일', [{ file: 'typo.webp' }]],
  ['음수 count', [{ count: -1 }]],
  ['소수 count', [{ count: 1.5 }]],
  ['0 이하 size', [{ size: 0 }]],
  ['종류와 확장자 불일치', [{ kind: 'model' }]],
  ['count보다 많은 pin', [{ count: 0, pin: [{ y: 3, angle: 0 }] }]],
  ['숫자가 아닌 count', [{ count: '3' as unknown as number }]],
])('%s: 해당 id를 알려준다', (_, list) => {
  const errors = check(...list);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain('badge');
});

test('꼭대기 장식이 둘이면 둘 다 알려준다', () => {
  const [error] = check({ id: 'a', topper: true, count: 1 }, { id: 'b', topper: true, count: 1 });
  expect(error).toContain('a');
  expect(error).toContain('b');
});
