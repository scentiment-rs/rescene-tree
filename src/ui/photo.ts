import { cleanName } from '../data/treecode.ts';
import { $, button, say, sheet, store } from './dom.ts';

export const PHOTO = { width: 1080, height: 1920 };

/** take가 그려준 장면에 이름을 얹어 스토리 크기 사진으로 만든다 */
export function createPhoto(take: () => HTMLCanvasElement, currentName: () => string) {
  const dialog = sheet('photo-sheet');
  const input = $<HTMLInputElement>('photo-name');
  const image = $<HTMLImageElement>('photo-image');
  const save = button('photo-save');
  let shot: HTMLCanvasElement | undefined;
  let file: File | undefined;
  let turn = 0;

  async function develop() {
    if (!shot) return;
    const mine = ++turn;
    save.disabled = true;
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO.width;
    canvas.height = PHOTO.height;
    const c = canvas.getContext('2d')!;
    c.drawImage(shot, 0, 0);
    const family = getComputedStyle(document.body).fontFamily;
    const name = cleanName(input.value);
    c.textAlign = 'center';
    c.shadowColor = '#060b20';
    c.shadowBlur = 24;
    c.fillStyle = '#f2f6ff';
    c.font = `700 72px ${family}`;
    c.fillText(name ? `${name}의 RESCENE 트리` : 'RESCENE 굿즈 트리', PHOTO.width / 2, 250, PHOTO.width - 120);
    c.font = `500 30px ${family}`;
    c.fillStyle = '#e3eaff';
    c.fillText('비공식 팬메이드 · scentiment-rs.github.io/rescene-tree', PHOTO.width / 2, PHOTO.height - 200);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
    if (mine !== turn || !blob) return;
    URL.revokeObjectURL(image.src);
    image.src = URL.createObjectURL(blob);
    file = new File([blob], 'rescene-tree.jpg', { type: 'image/jpeg' });
    save.disabled = false;
  }

  button('photo').addEventListener('click', () => {
    shot = take();
    input.value = currentName() || (store.get('name') ?? '');
    void develop();
    dialog.showModal();
  });
  input.addEventListener('input', () => { void develop(); });
  save.addEventListener('click', async () => {
    if (!file) return;
    const phone = matchMedia('(pointer: coarse)').matches;
    if (phone && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = image.src;
    a.download = file.name;
    a.click();
    dialog.close();
    say('사진을 저장했어요');
  });
}
