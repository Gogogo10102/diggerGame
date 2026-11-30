# 배경 그림 규격 (PixelLab 으로 그릴 때)

> 지금 지상 배경(하늘·산·언덕)은 **코드로 그린 임시 그림**이라 건물·광물(PixelLab 기준 그림체)과 질감이 달라요.
> 같은 그림체로 바꿀 수 있게, 아래 규격의 PNG 를 `public/assets/sky/` 에 넣으면 **코드 수정 없이 자동으로** 대신 쓰는 장치를 넣어 뒀어요(`bgFar`·`bgMid`·`bgSky`, 없으면 예전 코드 그림).

## 가장 쉬운 방법: 한 장으로 (`sky/bg_full.png`)
하늘 + 먼 산 + 언덕을 **한 장에 같이** 그려 `public/assets/sky/bg_full.png` 하나만 넣으면 됩니다. 있으면 아래 세 장·코드 배경·해·구름을 모두 대신해요.
- 아랫변 = 지평선(땅 윗면과 만남), 아래쪽은 불투명하게. 폭 512~1024, 높이 320~480 권장(작게 뽑혀도 됨 — 위가 모자라면 그림 맨 윗줄 색으로 이어 채움).
- **이음매가 맞지 않아도 됨**: 좌우를 뒤집어 이어 깔아서 이어지는 그림이 아니어도 티가 안 나요(대신 산 모양이 좌우 대칭으로 반복).
- 움직임: 걸을 때 아주 느리게(시차 0.05) 밀림.
- 해·구름도 그림 안에 그려 넣으세요(코드 해·구름은 꺼짐).

프롬프트 예:
```
Side-view pixel art landscape backdrop, same art style as the reference building:
thick dark brown outlines, chunky 2px pixels, 3-tone shading from top-left, muted warm palette,
evening sky with soft clouds on top, distant slate-blue mountains in the middle, olive green hills with a few pine trees at the bottom,
flat bottom edge, fully opaque, no buildings, no characters, no text.
```

## 따로 넣을 수도 (모두 선택, 있는 것만 바뀜)
| 파일 | 내용 | 시차 | 높이 권장 |
|---|---|---|---|
| `sky/bg_sky.png` | 하늘 (구름 띠·그라데이션 포함 가능, 해·구름 PNG 는 따로 얹힘) | 0.02 | 320~480 |
| `sky/bg_far.png` | 먼 산 | 0.08 | 128~192 |
| `sky/bg_mid.png` | 가까운 언덕 + 나무/바위 실루엣 | 0.18 | 96~160 |

## 만드는 규칙
- **가로로 이어져야 함**(왼쪽 끝 = 오른쪽 끝, 타일링). 폭 512~1024 권장.
- **아랫변 = 지평선**: 그림 맨 아래가 땅 윗면과 만남. 아래쪽은 땅에 가려도 되게 불투명하게 채우기(먼 산·언덕은 아래가 비치지 않게).
- **1:1 픽셀**(확대 없이 화면 1px = 그림 1px). 타일 64px 기준이라 건물(`buildings/town.png`)과 같은 도트 크기 느낌이어야 함. 건물이 2px 도트 단위이므로 **도트 크기를 2px 단위**로 맞추면 가장 잘 어울려요.
- **질감 기준 = 건물과 같은 PixelLab 설정**: 'Create images from style references'에 `buildings/town.png`(또는 `tools/ref/pixellab/town_building.png`)와 지층 타일(`tools/ref/pixellab/tiles/`)을 **스타일 레퍼런스로 함께** 넣어 같은 윤곽선 굵기·음영 단계로 뽑기. 윤곽선은 어두운 갈색/남색(순검정 X), 하이라이트는 위·왼쪽.
- **팔레트**: 건물의 갈색·돌회색·주황 불빛이 기준(`town.png` 에서 뽑은 대표색 #704830 · #503028 · #888890 · #201818). 하늘·산은 이보다 채도가 낮고 살짝 푸른 쪽으로 두어 건물이 앞에서 돋보이게.
- 저장 후 `npm run assets:manifest` → 새로고침.

## 확인 방법
1. 파일을 넣고 `npm run dev` → 마을 앞에서 좌우로 걸어 이음매가 보이는지, 시차로 밀리는지 확인.
2. 이음매가 보이면 그림 양 끝 5~10px 를 서로 맞춰 수정.
3. 안 쓰고 싶으면 파일만 지우면 코드 그림으로 돌아감.
