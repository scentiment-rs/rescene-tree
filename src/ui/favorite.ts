import { MEMBERS, type Member } from '../data/members.ts';
import type { Ornament } from '../data/types.ts';
import { $, button, pictureButton, sheet, store } from './dom.ts';

export function createFavorite(list: Ornament[], onPick: (member: Member | undefined) => void) {
  const dialog = sheet('favorite-sheet');
  let current = MEMBERS.find((m) => m.id === store.get('favorite'));
  const buttons = [...MEMBERS, undefined].map((m) => {
    const doll = m && list.find((o) => o.member === m.id && o.id.startsWith('doll-'));
    const b = doll ? pictureButton(doll.id, m.name, m.name) : document.createElement('button');
    b.type = 'button';
    if (!doll) b.textContent = m?.name ?? '모두 최애';
    if (m) b.style.setProperty('--member', m.color);
    b.addEventListener('click', () => {
      current = m;
      store.set('favorite', m?.id ?? '');
      paint();
      dialog.close();
      onPick(m);
    });
    return { m, b };
  });
  $('favorite-list').append(...buttons.map(({ b }) => b));
  function paint() {
    for (const { m, b } of buttons) b.setAttribute('aria-pressed', String(m === current));
    $('favorite-label').textContent = current?.name ?? '최애';
    document.documentElement.style.setProperty('--theme', current?.color ?? '#ff8fbc');
  }
  paint();
  button('favorite').addEventListener('click', () => dialog.showModal());
  return { get current() { return current; } };
}
