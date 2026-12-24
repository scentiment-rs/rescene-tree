/** 굿즈 목록을 검사하고 자리를 정해 placements.json에 저장한다. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Ornament } from '../src/data/types.ts';
import { layout, type Layout } from '../src/data/layout.ts';
import { validate } from '../src/data/validate.ts';

const url = (path: string) => new URL(`../${path}`, import.meta.url);
const read = <T>(path: string): T => JSON.parse(readFileSync(url(path), 'utf8'));
const TARGET = 'src/data/placements.json';

const list = read<Ornament[]>('src/data/ornaments.json');
const errors = validate(list, new Set(readdirSync(url('public/ornaments'))));
if (errors.length) {
  console.error(`굿즈 목록에 고칠 곳이 있습니다.\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  process.exit(1);
}

const previous = existsSync(url(TARGET)) ? read<Layout>(TARGET).placements : [];
const { scale, placements, unplaced } = layout(list, previous);
writeFileSync(url(TARGET), `{ "scale": ${scale}, "placements": [\n${placements.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}\n] }\n`);

console.log(`굿즈 ${list.length}종, 트리에 ${placements.length}개를 달았습니다.`);
for (const o of list) if (!existsSync(url(`public/thumbs/${o.id}.webp`))) console.warn(`도감에 쓸 그림이 없습니다: python tools/export_thumbs.py ${o.id}`);
if (scale < 1) console.log(`자리를 만들려고 굿즈 크기를 ${Math.round(scale * 100)}%로 줄였습니다.`);
for (const u of unplaced) console.warn(`자리가 모자라 ${u.id} ${u.missing}개를 달지 못했습니다.`);
