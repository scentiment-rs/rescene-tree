import { say } from './dom.ts';

export async function shareLink(title: string, url: string) {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return; // 사용자가 공유 창을 닫음
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    say('주소를 복사했어요');
  } catch {
    say('복사하지 못했어요. 주소창의 주소를 복사해 주세요');
  }
}
