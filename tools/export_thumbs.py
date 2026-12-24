"""assets/cutouts의 PNG를 도감과 꾸미기에서 쓰는 작은 그림으로 줄여 public/thumbs에 저장한다.

사용법: python tools/export_thumbs.py [id ...]   (id를 생략하면 전부)
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/thumbs"
OUT.mkdir(exist_ok=True)
names = sys.argv[1:] or [p.stem for p in sorted((ROOT / "assets/cutouts").glob("*.png"))]
total = 0
for name in names:
    im = Image.open(ROOT / "assets/cutouts" / f"{name}.png").convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    im.thumbnail((200, 200), Image.LANCZOS)
    im.save(OUT / f"{name}.webp", quality=82, method=6)
    total += (OUT / f"{name}.webp").stat().st_size
print(f"{len(names)}개, {total / 1024:.0f}KB")
