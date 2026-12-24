"""sources의 상세 이미지에서 굿즈를 오려 assets/cutouts/<id>.png로 저장한다.

사용법: python tools/cut_ornaments.py [id ...]   (id를 생략하면 전부)
자르는 영역은 tools/crops.json에 원본 픽셀 좌표로 적는다.
  rrect    모서리가 둥근 사각형       circle  원
  flood    매끈한 배경을 바깥에서부터 지움 (옅은 그림자 포함)
  grabcut  대략적인 윤곽(poly)을 주면 경계를 다듬음
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SS = 8  # 도형 가장자리를 부드럽게 하는 배율


def shape_mask(size, draw):
    m = Image.new("L", (size[0] * SS, size[1] * SS))
    draw(ImageDraw.Draw(m))
    return np.array(m.resize(size, Image.LANCZOS))


def poly_mask(size, poly, box):
    m = Image.new("L", size)
    ImageDraw.Draw(m).polygon([(x - box[0], y - box[1]) for x, y in poly], fill=255)
    return np.array(m)


def flood(rgb, spec):
    h, w = rgb.shape[:2]
    pad = cv2.copyMakeBorder(rgb, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=(255, 255, 255))
    mask = np.zeros((h + 4, w + 4), np.uint8)
    tol = (spec.get("tol", 3),) * 3
    cv2.floodFill(pad, mask, (0, 0), 0, tol, tol, 4 | cv2.FLOODFILL_MASK_ONLY | (255 << 8))
    fg = np.where(mask[2:-2, 2:-2] > 0, 0, 255).astype(np.uint8)
    if "holes" in spec:  # 고리 안쪽처럼 갇힌 흰 배경
        white = ((rgb.min(2) >= 252) & (fg > 0)).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] >= spec["holes"]:
                fg[lab == i] = 0
    if "peel" in spec:  # 금속 테두리 바깥에 남은 옅은 회색 그림자
        level, times = spec["peel"]
        pale = (rgb.min(2) >= level) & (rgb.max(2).astype(int) - rgb.min(2) <= 8)
        for _ in range(times):
            edge = (fg > 0) & (cv2.erode(fg, np.ones((3, 3), np.uint8), borderValue=0) == 0)
            fg[edge & pale] = 0
    return fg


def grabcut(rgb, spec, box):
    size = (rgb.shape[1], rgb.shape[0])
    p = poly_mask(size, spec["poly"], box)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * spec["band"] + 1,) * 2)
    inner, outer = cv2.erode(p, k), cv2.dilate(p, k)
    m = np.full(p.shape, cv2.GC_BGD, np.uint8)
    m[outer > 0] = cv2.GC_PR_BGD
    m[p > 0] = cv2.GC_PR_FGD
    m[inner > 0] = cv2.GC_FGD
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    cv2.grabCut(bgr, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    return np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)


def tidy(fg, rgb, min_area):
    """부스러기를 지우고, 가장자리를 1픽셀 안쪽으로 줄여 배경색이 비치지 않게 한다."""
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < min_area:
            fg[lab == i] = 0
    soft = cv2.GaussianBlur(fg, (0, 0), 1.0).astype(np.float32)
    return np.clip((soft - 110) * 255 / 120, 0, 255).astype(np.uint8)


def bleed(rgb, alpha):
    """투명한 곳의 색을 가까운 굿즈 색으로 채워 축소할 때 흰 테두리가 생기지 않게 한다."""
    solid = (alpha > 250).astype(np.uint8)
    _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid)
    lut = np.zeros((lab.max() + 1, 3), np.uint8)
    lut[lab[ys, xs]] = rgb[ys, xs]
    out = rgb.copy()
    out[solid == 0] = lut[lab[solid == 0]]
    return out


def cut(spec):
    im = Image.open(ROOT / "sources" / spec["src"]).convert("RGB")
    method = spec["method"]
    if method == "rrect":
        box = spec["rect"]
        size = (box[2] - box[0], box[3] - box[1])
        rgb = np.array(im.crop(box))
        alpha = shape_mask(size, lambda d: d.rounded_rectangle(
            (0, 0, size[0] * SS - 1, size[1] * SS - 1), spec["radius"] * SS, fill=255))
    elif method == "circle":
        cx, cy, r = spec["circle"]
        rgb = np.array(im.crop((cx - r, cy - r, cx + r, cy + r)))
        alpha = shape_mask((2 * r, 2 * r), lambda d: d.ellipse((0, 0, 2 * r * SS - 1, 2 * r * SS - 1), fill=255))
    else:
        box = spec["box"]
        rgb = np.array(im.crop(box))
        fg = flood(rgb, spec) if method == "flood" else grabcut(rgb, spec, box)
        size = (rgb.shape[1], rgb.shape[0])
        for poly in spec.get("exclude", []):
            fg[poly_mask(size, poly, box) > 0] = 0
        for poly in spec.get("include", []):
            fg[poly_mask(size, poly, box) > 0] = 255
        alpha = tidy(fg, rgb, spec.get("min_area", 150))
    out = Image.fromarray(np.dstack([bleed(rgb, alpha), alpha]))
    if "rotate" in spec:
        out = out.rotate(spec["rotate"], Image.BICUBIC, expand=True)
    bb = out.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    out = out.crop(bb)
    canvas = Image.new("RGBA", (out.width + 8, out.height + 8))
    canvas.paste(out, (4, 4))
    return canvas


def save(item):
    key, spec = item
    img = cut(spec)
    a = img.getchannel("A")
    w, h = img.size
    assert not any(a.getpixel(p) for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]), key
    img.save(ROOT / "assets/cutouts" / f"{key}.png")
    return f"{key}: {w}x{h}"


def main():
    specs = json.loads((ROOT / "tools/crops.json").read_text(encoding="utf-8"))
    (ROOT / "assets/cutouts").mkdir(parents=True, exist_ok=True)
    keys = sys.argv[1:] or list(specs)
    with ProcessPoolExecutor(max_workers=4) as pool:
        for line in pool.map(save, [(k, specs[k]) for k in keys]):
            print(line)


if __name__ == "__main__":
    main()
