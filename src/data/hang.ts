import { TREE, position, treeRadius } from './layout.ts';
import type { Ornament, Pin, Placement } from './types.ts';

type Vec = { x: number; y: number; z: number };

/** 시선이 트리 겉면(원뿔)에 처음 닿는 자리 */
export function aim(from: Vec, dir: Vec): Pin | undefined {
  const k = (TREE.topRadius - TREE.bottomRadius) / (TREE.top - TREE.bottom);
  const r0 = treeRadius(from.y);
  const a = dir.x ** 2 + dir.z ** 2 - (k * dir.y) ** 2;
  const b = from.x * dir.x + from.z * dir.z - r0 * k * dir.y;
  const c = from.x ** 2 + from.z ** 2 - r0 ** 2;
  const d = b * b - a * c;
  if (d < 0 || Math.abs(a) < 1e-9) return undefined;
  const hits = [(-b - Math.sqrt(d)) / a, (-b + Math.sqrt(d)) / a].sort((p, q) => p - q);
  for (const t of hits) {
    const y = from.y + t * dir.y;
    if (t <= 0 || y < TREE.bottom - 0.3 || y > TREE.top) continue;
    const angle = (Math.atan2(from.x + t * dir.x, from.z + t * dir.z) * 180) / Math.PI;
    return { y, angle: (angle + 360) % 360 };
  }
  return undefined;
}

/** 굿즈가 트리 밖으로 나가지 않게 높이를 맞춘다 */
export function settle(o: Ornament, { y, angle }: Pin): Pin {
  const half = o.size / 2;
  return { y: Math.min(TREE.top - 0.4 - half, Math.max(TREE.bottom + half * 0.6, y)), angle };
}

const gapTo = (list: Ornament[], placements: Placement[], o: Ornament, pin: Pin) => {
  const at = position(pin);
  return Math.min(Infinity, ...placements.map((p) => {
    const q = position(p);
    const other = list.find((x) => x.id === p.id)?.size ?? 1;
    return Math.hypot(at.x - q.x, at.y - q.y, at.z - q.z) / ((o.size + other) / 2);
  }));
};

/** 조금 겹치는 것은 괜찮지만 다른 굿즈를 거의 덮으면 달지 못한다 */
export const hasRoom = (list: Ornament[], placements: Placement[], o: Ornament, pin: Pin) =>
  gapTo(list, placements, o, pin) >= 0.55;

/** 지금 보고 있는 쪽에서 가장 넓은 빈자리 */
export function freeSpot(list: Ornament[], placements: Placement[], o: Ornament, facing: number): Pin | undefined {
  let best: Pin | undefined;
  let most = 0.55;
  for (let i = 0; i < 240; i++) {
    const t = (i + 0.5) / 240;
    const pin = settle(o, {
      y: TREE.bottom + (1 - Math.sqrt(1 - t * 0.95)) * (TREE.top - TREE.bottom),
      angle: (facing + ((i * 137.508) % 360) / 3 - 60 + 720) % 360,
    });
    const gap = Math.min(1.6, gapTo(list, placements, o, pin)) - Math.abs(pin.y - 4) * 0.02;
    if (gap > most) { most = gap; best = pin; }
  }
  return best;
}
