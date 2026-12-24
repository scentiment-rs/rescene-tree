import { expect, test } from 'vitest';
import { aim, freeSpot, hasRoom, settle } from './hang.ts';
import { TREE, position, treeRadius } from './layout.ts';
import { MEMBERS, bringForward } from './members.ts';
import ornaments from './ornaments.json';
import arranged from './placements.json';
import { MAX_GOODS, cleanName, decodeTree, encodeTree, shortId } from './treecode.ts';
import type { Ornament } from './types.ts';

const list = ornaments as Ornament[];
const { placements } = arranged;

test('트리를 링크에 담았다 꺼내면 같은 자리에 달려 있다', () => {
  const back = decodeTree(encodeTree({ name: '리마인 🎄.1', placements }), list)!;
  expect(back.name).toBe('리마인 🎄.1');
  expect(back.placements.map((p) => [p.id, p.index])).toEqual(placements.map((p) => [p.id, p.index]));
  back.placements.forEach((p, i) => {
    const [a, b] = [position(p), position(placements[i])];
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.01);
  });
});

test('굿즈마다 줄인 이름이 서로 다르다', () => {
  expect(new Set(list.map((o) => shortId(o.id))).size).toBe(list.length);
});

test('망가진 링크, 없어진 굿즈, 너무 많은 굿즈를 견딘다', () => {
  expect(decodeTree('%%%', list)).toBeUndefined();
  expect(decodeTree('.%E0%A4%A', list)).toEqual({ name: '', placements: [] });
  const code = encodeTree({ name: '', placements: [placements[0], { id: 'gone', index: 0, y: 3, angle: 0 }] });
  expect(decodeTree(code, list)!.placements).toHaveLength(1);
  const many = Array.from({ length: 90 }, (_, index) => ({ ...placements[0], index }));
  expect(decodeTree(encodeTree({ name: '', placements: many }), list)!.placements).toHaveLength(MAX_GOODS);
});

test('이름은 12글자까지, 줄바꿈 같은 글자는 뺀다', () => {
  expect(cleanName('  가나\n다라마바사아자차카타파하 ')).toBe('가나다라마바사아자차카타');
});

test.each(MEMBERS.map((m) => m.id))('%s를 고르면 인형이 맨 앞에 오고 전체 자리는 그대로다', (member) => {
  const next = bringForward(list, placements, member);
  const dolls = next.filter((p) => p.id.startsWith('doll-'));
  const front = dolls.sort((a, b) => position(b).z - position(a).z)[0];
  expect(list.find((o) => o.id === front.id)!.member).toBe(member);
  const spots = (ps: typeof placements) => ps.map((p) => `${p.y}/${p.angle}`).sort();
  expect(spots(next)).toEqual(spots(placements));
  expect(next.map((p) => p.id)).toEqual(placements.map((p) => p.id));
});

test('정면에서 본 가운데는 0도, 트리를 벗어난 곳은 달 수 없다', () => {
  const hit = aim({ x: 0, y: 5, z: 30 }, { x: 0, y: 0, z: -1 })!;
  expect(hit.y).toBeCloseTo(5);
  expect(hit.angle).toBeCloseTo(0);
  const side = aim({ x: 30, y: 3, z: 0 }, { x: -1, y: 0, z: 0 })!;
  expect(side.angle).toBeCloseTo(90);
  expect(aim({ x: treeRadius(5) + 1, y: 5, z: 30 }, { x: 0, y: 0, z: -1 })).toBeUndefined();
  expect(aim({ x: 0, y: TREE.top + 2, z: 30 }, { x: 0, y: 0, z: -1 })).toBeUndefined();
});

test('겹치는 자리는 막고, 빈자리는 보는 쪽에서 찾아준다', () => {
  const doll = list.find((o) => o.id === 'doll-jota')!;
  const one = [{ id: 'doll-ming', index: 0, y: 4, angle: 90 }];
  expect(hasRoom(list, one, doll, { y: 4, angle: 90 })).toBe(false);
  expect(hasRoom(list, one, doll, { y: 4, angle: 270 })).toBe(true);
  const spot = freeSpot(list, one, doll, 90)!;
  expect(Math.abs(spot.angle - 90)).toBeLessThanOrEqual(61);
  expect(hasRoom(list, one, doll, spot)).toBe(true);
  expect(settle(doll, { y: 0, angle: 0 }).y).toBeGreaterThan(TREE.bottom);
});
