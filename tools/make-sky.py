#!/usr/bin/env python3
"""해·구름 그림만 다시 만듦 (public/assets/sky/sun.png, cloud.png).
tools/mapart.py 의 sun_img / cloud_img 색(해질녘 톤)을 바꾼 뒤 이것만 돌리면 됩니다.
make-hires.py 는 흙·타일 그림까지 덮어쓰니 하늘만 바꿀 때는 이걸 쓰세요.
사용: python3 tools/make-sky.py && npm run assets:manifest"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
import mapart

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "assets", "sky")
for name, fn in (("sun", mapart.sun_img), ("cloud", mapart.cloud_img)):
    arr = np.clip(fn(), 0, 255).astype(np.uint8)
    Image.fromarray(arr, "RGBA").save(os.path.join(A, name + ".png"))
    print(name, arr.shape)
