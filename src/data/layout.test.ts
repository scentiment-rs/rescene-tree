import { expect, test } from 'vitest';
import type { Ornament, Placement } from './types.ts';
import { fillers, layout, position } from './layout.ts';

const make = (id: string, count: number, size = 0.8, extra: Partial<Ornament> = {}): Ornament =>
  ({ id, name: id, kind: 'photo', file: `${id}.webp`, size, count, ...extra });

const base = [make('doll', 5, 1.2), make('ring', 6, 1.1), make('tag', 15, 0.8), make('badge', 25, 0.7)];
const full = [make('doll', 5, 1.2), make('ring', 15, 1.1), make('tag', 40, 0.8), make('badge', 60, 0.7)];

function expectNoOverlap(list: Ornament[], placements: Placement[], scale = 1) {
  const size = new Map(list.map((o) => [o.id, o.size * scale]));
  for (let i = 0; i < placements.length; i++)
    for (let j = 0; j < i; j++) {
      const [a, b] = [placements[i], placements[j]];
      const [p, q] = [position(a), position(b)];
      const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      expect(d).toBeGreaterThanOrEqual((size.get(a.id)! + size.get(b.id)!) / 2 - 1e-3);
    }
}

test('같은 입력이면 같은 결과가 나온다', () => {
  expect(layout(base, [])).toEqual(layout(base, []));
});

test('120개를 겹치지 않게 모두 단다', () => {
  const { placements, unplaced } = layout(full, []);
  expect(unplaced).toEqual([]);
  expect(placements).toHaveLength(120);
  expectNoOverlap(full, placements);
});

test('개수를 늘리거나 새 굿즈를 넣어도 이미 달린 것은 그대로다', () => {
  const before = layout(base, []).placements;
  const next = [make('new', 3, 1), ...base.map((o) => (o.id === 'badge' ? { ...o, count: 30 } : o))];
  const { placements, unplaced } = layout(next, before);
  expect(unplaced).toEqual([]);
  expect(placements).toHaveLength(before.length + 8);
  for (const p of before) expect(placements).toContainEqual(p);
  expectNoOverlap(next, placements);
});

test('51개에서 한 번에 하나씩 늘려도 120개까지 단다', () => {
  let list = base;
  let placements = layout(list, []).placements;
  while (placements.length < 120) {
    const id = placements.length % 3 ? 'badge' : 'tag';
    list = list.map((o) => (o.id === id ? { ...o, count: o.count + 1 } : o));
    const result = layout(list, placements);
    expect(result.unplaced).toEqual([]);
    placements = result.placements;
  }
  expectNoOverlap(list, placements);
});

test('개수를 줄이면 뒤 번호만 사라진다', () => {
  const before = layout([make('tag', 5)], []).placements;
  const after = layout([make('tag', 3)], before).placements;
  expect(after).toEqual(before.filter((p) => p.index < 3));
});

test('자리가 모자라면 못 단 개수를 정확히 알려준다', () => {
  const { placements, unplaced } = layout([make('tag', 1000)], []);
  expect(unplaced).toHaveLength(1);
  expect(unplaced[0].id).toBe('tag');
  expect(unplaced[0].missing).toBeGreaterThan(0);
  expect(placements.length + unplaced[0].missing).toBe(1000);
});

test('지정한 자리는 그대로 쓰고, 그 자리에 있던 굿즈가 비켜난다', () => {
  const before = layout([make('tag', 1)], []).placements;
  const pin = { y: before[0].y, angle: before[0].angle };
  const list = [make('tag', 1), make('doll', 1, 1.2, { pin: [pin] })];
  const { placements } = layout(list, before);
  expect(placements).toContainEqual({ id: 'doll', index: 0, ...pin });
  expectNoOverlap(list, placements);
});

test('꼭대기 장식은 자리 계산에서 빠진다', () => {
  expect(layout([make('stick', 1, 2, { topper: true })], []).placements).toEqual([]);
});

test('볼과 전구는 굿즈와 겹치지 않는 자리에 놓인다', () => {
  const { placements } = layout(base, []);
  const balls = fillers(base, placements, 40, 0.18);
  expect(balls).toHaveLength(40);
  for (const b of balls)
    for (const p of placements) {
      const q = position(p);
      const size = base.find((o) => o.id === p.id)!.size;
      expect(Math.hypot(b.x - q.x, b.y - q.y, b.z - q.z)).toBeGreaterThanOrEqual(size / 2);
    }
});

test('실제 목록처럼 큰 굿즈도 120개까지 자리를 지키며 조금씩 작아진다', () => {
  let list = [make('doll', 5, 1.75), make('ring', 9, 1.4), make('tag', 25, 1.1), make('badge', 20, 0.9)];
  let result = layout(list, []);
  expect(result.scale).toBe(1);
  const first = result.placements;
  while (result.placements.length < 120) {
    list = list.map((o) => (o.id === 'doll' ? o : { ...o, count: o.count + 3 }));
    result = layout(list, result.placements);
    expect(result.unplaced).toEqual([]);
  }
  expect(result.scale).toBeLessThan(1);
  expect(result.scale).toBeGreaterThanOrEqual(0.6);
  for (const p of first) expect(result.placements).toContainEqual(p);
  expectNoOverlap(list, result.placements, result.scale);
});
