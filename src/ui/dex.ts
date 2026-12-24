import type { Ornament } from '../data/types.ts';
import { $, button, pictureButton, sheet, store } from './dom.ts';

export const label = (o: Ornament) => (o.version ? `${o.name} ${o.version}` : o.name);

/** 눌러본 굿즈가 채워지는 도감 */
export function createDex(all: Ornament[], onFind: (o: Ornament) => void, onComplete: () => void) {
  const list = all.filter((o) => o.count > 0);
  const found = new Set((store.get('dex') ?? '').split(',').filter((id) => list.some((o) => o.id === id)));
  const dialog = sheet('dex-sheet');
  const count = () => { $('dex-count').textContent = `${found.size}/${list.length}`; };
  function paint() {
    const left = list.length - found.size;
    $('dex-progress').textContent = left ? `${list.length}개 중 ${found.size}개를 찾았어요. 트리에서 굿즈를 누르면 채워져요.` : '모든 굿즈를 찾았어요!';
    button('dex-party').hidden = left > 0;
    $('dex-list').replaceChildren(...list.map((o) => {
      const known = found.has(o.id);
      const b = pictureButton(o.id, label(o), known ? label(o) : '아직 못 찾음');
      b.classList.toggle('unknown', !known);
      b.disabled = !known;
      b.addEventListener('click', () => { dialog.close(); onFind(o); });
      const item = document.createElement('li');
      item.append(b);
      return item;
    }));
  }
  count();
  button('dex').addEventListener('click', () => { paint(); dialog.showModal(); });
  button('dex-party').addEventListener('click', () => { dialog.close(); onComplete(); });
  return {
    /** 처음 찾은 굿즈면 true */
    add(o: Ornament): boolean {
      if (found.has(o.id) || !list.includes(o)) return false;
      found.add(o.id);
      store.set('dex', [...found].join(','));
      count();
      if (found.size === list.length) onComplete();
      return true;
    },
  };
}
