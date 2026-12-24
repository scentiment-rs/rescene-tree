import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Culler } from './visible.ts';

const LASTS = 1.5;
const Z = new Vector3(0, 0, 1);

/** 누른 굿즈의 움직임. 인형은 말랑하게 눌렸다 폴짝 뛰고, 나머지는 줄에 매달려 흔들린다. */
export function motion(t: number, height: number, soft: boolean): Matrix4 {
  const fade = Math.exp(-3 * t) * Math.max(0, 1 - t / LASTS);
  if (!soft) {
    const turn = new Matrix4().makeRotationAxis(Z, Math.sin(t * 13) * 0.3 * fade);
    return new Matrix4().makeTranslation(0, height / 2, 0).multiply(turn).multiply(new Matrix4().makeTranslation(0, -height / 2, 0));
  }
  const squash = 1 - Math.sin(t * 15) * 0.3 * fade;
  const wide = 1 / Math.sqrt(squash);
  const hop = Math.max(0, Math.sin((t - 0.16) * 7)) * height * 0.16 * fade * 1.6;
  return new Matrix4().compose(new Vector3(0, hop - (height / 2) * (1 - squash), 0), new Quaternion(), new Vector3(wide, squash, wide));
}

export function createReactions(heightOf: (id: string) => number) {
  let running: { id: string; index: number; soft: boolean; t: number }[] = [];
  return {
    play(id: string, index: number, soft: boolean) {
      running = running.filter((r) => r.id !== id || r.index !== index);
      running.push({ id, index, soft, t: 0 });
    },
    clear() { running = []; },
    update(dt: number, culler: Culler) {
      for (const r of running) {
        r.t += dt;
        culler.move(r.id, r.index, r.t < LASTS ? motion(r.t, heightOf(r.id), r.soft) : undefined);
      }
      running = running.filter((r) => r.t < LASTS);
    },
  };
}
