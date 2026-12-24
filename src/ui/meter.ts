/** 화면 왼쪽 위에 초당 프레임 수와 가장 오래 걸린 프레임을 보여준다. */
export function createMeter(): (ms: number, ratio: number) => void {
  const box = document.createElement('output');
  box.style.cssText = 'position:fixed;left:12px;top:calc(12px + env(safe-area-inset-top));padding:4px 8px;border-radius:6px;background:#060b20;color:#fff;font:600 12px/1.5 ui-monospace,monospace;pointer-events:none;z-index:9';
  document.body.append(box);
  let times: number[] = [];
  let total = 0;
  return (ms, ratio) => {
    times.push(ms);
    total += ms;
    if (total < 1000) return;
    box.textContent = `${Math.round((times.length * 1000) / total)}fps 최대 ${Math.round(Math.max(...times))}ms x${ratio}`;
    times = [];
    total = 0;
  };
}
