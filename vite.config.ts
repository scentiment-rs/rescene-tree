import { defineConfig } from 'vite';

// 상대 주소를 써서 /rescene-tree/ 같은 하위 주소에서도 그대로 열린다
export default defineConfig({ base: './' });
