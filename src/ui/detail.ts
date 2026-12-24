import type { Ornament } from '../data/types.ts';
import { $ } from './dom.ts';



/** 굿즈 이름표. 닫기 버튼과 Esc는 onClose로 알린다. */
export function createDetail(onClose: () => void) {
  const panel = $('detail');
  $('detail-close').addEventListener('click', onClose);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') onClose(); });
  return {
    show(o: Ornament) {
      $('detail-name').textContent = o.name;
      $('detail-version').textContent = o.version ?? '';
      panel.hidden = false;
      document.body.classList.add('viewing');
    },
    hide() {
      panel.hidden = true;
      document.body.classList.remove('viewing');
    },
  };
}
