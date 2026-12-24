import type { Ornament, Placement } from './types.ts';

export const TREE = { bottom: 1.2, top: 9.6, bottomRadius: 4, topRadius: 0.3 };

const CANDIDATES = 6000;
const GOLDEN_ANGLE = 180 * (3 - Math.sqrt(5));
/** 같은 굿즈끼리 이만큼 떨어지면 충분하다 */
const FAR_ENOUGH = 3.5;

type Point = { x: number; y: number; z: number };
type Spot = { point: Point; radius: number; id: string };

/** 트리 표면의 반지름 */
export function treeRadius(y: number): number {
  const t = (y - TREE.bottom) / (TREE.top - TREE.bottom);
  return TREE.bottomRadius + (TREE.topRadius - TREE.bottomRadius) * t;
}

export function position({ y, angle }: { y: number; angle: number }): Point {
  const r = treeRadius(y);
  const a = (angle * Math.PI) / 180;
  return { x: Math.sin(a) * r, y, z: Math.cos(a) * r };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const round = (n: number) => Math.round(n * 1000) / 1000;

/** 트리 겉면에 고르게 퍼진 후보 자리. 아래쪽이 넓으므로 면적에 맞춰 더 많이 둔다. */
const candidates = Array.from({ length: CANDIDATES }, (_, i) => {
  const { bottom, top, bottomRadius: R, topRadius: r } = TREE;
  const u = (i + 0.5) / CANDIDATES;
  const radius = Math.sqrt(R * R - u * (R * R - r * r));
  const y = round(bottom + ((R - radius) / (R - r)) * (top - bottom));
  const angle = round((i * GOLDEN_ANGLE) % 360);
  return { y, angle, point: position({ y, angle }) };
});

export type Layout = {
  /** 모든 굿즈에 곱할 크기 */
  scale: number;
  placements: Placement[];
  unplaced: { id: string; missing: number }[];
};

const SCALES = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6];

/**
 * 굿즈마다 자리를 정한다. 지정한 자리(pin), 이미 정해진 자리, 새 굿즈 순서로 채우므로
 * 목록에 굿즈를 더해도 기존 굿즈는 움직이지 않는다. 자리가 모자라면 전체를 조금씩 줄인다.
 */
export function layout(list: Ornament[], previous: Placement[]): Layout {
  const smallest = SCALES[SCALES.length - 1];
  for (const scale of SCALES) {
    const result = arrange(list, previous, scale, scale !== smallest);
    if (result) return result;
  }
  throw new Error('가장 작은 크기에서는 항상 결과가 나온다');
}

/** strict이면 기존 굿즈를 옮겨야 하거나 못 다는 굿즈가 생길 때 포기한다. */
function arrange(list: Ornament[], previous: Placement[], scale: number, strict: boolean): Layout | undefined {
  const hanging = list.filter((o) => !o.topper);
  const placed = new Map<string, Placement>();
  const spots: Spot[] = [];
  // 후보 자리마다 가장 가까운 굿즈의 가장자리까지 거리. 굿즈를 달 때마다 갱신한다
  const room = new Float64Array(CANDIDATES).fill(Infinity);
  const key = (id: string, index: number) => `${id}#${index}`;
  const put = (o: Ornament, p: Placement, point = position(p)) => {
    placed.set(key(o.id, p.index), p);
    const radius = (o.size * scale) / 2;
    spots.push({ point, radius, id: o.id });
    candidates.forEach((c, i) => { room[i] = Math.min(room[i], distance(c.point, point) - radius); });
  };
  const fits = (point: Point, radius: number) =>
    spots.every((s) => distance(s.point, point) >= s.radius + radius);

  for (const o of hanging)
    o.pin?.slice(0, o.count).forEach(({ y, angle }, index) => put(o, { id: o.id, index, y, angle }));

  // 사람이 지정한 자리와 겹치는 굿즈는 줄이지 않고 비켜나게 한다
  const pinned = [...spots];
  const blockedByPin = (p: Placement, o: Ornament) =>
    pinned.some((s) => distance(s.point, position(p)) < s.radius + (o.size * scale) / 2);

  const byId = new Map(hanging.map((o) => [o.id, o]));
  for (const p of previous) {
    const o = byId.get(p.id);
    if (!o || p.index >= o.count || placed.has(key(p.id, p.index))) continue;
    if (fits(position(p), (o.size * scale) / 2)) put(o, p);
    else if (strict && !blockedByPin(p, o)) return undefined;
  }

  const unplaced: { id: string; missing: number }[] = [];
  for (const o of [...hanging].sort((a, b) => b.size - a.size)) {
    const radius = (o.size * scale) / 2;
    let missing = 0;
    const same = new Float64Array(CANDIDATES).fill(FAR_ENOUGH);
    const keepAway = (point: Point) =>
      candidates.forEach((c, i) => { same[i] = Math.min(same[i], distance(c.point, point)); });
    for (const s of spots) if (s.id === o.id) keepAway(s.point);
    for (let index = 0; index < o.count; index++) {
      if (placed.has(key(o.id, index))) continue;
      if (missing) {
        missing++;
        continue;
      }
      let best: (typeof candidates)[number] | undefined;
      let bestScore = -Infinity;
      for (let i = 0; i < CANDIDATES; i++) {
        const gap = room[i] - radius;
        if (gap < 0) continue;
        const c = candidates[i];
        if (c.y - radius < TREE.bottom || c.y + radius > TREE.top - 0.5) continue;
        // 같은 굿즈와는 멀리, 다른 굿즈와는 바짝 붙여 자투리 공간을 아낀다
        const score = same[i] - Math.min(gap, 2) * 0.4;
        if (score > bestScore) {
          best = c;
          bestScore = score;
        }
      }
      if (best) {
        put(o, { id: o.id, index, y: best.y, angle: best.angle }, best.point);
        keepAway(best.point);
      } else if (strict) return undefined;
      else missing++;
    }
    if (missing) unplaced.push({ id: o.id, missing });
  }

  const placements = hanging.flatMap((o) =>
    Array.from({ length: o.count }, (_, i) => placed.get(key(o.id, i))).filter((p) => p !== undefined),
  );
  return { scale, placements, unplaced };
}

/** 굿즈 사이 빈 곳에 놓을 작은 장식의 자리 */
export function fillers(list: Ornament[], placements: Placement[], count: number, radius: number): Point[] {
  const size = new Map(list.map((o) => [o.id, o.size]));
  const taken = placements.map((p) => ({ point: position(p), radius: size.get(p.id)! / 2 }));
  const chosen: Point[] = [];
  // 후보는 아래에서 위로 정렬되어 있으므로 큰 보폭으로 건너뛰며 고르게 고른다
  for (let i = 0; i < CANDIDATES && chosen.length < count; i++) {
    const { point, y } = candidates[(i * 2477) % CANDIDATES];
    if (y < TREE.bottom + 0.2 || y > TREE.top - 0.6) continue;
    if (!taken.every((t) => distance(t.point, point) >= t.radius + radius)) continue;
    if (!chosen.every((c) => distance(c, point) >= radius * 4)) continue;
    chosen.push(point);
  }
  return chosen;
}
