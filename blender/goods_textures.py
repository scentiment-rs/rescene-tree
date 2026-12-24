"""굿즈 3D 모델의 재료를 사진에서 뽑는다: 앞면 그림, 요철(normal), 금속·광택(orm), 윤곽선, 높이.

실행: python blender/goods_textures.py   (Python, pillow, opencv-python 필요. 결과는 blender/build)
"""
import json
import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "blender/build"
OUT.mkdir(exist_ok=True)
UP = 4


def cutout(name):
    return np.array(Image.open(ROOT / "assets/cutouts" / f"{name}.png").convert("RGBA"))


def smooth_mask(alpha, sigma):
    big = cv2.resize(alpha, None, fx=UP, fy=UP, interpolation=cv2.INTER_CUBIC)
    big = cv2.copyMakeBorder(big, UP * 4, UP * 4, UP * 4, UP * 4, cv2.BORDER_CONSTANT)
    return (cv2.GaussianBlur(big, (0, 0), sigma * UP) > 127).astype(np.uint8)


def loops(mask, step, smallest=30):
    """윤곽선을 일정한 간격의 점으로 바꾼다. 구멍도 함께 돌려준다."""
    out = []
    for c in cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)[0]:
        if cv2.contourArea(c) < smallest * UP * UP:
            continue
        p = c[:, 0, :].astype(float) / UP - 4
        p = np.vstack([p, p[:1]])
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        at = np.linspace(0, run[-1], max(8, int(run[-1] / step)), endpoint=False)
        out.append(np.stack([np.interp(at, run, p[:, 0]), np.interp(at, run, p[:, 1])], 1).round(2).tolist())
    return out


def bleed(rgb, solid):
    """윤곽 바깥을 가까운 안쪽 색으로 채워 가장자리에 배경색이 비치지 않게 한다."""
    _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid)
    lut = np.zeros((lab.max() + 1, 3), np.uint8)
    lut[lab[ys, xs]] = rgb[ys, xs]
    return lut[lab]


def save(name, kind, array, long_side=640):
    im = Image.fromarray(array)
    k = min(2.0, long_side / max(im.size))
    im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(OUT / f"{name}-{kind}.png")


def normal(height, strength):
    h = cv2.GaussianBlur(height.astype(np.float32), (0, 0), 0.8)
    gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 8
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).round().astype(np.uint8)


def orm(metal, rough):
    metal, rough = np.broadcast_arrays(np.float32(metal), np.float32(rough))
    return (np.dstack([np.ones_like(metal), rough, metal]).clip(0, 1) * 255).astype(np.uint8)


def polygon(shape, points):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.int32(points)], 1)
    return m


def distance(mask):
    return cv2.distanceTransform(cv2.copyMakeBorder(mask, 1, 1, 1, 1, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)[1:-1, 1:-1]


def puff(mask, height, reach):
    """가장자리에서 둥글게 부풀어 오른 높이"""
    t = (distance(mask) / reach).clip(0, 1)
    return height * np.sqrt(1 - (1 - t) ** 2)


def shape(name, mask, step, inset, front, back):
    """front와 back은 사진 픽셀마다의 앞뒤 높이"""
    small = cv2.resize(mask[UP * 4:-UP * 4, UP * 4:-UP * 4], front.shape[::-1], interpolation=cv2.INTER_AREA)
    d = cv2.distanceTransform(mask, cv2.DIST_L2, 5) / UP
    info = {"loops": loops(mask, step), "inset": [p for q in loops((d > inset).astype(np.uint8), step) for p in q], "step": step}
    (OUT / f"{name}-shape.json").write_text(json.dumps(info))
    np.savez_compressed(OUT / f"{name}-shape.npz", mask=small, front=front.astype(np.float32), back=back.astype(np.float32),
                        distance=distance(small).astype(np.float32))
    return small


def badge(name):
    im = cutout(name)
    mask = smooth_mask(im[..., 3], 2.2)
    flat = np.zeros(im.shape[:2], np.float32)
    small = shape(name, mask, 5, 2.5, flat, flat)
    d = distance(small)
    front = np.where(d < 2.5, 5.0, 7.0)
    shape(name, mask, 5, 2.5, front, flat - 7)
    rgb = bleed(im[..., :3], cv2.erode((im[..., 3] > 250).astype(np.uint8), np.ones((5, 5), np.uint8)))
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(np.float32) / 255
    line = ((hsv[..., 1] < 0.13) & (hsv[..., 2] > 0.4) & (hsv[..., 2] < 0.86)).astype(np.float32)
    rim = (d < 3.6).astype(np.float32)
    k = cv2.GaussianBlur(rim, (0, 0), 0.7)[..., None]
    rgb = (rgb * (1 - k) + np.array([196, 199, 205]) * k).astype(np.uint8)
    metal = np.maximum(line, rim)
    save(name, "color", rgb)
    save(name, "normal", normal(metal, 5))
    save(name, "orm", orm(metal * 0.75, 0.32 - metal * 0.06))


def nametag(name):
    im = cutout(name)
    mask = smooth_mask(im[..., 3], 0.6)
    flat = np.zeros(im.shape[:2], np.float32)
    shape(name, mask, 7, 1.5, flat + 6, flat - 6)
    save(name, "color", bleed(im[..., :3], cv2.erode((im[..., 3] > 250).astype(np.uint8), np.ones((7, 7), np.uint8))), 660)


def locket():
    im = cutout("locket")
    mask = smooth_mask(im[..., 3], 1.6)
    small = cv2.resize(mask[UP * 4:-UP * 4, UP * 4:-UP * 4], im.shape[1::-1], interpolation=cv2.INTER_AREA)
    rgb = bleed(im[..., :3], cv2.erode((im[..., 3] > 250).astype(np.uint8), np.ones((3, 3), np.uint8)))
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    left = [(181, 279), (157, 259), (127, 249), (97, 265), (83, 301), (94, 349), (127, 404), (177, 476)]
    lobes = polygon(gray.shape, left) + polygon(gray.shape, [(362 - u, v) for u, v in left])
    detail = cv2.GaussianBlur(gray, (0, 0), 2.2) - cv2.GaussianBlur(gray, (0, 0), 14)
    front = puff(small, 20, 60) + puff((lobes > 0).astype(np.uint8), 15, 42) + detail * 16 * (distance(small) / 8).clip(0, 1)
    shape("locket", mask, 6, 3, cv2.GaussianBlur(front, (0, 0), 1.2), -puff(small, 22, 60))
    save("locket", "color", rgb)
    save("locket", "normal", normal(gray, 7))
    save("locket", "orm", orm(0.6, 0.62 - gray * 0.38))


def wappen():
    im = cutout("wappen")
    mask = smooth_mask(im[..., 3], 1.8)
    rgb = bleed(im[..., :3], cv2.erode((im[..., 3] > 250).astype(np.uint8), np.ones((3, 3), np.uint8)))
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    seen = [(1605, 766), (1590, 745), (1565, 737), (1540, 748), (1526, 775), (1530, 810), (1545, 860), (1567, 919), (1600, 887),
            (1640, 847), (1668, 812), (1676, 780), (1662, 757), (1640, 751), (1620, 756)]
    heart = polygon(gray.shape, [((x - 1450) / 0.9073, (y - 530) / 0.9073) for x, y in seen])
    small = cv2.resize(mask[UP * 4:-UP * 4, UP * 4:-UP * 4], im.shape[1::-1], interpolation=cv2.INTER_AREA)
    detail = cv2.GaussianBlur(gray, (0, 0), 1.6) - cv2.GaussianBlur(gray, (0, 0), 16)
    front = 6 + puff(small, 3, 6) + detail * 7 * (1 - heart) + puff(heart, 9, 22)
    shape("wappen", mask, 6, 3, front, np.full(gray.shape, -6, np.float32))
    soft = cv2.GaussianBlur(heart.astype(np.float32), (0, 0), 0.8)
    save("wappen", "color", rgb)
    save("wappen", "normal", normal(gray, 5))
    save("wappen", "orm", orm(soft * 0.6, 0.95 - soft * 0.65))


def coaster():
    """실물처럼 타일만 남기고 줄눈은 투명하게 뚫는다. 하얀 테두리 타일은 사진에서 구분되지 않아 그려 넣는다."""
    im = cutout("coaster")
    size = im.shape[0]
    c = size / 2
    rgb = im[..., :3]
    yy, xx = np.mgrid[:size, :size]
    r = np.hypot(xx - c, yy - c) / c
    sat = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)[..., 1]
    tiles = ((sat > 21) & (r < 0.745)).astype(np.uint8)
    tiles = cv2.morphologyEx(tiles, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    tiles = cv2.morphologyEx(tiles, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    white = ((tiles == 0) & (r < 0.5)).astype(np.uint8)
    letters = cv2.morphologyEx(white, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
    letters = cv2.erode(letters, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    ring = np.zeros((size, size), np.uint8)
    n = 36
    rng = np.random.default_rng(3)
    edges = (np.arange(n) + rng.uniform(-0.16, 0.16, n)) * 2 * math.pi / n
    for i in range(n):
        a, b = edges[i], edges[(i + 1) % n] + (2 * math.pi if i == n - 1 else 0)
        arc = lambda rad, gap: [(c + math.cos(t) * rad * c, c + math.sin(t) * rad * c) for t in np.linspace(a + gap / rad, b - gap / rad, 6)]
        cv2.fillPoly(ring, [np.int32(arc(0.775, 0.009) + arc(0.9, 0.009)[::-1])], 1, cv2.LINE_AA)
    base = bleed(rgb, tiles)
    base[(letters | ring) > 0] = (247, 246, 250)
    alpha = cv2.GaussianBlur(((tiles | letters | ring) > 0).astype(np.float32), (0, 0), 1.0)
    save("coaster", "color", np.dstack([base, (alpha * 255).astype(np.uint8)]))


def keyrings():
    for name in ("keyring-a", "keyring-b"):
        im = cutout(name)
        rgb = bleed(im[..., :3], (im[..., 3] > 200).astype(np.uint8))
        save(name, "color", np.dstack([rgb, im[..., 3]]), 900)
    # 줄무늬 리본
    w = np.zeros((16, 96, 3), np.uint8)
    w[:] = (244, 248, 253)
    for i in range(8):
        w[:, i * 12 + 3:i * 12 + 9] = (143, 187, 232)
    Image.fromarray(w).resize((192, 32), Image.BILINEAR).save(OUT / "ribbon-color.png")


def lipbalm():
    im = np.array(Image.open(ROOT / "sources/2025-RESCENE_lipbalm_keyring.jpg").convert("RGB"))
    # 달린 글자는 반사 때문에 윤곽이 흐려서, 같은 이미지 왼쪽 위의 로고를 사진 속 각도와 길이로 돌려 쓴다
    word = 255 - cv2.cvtColor(im[45:165, 45:420], cv2.COLOR_RGB2GRAY)
    word = (word.astype(np.float32) / word.max() * 255).clip(0, 255).astype(np.uint8)
    turn = cv2.getRotationMatrix2D((word.shape[1] / 2, word.shape[0] / 2), -66, 1.6)
    turn[:, 2] += np.array([195, 305]) - np.array([word.shape[1] / 2, word.shape[0] / 2])
    crop = cv2.warpAffine(word, turn, (390, 610), flags=cv2.INTER_CUBIC)
    crop = cv2.dilate(crop, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    flat = np.zeros(crop.shape, np.float32)
    shape("lipbalm-letters", smooth_mask(crop, 0.8), 6, 4, flat + 9, flat - 9)

    logo = 255 - cv2.cvtColor(im[985:1150, 780:1150], cv2.COLOR_RGB2GRAY)
    logo = (logo.astype(np.float32) / logo.max()).clip(0, 1)
    pad = np.pad(logo, 14)
    tint = np.zeros((*pad.shape, 4), np.uint8)
    tint[..., :3] = (226, 74, 142)
    tint[..., 3] = pad * 255
    Image.fromarray(tint).save(OUT / "lipbalm-logo.png")
    # 립밤 통을 감싼 라벨: 흰 글자에 검은 테두리
    h, w = 768, 512
    label = np.zeros((h, w, 3), np.float32)
    label[:] = (238, 20, 88)
    word = cv2.resize(logo, (400, int(400 * logo.shape[0] / logo.shape[1])))
    word = np.pad(word, 24)
    edge = cv2.GaussianBlur(cv2.dilate(word, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19))), (0, 0), 1)
    for cy in (h // 4, h * 3 // 4):
        y, x = cy - word.shape[0] // 2, (w - word.shape[1]) // 2
        s = label[y:y + word.shape[0], x:x + word.shape[1]]
        s[:] = s * (1 - edge[..., None]) + np.array([38, 26, 34]) * edge[..., None]
        s[:] = s * (1 - word[..., None]) + 252 * word[..., None]
    Image.fromarray(label.astype(np.uint8)).save(OUT / "lipbalm-label.png")


for f in sorted((ROOT / "assets/cutouts").glob("badge-*.png")):
    badge(f.stem)
for f in sorted((ROOT / "assets/cutouts").glob("nametag-*.png")):
    nametag(f.stem)
locket()
wappen()
coaster()
keyrings()
lipbalm()
