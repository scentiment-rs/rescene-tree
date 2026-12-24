import type { Ornament } from './types.ts';

const EXTENSIONS = { photo: /\.(png|webp)$/, model: /\.glb$/ };

/** 굿즈 목록의 오류를 사람이 읽을 문장으로 돌려준다. 정상이면 빈 배열. */
export function validate(list: Ornament[], files: Set<string>): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const o of list) {
    const fail = (message: string) => errors.push(`${o.id}: ${message}`);
    if (!/^[a-z0-9-]+$/.test(o.id)) fail('id는 영문 소문자, 숫자, 하이픈만 쓸 수 있습니다');
    if (seen.has(o.id)) fail('같은 id가 두 번 나옵니다');
    seen.add(o.id);
    if (!o.name) fail('name이 비어 있습니다');
    if (!EXTENSIONS[o.kind]) fail('kind는 photo 또는 model이어야 합니다');
    else if (!EXTENSIONS[o.kind].test(o.file)) fail(`${o.kind}에 쓸 수 없는 파일입니다 (${o.file})`);
    else if (!files.has(o.file)) fail(`public/ornaments/${o.file} 파일이 없습니다`);
    if (!Number.isFinite(o.size) || o.size <= 0) fail('size는 0보다 커야 합니다');
    if (!Number.isInteger(o.count) || o.count < 0) fail('count는 0 이상의 정수여야 합니다');
    else if ((o.pin?.length ?? 0) > o.count) fail('pin이 count보다 많습니다');
  }
  const toppers = list.filter((o) => o.topper);
  if (toppers.length > 1) errors.push(`topper는 하나만 둘 수 있습니다: ${toppers.map((o) => o.id).join(', ')}`);
  return errors;
}
