export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const button = (id: string) => $<HTMLButtonElement>(id);
export const thumb = (id: string) => `${import.meta.env.BASE_URL}thumbs/${id}.webp`;

let timer = 0;
export function say(message: string) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => { toast.hidden = true; }, 2500);
}

/** 바깥을 누르면 닫히는 창 */
export function sheet(id: string): HTMLDialogElement {
  const dialog = $<HTMLDialogElement>(id);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); });
  return dialog;
}

/** 그림이 든 버튼. 그림이 없는 새 굿즈는 이름이 대신 보인다. */
export function pictureButton(id: string, label: string, caption?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  const img = document.createElement('img');
  img.src = thumb(id);
  img.alt = caption ? '' : label;
  img.loading = 'lazy';
  b.append(img);
  if (caption) b.append(Object.assign(document.createElement('span'), { textContent: caption }));
  return b;
}

/** 이 기기에만 남기는 기록. 저장이 막힌 브라우저에서는 조용히 넘어간다. */
export const store = {
  get(key: string): string | undefined {
    try { return localStorage.getItem(`rescene-tree:${key}`) ?? undefined; } catch { return undefined; }
  },
  set(key: string, value: string) {
    try { localStorage.setItem(`rescene-tree:${key}`, value); } catch { /* 이번 방문 동안만 유지된다 */ }
  },
};
