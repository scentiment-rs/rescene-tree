import { expect, test } from 'vitest';
import { Quality } from './quality.ts';

function feed(q: Quality, ms: number, frames: number) {
  for (let i = 0; i < frames; i++) q.sample(ms);
  return q.ratio;
}

test('빠른 기기에서는 해상도를 그대로 둔다', () => {
  expect(feed(new Quality(2), 16.7, 600)).toBe(2);
});

test('느리면 한 단계씩 낮추고, 빨라지면 거기서 멈춘다', () => {
  const q = new Quality(2);
  expect(feed(q, 30, 60)).toBe(1.6);
  expect(feed(q, 17, 600)).toBe(1.6);
});

test('낮춰도 빨라지지 않으면(저전력 모드의 30fps 제한 등) 원래 해상도로 돌아온다', () => {
  expect(feed(new Quality(2), 33.3, 600)).toBe(2);
});

test('탭을 벗어났다 돌아온 긴 공백은 세지 않는다', () => {
  const q = new Quality(2);
  for (let i = 0; i < 300; i++) q.sample(i % 10 ? 16.7 : 900);
  expect(q.ratio).toBe(2);
});
