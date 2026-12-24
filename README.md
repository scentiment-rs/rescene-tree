# RESCENE 굿즈 트리

RESCENE 굿즈를 단 3D 크리스마스 트리입니다. 비공식 팬메이드이며, 굿즈 이미지와 상표의 권리는 원저작권자에게 있습니다.

**보러 가기: https://scentiment-rs.github.io/rescene-tree/**

`main` 브랜치에 올리면 몇 분 안에 자동으로 다시 공개됩니다.

```
npm install
npm run dev      # 미리보기
npm test         # 테스트
npm run build    # 공개용 파일을 dist에 만들기
```

## 굿즈 추가하기

`src/data/ornaments.json`만 고치면 됩니다. 자리는 `npm run dev`나 `npm run build`를 실행할 때 자동으로 정해지고, 이미 달린 굿즈는 움직이지 않습니다. 약 70개를 넘으면 모두 들어가도록 굿즈가 조금씩 작아지고, 그래도 모자라면 무엇이 몇 개 못 달렸는지 알려줍니다. 미리보기를 켜둔 상태라면 `npm run layout`을 실행하세요.

### 이미 있는 굿즈를 더 달기

그 굿즈의 `count`를 올립니다.

### 새 사진 굿즈 추가

1. 배경이 투명한 PNG나 WebP를 `public/ornaments/`에 넣습니다. 긴 쪽이 640픽셀 정도면 충분합니다.
2. 목록에 한 줄을 추가합니다.

```json
{ "id": "photo-frame", "name": "Photo Frame", "version": "A ver.", "kind": "photo", "file": "photo-frame.webp", "size": 0.9, "count": 3 }
```

배경이 있는 상세 이미지라면 `tools/crops.json`에 자를 영역을 적고 아래를 실행합니다. Python과 `pip install pillow opencv-python`이 필요합니다.

```
python tools/cut_ornaments.py photo-frame
python tools/export_web.py photo-frame
```

### 새 3D 굿즈 추가

GLB 파일을 `public/ornaments/`에 넣고 `"kind": "model"`로 추가합니다. 앞면은 +Z, 위는 +Y를 향해야 합니다. 크기는 `size`에 맞춰 자동으로 조절됩니다. 모델의 원점을 몸통 가운데에 두면 꼬리처럼 튀어나온 부분이 있어도 트리에 알맞게 붙습니다.

### 사진 굿즈를 3D로 교체

같은 항목에서 `kind`와 `file`만 바꿉니다. 자리는 그대로입니다.

### 3D 모델 고치기

`blender/`의 스크립트로 만들었습니다. 치수나 색을 고친 뒤 아래를 실행하면 `public/ornaments/`의 GLB가 새로 만들어집니다. 직접 손보고 싶다면 `blender/build/`에 생기는 `.blend` 파일을 Blender에서 열면 됩니다.

```
python blender/front_textures.py
python blender/goods_textures.py
blender --background --python blender/lightstick.py
blender --background --python blender/dolls.py -- jota
blender --background --python blender/goods.py -- keyring-a coaster
```

### 쓸 수 있는 값

| 이름 | 뜻 |
|---|---|
| `size` | 긴 쪽의 길이. 트리 높이가 10이고, 뱃지는 0.9, 인형은 1.75 |
| `count` | 다는 개수 |
| `finish` | 사진 굿즈의 재질. `matte`(기본), `metal`, `acrylic` |
| `depth` | 사진 굿즈의 두께. 기본 0.05 |
| `pin` | 직접 정한 자리. `[{ "y": 3.1, "angle": 0 }]`에서 `y`는 높이, `angle`은 도(0이 정면) |
| `topper` | 꼭대기 장식. 하나만 가능 |

자리를 처음부터 다시 정하려면 `src/data/placements.json`을 지우고 `npm run layout`을 실행합니다.

## 속도 확인하기

주소 끝에 `?fps`를 붙이면 왼쪽 위에 초당 프레임 수, 가장 오래 걸린 프레임, 지금 해상도 배율이 나옵니다.
멀리 있는 굿즈는 자동으로 간단한 모양으로 그리고(`src/scene/visible.ts`), 느린 기기에서는 해상도를 조금 낮춥니다(`src/scene/quality.ts`).

## 팬 기능

- **응원봉**: 버튼이나 꼭대기 응원봉을 누르면 전구가 물결칩니다. 색과 세기는 `src/scene/mood.ts`에 있습니다.
- **최애**: 멤버 이름과 색, 짝인 인형은 `src/data/members.ts`에 있습니다. `ornaments.json`에서 `member`가 적힌 굿즈가 앞으로 옵니다.
- **도감**: 그림은 `public/thumbs/<id>.webp`를 씁니다. 굿즈를 추가하면 `python tools/export_thumbs.py <id>`로 만드세요.
- **사진**: 1080×1920 이미지를 `src/ui/photo.ts`에서 만듭니다.
- **꾸미기**: 트리는 서버에 저장되지 않고 링크(`#tree=...`)에 담깁니다. 굿즈의 `id`를 바꾸면 예전 링크에서 그 굿즈가 빠지니 `id`는 바꾸지 마세요.
- 최애, 도감, 닉네임, 마지막으로 꾸민 트리는 보는 사람의 브라우저에만 남습니다.
