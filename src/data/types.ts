export type Pin = { y: number; angle: number };

export type Ornament = {
  /** 영문 소문자, 숫자, 하이픈. 중복 금지 */
  id: string;
  name: string;
  version?: string;
  kind: 'photo' | 'model';
  /** public/ornaments/ 안의 파일 이름 */
  file: string;
  /** 가로와 세로 중 긴 쪽의 길이. 트리 높이가 10이다 */
  size: number;
  count: number;
  /** 사진 굿즈의 두께 */
  depth?: number;
  finish?: 'matte' | 'metal' | 'acrylic';
  /** 직접 지정한 자리. 앞에서부터 하나씩 쓰인다 */
  pin?: Pin[];
  /** 멤버 굿즈면 members.ts의 id. 최애로 고르면 앞으로 온다 */
  member?: string;
  /** 꼭대기 장식. 목록 전체에 하나만 */
  topper?: true;
};

/** angle은 도. 0이 처음 보이는 정면이다 */
export type Placement = { id: string; index: number; y: number; angle: number };
