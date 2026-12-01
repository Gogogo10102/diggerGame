# CLAUDE.md — Deep Digger 작업 규칙

이 저장소에서 일하는 Claude(두 사람이 각자 쓰는 Claude Code 모두)가 먼저 읽는 파일입니다.
사람도 같이 읽어 두면 좋습니다. 결정의 이유는 `docs/decisions.md`, 할 일은 `docs/plan.md` 에 있습니다.

## 프로젝트 한 줄 요약
픽셀 아트 광산 게임(굴착소년 쿵 느낌). 웹 브라우저에서 바로 플레이, 모바일 터치 지원.
**Vanilla TypeScript + Vite**, 프레임워크 없음. 캔버스 2D로 그림. 백엔드 서버 없음(나중에 Supabase로 로그인·저장·랭킹).

## 명령어
| 명령 | 하는 일 |
|---|---|
| `npm install` | 처음 한 번 (vite, typescript 설치) |
| `npm run dev` | 개발 서버 → http://localhost:5173 (저장하면 바로 반영) |
| `npm test` | 빠진 import 검사(`tools/check-imports.mjs`) + 스모크 테스트 약 490개 (브라우저 없이 node로 게임 로직 검사) |
| `npm run typecheck` | 타입 검사 |
| `npm run build` | `dist/` 에 배포용 파일 생성 (Cloudflare Pages가 이걸 올림) |
| `npm run relay` | 멀티플레이 중계 서버(포트 8787). 방장 PC 에서 켬 → `docs/multiplayer-host.md` |
| `npm run host` | 방장용 한 번에 켜기: 중계 서버 + 게임 화면 + 터널 2개(cloudflared 필요), 주소를 보여 주고 Ctrl+C 한 번에 전부 끔 (`tools/host.mjs`) |
| `npm run assets:manifest` | `public/assets` 의 PNG 목록(manifest.json) 다시 만들기 |

**코드를 바꾸면 커밋 전에 반드시 `npm test` 를 돌리고 ALL_OK 를 확인하세요.**

## 폴더 구조
```
src/
  main.ts              게임 루프 시작점 (마지막 모듈 menu.ts 를 import)
  style.css            HTML 창/버튼 스타일
  game/
    core/   config(상수·타일 id) world(지도) player(P) stats state(S) sound(효과음 합성)
    art/    sprites(타일·광물 그림) itemIcons buildings assets(PNG 불러오기)
    data/   items recipes consumables progress(레벨·업적·칭호)
    systems/furnace cave floating(떠 있는 흙) collapseFx drops input town update
    render/ util(글꼴·기본 그리기) draw(월드·HUD) townUI(마을 창 4탭) minimap(미니맵·큰 지도)
    save/   config worldSave account transfer
    ui/     dom inventory overlay menu tune(움직임 조절판)
public/assets/         게임 그림 PNG + manifest.json
tests/                 harness.cjs(가짜 DOM/캔버스) smoke.cjs(테스트)
server/                relay.mjs(멀티플레이 중계 서버, 방장 PC 에서 `npm run relay`)
tools/                 build-test-html.mjs  make-manifest.mjs  make-sky.py  make-hires.py(+robot3d.py, mapart.py)  make-player.py  make-player-colors.py  make-pixellab-tiles.py  make-pixellab-ores.py  make-icons.py(+pixicon.py)  make-drill-icons.py(+drillart/)  make-buildings.py  make-signs.py  make-ui-kit.py
docs/                  plan.md decisions.md
```

## 꼭 지켜야 하는 규칙

1. **실행 순서 사슬(chain import)을 깨지 말 것.**
   모든 게임 모듈의 첫 import 는 `import "<바로 앞 모듈>";` 입니다. 원래 한 파일이던 코드라서
   위에서 아래로 실행되는 순서가 중요합니다(앞 모듈의 값을 최상단에서 바로 씀).
   순서: config → world → sprites → player → items → recipes → furnace → cave → floating →
   collapseFx → drops → itemIcons → consumables → buildings → stats → input → town → update →
   util → draw → townUI → minimap → save/config → progress → dom → inventory → worldSave → account → transfer →
   overlay → menu → multi → tune → main.
   - 새 모듈을 넣을 때: 들어갈 자리 앞 모듈을 import 하고, 뒤 모듈의 사슬 import 를 새 모듈로 바꿉니다.
   - `state.ts`, `assets.ts`, `sound.ts`(효과음) 는 사슬 밖(누구나 import 가능).
   - 증상: `Cannot access 'X' before initialization` 가 나면 순서 문제입니다.
   - **다른 모듈의 이름은 꼭 import.** 테스트 빌드는 한 파일로 이어 붙여서 import 를 빠뜨려도 통과하지만, 배포판은 `X is not defined` 로 게임이 멈춥니다(2026-11-29 `atPad`). `npm test` 맨 앞의 `check-imports.mjs` 가 잡아 줍니다.

2. **바뀌는 전역 값은 `S` 에.** 여러 모듈이 다시 대입하는 값(화면 상태, 타이머, 선택 탭 등)은
   `S.xxx` 로 씁니다(`src/game/core/state.ts`). 다른 모듈의 `let` 을 직접 바꿀 수 없기 때문입니다.
   한 번 만들고 속만 바꾸는 객체(P, 배열, Map)는 `export const` 로 두면 됩니다.

3. **최상단 이름은 프로젝트 전체에서 겹치지 않게.** 테스트 빌드가 모든 모듈을 한 파일로
   이어 붙이기 때문입니다. 모듈 안 지역 변수는 상관없습니다. `S.xxx` 의 이름도 최상단 이름과 겹치면 안 됩니다
   (테스트 빌드가 S 의 값들을 전역 이름으로도 꺼내 둠).

4. **`// @ts-nocheck` 는 하나씩 지워 나가는 중.** 옮겨 온 코드라 타입이 없습니다.
   파일을 크게 손볼 때 그 파일의 nocheck 를 지우고 타입을 붙이는 걸 권장(필수 아님).
   새로 만드는 파일에는 nocheck 를 쓰지 마세요.

5. **주석과 UI 문구는 한국어.** 주석은 "왜"를 짧게.

6. **게임 숫자를 바꾸면** (가격, 확률, 경도, 연료 등) 테스트의 기대값도 같이 확인하고,
   `docs/decisions.md` 의 "밸런스 메모" 에 한 줄 남깁니다.

7. **세이브 형식을 바꾸면** 옛 세이브도 읽히게(없는 필드는 기본값) 하고 테스트를 추가합니다.

8. **맵은 32x32칸 구역 단위로 '다가가면' 만들어집니다** (`core/world.ts`). 아직 안 만든 구역은 전부 0(빈칸)이라
   그대로 읽으면 굴로 착각합니다. 플레이어에서 먼 칸을 읽거나 쓰기 전에는 `ensureRect`/`ensureAround` 로 먼저 만드세요
   (먼저 써 두면 나중에 구역이 만들어질 때 덮어써짐). 맵 전체를 훑는 반복문은 쓰지 말고 플레이어 주변 창만 계산합니다.
   구역 모양은 (시드, 위치)로만 정해지므로 생성 규칙(`baseCell`, `chunkFeatures`)을 바꾸면 기존 월드의 안 판 곳 모양도 바뀝니다.
   새 지형 요소를 넣을 때는 기존 광맥과 **다른 난수**(hash32 의 salt)를 써야 기존 광맥 배치가 그대로 유지됩니다(동굴이 그 예).
   빈칸은 두 종류: `natAir`(처음부터 빈 자연 동굴) / `dugAir`(플레이어가 판 칸). 떠 있는 흙 낙하는 판 칸 기준으로만 계산합니다(지반 붕괴는 없앰).
   테스트에서 굴을 직접 만들 때는 `WGEN.caveOff = true` 로 자연 동굴을 끈 월드를 씁니다(tests 의 login 이 기본으로 끔).

- **동굴 탐험(2026-12-02)**: `world.ts` 의 `planCaves`(WGEN.plan)가 길·바위 띠·세로 굴·보스 방·몬스터 자리를 시드로 설계, `systems/combat.ts`(몬스터·자동 사격·보스·전리품)가 `main.ts` 에서 `update` 바로 뒤에 `updateCombat` 로 불림, 그리기는 `render/drawCombat.ts`(사슬 밖).
  테스트는 `WGEN.caveOff = true`(옛 무작위 동굴)가 기본이라 새 설계를 볼 때는 `WGEN.caveOff = false; genWorld(seed)` (tests [106]~[109]). 새 파일 combat·drawCombat 은 아직 `@ts-nocheck`(지워 나갈 것).

## 글꼴 · UI 규칙
- **글꼴 파일은 게임에 같이 올림**(`public/assets/fonts`: neodgm.woff2 · Galmuri11.woff2 + 라이선스, 2026-11-27). util.ts 가 FontFace 로 불러옴(CDN 안 씀 → 막힌 곳·테스트 화면에서도 같은 모양).
- **돈은 원**: `won(n)`(config.ts) → "9만 5천원" · "9만 8,089원" · "4,200원". `$` 쓰지 않기.
- 글자 크기는 **12 / 16 / 32px 만** 씁니다. 12px = 갈무리11, 16·32px = Neo둥근모. 도트 글꼴은 설계 크기의 정수배가 아니면 흐려집니다.
  캔버스는 `txt(글, x, y, 색, 크기)` 를 쓰면 자동으로 가까운 단계에 맞춰집니다. 글자 폭을 잴 때는 `setFont(크기)` 후 `measureText`.
- 도트 그림은 `drawPx(그림, x, y, 칸크기)` 로 정수 배율로만 키웁니다(1.5배 금지).
- **굴 가장자리**는 `draw.ts` 의 `wangEdge` 가 PixelLab 타일셋(Wang 시트 `tiles/wang/<지층>.png`)의 가장자리 칸을 그대로 그립니다(윗면 풀·돌 윗단·옆 테두리·천장 그늘).
  **블록 모양은 바꾸지 않음**: 판 칸 옆 흙도 네모 그대로, 검은 윤곽선·깎기 없음(2026-11-25). 시트는 꼭짓점 기준이라 한 칸을 4조각으로 나눠 그림.
- **UI 스타일 = 철판**(레퍼런스 MENU 판): 숯색 판(`SY.body`) + 검은 테두리 + 회색 철판 머리띠·버튼(모서리 리벳) + 노란 경고 줄무늬. 색은 `render/util.ts` 의 `SY`·`MT`.
  제목 글씨는 주황 그러데이션 + 굵은 검은 테두리: 캔버스 `titleTxt`, HTML 창 `h2`(el 이 안쪽 `span.tt` 로 감쌈).
- **버튼 = 회색 철판, 뜻은 왼쪽 작은 색 띠 + 글자**: 초록 진행·구매 / 파랑 저장·정보 / 주황 설정·메뉴 / 빨강 닫기·뒤로·삭제 / 띠 없음 = 못 누름.
  캔버스는 `uiBtn`(kind: go·plain·gold·danger·steel) 또는 `btnPx` + `btnTxt`(진한 파인 글씨), HTML 창은 `mkBtn(글, 함수, "pri"|"info"|"back"|"del"|"off")` (없으면 주황).
- **전체화면**(2026-11-29): 메뉴·설정의 [전체화면] 버튼(`fsButton`) = Fullscreen API, 아이폰은 '홈 화면에 추가' 안내(`renderFullscreenHelp`). 홈 화면 앱용 `public/manifest.webmanifest`·`public/icons/`·index.html 메타. 앱으로 열면 아래 안전 영역만큼 캔버스를 줄임(`safeBottom`, util.ts).
- **미니맵·깊이 막대는 켜고 끌 수 있음**: 메뉴 버튼 아래 지도 버튼(누르면 토글, PC 는 N 키). `miniOn(vw)`(draw.ts) — 저장값(`S.miniOn`, settings.miniOn)이 없으면 휴대폰 세로(터치 + 폭 600 미만)는 끔.
  터치 화면 도움말 띠는 눌러서 닫음(`S.helpRect`). 둘 다 누르면 조작(드래그)이 시작되지 않게 input.ts 에서 먼저 처리.
- **양 표시는 칸 막대**(`segBar`): 연료·화물·경험치·단계·소리 크기. 아이콘은 막대 왼쪽 끝에 겹침.
- **큰 화면 UI 배율**: 마을 창은 `townScale`(draw.ts)로 2배/1.5배 키워 그리고 누른 자리도 나눠 맞춤(`S.townU`). 창 함수는 나눈 화면 크기를 받으니 배치는 그대로 짜면 됨. HTML 창은 style.css 의 zoom.
- **마을 창 UI 부품 = PixelLab**(2026-11-27): 'Create UI'로 한 장에 뽑은 시트 `tools/ref/pixellab/ui/kit.png`(256x256, 배치표 = make-ui-kit.py 의 `LAYOUT`)
  → `python3 tools/make-ui-kit.py` 가 투명 바탕으로 떨어진 덩어리를 찾아 가까운 배치 이름으로 잘라 `ui/kit/<이름>.png`(1배) 13개: window·row·row_on·tab·tab_on·btn·btn_off·slot·slot2·detail·close·price·bar. 버튼에 박힌 글자는 도구가 지움.
  townUI.ts 의 `kit(이름, x, y, w, h)` 가 9조각으로 그림(모서리 그대로, 변·가운데는 되풀이해 깔기 → 리벳이 늘어나지 않음, 여백 `UIK_IN`). 그림이 없으면(테스트·불러오기 전) 예전 철판 그림(`kitOn()` 거짓).
  HTML 창(인벤토리·메뉴·설정 등)도 같은 부품: 불러오면 `<html class="kit">` + CSS 변수 `--k-<이름>`(assets.ts) → style.css 의 `.kit #ov …` 가 border-image 9조각으로.
  줄 안 글 두 줄(이름 16 + 설명 12)은 `rowText()`: 줄 판 안쪽이 낮으면 한 줄로(테두리 위로 글자가 안 올라가게), 오른쪽 끝 여백 `ROW_PAD()`.
  창 = window, 위 탭·왼쪽 분류 = tab/tab_on, 목록 줄 = row(고른 줄은 노란 테두리), 아이콘 칸 = slot, 버튼 = btn/btn_off + 왼쪽 색 띠(뜻) + 흰 글씨, 닫기 = close. 같은 배치로 다시 뽑아 kit.png 만 바꾸면 그대로 적용.
- **용광로 창 = 마인크래프트 화로처럼**(2026-11-27, `drawFurnaceModal`): 위 = 만들 주괴 고르기 가로 칸 5개(원석 → 주괴, 가능 개수, ←→·↑↓) ·
  가운데 = 화로 판 [넣은 원석 칸 + 개수] / 불꽃(`furnaceFlame`, 재련 중이면 흔들림) / [석탄 칸] → 진행 화살표(`furnaceArrow`) → [나온 주괴 칸 + 보유 개수], 오른쪽에 상태·대기열 칸 ·
  아래 = 넣기 1개/5개/최대·비우기·강화. 좁은 화면(휴대폰 세로)은 화로 아래에 상태·대기열, 낮은 화면(가로)은 칸·화로를 작게(`low`).
- **상점 = 카드(시안 B, 2026-11-27)**: 넓은 화면 + UI 부품이 있으면 `drawShopModal` 이 위 분류 아이콘 띠 · 장비 큰 카드 4장(`SHOP_CARDS`, 5개짜리 분류는 5장: 아이콘 칸 · 이름 · 능력치 값 + 지금보다 좋으면 초록 차이 · 구매/장착/장착 중/잠김 버튼) · 아래 안내 띠 + 쪽.
  **상점 탭 = `SHOP_TABS`(consumables.ts, 2026-11-28) 9개**: 곡괭이·백팩 로켓·톱니·탱크·화물·엔진·구동계·기타(특수 레벨 장비 + 조명)·소모품. 장비 칸 분류 `CATS` 는 그대로 두고 상점에서만 묶음 → 카드 능력치는 아이템의 `SLOT_OF[id]` 로. 로봇 본체는 상점에 없고 **차고에서 E 로 구매**(`toggleMech`, 안내 버튼 '로봇 사기 · 15만원').
  상점 분류 아이콘 = `ui/tab/<분류 icon 키>.png`(PixelLab 시트 `tabs.png` → make-pixellab-items.py 의 `TAB_PICKS`, `CAT_IMG`·`catIcon()`). 아이템·HUD 아이콘(`ui/icon`)과 따로라 서로 안 바뀜. 소모품(`fuelcan`)은 다이너마이트 묶음(시트 `tabs2` #1).
  소모품 탭 '내 가방'은 3칸씩 넉넉히(칸 사이 10, 판 테두리 18 띄움).
  **카드는 한 화면에 4장, 나머지는 옆으로 밀기**(2026-11-28, 쪽 넘기기 없음): 끌기(`S.shopDrag`, input.ts)·휠·아래 띠 < > 로 한 장씩(`shopScrollBy`), 목표 `S.shopScroll`·그리는 자리 `S.shopScrollV`(부드럽게 따라감), 키보드로 고른 카드는 보이게 밀림.
  카드·목록에 번호(키캡)·'구매'·'잠김' 글자 없음 → 버튼에 가격만(못 사면 꺼진 버튼), 가진 것은 장착/장착 중. 숫자키 구매도 없앰(Enter).
  좁은 화면(UI 폭 560 미만 = 휴대폰 세로)이나 부품이 없으면 예전 목록(`drawShopList`).
  **소모품 탭 = 살 것 칸 + 내 가방**(2026-11-28, `shopConsGrid`·`bagPanel`): 사면 아이콘이 가방 칸으로 날아 들어가고(`S.shopFly`, 0.42초) 그 칸이 통 튐(`S.bagPop`). 가방 칸 순서 = 단축 슬롯 1~8.
  낮은 화면(휴대폰 가로)은 가로 줄 2열, 휴대폰 세로 목록은 아래에 가방 띠.
- **방치형 개편(2026-11-29)**: 지층마다 **그 지층 광물만** 나옴(world.ts `ORE_GEN`, 지층 시작~끝). 한 번 캐면 여러 개(`oreYield`, stats.ts): 기본 개수 `TILE[id].yield`(석탄 10 → 별 조각 0.5) × (1 + 행운 × `LUCK_K`(1)), ±25%. 값은 지층마다 약 4배(석탄 8원 ~ 별 조각 60만원) → 큰 숫자는 `cnum`(1.2만·3.4억).
  **화물 = 칸 × 칸당 쌓기**(`STAT.cargo` 칸 · `STAT.stack`, 화물 장비 fx `{cargo, stack}`: 6칸×200 ~ 30칸×2000만). `cargoAdd`·`cargoRoom`·`cargoUsed`. 넘치면 바닥에 떨어짐.
  **플레이 화면 아래 가운데** = 화물 칸 줄 + 단축 9칸(`drawHotbar`·`hotLayout`, draw.ts), 캐면 그 칸이 튀고 "+n"(`S.cargoPop`·`S.cargoGain`).
  **화물량 표시는 없앰**(2026-11-30): 왼쪽 위 상태 카드의 화물 막대·칸 줄 위 "화물 n/m칸" 글자 삭제(양은 칸 줄 자체와 인벤토리·창고에서 봄). **아래 칸 크기** = 설정의 [아래 칸 크기] 작게/보통/크게(`S.hotSize` 0/1/2, 세이브 `settings.hotSize`, 없으면 보통): 작게 칸 32·그림 24, 보통 칸 36~48(폭에 맞춤)·그림 32, 크게 칸 72·그림 64(정수 2배라 도트가 안 뭉개짐 · 폭이 모자라는 폰 세로는 보통으로). 화물 칸 줄과 단축 칸이 함께 바뀜(`hotLayout`의 `sz·isz·cs·ci`).
  **인벤토리**(inventory.ts): PC = 시안 A(왼쪽 장비·초상, 오른쪽 화물/창고/주괴 9열 칸 + 단축 칸), 휴대폰(폭 600 미만) = 시안 D(5열, style.css @media). 패널은 `.pnl.inv`(overlay.ts 가 root 의 inv 클래스를 옮김).
  **창고 = 마을 창 첫 탭**(2026-11-30 HTML 창 → 캔버스 탭, `S.state === "store"` · `drawStorageModal`(townUI.ts) · 동작 `storeAct`·`storeList`(inventory.ts) · `openStorage(collect)`): 위 일괄 버튼 4개 · 화물 칸 | 창고 칸(넘치면 ▲▼·휠로 밀기, `S.stoScroll`) · 아래 고른 칸 상세 + 버튼. 탭 줄 자리가 상점·제작과 같고 [ ] 로 오감. 키: 방향키 고르기 · Enter 보관/꺼내기 · Space 팔기 · B 모두 보관 · F 창고 모두 팔기. [자동 채굴기]는 HTML 창(`renderMiners`)을 열고 [창고로]로 돌아옴. 캐 온 것은 [보관]을 눌러야 창고로(자동으로 안 옮김). 화물에서 바로 팔거나 창고에서 팔기. 창고는 칸 무제한.
  **자동 채굴기**(town.ts `minerRate`·`minerCost`·`minerCollect`, 세이브 `player.miners`·`minerAt`·`minerFrac`): 가 본 지층마다 하나, Lv.1~100(Lv.1 = 10초에 1번, `MINER_DIGS` 360/시간 × Lv), 그 지층 광물이 시간마다 쌓임(꺼 둔 동안도 최대 `MINER_CAP_H` 8시간) → [받기]로 창고에. 1개 미만 조각은 `P.minerFrac` 에 남겨 다음 받기에 더함. 창은 열어 둔 동안 1초마다 쌓인 수를 다시 셈. 지나온 지층 광물은 이걸로 모음.
  제작 재료 광물 개수는 크게(예전 × yield × 4). 용광로는 원석 10개 → 주괴 1개.
- **경제(2026-11-28 개편, 값은 위 방치형 개편으로 다시 바뀜)**: 광물 값 10배(석탄 60 ~ 미스릴 6천원), 장비 3천원(철 곡괭이) ~ 120억원(로봇 부품·탱크·화물 8단계). 소모품·제작비·업적 보상·용광로 강화도 같이 올림.
  **특수 = 레벨 장비**(items.ts `LV_MAX`·`itemLv`·`lvCost`·`reqMet`, 세이브 `player.lv`): 사면 Lv.1, 또 사면 레벨 업(값 = 산 값 × 1.04^Lv, 앞 두 자리), Lv.100 이면 같은 줄 다음 장비가 열림.
  세 줄: 골드(감정사 고글 → 시장 분석기 → 경매 계약서 → 황금 거래 허가증, 레벨당 +2/3/4/5%, **장비끼리 곱함**) · 행운(행운 안테나 → 클로버 수신탑 → 보석 행운탑, +1/2/3%, 1 넘으면 여러 개 `oreYield()`) · 연비(연비 개선기 → 냉각 코어 → 초전도 배선, 0.2%).
  늘 켜져 있음(끼고 빼기 없음). 카드 설명은 대충("골드 획득량 증가", `lvDesc`) + Lv 막대.
  **기타 탭은 줄마다 지금 단계 한 장만**(2026-11-30, `shopIds`·`shopCat`): Lv.100 이면 [강화 · 가격] = 같은 줄 다음 장비(`lvNext`)를 삼(효과는 쌓임). 상점 코드는 `SHOP_TABS[i].ids` 대신 `shopCat(i).ids` 를 쓸 것.
  **용광로는 실제 시각 기준**(2026-11-29, `furnaceTick`): `furnace.at`(세이브에 들어감)부터 지난 시간 × 속도만큼 대기열을 한꺼번에 처리 → 다른 창·탭 숨김·게임 끔 동안에도 진행, 다시 켜면 밀린 만큼. main.ts 가 어느 창이든 매 프레임 `updateFurnace` 를 부름. 테스트의 게임 안 `Date.now` 는 가짜 시계(`run`·`wait(ms)`).
  **용광로 제련 성공률**(furnace.ts): 주괴 값 = 재료 × `BAR_MULT`(4), 대신 `BARS[k].rate`(구리 70% ~ 미스릴 40%) 확률로 성공, 실패면 재료만 날아감. 숙련(`furnace.skill`, `SKILL_COST`) = 돈 + 주괴로 +5%p씩(최대 95%, K 키·성공률 버튼).
  어림 계산 `python3 tools/econ-sim.py`(가장 싼 업그레이드부터 사는 플레이어가 몇 번 왕복에 무엇을 사는지). 콤보는 없앰.
- **로봇 부품은 로봇을 산 뒤에만 보임**(2026-11-28): 상점 탭 톱니·탱크·엔진·구동계(`SHOP_TABS[i].robot`), 제작 톱날·동력·외장(`RECIPE_CATS[i].robot`), 가방 장비 칸(`ROBOT_CATS`·`catOpen`, items.ts).
  보이는 탭 번호 = `shopTabs()`·`craftTabs()`(consumables.ts, 맨 끝 = 판매). `S.shopTab`·`S.craftTab` 은 전체 목록 번호 그대로, 숨은 탭이면 `fixTab`, 옆 탭은 `stepTab`. townFrame 분류에 `k`(원래 번호)를 주면 누른 자리가 그 번호로.
- **산소**(2026-11-28 체력 → 2026-11-29 산소, update.ts): 값은 이름 그대로 `P.hp`(세이브 `player.hp`) · 최대 `maxHp()` = 산소통 장비 칸 값(안 끼면 `HP_BASE` 100, 장비 칸 `hp`).
  **땅속에 있으면 줄어듦**: 초당 `o2Rate()` = `O2_DRAIN`(0.45) × (1 + 깊이 m / `O2_DEPTH`(300)), 로봇은 × `O2_MECH`(0.4). 기본 100 이면 얕은 곳 약 3분 · 450m 약 1분 반 · 1900m 약 30초. 25%(`O2_LOW`) 아래면 경고(말 + `sfx("warn")`). 지상에서 초당 `TOWN_HEAL`(25)로 참.
  피해도 산소를 깎음: `hurt(n, 왜)` 0.6초 무적 · 빨간 테두리, 로봇에 타고 있으면 `ROBOT_ARMOR`(40%)만. 낙하 = `S.fallTop` 부터 사람 `SAFE_FALL`(6칸)·로봇 `SAFE_FALL_MECH`(12칸) 넘으면 칸당 `FALL_DMG`(5) · 폭발 `BLAST_DMG`(35) · 가스 속 사람 `GAS_HP`(초당 6). 0 이면 `faint()`(화물 잃고 마을).
  산소통 6단계 `o2_1~6`(150 ~ 900, 상점 '기타' 탭) · 소모품 산소 캔(id `medkit` 그대로, 50%, 단축 8번). HUD 맨 위 줄 공기 방울 막대(`ICON.o2`, `SEG_COL.hp` 하늘색).
  테스트는 login 에서 `S.o2Off = true`(땅속에 오래 있어서) → 산소 테스트는 [53] 에서만 켬.
- **사다리 없앰**(2026-11-29): 새 광부는 처음부터 **낡은 백팩 로켓**(`rocket0`, 추진 0.55, 0원 · 상점에서 못 삼, `START_ROCKET`)을 가짐 → 초반에도 날아서 올라옴. 옛 세이브도 받고, 가진 사다리는 250원씩 돌려줌.
  단축칸은 8칸(7 귀환서 · 8 산소 캔). 옛 월드에 깔린 사다리 칸(타일 19)은 그대로 타고 오르내림(놓는 코드만 지움).
- **텔레포터 = 한 쌍의 패드**(2026-11-28, update.ts, 제작 '이동' 6단계 `tele1~6`, 효과 `tele` = 땅속 패드 최대 m: 200·500·900·1400·2000·2400, 내구도 `TELE_DUR` 20~50): 재료는 앞 단계로 갈 수 있는 깊이의 새 광물. 로봇 없이도 씀.
  지상(광산 터 땅 위)에 하나(`a`), 땅속(최대 깊이까지)에 하나(`b`) 깔면 이어짐 → 패드 앞(`atPad()`)에서 [E]·이동 버튼(`S.promptBtn`)으로 반대쪽 패드로(`useTele`).
  깔기·옮겨 깔기는 T 키·HUD 버튼 → 창(`renderTele`, menu.ts) → `placeTele`(서 있는 칸, `teleCanPlace` 가 지상/땅속을 고름). 내구도: 깔기 `TELE_PLACE`(2) · 이동 1(`teleWear`), 0 이면 부서져 사라짐 → 다시 제작.
  **한 번에 하나만**(`teleId()`). 상태 `P.tele = { dur, a: {c, r}|null, b: {c, r}|null }`(세이브 `player.tele`, r = 패드가 놓인 칸), 만든 적 있는 제작 장비 `P.made`(부서진 텔레포터도 다음 단계 선행 조건으로 인정). 그림 = PixelLab 시트 `tele.png` → 단계마다 `items/tele<n>.png`(패드도 그 단계 그림을 키워 그림) · `ui/icon/tele.png`(HUD 버튼) · `ui/tab/craft_tele.png`.
- 마을 창(상점·제작·용광로·판매)은 `render/townUI.ts` 의 공용 틀 `townFrame(…, 분류목록, 고른분류, 분류동작)` 을 씁니다.
  "왼쪽 분류 → 오른쪽 목록(줄마다 버튼)" 흐름을 지켜 주세요. 상세 칸이 필요하면 `townFooter`.
- **움직임 숫자 = `update.ts` 의 `MOVE`**(걷기 속도·출발/멈춤 시간·걷기 한 바퀴 거리·공중 조작·중력·로켓/추진). 출발·멈춤은 '최고 속도까지 걸리는 초'로 적음. 지금 값은 2026-11-25 조절판으로 고른 것(사람 속도 80·로봇 125, 중력 560 등).
  **점프는 없앰**(2026-11-30): ↑ 를 누르는 동안 백팩 로켓(땅에서도 바로 뜸, 로켓이 없으면 못 낢). 추진 가속은 적어도 중력 + `LIFT_MIN`(장비가 약해도 떠오름). 추진 중엔 땅에 붙어 있어도 로봇 점화 그림.
  **조절판**(`ui/tune.ts`): 주소 끝 `?tune` 또는 ` 키 → 슬라이더로 바로 바꿔 봄, 바꾼 값은 그 브라우저에만(조절판을 열 때만 적용), [값 복사]로 받아 `MOVE` 기본값에 확정.
  발소리·발먼지는 걷기 그림에서 발이 닿는 장(`STEP_AT`)에 맞춰 `footsteps()`, 로봇은 쿵 + 화면 아래로 살짝(`S.stepBumpT`, `MOVE.mShake`). 빠르게 가다 반대로 틀면 `skidDust()`.
- **장비 칸**(2026-11-25): 곡괭이·로켓·드릴·탱크·화물·엔진·궤도·조명은 분류(`cat.slot` = 능력치 키)마다 **하나만** 끼고, 효과는 그 장비의 **고유 값**(items.ts, 예: 금 곡괭이 `pick: 1.6`)이 곧 능력치. 안 끼면 `SLOT_BASE`(stats.ts).
  낀 것 `P.eq[분류 icon] = id | ""`(세이브 `player.eq`, 기록 없는 칸은 가진 것 중 가장 높은 단계). 특수·제작 장비는 낀 값에 더하는 보너스, 하나씩 끼고 뺌(`P.off`).
  판단은 `worn(id)`·`slotItem(cat)`, 바꾸기는 `equipSlot(cat, id|null)`·`equipToggle(id)`, 새로 사면 `equipNew`. 상점 줄 버튼: 구매 → (가진 것) 장착 → 장착 중. 인벤토리 장비 칸을 눌러도 고름. 화물이 넘치면 작은 화물칸으로 못 바꿈. 로봇 본체는 대상 아님(`EQUIP_FIXED`).
  효과 글 `fxText(fx, slot)`: 장비 칸 값은 "곡괭이 채굴력 1.6", 보너스는 "+0.8"(판매가·행운·연비만 %).
- **캐는 이펙트(파편)**(2026-11-30, stats.ts `chips(c, r, id, n, power, dir, kind)`·`faceN(dir)`): 파는 방향(`down`/`up`/`left`/`right`)의 **바깥 면**에서 부채꼴로 튐(아래를 파면 위로, 위를 파면 아래로, 옆을 파면 플레이어 쪽으로). `kind` = `tick`(드릴 갈리는 중, 가루 위주) · `hit`(곡괭이 한 번) · `break`(칸이 부서짐, 큰 덩이) · `boom`(폭발, 사방).
  모양 `q.shape`: `grain` 가루(공기에 걸려 느려짐 `q.drag`) · `chunk` 덩이(밝은 윗·왼쪽 `q.hi` / 어두운 아랫·오른쪽 `q.lo` + 그림자, 바닥에서 튀고 옆 벽·천장에 부딪힘) · `spark` 단단한 돌(12·13·16)에 튀는 노란 불꽃줄 · `glint` 광물이 제 색으로 반짝이며 떠오름. 모양 없는 `spawn()` 파티클(폭발·보물 등)은 예전 네모. 먼지(`puff`)도 같은 바깥 방향으로 피어오름. 그리기는 draw.ts 파티클 루프.
- **지상 배경 = 마을 건물 톤**(2026-11-30, sprites.ts `SKY`·`SKY_SPAN`·`HILLS`·`PINE`, draw.ts 하늘 구간): 건물 그림의 따뜻한 갈색·돌회색에 맞춰 해질녘 색. 하늘 띠는 **지평선(`surfY`)에서 위로** 크림 → 청회색으로 바뀜(`SKY_SPAN` 560px, 더 위는 맨 위 색) · 먼 산(슬레이트 청회색) · 가까운 언덕(탁한 올리브) + 능선 소나무 실루엣 · 지평선 안개 · 해 번짐. 해·구름 PNG 는 `tools/mapart.py` 의 `sun_img`·`cloud_img` 색을 바꾸고 `python3 tools/make-sky.py && npm run assets:manifest` (make-hires.py 는 타일까지 덮어써서 쓰지 말 것). 미니맵 하늘색 `MAP_SKY` 도 같이.
- **멀티플레이 준비**(2026-12-01, `docs/multiplayer.md`): 친구끼리 최대 4명 · 방장 PC 중계 서버. **게임 중 월드 변경은 `setTile(i, v)`(world.ts)로** 쓸 것(직접 `tiles[i] =` 하면 멀티에서 다른 사람에게 안 알려짐. 월드 생성·불러오기는 예외). 다른 사람 상태는 `core/remote.ts`(`REMOTE`·`remoteSet`·`remoteStep`, 사슬 밖)에만 두고 내 몸은 `P` 그대로. 헬멧 색 4벌 `player/body_<1~3>.png`·`rocket_<1~3>.png` 는 `python3 tools/make-player-colors.py`(make-player.py 를 다시 돌린 뒤에 돌릴 것). 이름표 `nameTag`(draw.ts), 내 이름 `S.myName`·`S.myCol`.
  **접속**(2026-12-01, `ui/multi.ts` = menu 뒤·tune 앞 사슬, 메뉴 [친구와 같이 하기] = `S.mpOpen`): `mpConnect(주소, 방코드, 만들기?, 이름)` → 중계 서버(`server/relay.mjs`, 의존성 없는 WebSocket)에 join → `welcome`(내 id·헬멧 색·방장)·`join`·`leave`·`host`·`st`(상태, 초당 30번 `mpTick`, 받는 쪽은 속도로 0.2초까지 앞질러 그림, main.ts 가 매 프레임 부름)·`err`. 받은 `st` 는 `remoteSet`. 초대 링크 `?room=ABCD&srv=wss://…` 는 로그인 뒤 접속 창을 한 번 띄움(`S.mpInvite`). 테스트는 하네스의 가짜 소켓(`t.sockets`)과 진짜 서버 테스트(`tests/relay.cjs`, `npm test` 맨 앞). **`import { a as b }` 는 테스트 빌드가 못 읽음** → 별칭 import 쓰지 말 것.
- **효과음**: 새 동작을 넣으면 `sfx("이름")` 도 같이 (`core/sound.ts` 의 목록에서 고르거나 추가). 테스트 환경에선 소리 없이 지나감.

## 그림(에셋) 다루는 법
- 게임은 그림을 코드로도 그리지만, `public/assets/<경로>.png` 가 있으면 그 파일로 **덮어씁니다**
  (`src/game/art/assets.ts` 의 `assetTable()` 이 경로 ↔ 그림 연결표).
- 그림 수정: PNG 를 편집기(Aseprite, Piskel 등)로 고쳐 같은 경로에 저장 → 새로고침. 크기는 바뀌어도 됨.
- 새 그림 추가: PNG 저장 → `assetTable()` 에 경로 한 줄 → `npm run assets:manifest`.
  manifest.json 에는 파일마다 내용 지문이 있어서, 그림을 고치면 주소(`?v=지문`)가 바뀌어 브라우저가 예전 그림을 쓰지 않습니다.
  그림을 고친 뒤에도 `npm run assets:manifest` 를 돌리세요(`npm run build` 는 자동으로 돌림).
- **크기 기준:** 타일 T=64px, 캐릭터(드릴 로봇)는 몸통 48px(드릴·안테나 포함 120x120). 충돌 상자는 24px 그대로. 확대 배율은 0.5 단위만(도트가 정수).
  속도·중력처럼 px 단위 숫자는 타일 32px 시절 값 × `PX`(=T/32) 로 써서, 한 칸 지나는 데 걸리는 시간이 타일 크기와 상관없게 합니다.
- **고해상도(1:1):** `public/assets` 의 그림은 화면 1px = 그림 1px 로 그립니다. 타일·땅속 광물 64x64, 광물 아이콘·주괴·아이템·화면 아이콘 32x32,
  떨어진 광물 24x24, 해 64, 구름 80x32, 캐릭터 부품 120x120, 건물은 예전 도트의 4배 크기. (코드로 그린 대체 그림은 16px 도트 × AS)
  - 그리는 쪽은 크기를 정해서 그리므로 그림 크기와 상관없음. 작게 줄일 때는 `blit`(util.ts)·`drawPx` 가 부드럽게 줄임.
  - 건물 PNG 는 폭 160px 이하면 도트 원본(×AS), 넘으면 고해상도(1:1). 불빛 자리 `BLD_FX` 는 도트 원본 좌표 그대로.
  - 땅속 광물 반짝임 자리는 고해상도 그림이면 `ORE_HI_SPARK`(make-hires.py 의 `ORE_HI_SLOTS` 와 짝).
- 경로 규칙: `ores/icon/<광물id>.png`(인벤토리 아이콘), `ores/world/<id>_<변형>.png`(땅속 광물),
  `ores/drop/<id>.png`(바닥에 떨어진 것), `bars/<cu|fe|ag|au|mi>.png`(주괴), `items/<아이템id>.png`,
  `ui/icon/<이름>.png`, `tiles/...`, `buildings/...`, `sky/...`,
  `signs/mine.png`(광산 입구 표지판), `signs/tab_<탭>_<on|off>.png`(마을 창 탭 이름).
- **건물에는 이름 글자를 쓰지 않고 그림 속 로고(아이콘 배지)만 넣습니다.** 탭 이름도 글꼴 대신 그림.
- **마을 건물은 한 채**(2026-11-25): 상점·제작소·용광로·판매를 합침(`BUILD_COLS = [[2, 6]]`, `B_SHOP = B_CRAFT = B_FURN = 0`, 광산 터 `MINE_COL = 13` = 차고 바로 뒤. 예전 22 에서 당겨 남는 마을 땅(못 파는 기초석)을 줄임).
  들어가면(E·버튼, `openTown()`) 광물을 싣고 왔으면 판매 탭, 아니면 상점 탭 → 마을 창 4탭으로 오감. 차고(`GARAGE` 7~10칸)는 따로.
- **로봇 차고**(2026-11-25): PixelLab 원본 `tools/ref/pixellab/garage_basic.png`·`garage_up.png`(128px) → make-pixellab-building.py 가 같은 상자로 잘라 2배 → `buildings/garage_0`(기본)·`garage_1`(업그레이드) + 문 구멍 셔터 `buildings/shutter.png`(도구가 문틀 색으로 그림).
  문 자리 `GARAGE_FX`(buildings.ts, 도구 출력값). 로봇 장비(드릴·엔진·궤도)를 `GARAGE_UP_N`(6)개 이상 사면 업그레이드 그림(`garageLv()`).
  셔터는 로봇을 샀고 지상에서 차고 가운데 2.5칸 안이면 위로 말려 열림(0.45초, `S.garDoor`, `sfx("shutter")`), 멀어지면 닫힘. 세워 둔 로봇은 문턱 위, 셔터 뒤에 그림.
  그림 = PixelLab 원본 `tools/ref/pixellab/town_building.png` → `python3 tools/make-pixellab-building.py` 가 잘라 2배로 → `buildings/town.png`(1:1).
  그림 아래 끝(돌 기단 밑)이 땅 표면 → 건물은 기단째 땅 위에 섬. 화덕 불빛·굴뚝 연기 자리는 `TOWN_FX`(그림 크기가 같을 때만), 창문 불빛은 `windowMask`.
  예전 세 건물 그림(`make-buildings.py`, `BLD_FX`)은 쓰지 않음. 표지판·탭은 `tools/make-signs.py`.
- 광물 id: 2 구리, 3 철, 4 금, 5 다이아, 6 석탄, 8 은, 9 에메랄드, 10 루비, 11 미스릴.
  **새 광물(2026-11-28)** 20 석영 · 21 호박 · 22 자수정 · 23 사파이어 · 24 흑요석 · 25 화염석 · 26 수정 결정 · 27 오팔 · 28 아다만트 · 29 고대 호박 · 30 공허석 · 31 별 조각(지층마다 1~2개, 120원 ~ 200만원).
  표시 순서는 `ORE_ORDER`(config.ts, 값 순) → 통계 `ORE_IDS`·판매 `SELL_KEYS`·화물 칸. 분포는 world.ts `ORE_GEN` 의 `v2` 줄: 광맥은 **다른 난수**(salt 0x0e2a)로 따로 만들어 기존 광맥 배치는 그대로.
  `TILE[id].fragile`(호박·오팔·고대 호박) = 약한 광물: 로봇 톱니·폭발에 부서져 아무것도 안 남음(`shatterOre`, update.ts) → 사람 곡괭이로만.
  아이콘·떨어진 그림 = PixelLab 시트 `ores2.png`(석영~화염석)·`ores3.png`(수정 결정~별 조각) → make-pixellab-items.py 의 `ORE_PICKS`. 땅속 알갱이는 make-pixellab-ores.py(`NEW_GEMS` 는 결정 모양). PNG 가 없을 때의 대체 그림 = 닮은 광물 모양(`ORE_SHAPE_OF`)을 제 색으로.
- **드릴 아이콘**(`items/<드릴 id>.png` 15개 + `ui/icon/drill.png`)은 `python3 tools/make-drill-icons.py` (확정 도안 v2, 등급 4 × 진화 4 중 고른 표는 파일 안 MAP).
- **원석 아이콘·떨어진 광물·주괴 = PixelLab**(2026-11-28): 시트 `ores.png`(원석 8)·`bars.png`(미스릴 원석 + 주괴) → make-pixellab-items.py 의 `ORE_PICKS`·`BAR_PICKS` → `ores/icon/<id>`(32) · `ores/drop/<id>`(같은 그림을 24로 줄임) · `bars/<키>`.
  미스릴은 시트의 하늘색이 다이아와 겹쳐 게임 미스릴 색(민트 167도)으로 바꿈(`ORE_RECOLOR`·`BAR_RECOLOR`). 땅속 광물 알갱이(`ores/world`)는 그대로.
  곡괭이 5단계 아이템 = 기본 곡괭이(`tabs` #1)의 회색 머리만 단계 색으로(`PICK_TINT`, 손잡이는 나무 그대로). 제작 탭 분류 아이콘 = `ui/tab/craft_<icon>.png`(시트 `tabs2`).
- **아이템 그림 = PixelLab(2026-11-28~, 바꾸는 중)**: 'Create images from style references (Pro)' 에 32px 스타일 그림(`tools/ref/pixellab/items/style_*.png`)을 넣고 분류마다 한 번 → 8x8 시트(32px 칸 64개)를
  `tools/ref/pixellab/items/<분류>.png` 로 두고, 고른 칸 번호를 `tools/make-pixellab-items.py` 의 `PICKS` 에 적은 뒤 `python3 tools/make-pixellab-items.py` → `items/<id>.png`(소모품은 `ui/icon/` 도). 지금: 백팩 로켓 5종(2026-11-28 '강화 백팩 로켓' `rocket1b` 추가) · 탱크 · 화물(철 상자 → 기계 큐브) · 엔진 · 조명 · 특수 · 소모품 · 제작(동력·외장·보조·탐사). 시트 이름 = `fuel`·`crate`·`engine`·`lamp`·`special`·`cons`·`c_<제작 분류>`.
  **드릴 → 톱니, 궤도 → 구동계**(2026-11-28): 로봇 팔이 톱니바퀴라 '드릴'을 톱니(시트 `gear`, 제작은 '톱날')로, 다리 부품은 로봇 외형이 안 바뀌어서 몸속 부품 '구동계'(시트 `drive`)로. 이름만 바꾸고 id·icon 키(`drill`·`tracks`)·세이브는 그대로.
  시트에 없는 색(금·에메랄드 톱날)은 도구의 `RECOLOR` 가 비슷한 칸의 색상만 바꿔 만듦. `legs.png`·`drill.png`·`c_drill.png` 는 안 쓰는 받아 둔 원본.
  make-icons.py 를 다시 돌리면 덮어쓰니 그 뒤에 이 도구를 다시 돌릴 것.
- 아이템·소모품·화면 아이콘(`items/`, `ui/icon/`)은 `python3 tools/make-icons.py` 로 다시 만들 수 있습니다(밝은 플랫 스타일, 기본 32px · `--size 16` 이면 예전 크기. 드릴 아이콘은 건드리지 않음). 고친 뒤 `npm run assets:manifest`.
- 흙·뒷벽·돌·풀·장식·균열·광물(땅속/아이콘/떨어진 것)·주괴·해·구름·캐릭터 부품은 `python3 tools/make-hires.py` 가 만듭니다.
  **맵 스타일 A(굵은 외곽선 덩어리, 2026-11-20 확정)**: 흙·뒷벽·땅속 광물·풀·풀잎·해·구름은 `tools/mapart.py`(칸당 32px 도트 ×2). 흙은 4x4칸이 이어지는 돌바닥 무늬라 변형 번호 = `(c&3) + (r&3)*4` (draw.ts). (굴 윤곽선·깎기는 없앰 → 위 '굴 가장자리')
  지층 색·광물 색은 `config.ts`, 주괴 색은 `furnace.ts` 에서 읽어 오므로 색을 바꾸면 다시 돌리면 됩니다. 그 뒤 PNG 를 직접 고쳐도 됩니다.
- **땅 블록 = PixelLab 타일셋(2026-11-24)**: `tools/ref/pixellab/tiles/layer<지층>_<이름>.png`(사이드뷰 32px, Wang 내보내기 160x128)를
  `python3 tools/make-pixellab-tiles.py` 가 속 칸((0,3) 칸)만 잘라 2배로 → `tiles/dirt/<지층>_<0~15>` · `tiles/back`(어둡게) · `tiles/cave/back_*` · `grass_0/1`(흙 타일셋 윗면 풀 띠) · `tiles/wang/<지층>`(시트 통째 2배, 굴 가장자리).
  예전 자갈 덧그림(`tiles/dirt/over_*`)은 그림체가 달라 비움. 원본이 없는 지층(지금 1번 점토)은 흙 무늬를 그 지층 색(`LAYERS`)으로 바꿔 씀.
  동굴 천장 고드름 돌 `tiles/cave/top_<지층>_<0~2>` 도 이 도구가 그 지층 블록 색으로 계단식으로 그림(검은 외곽선 없음). 동굴 바닥 장식(버섯·돌무더기·수정·용암 웅덩이·뼈)은 전부 뺐음(`CAVE_BOT_BY_LAYER` 가 모두 -1) → 동굴엔 고드름 돌만.
  **make-hires.py 를 다시 돌리면 이 블록 그림을 덮어쓰니**, 그 뒤에 make-pixellab-tiles.py 를 다시 돌릴 것. 단단한 블록 3종(돌 12 · 경암 16 · 암반 7)도 PixelLab 타일셋(`block_stone|hard|bedrock.png`) → 이 도구가 `tiles/stone_*`·`hard_*`·`bedrock` + 가장자리 `tiles/wang/<이름>`(draw.ts `wangBlock`).
- **땅속 광물 = 흙에 박힌 작은 알갱이(2026-11-25 확정)**: `python3 tools/make-pixellab-ores.py [광물id…]` → `ores/world/<id>_<0~3>`(투명 바탕에 알갱이만, 32px 도트 ×2).
  알갱이 6~7개(3칸 ㄱ자·2x2·2x2+1칸): 네 귀퉁이(4px 안)에 하나씩 → 윤곽은 네모꼴, 나머지는 안쪽 아무 데나(가운데끼리 6px↑) → 바둑판 아님. 테두리에서 4px 안쪽. 왼위 하이라이트·오른아래 어둡게·아래 그림자 한 칸.
  색: 구리는 PixelLab 인페인팅 결과(`tools/ref/pixellab/ores/copper_ref.png` vs 원래 흙 `dirt_base.png`)에서 뽑은 색, 나머지는 `ORE_COL`(철만 `COL_OVERRIDE`, 은과 구분).
  **보석(다이아·에메랄드·루비)**은 `ores/<id>_ref.png`(같은 흙 칸에 인페인팅)가 있을 때만 그 색으로 작은 결정(2~4칸) 7~8개(같은 배치). 원본 색이 너무 어두우면(루비) ORE_COL 밝은 단계를 더해 밝힘. 다이아·에메랄드·루비 모두 있음.
  반짝이는 광물의 반짝임 자리(`ORE_FLECK_SPARK`)와 알갱이 자리(`ORE_FLECK_BOX`)는 도구가 출력하는 값을 `sprites.ts` 에 붙여 넣음(배치를 바꾸면 다시).
  위 칸을 파서 윗면 무늬(풀·판돌, 두께 `WANG_TOP`)가 생기면 그 두께에 걸치는 알갱이는 통째로 안 그림(draw.ts) → 광물이 윗단 밖으로 삐져나오지 않음.
  make-hires.py 를 다시 돌리면 덮어쓰니 그 뒤에 이 도구를 다시 돌릴 것.
- **사람 광부 · 로봇 그림 = PixelLab 원본**(`tools/ref/pixellab/`): `east.png`·`west.png`(서 있기 56x56) · `walk_east.gif`(걷기 8장 80x80) · `robot_se.png`·`robot_sw.png`(로봇 72x72)
  · `robot_walk_se.gif`(로봇 걷기 8장) · `robot_jump_se.gif`(로봇 점프 9장: 웅크림 → 백팩 로켓 점화 → 착지, 불꽃이 그림에 들어 있음)
  · `robot_dig_se.gif`(로봇 캐기 9장: 오른팔 톱니바퀴를 앞으로 내질러 돌림).
  `python3 tools/make-player.py` 가 → `player/body.png`(80x80 칸, 줄 0 오른쪽 · 줄 1 왼쪽, 칸 0 서 있기 · 1~8 걷기, 왼쪽 걷기는 뒤집음) + `mech/body.png`(104x104 칸, 같은 줄 규칙) +
  `player/pick.png`(손에 드는 곡괭이, 손잡이 (16,29)) · `tiles/ladder.png`. 광부 칸은 모자 가운데 x 40 · 발바닥 y 68 (`draw.ts` 의 `PCX`·`PFT`), 로봇 칸은 몸 가운데 x 52 · 발바닥 y 96 (`sprites.ts` 의 `MCX`·`MFT`).
  로봇 원본은 3/4 각도라 뒷발이 3~9px 떠 있음 → make-player.py 의 `plant_feet` 가 서 있기(칸 0)·캐기(18~44) 칸의 뒷발을 발바닥 줄까지 내림(정강이를 늘려 채움). 걷기·점프는 발 들기가 동작이라 그대로.
  로봇 동작은 `sprites.ts` 의 `MECH_ANIM` + `draw.ts` 의 `mechAnim()`: 점화(한 번, `S.thrustT` < 0.16초) → 비행(누르는 동안 반복) → 낙하(뗌) → 착지(`S.landT`) → 서 있기 / 걷기(걸은 거리).
  캐기는 팔 내지르기(`dig_in`, 캔 지 0.24초까지 `S.digHoldT`) → 톱니바퀴 회전(`dig` 반복). 아래·위는 `dig_down*`·`dig_up*`(시트 27~35·36~44칸):
  원본 `robot_dig_down_se.gif`(있음)·`robot_dig_up_se.gif`(아직 없음 → 임시 칸)를 9장으로 맞춰 넣음. 캐는 동안 파는 쪽으로 몸을 붙이고 ±2px 갈리는 떨림(톱니바퀴가 암석에 닿게).
  로봇은 그림 속 불꽃을 쓰고 코드 불꽃은 안 그림. 단 **날면서 캘 때**는 캐기 그림(불꽃 없음)을 쓰고 등 아래 분사구에 코드 불꽃을 덧그림.
  칸 고르기는 `sprites.ts` 의 `PLAYER_ANIM`(칸 번호 목록), 손 자리는 `PGRIP`. **옆 곡괭이질은 PixelLab 원본** `mine_east.gif`(9장 → 시트 칸 9~17, 몸에서 떨어진 효과 조각은 지움):
  한 번 휘두를 동안(0.4초) 내리찍는 장부터 한 바퀴(`PLAYER_ANIM.mine`), 곡괭이 끝(몸 가운데 +26px, `MINE_REACH`)이 블록 면에 닿게 몸을 붙임. 이 그림의 곡괭이는 단계 색을 칠하지 않음(옷과 색이 겹쳐서).
  **아래 곡괭이질** `mine_down_east.gif`(9장 → 칸 18~26, 원본은 꺼내기 + 두 번 내리찍기): 한 번 치는 바퀴(원본 3~7장)만 0.4초에 돌림(`PLAYER_ANIM.mine_down`).
  **백팩 로켓 착장**(로켓을 사면, `rocketLook()`): `player/rocket.png` = body.png 와 같은 칸(서 있기는 원본 `rocket_rot8.gif` 의 east 장, 나머지는 기본 동작에
  원본의 로켓 통을 배낭 왼쪽 끝·모자 꼭대기에 맞춰 덧붙임) + 칸 27~35 로켓 날기(`rocket_fly_east.gif`, 떠오르는 만큼은 지우고 모자 높이 고정).
  날기: 점화 0.3초 `rfly_in`(27~30) → `rfly`(31~35 반복). 불꽃 = 로봇 점화 장면(`robot_jump_se.gif` 4~6장)에서 잘라 낸 `player/flame.png` 3칸을
  칸마다 로켓 통 분사구(`ROCKET_NOZZLE`, make-player.py 가 출력)에 붙임(코드 불꽃은 로켓 착장 시트가 없을 때만).
  **점프·사다리·위 곡괭이질 원본은 아직 없어서** 서 있기/걷기 칸을 빌려 쓰고 곡괭이는 손에 붙여 코드로 돌림(`SWING_POSE`·`humanPose()`).
  새 동작 원본(예: `mine_east.gif`)을 받으면 make-player.py 의 시트에 칸을 더하고 `PLAYER_ANIM` 만 고치면 됨. 걷기 칸은 걸은 거리(`S.walkD`)로 넘김(미끄러져 보이지 않게).
  박자는 `update.ts` 의 `PICK_SWING`(0.4초): 내리찍는 순간에만 소리·부스러기·캐기 진행. 곡괭이 날은 회색이라 단계 색(`PICK_TIER`)으로 칠함.
  로봇은 사서 마을 차고(`GARAGE` 7~10칸)에서 타는 탈것: `P.mech` 가 참일 때만 로봇 그림·드릴·추진. 로봇 시트가 있으면 그것으로(팔 때는 서 있기 칸으로 파는 쪽에 들이밀며 덜덜), 없으면 아래 예전 코드 로봇.
- 예전 캐릭터(**드릴 로봇**, PixelLab 로봇 그림이 없을 때만, `sprites.ts` 의 `getMiner`): 옆에서 살짝 비껴 본 3D(3/4 각도), 노란 몸 + 회색 머리·파란 외눈 + 안테나 두 개 + 관절 없는 통짜 팔 끝 드릴, 궤도 위.
  `tools/robot3d.py` 가 상자·원기둥·공으로 세운 작은 3D 장면을 눈높이에서 비스듬히 비춰 4단 명암으로 끊어 그립니다(돈 각도 `TH`, 내려다본 각도 `PH`=0 이라 궤도 두 줄이 같은 땅에 붙음, 크기 `K`, 발밑 자리 `ORG`).
  부품 PNG `miner/*.png` 21개(`tools/make-hires.py` 가 robot3d 로 만듦. 안테나 3자세 `ant_0~2`·`lamp_0/lamp/lamp_2`, 눈 감은 덮개 `blink_<자세>` 포함)를 읽으면 그것으로 조립하고, 없으면 예전 미니 굴착기 코드 도트(40x40 × 3)로 그립니다.
  `body_<side|down|up>` 은 색 그대로, `trk_<0|1>`·`cw`(등 탱크)·`lamp`(안테나 끝 불빛)·`bit_<자세>_<0|1>` 은 **회색**으로 그려 두면 장비 단계 색(`PAL`·`GLOW`)으로 바꿔 칠합니다
  (밝기 24 미만 = 외곽선, 56/104/160/224 를 경계로 어둠·l·m·h·반짝). 부품 자리는 120x120 안에서 몸통 칸 36~84, 발 = y 84.
  **로봇 종류**(노랑이 외 5종): 모양 `robot3d.STY` + 색 `tools/chars.py` → `miner/<id>/*.png` 12개(몸·눈 덮개·안테나·안테나 끝). 목록 `CHAR_IDS`(sprites.ts) · 이름·해금 `CHAR_INFO`(progress.ts) 는 chars.py 와 같은 순서. 고른 로봇 `S.charId`.

## 협업
- 두 사람이 각자 Claude 계정으로 이 저장소를 씁니다(계정 공유 금지).
- `main` 에 바로 올리지 말고 브랜치 → Pull Request → 상대가 확인 후 합치기.
- 브랜치 이름: `기능/짧은설명` 대신 영문 권장 `feat/furnace-queue`, `fix/collapse-dust`, `art/ingots-v2`.
- 같은 파일을 동시에 크게 고치지 않도록 `docs/plan.md` 의 담당 칸을 먼저 확인.
