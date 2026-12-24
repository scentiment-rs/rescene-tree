import { TREE } from './layout.ts';
import type { Ornament, Placement } from './types.ts';

export const MAX_GOODS = 60;
export const MAX_NAME = 12;
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const pack = (n: number) => DIGITS[n >> 6] + DIGITS[n & 63];
const unpack = (s: string) => DIGITS.indexOf(s[0]) * 64 + DIGITS.indexOf(s[1]);

/** 굿즈 id를 두 글자로 줄인다. 목록의 순서가 바뀌어도 예전 링크가 그대로 열린다. */
export function shortId(id: string): string {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return pack((h ^ (h >>> 12) ^ (h >>> 24)) & 4095);
}

export type CustomTree = { name: string; placements: Placement[] };

export function encodeTree({ name, placements }: CustomTree): string {
  const data = placements.map((p) => {
    const y = Math.round(((p.y - TREE.bottom) / (TREE.top - TREE.bottom)) * 4095);
    const angle = Math.round(((((p.angle % 360) + 360) % 360) / 360) * 4096) % 4096;
    return shortId(p.id) + pack(Math.min(4095, Math.max(0, y))) + pack(angle);
  });
  return `${data.join('')}.${encodeURIComponent(name)}`;
}

/** 링크에서 트리를 되살린다. 지금은 없는 굿즈는 건너뛰고, 읽을 수 없으면 undefined. */
export function decodeTree(code: string, list: Ornament[]): CustomTree | undefined {
  const match = /^((?:[\w-]{6})*)\.(.*)$/s.exec(code);
  if (!match) return undefined;
  let name = '';
  try { name = decodeURIComponent(match[2]); } catch { /* 이름만 비운다 */ }
  const byShort = new Map(list.filter((o) => !o.topper).map((o) => [shortId(o.id), o.id]));
  const counts = new Map<string, number>();
  const placements: Placement[] = [];
  for (const piece of match[1].match(/.{6}/g) ?? []) {
    const id = byShort.get(piece.slice(0, 2));
    if (!id || placements.length >= MAX_GOODS) continue;
    const index = counts.get(id) ?? 0;
    counts.set(id, index + 1);
    placements.push({
      id, index,
      y: TREE.bottom + (unpack(piece.slice(2, 4)) / 4095) * (TREE.top - TREE.bottom),
      angle: (unpack(piece.slice(4)) / 4096) * 360,
    });
  }
  return { name: cleanName(name), placements };
}

export const cleanName = (name: string) => [...name.replace(/[\p{C}]/gu, '').trim()].slice(0, MAX_NAME).join('');
