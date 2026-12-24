import { expect, test } from 'vitest';
import { isTap } from './picking.ts';

const at = (x: number, y: number, t: number) => ({ x, y, t });

test('짧게 누르면 선택이다', () => expect(isTap(at(10, 10, 0), at(14, 13, 200))).toBe(true));
test('끌면 선택이 아니다', () => expect(isTap(at(10, 10, 0), at(30, 10, 200))).toBe(false));
test('길게 누르면 선택이 아니다', () => expect(isTap(at(10, 10, 0), at(10, 10, 900))).toBe(false));
