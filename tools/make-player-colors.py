#!/usr/bin/env python3
"""멀티플레이용 헬멧 색 4벌 (2026-12-01).

make-player.py 가 만든 player/body.png · player/rocket.png (기본 = 파란 헬멧)를 읽어
헬멧의 파란 픽셀만 색상(hue)을 돌려 body_1~3.png · rocket_1~3.png 를 만든다.
  0 파랑(기본)  1 빨강  2 초록  3 노랑
- 칸(80x80)마다 가장 위의 파란 픽셀 줄부터 HELMET_ROWS 줄 안만 바꿈 → 파란 옷·배낭은 그대로.
- 어두운 외곽선(밝기 낮음)과 회색 곡괭이(채도 낮음)는 건드리지 않음.
- make-player.py 를 다시 돌리면 body.png 가 바뀌므로, 그 뒤에 이 도구를 다시 돌릴 것.
사용: python3 tools/make-player-colors.py && npm run assets:manifest
"""
import colorsys
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "player")
CELL = 80
HELMET_ROWS = 10                       # 모자 꼭대기에서 아래로 (서 있기 칸: 26~35줄)
BLUE = (0.5, 0.7)                      # 파랑 색상 범위
# 색 번호 → (바꿀 색상, 채도 배율, 밝기 배율)
VARIANTS = {1: (0.00, 1.15, 1.0), 2: (0.33, 0.95, 0.95), 3: (0.13, 1.1, 1.12)}


def rgb2hsv(a):
    f = a[..., :3].astype(np.float32) / 255.0
    mx, mn = f.max(-1), f.min(-1)
    d = mx - mn
    s = np.where(mx > 0, d / (mx + 1e-9), 0)
    dd = np.where(d == 0, 1, d)
    h = np.where(mx == f[..., 0], ((f[..., 1] - f[..., 2]) / dd) % 6,
                 np.where(mx == f[..., 1], (f[..., 2] - f[..., 0]) / dd + 2, (f[..., 0] - f[..., 1]) / dd + 4)) / 6
    return h, s, mx


def recolor(a, hue, sm, vm):
    out = a.copy()
    for cx in range(a.shape[1] // CELL):
        for cy in range(a.shape[0] // CELL):
            cell = a[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL]
            h, s, v = rgb2hsv(cell)
            m = (cell[..., 3] > 0) & (h > BLUE[0]) & (h < BLUE[1]) & (s > 0.25) & (v > 0.25)
            ys = np.nonzero(m.any(1))[0]
            if len(ys) == 0:
                continue
            m[:ys.min()] = False
            m[ys.min() + HELMET_ROWS:] = False
            for y, x in zip(*np.nonzero(m)):
                r, g, b = [c / 255.0 for c in cell[y, x, :3]]
                hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
                nr, ng, nb = colorsys.hsv_to_rgb(hue, min(1.0, ss * sm), min(1.0, vv * vm))
                out[cy * CELL + y, cx * CELL + x, :3] = [round(nr * 255), round(ng * 255), round(nb * 255)]
    return out


for base in ("body", "rocket"):
    src = os.path.join(ROOT, base + ".png")
    if not os.path.exists(src):
        print("없음:", src)
        continue
    a = np.array(Image.open(src).convert("RGBA"))
    for k, (hue, sm, vm) in VARIANTS.items():
        Image.fromarray(recolor(a, hue, sm, vm)).save(os.path.join(ROOT, f"{base}_{k}.png"))
        print(f"{base}_{k}.png")
