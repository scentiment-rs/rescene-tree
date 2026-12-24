import { freeSpot, hasRoom, settle } from '../data/hang.ts';
import { MAX_GOODS } from '../data/treecode.ts';
import type { Ornament, Pin, Placement } from '../data/types.ts';
import { $, button, pictureButton } from './dom.ts';
import { label } from './dex.ts';

type Hooks = {
  /** 바뀐 트리를 그린다 */
  show(placements: Placement[]): void;
  /** 방금 달거나 고른 굿즈를 흔들어 보여준다 */
  wiggle(p: Placement): void;
  facing(): number;
  finish(placements: Placement[]): void;
  cancel(): void;
};

/** 굿즈를 골라 트리에 달고, 옮기고, 떼는 화면 */
export function createEditor(all: Ornament[], standard: Placement[], hooks: Hooks) {
  const list = all.filter((o) => !o.topper && o.count > 0);
  const byId = new Map(list.map((o) => [o.id, o]));
  const panel = $('editor');
  let placements: Placement[] = [];
  let history: Placement[][] = [];
  let picked: Ornament | undefined; // 새로 달 굿즈
  let held: Placement | undefined; // 이미 달린 것 중 고른 굿즈
  let warning = '';

  const tray = list.map((o) => {
    const b = pictureButton(o.id, label(o));
    b.addEventListener('click', () => {
      picked = picked === o ? undefined : o;
      held = undefined;
      warning = '';
      paint();
    });
    return { o, b };
  });
  $('editor-tray').append(...tray.map(({ b }) => b));

  function paint() {
    const n = placements.length;
    const full = n >= MAX_GOODS;
    for (const { o, b } of tray) b.setAttribute('aria-pressed', String(o === picked));
    $('editor-message').textContent = warning
      || (held ? `${label(byId.get(held.id)!)}: 옮길 자리를 누르세요`
        : full ? `${MAX_GOODS}개를 다 달았어요`
          : picked ? `트리에서 달 자리를 누르세요 (${n}/${MAX_GOODS})`
            : `달고 싶은 굿즈를 고르세요 (${n}/${MAX_GOODS})`);
    button('editor-remove').hidden = !held;
    button('editor-auto').hidden = !picked || full;
    button('editor-undo').disabled = !history.length;
    button('editor-clear').textContent = n ? '모두 떼기' : '기본 트리';
    button('editor-done').disabled = !n;
  }

  function change(next: Placement[]) {
    history.push(placements);
    placements = next;
    warning = '';
    hooks.show(placements);
  }

  const nextIndex = (id: string) => Math.max(-1, ...placements.filter((p) => p.id === id).map((p) => p.index)) + 1;

  function hang(o: Ornament, pin: Pin) {
    const p = { id: o.id, index: nextIndex(o.id), ...pin };
    change([...placements, p]);
    hooks.wiggle(p);
  }

  button('editor-auto').addEventListener('click', () => {
    if (!picked) return;
    const pin = freeSpot(list, placements, picked, hooks.facing());
    if (pin) hang(picked, pin);
    else warning = '이쪽에는 빈자리가 없어요. 트리를 돌려보세요';
    paint();
  });
  button('editor-remove').addEventListener('click', () => {
    const gone = held;
    held = undefined;
    change(placements.filter((p) => p !== gone));
    paint();
  });
  button('editor-undo').addEventListener('click', () => {
    const last = history.pop();
    if (!last) return;
    placements = last;
    held = undefined;
    warning = '';
    hooks.show(placements);
    paint();
  });
  button('editor-clear').addEventListener('click', () => {
    held = undefined;
    change(placements.length ? [] : standard);
    paint();
  });
  const leave = () => { panel.hidden = true; document.body.classList.remove('editing'); };
  button('editor-cancel').addEventListener('click', () => { leave(); hooks.cancel(); });
  button('editor-done').addEventListener('click', () => { leave(); hooks.finish(placements); });

  return {
    get active() { return !panel.hidden; },
    get height() { return panel.offsetHeight; },
    open(start: Placement[]) {
      placements = start;
      history = [];
      picked = held = undefined;
      warning = '';
      panel.hidden = false;
      document.body.classList.add('editing');
      hooks.show(placements);
      paint();
    },
    /** 트리나 달린 굿즈를 눌렀을 때 */
    tap(target: { good?: Placement; pin?: Pin }) {
      const { good, pin } = target;
      const o = held ? byId.get(held.id)! : picked;
      warning = '';
      if (good && good === held) held = undefined;
      else if (good && !held && !picked) { held = good; hooks.wiggle(good); }
      else if (o && pin) {
        const spot = settle(o, pin);
        const others = placements.filter((p) => p !== held);
        if (!held && placements.length >= MAX_GOODS) warning = `${MAX_GOODS}개까지 달 수 있어요`;
        else if (!hasRoom(list, others, o, spot)) {
          // 자리가 겹치면 이미 달린 굿즈를 고르려던 것으로 본다
          if (good) { held = good; picked = undefined; hooks.wiggle(good); } else warning = '다른 굿즈와 너무 가까워요';
        } else if (held) {
          const moved = { ...held, ...spot };
          change([...others, moved]);
          held = undefined;
          hooks.wiggle(moved);
        } else hang(o, spot);
      } else if (good) { held = good; hooks.wiggle(good); }
      paint();
    },
  };
}
