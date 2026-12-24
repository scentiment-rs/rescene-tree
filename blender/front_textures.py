"""오려낸 인형 사진에서 배경이 섞인 가장자리를 걷어내고, 인형 색으로 바깥을 채운 앞면 텍스처를 만든다."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
for f in sorted((ROOT / "assets/cutouts").glob("doll-*.png")):
    im = np.array(Image.open(f).convert("RGBA"))
    solid = cv2.erode((im[..., 3] > 250).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid)
    lut = np.zeros((lab.max() + 1, 3), np.uint8)
    lut[lab[ys, xs]] = im[ys, xs, :3]
    Image.fromarray(lut[lab]).save(ROOT / "blender/build" / f"{f.stem}-front.png")
