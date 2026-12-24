"""오려낸 굿즈를 남색 배경에 모아 확인용 이미지를 만든다. 사용법: python tools/contact_sheet.py 출력.png"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
files = sorted((ROOT / "assets/cutouts").glob("*.png"))
CW, CH, COLS = 330, 400, 6
rows = -(-len(files) // COLS)
sheet = Image.new("RGB", (CW * COLS, CH * rows), "#14213d")
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f)
    s = min(310 / im.width, 360 / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = i % COLS * CW, i // COLS * CH
    sheet.paste(im, (x + (CW - im.width) // 2, y + 5 + (360 - im.height) // 2), im)
    d.text((x + 10, y + 375), f.stem, fill="white", font_size=16)
sheet.save(sys.argv[1])
