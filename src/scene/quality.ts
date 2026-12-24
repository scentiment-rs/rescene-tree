const SLOW = 21; // ms. 60fps를 꾸준히 못 지키는 수준
const WINDOW = 45;

/** 버벅이는 기기에서만 해상도를 낮춘다. 낮춰도 빨라지지 않으면 되돌리고 더는 건드리지 않는다. */
export class Quality {
  ratio: number;
  private steps: number[];
  private times: number[] = [];
  private before?: { ratio: number; ms: number };
  private settled = false;

  constructor(full: number) {
    this.ratio = full;
    this.steps = [1.6, 1.3].filter((s) => s < full);
  }

  /** 한 프레임에 걸린 시간을 넣는다. 해상도가 바뀌면 true. */
  sample(ms: number): boolean {
    if (this.settled || ms > 250) return false;
    this.times.push(ms);
    if (this.times.length < WINDOW) return false;
    const typical = this.times.sort((a, b) => a - b)[Math.floor(WINDOW * 0.6)];
    this.times = [];
    if (this.before && typical > this.before.ms * 0.9) {
      this.ratio = this.before.ratio;
      this.settled = true;
      return true;
    }
    this.before = undefined;
    if (typical <= SLOW) return false;
    const next = this.steps.shift();
    if (!next) { this.settled = true; return false; }
    this.before = { ratio: this.ratio, ms: typical };
    this.ratio = next;
    return true;
  }
}
