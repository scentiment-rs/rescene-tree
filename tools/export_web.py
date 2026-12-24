"""assets/cutouts의 PNG를 웹용 WebP로 줄여 public/ornaments에 저장한다.

사용법: python tools/export_web.py [id ...]   (id를 생략하면 3D로 바꾼 것을 뺀 전부)
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
LONG_SIDE = 640

WEB = ROOT / "public/ornaments"
names = sys.argv[1:] or [p.stem for p in sorted((ROOT / "assets/cutouts").glob("*.png")) if not (WEB / f"{p.stem}.glb").exists()]
total = 0
for name in names:
    im = Image.open(ROOT / "assets/cutouts" / f"{name}.png")
    im.thumbnail((LONG_SIDE, LONG_SIDE), Image.LANCZOS)
    out = WEB / f"{name}.webp"
    im.save(out, quality=88, method=6, exact=True)
    total += out.stat().st_size
print(f"{len(names)}개, {total / 1024:.0f}KB")
