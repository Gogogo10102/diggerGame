// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "./overlay.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { HH, MINE_COL, SURF, T, TILE, won } from "../core/config.ts";
import { P } from "../core/player.ts";
import { S } from "../core/state.ts";
import { ZOOMS, maxFuel, say, teleId, teleMax, zoomName } from "../core/stats.ts";
import { genWorld } from "../core/world.ts";
import { ITEMS } from "../data/items.ts";
import { levelOf, titleName } from "../data/progress.ts";
import { PRESTIGE_LV, YEAR_MAX, applyAccount, canPrestige, doPrestige, saveNow, snapshot } from "../save/account.ts";
import { ORE_IDS } from "../save/config.ts";
import { exportCode } from "../save/transfer.ts";
import { chunks } from "../systems/floating.ts";
import { SENS_NAME } from "../systems/input.ts";
import { TELE_PLACE, atPad, placeTele, respawn, teleCanPlace, teleDurMax, useTele } from "../systems/update.ts";
import { charFooter, charTabs } from "./dom.ts";
import { sfx } from "../core/sound.ts";
import { HOT_SIZE_NAME } from "../render/draw.ts";
import { lsGet, lsSet, renderInventory } from "./inventory.ts";
import { el, fmtTime, hideOv, keysReset, mkBtn, openAccountScreen, showOv } from "./overlay.ts";

// ---- 게임 중 메뉴 ----
export function openMenu() {
  if (S.state !== "play" || !S.acct) return;
  saveNow(true);
  S.state = "menu"; keysReset();
  renderMenu();
}
export function closeMenu() { hideOv(); S.invOpen = false; S.state = "play"; }
export function openInventory() {
  if (S.state !== "play" || !S.acct || P.dead > 0) return;
  S.state = "menu"; keysReset();
  renderInventory();
}
// ---- 텔레포터 창 (2026-11-28): 내구도 · 두 패드 상태 · 지금 자리에 깔기/옮기기 (이동은 패드 앞 [E]) ----
export function openTele() {
  if (S.state !== "play" || !S.acct || P.dead > 0) return;
  if (!teleId()) return say("텔레포터가 없어요 · 제작소 '이동'에서 만들어요");
  S.state = "menu"; keysReset();
  renderTele();
}
export function renderTele() {
  S.invOpen = false;
  const id = teleId(), mx = teleDurMax(id), t = P.tele || { dur: mx, a: null, b: null };
  const root = el("div");
  root.appendChild(el("h2", null, ITEMS[id].name));
  root.appendChild(el("p", "dim", "내구도 " + t.dur + " / " + mx + " · 깔기·옮기기 -" + TELE_PLACE + " · 한 번 이동 -1 · 다 쓰면 사라져요"));
  root.appendChild(el("p", "dim", "지상 패드: " + (t.a ? "깔림" : "아직 안 깖") + "  ·  땅속 패드: " + (t.b ? (t.b.r - SURF) + "m" : "아직 안 깖") + " (최대 " + teleMax() + "m)"));
  root.appendChild(el("p", "dim", "지상과 땅속에 하나씩 깔면 이어져요 · 패드 앞에서 [E]·이동 버튼"));
  const [k, why] = teleCanPlace(), bs = el("div", "btns");
  if (why) root.appendChild(el("p", "msg", why));
  else bs.appendChild(mkBtn((t[k] ? "여기로 옮기기" : "여기에 깔기") + " · " + (k === "a" ? "지상" : "땅속") + " 패드 (내구도 -" + TELE_PLACE + ")", () => { closeMenu(); placeTele(); }, "pri"));
  if (atPad() && t[atPad() === "a" ? "b" : "a"]) bs.appendChild(mkBtn("반대쪽 패드로 이동 (내구도 -1)", () => { closeMenu(); useTele(); }, "info"));
  bs.appendChild(mkBtn("닫기", closeMenu, "back"));
  root.appendChild(bs);
  showOv(root);
}
export function renderMenu(note) {
  S.invOpen = false;
  const root = el("div");
  root.appendChild(el("h2", null, "메뉴"));
  root.appendChild(el("p", "dim", "계정: " + S.acct.name));
  if (note) root.appendChild(el("p", "msg", note));
  const bs = el("div", "btns");
  bs.appendChild(mkBtn("계속하기", closeMenu, "pri"));
  bs.appendChild(mkBtn("지금 저장", async () => { const ok = await saveNow(true); renderMenu(ok ? "저장했어요" : "저장에 실패했어요"); }, "info"));
  bs.appendChild(mkBtn("캐릭터 정보 (장비·업적·통계)", () => renderInventory()));
  if (teleId()) bs.appendChild(mkBtn("텔레포터", () => renderTele(), "info"));
  if (Math.floor(P.y / T) >= SURF && P.dead <= 0) bs.appendChild(mkBtn("구조 요청 (지상으로)", renderRescue, "del"));
  bs.appendChild(mkBtn("친구와 같이 하기", () => S.mpOpen && S.mpOpen(), "info"));   // 접속 창은 multi.ts (그쪽이 menu.ts 뒤라 S 로 부름)
  bs.appendChild(mkBtn("새 광산 찾기", renderNewMine));
  bs.appendChild(mkBtn("경력직 환생 (" + P.year + "년차)", renderCareer, P.year < YEAR_MAX && canPrestige() ? "pri" : "info"));
  bs.appendChild(mkBtn("설정", () => renderSettings()));
  fsButton(bs, renderMenu);
  bs.appendChild(mkBtn("저장 코드 내보내기", renderExport, "info"));
  bs.appendChild(mkBtn("계정 전환", async () => { await saveNow(true); openAccountScreen(); }));
  root.appendChild(bs);
  showOv(root);
}
// ---- 전체화면 (2026-11-29) ----
// 안드로이드·PC 브라우저는 Fullscreen API 로 바로, 아이폰(사파리·카카오톡 안 브라우저)은 막혀 있어서 '홈 화면에 추가'로 연 앱이 전체화면.
const fsDoc: any = document, fsNav: any = typeof navigator !== "undefined" ? navigator : {};   // (테스트 화면엔 navigator 가 없음)
const fsActive = () => !!(fsDoc.fullscreenElement || fsDoc.webkitFullscreenElement);
const fsCan = () => !!(fsDoc.fullscreenEnabled || fsDoc.webkitFullscreenEnabled);
const fsApp = () => fsNav.standalone === true || (typeof matchMedia === "function" && matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches);
async function fsToggle(back) {
  try {
    if (fsActive()) await (fsDoc.exitFullscreen || fsDoc.webkitExitFullscreen).call(fsDoc);
    else { const r: any = document.documentElement; await (r.requestFullscreen || r.webkitRequestFullscreen).call(r, { navigationUI: "hide" }); }
    try { await (screen as any).orientation.lock("landscape"); } catch (e) { /* 못 잠그면 그대로(세로 유지) */ }
    back(fsActive() ? "전체화면으로 바꿨어요" : "전체화면을 껐어요");
  } catch (e) { back("전체화면을 켜지 못했어요 (이 브라우저는 막아 둠)"); }
}
export function fsButton(bs, back) {                                // 메뉴·설정에 같은 버튼
  if (fsApp()) return;                                              // 이미 전체화면 앱으로 연 상태 → 버튼 필요 없음
  const label = "전체화면: " + (fsActive() ? "켜짐" : "꺼짐");
  bs.appendChild(mkBtn(label, () => { if (fsCan()) fsToggle(back); else renderFullscreenHelp(back); }, fsActive() ? "pri" : "info"));
}
export function renderFullscreenHelp(back) {
  const ua = fsNav.userAgent || "", kakao = /KAKAOTALK/i.test(ua), ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && fsNav.maxTouchPoints > 1);
  const root = el("div");
  root.appendChild(el("h2", null, "전체화면으로 하기"));
  root.appendChild(el("p", null, ios ? "아이폰은 브라우저에서 바로 전체화면이 안 돼요. '홈 화면에 추가'해서 열면 주소창 없이 꽉 차게 나와요." : "이 브라우저는 전체화면 버튼을 지원하지 않아요. 홈 화면에 추가해서 열면 주소창 없이 꽉 차게 나와요."));
  if (kakao) root.appendChild(el("p", "warn", "① 카카오톡 안에서 열었다면 먼저 오른쪽 아래 ⋯ → '다른 브라우저로 열기'(사파리·크롬)."));
  root.appendChild(el("p", null, ios ? (kakao ? "② " : "① ") + "사파리 아래 공유 버튼(□↑) → '홈 화면에 추가'." : (kakao ? "② " : "① ") + "크롬 오른쪽 위 ⋮ → '홈 화면에 추가'(또는 '앱 설치')."));
  root.appendChild(el("p", null, (kakao ? "③ " : "② ") + "홈 화면에 생긴 Deep Digger 아이콘으로 열기. (저장은 같은 주소라 그대로 이어져요)"));
  const bs = el("div", "btns");
  bs.appendChild(mkBtn("뒤로", () => back(), "back"));
  root.appendChild(bs);
  showOv(root);
}
export function renderSettings(note) {
  const root = el("div");
  root.appendChild(el("h2", null, "설정"));
  if (note) root.appendChild(el("p", "msg", note));
  // 효과음 크기: − [칸 막대] +  (0 = 끔)
  const setVol = (v) => {
    S.sfxVol = Math.max(0, Math.min(10, v)); lsSet("sfx", String(S.sfxVol));
    renderSettings(S.sfxVol > 0 ? "효과음 크기 " + S.sfxVol + " / 10" : "효과음을 껐어요");
    sfx("pickup");                                                  // 바뀐 크기로 미리 듣기
  };
  const vol = el("div", "vol");
  vol.appendChild(el("span", "lbl", "효과음"));
  vol.appendChild(mkBtn("−", () => setVol(S.sfxVol - 1)));
  const seg = el("div", "seg");
  for (let i = 0; i < 10; i++) seg.appendChild(el("i", i < S.sfxVol ? "on" : ""));
  vol.appendChild(seg);
  vol.appendChild(mkBtn("+", () => setVol(S.sfxVol + 1)));
  root.appendChild(vol);
  const bs = el("div", "btns");
  bs.appendChild(mkBtn("효과음: " + (S.sfxVol > 0 ? "켜짐" : "꺼짐"), () => setVol(S.sfxVol > 0 ? 0 : 6), S.sfxVol > 0 ? "pri" : "off"));
  bs.appendChild(mkBtn("화면 확대: " + zoomName(), () => {
    S.zoomSel = (S.zoomSel + 1) % ZOOMS.length; lsSet("zoom", String(S.zoomSel));
    renderSettings("화면 확대를 '" + zoomName() + "'(으)로 바꿨어요");
  }));
  bs.appendChild(mkBtn("터치 감도: " + SENS_NAME[S.sensIdx], () => {
    S.sensIdx = (S.sensIdx + 1) % 3; lsSet("sens", String(S.sensIdx));
    renderSettings("터치 감도를 '" + SENS_NAME[S.sensIdx] + "'(으)로 바꿨어요");
  }));
  bs.appendChild(mkBtn("조작 도움말: " + (S.showHelp ? "켜짐" : "꺼짐"), () => {
    S.showHelp = !S.showHelp; S.helpPinned = S.showHelp;
    renderSettings(S.showHelp ? "도움말을 계속 표시해요" : "도움말을 숨겼어요");
  }));
  bs.appendChild(mkBtn("아래 칸 크기: " + HOT_SIZE_NAME[S.hotSize === undefined ? 1 : S.hotSize], () => {   // 화물 칸 줄 + 단축 칸
    S.hotSize = ((S.hotSize === undefined ? 1 : S.hotSize) + 1) % 3; saveNow(true, true);
    renderSettings("아래 칸 크기를 '" + HOT_SIZE_NAME[S.hotSize] + "'(으)로 바꿨어요" + (S.hotSize === 2 ? " (화면 폭이 모자라면 보통으로 보여요)" : ""));
  }));
  fsButton(bs, renderSettings);
  bs.appendChild(mkBtn("뒤로", () => renderMenu(), "back"));
  root.appendChild(bs);
  showOv(root);
}
// 굴에 갇혔을 때(사다리·로켓 없음): 지상으로 끌어올려 줌. 대신 화물칸의 광물은 두고 감
export function renderRescue() {
  const root = el("div");
  root.appendChild(el("h2", null, "구조 요청"));
  root.appendChild(el("p", "dim", "구멍에 갇혔나요? 구조대가 지상 마을로 끌어올려 줘요."));
  const n = Object.values(P.cargo || {}).reduce((a, b) => a + (b | 0), 0);
  root.appendChild(el("p", "msg", n > 0 ? "화물칸의 광물 " + n + "개는 두고 가요 (되돌릴 수 없어요)" : "화물칸이 비어 있어 잃는 것이 없어요"));
  const bs = el("div", "btns");
  bs.appendChild(mkBtn("구조 받기", () => { rescuePlayer(); closeMenu(); }, "pri"));
  bs.appendChild(mkBtn("취소", () => renderMenu(), "back"));
  root.appendChild(bs);
  showOv(root);
}
export function rescuePlayer() {
  respawn(); P.climbing = false; S.rocketOn = false;
  sfx("ignite");
  say("구조됐어요! 다음엔 연료통이나 마을 귀환서(7)를 챙겨 가세요");
  saveNow(true, true);
}
// 경력직 환생 (2026-12-02): 돈·장비·레벨·광산을 초기화하고 새 광산에서 N+1년차로. 년차 보너스(수익 ×2씩 · 산소 +20%씩) · 업적 · 도감 · 보스 설계도는 남음
export function renderCareer() {
  const root = el("div");
  root.appendChild(el("h2", null, "경력직 환생"));
  const y = P.year, max = y >= YEAR_MAX;
  root.appendChild(el("p", "dim", "지금 " + y + "년차 · 수익 ×" + Math.pow(2, y - 1) + " · 산소 +" + (y - 1) * 20 + "%"));
  if (max) root.appendChild(el("p", "msg", "최고 년차예요! 더 환생할 수 없어요"));
  else {
    root.appendChild(el("p", "dim", "환생하면 " + (y + 1) + "년차: 수익 ×" + Math.pow(2, y) + " · 산소 +" + y * 20 + "% · 더 강한 무기를 살 수 있어요 (무기는 년차 + 그 층 보스 설계도가 필요)"));
    root.appendChild(el("p", "dim", "사라지는 것: 돈 · 장비 · 소모품 · 창고 · 주괴 · 레벨 · 지금 광산. 남는 것: 년차 보너스 · 업적 · 도감 · 보스 설계도."));
    const lv = levelOf(S.acct.xp).lv, need = PRESTIGE_LV[y];
    root.appendChild(el("p", "msg", "필요 레벨 Lv." + need + " (지금 Lv." + lv + ")" + (lv >= need ? " — 환생할 수 있어요" : "")));
  }
  const bs = el("div", "btns");
  if (!max) bs.appendChild(mkBtn("환생하기 (되돌릴 수 없어요)", () => doPrestige(), canPrestige() ? "pri" : "off"));
  bs.appendChild(mkBtn("뒤로", () => renderMenu(), "back"));
  root.appendChild(bs);
  showOv(root);
}
export function renderNewMine() {
  const root = el("div");
  root.appendChild(el("h2", null, "새 광산 찾기"));
  root.appendChild(el("p", "dim", "지금 광산(파낸 땅, 쌓인 흙더미)은 두고 완전히 새로운 땅으로 떠나요."));
  root.appendChild(el("p", "dim", "돈 · 장비 · 소모품 · 창고 · 광물 기록은 그대로 가져갑니다. 연료는 가득 채워져요."));
  root.appendChild(el("p", "msg", "현재 광산 #" + (S.acct.mineNo || 1) + " → 새 광산 #" + ((S.acct.mineNo || 1) + 1) + " (되돌릴 수 없어요)"));
  const bs = el("div", "btns");
  bs.appendChild(mkBtn("새 광산으로 떠나기", newMine, "pri"));
  bs.appendChild(mkBtn("취소", () => renderMenu(), "back"));
  root.appendChild(bs);
  showOv(root);
}
export async function newMine() {
  if (!S.acct) return;
  const seed = ((Math.random() * 2147483647) | 0) || 1;
  S.acct.seed = seed; S.acct.mineNo = Math.min(9999, (S.acct.mineNo || 1) + 1);
  chunks.length = 0;
  genWorld(seed);
  const d = snapshot();
  d.player = Object.assign({}, d.player, { x: 6 * T + T / 2, y: SURF * T - HH - 1, fuel: maxFuel(), layerMax: 0, facing: 1, kills: {} });   // 새 광산 = 몬스터도 새로
  applyAccount(d);
  hideOv(); keysReset();
  await saveNow(true, true);
  say("새 광산 #" + S.acct.mineNo + " 도착! 마음껏 파 보세요");
}
export function renderStats() {
  S.invOpen = false;
  const st = S.acct.stats;
  const root = el("div", "wide");
  root.appendChild(charTabs("stat"));
  root.appendChild(el("p", "dim", S.acct.name + " 님의 기록"));
  const tb = el("table");
  const rows = [
    ["최대 깊이", (Math.floor(st.maxDepth) + 1) + " m"],
    ["총 수익", won(st.earned)],
    ["플레이 시간", fmtTime(S.acct.playTime)],
    ["광부 레벨", "Lv." + levelOf(S.acct.xp).lv],
    ["칭호", titleName() || "없음"],
    ["현재 광산", "#" + (S.acct.mineNo || 1)],
    ["사망 횟수", st.deaths + "회"],
    ["제련한 주괴", (st.smelted || 0) + "개"],
    ["연 보물 상자", (st.chests || 0) + "개"],
    ["광물 싣고 귀환", (st.trips || 0) + "회"],
    ["다이너마이트 사용", (st.bombs || 0) + "회"],
    ["용광로", "Lv." + ((S.acct.furnace && S.acct.furnace.lv) || 1)],
    ["구매한 아이템", Object.keys(P.items).filter((id) => !ITEMS[id].craft).length + " / " + Object.keys(ITEMS).filter((id) => !ITEMS[id].craft && !ITEMS[id].cons).length],
    ["제작한 장비", Object.keys(P.items).filter((id) => ITEMS[id].craft).length + " / " + Object.keys(ITEMS).filter((id) => ITEMS[id].craft).length],
    ["흙 채굴", (st.mined[1] || 0) + "개"],
  ];
  for (const id of ORE_IDS) rows.push([TILE[id].name + " 채굴", (st.mined[id] || 0) + "개"]);
  for (const r of rows) {
    const tr = el("tr");
    tr.appendChild(el("td", null, r[0]));
    tr.appendChild(el("td", null, r[1]));
    tb.appendChild(tr);
  }
  root.appendChild(tb);
  charFooter(root);
  showOv(root);
}
export function renderExport() {
  saveNow(true);
  const code = exportCode(snapshot());
  const root = el("div");
  root.appendChild(el("h2", null, "저장 코드"));
  root.appendChild(el("p", "dim", "다른 기기나 브라우저의 계정 선택 화면에서 이 코드를 붙여넣으면 진행을 가져올 수 있어요."));
  const ta = document.createElement("textarea");
  ta.readOnly = true; ta.value = code;
  root.appendChild(ta);
  const msgEl = el("p", "msg", "");
  root.appendChild(msgEl);
  const bs = el("div", "btns");
  bs.appendChild(mkBtn("복사", async () => {
    try { await navigator.clipboard.writeText(code); msgEl.textContent = "복사했어요"; }
    catch (e) { ta.focus(); ta.select(); msgEl.textContent = "선택했어요. 길게 눌러 복사하세요"; }
  }, "info"));
  bs.appendChild(mkBtn("뒤로", () => renderMenu(), "back"));
  root.appendChild(bs);
  showOv(root);
}

{ const raw = lsGet("sens"), v = raw === null ? -1 : Number(raw); if (v === 0 || v === 1 || v === 2) S.sensIdx = v; }
{ const raw = lsGet("sfx"), v = raw === null ? -1 : Number(raw); if (Number.isInteger(v) && v >= 0 && v <= 10) S.sfxVol = v; }
{ const raw = lsGet("zoom"), v = raw === null ? -1 : Number(raw); if (Number.isInteger(v) && v >= 0 && v < ZOOMS.length) S.zoomSel = v; }
// 탭을 닫거나 숨길 때 마지막으로 저장
document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(true); });
addEventListener("pagehide", () => saveNow(true));

