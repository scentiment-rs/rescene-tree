import { Color } from 'three';
import type { createBulbs, createLights } from './lights.ts';
import type { createSnow } from './snow.ts';

const PINK = '#ff5fa2';
const WARM = new Color('#ffb968');
const PARTY = 14;

/** 응원봉 켜기, 최애 색, 도감 완성 축하를 조명에 부드럽게 옮긴다. */
export function createMood(
  lights: ReturnType<typeof createLights>, bulbs: ReturnType<typeof createBulbs>, snow: ReturnType<typeof createSnow>,
) {
  const color = new Color(PINK);
  const shown = new Color(PINK);
  let favorite = false;
  let cheering = false;
  let party = 0;
  let time = 0;
  const ease = (u: { value: number }, to: number, dt: number) => { u.value += (to - u.value) * Math.min(1, dt * 4); };
  return {
    get cheering() { return cheering; },
    cheer(on: boolean) { cheering = on; },
    favor(hex?: string) { favorite = !!hex; color.set(hex ?? PINK); },
    celebrate() { party = PARTY; },
    update(dt: number, still: boolean) {
      time += dt;
      party = Math.max(0, party - dt);
      const { themed, cheer, rainbow, theme } = bulbs.uniforms;
      ease(themed, favorite ? 1 : 0, dt);
      ease(cheer, cheering || party ? 1 : 0, dt);
      ease(rainbow, party ? 1 : 0, dt);
      ease(snow.uniforms.gold, party ? 1 : 0, dt);
      shown.lerp(color, Math.min(1, dt * 4));
      // 전구 셰이더는 화면 색을 그대로 낸다. 빛이 겹치며 옅어지는 만큼 조금 진하게 한다
      const c = theme.value.copy(shown).convertLinearToSRGB();
      c.setRGB(c.r ** 1.4, c.g ** 1.4, c.b ** 1.4);
      lights.crown.color.copy(shown);
      const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * 4.2);
      lights.crown.intensity = 16 + cheer.value * (14 + pulse * 12);
      for (const l of lights.warms) {
        l.color.copy(WARM).lerp(shown, cheer.value * 0.6);
        l.intensity = 13 + cheer.value * pulse * 7;
      }
    },
  };
}
