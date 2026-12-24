import { position } from './layout.ts';
import type { Ornament, Placement } from './types.ts';

/** 색은 멤버와 짝인 remini 캐릭터에서 가져왔다 */
export const MEMBERS = [
  { id: 'woni', name: '원이', doll: 'JOTA', color: '#6fe05c' },
  { id: 'liv', name: '리브', doll: 'RIBBU', color: '#ffb8a8' },
  { id: 'minami', name: '미나미', doll: 'MING', color: '#8fcbff' },
  { id: 'may', name: '메이', doll: 'YAM', color: '#ff7a3c' },
  { id: 'zena', name: '제나', doll: 'ZZEROMING', color: '#ff86cf' },
] as const;

export type Member = (typeof MEMBERS)[number];
export type MemberId = Member['id'];

/** 최애 멤버의 굿즈를 크기가 같은 다른 멤버 굿즈와 맞바꿔 정면에 오게 한다. */
export function bringForward(list: Ornament[], placements: Placement[], member: MemberId): Placement[] {
  const byId = new Map(list.map((o) => [o.id, o]));
  const result = placements.map((p) => ({ ...p }));
  for (const size of new Set(list.filter((o) => o.member).map((o) => o.size))) {
    const group = result.filter((p) => byId.get(p.id)?.member && byId.get(p.id)!.size === size);
    const spots = group.map(({ y, angle }) => ({ y, angle })).sort((a, b) => position(b).z - position(a).z);
    const isMine = (p: Placement) => byId.get(p.id)!.member === member;
    const mine = group.filter(isMine);
    const front = spots.slice(0, mine.length);
    const same = (a: { y: number; angle: number }, b: { y: number; angle: number }) => a.y === b.y && a.angle === b.angle;
    // 이미 앞에 있는 것은 두고, 나머지만 자리를 바꾼다
    const free = front.filter((s) => !mine.some((p) => same(p, s)));
    for (const p of mine) {
      if (front.some((s) => same(s, p))) continue;
      const to = free.shift()!;
      const other = group.find((q) => same(q, to))!;
      const from = { y: p.y, angle: p.angle };
      Object.assign(p, to);
      Object.assign(other, from);
    }
  }
  return result;
}
