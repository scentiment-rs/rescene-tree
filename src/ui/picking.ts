export type Press = { x: number; y: number; t: number };

/** 누른 것인지, 트리를 돌리려고 끈 것인지 구분한다. */
export function isTap(down: Press, up: Press): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= 6 && up.t - down.t <= 400;
}
