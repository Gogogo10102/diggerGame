// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "../data/recipes.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { sfx } from "../core/sound.ts";
import { B } from "../art/itemIcons.ts";
import { ICON, oreIcon, sprite } from "../art/sprites.ts";
import { B_FURN, BUILD_COLS, SURF, T, TILE, won } from "../core/config.ts";
import { P } from "../core/player.ts";
import { S } from "../core/state.ts";
import { floaters, say, spawn } from "../core/stats.ts";
import { ITEMS } from "../data/items.ts";
import { addXP, checkQuests } from "../data/progress.ts";
import { RECIPE_CATS } from "../data/recipes.ts";
import { saveNow } from "../save/account.ts";
import { stashCargo, touch } from "./input.ts";
import { keysReset } from "../ui/overlay.ts";

// =====================================================================
//  용광로: 원석 10개 + 석탄을 넣으면 시간이 지나 주괴 1개가 됩니다(실제 시각 기준 — 다른 창·게임을 꺼 둔 동안에도 진행).
//  제작소의 금속 재료는 원석이 아니라 주괴로 받습니다. 보석(에메랄드·다이아·루비)은 원석 그대로.
// =====================================================================
export const ORE_PER_BAR = 10;                                   // 주괴 하나 = 원석 10개 (2026-11-28 방치형 개편: 한 번에 여러 개 캐서 2 → 10)
export const BARS = {
  cu: { name: "구리 주괴",   ore: 2,  coal: 5, time: 4,  rate: 0.7,  pal: ["#ffc9a0", "#e07a3c", "#9a4a22"] },
  fe: { name: "철 주괴",     ore: 3,  coal: 5, time: 6,  rate: 0.6,  pal: ["#b9c0cf", "#7a8296", "#4a5064"] },
  ag: { name: "은 주괴",     ore: 8,  coal: 5, time: 8,  rate: 0.55,  pal: ["#ffffff", "#d3e0f2", "#8f9db8"] },
  au: { name: "금 주괴",     ore: 4,  coal: 10, time: 10, rate: 0.5,  pal: ["#fff6bf", "#ffcd3c", "#c98f1a"] },
  mi: { name: "미스릴 주괴", ore: 11, coal: 15, time: 20, rate: 0.4,  pal: ["#d8fff9", "#5ee6d0", "#2a8f8a"] },
};
export const BAR_KEYS = Object.keys(BARS);
export const BAR_OF = { 2: "cu", 3: "fe", 8: "ag", 4: "au", 11: "mi" };
export const FURNACE_LV = [null,
  { cap: 5,  speed: 1,   save: 0,    cost: 0 },
  { cap: 10, speed: 1.5, save: 0,    cost: 6000 },
  { cap: 20, speed: 2,   save: 0.25, cost: 25000 },
  { cap: 40, speed: 3,   save: 0.5,  cost: 80000 },
];
// 주괴 도트: 왼쪽 아래 → 오른쪽 위로 비스듬히 누운 막대 (윗면 밝게 / 앞면 기본 / 아랫면·끝면 어둡게)
//   L = x - y (막대 길이 방향), A = x + y (두께 방향)
export const barIcon = {};
for (const k of BAR_KEYS) {
  barIcon[k] = sprite(16, 16, (p) => {
    const c = BARS[k].pal, K = "#14151f";
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const L = x - y, A = x + y;
      if (A < 10 || A > 20) continue;
      const top = A <= 14, lo = top ? -6 : -8, hi = top ? 6 : 8;       // 윗면이 조금 짧은 사다리꼴 막대
      if (L < lo || L > hi) continue;
      let col;
      if (A === 10 || A === 20 || L === lo || L === hi) col = K;       // 테두리
      else if (top) col = (A === 11 && L > lo && L < hi - 2) || (A === 12 && L === lo + 1) ? "#ffffff" : c[0];   // 윗면 + 광택
      else if (A === 19 || L >= hi - 1) col = c[2];                     // 아랫면 / 오른쪽 끝면
      else col = L <= lo + 1 ? c[0] : c[1];                             // 앞면(왼쪽 끝은 밝게)
      p(x, y, 1, 1, col);
    }
    if (k === "mi") { p(2, 8, 1, 1, "#9ffff0"); p(14, 3, 1, 1, "#9ffff0"); p(9, 2, 1, 1, "#d8fff9"); }
  });
}
// 주괴 판매가: 원석 2개 + 석탄 값보다 35% 비쌈
// 주괴 값: 재료(원석 2 + 석탄) 값의 BAR_MULT 배 (2026-11-28: 1.35 → 4). 대신 제련이 실패할 수 있음(rate) → 성공률을 돈 + 주괴로 올림
export const BAR_MULT = 4;
export const barValue = (k) => Math.round((TILE[BARS[k].ore].value * ORE_PER_BAR + TILE[6].value * BARS[k].coal) * BAR_MULT);
// 제련 숙련(성공률 강화): Lv 마다 성공률 +5%p (최대 95%). 값 = 돈 + 주괴 (낮은 단계 주괴부터 차례로)
export const SKILL_STEP = 0.05, SKILL_CAP = 0.95;
export const SKILL_COST = [
  { money: 20000, bar: "cu", n: 5 }, { money: 60000, bar: "cu", n: 10 }, { money: 180000, bar: "fe", n: 8 }, { money: 540000, bar: "fe", n: 15 },
  { money: 1600000, bar: "ag", n: 10 }, { money: 4800000, bar: "ag", n: 20 }, { money: 15000000, bar: "au", n: 10 }, { money: 45000000, bar: "au", n: 20 },
  { money: 130000000, bar: "mi", n: 10 }, { money: 400000000, bar: "mi", n: 20 },
];
export const smeltRate = (k) => Math.min(SKILL_CAP, BARS[k].rate + ((S.acct && S.acct.furnace && S.acct.furnace.skill) || 0) * SKILL_STEP);
// 제작 재료 변환: 금속 원석 n개 → 주괴 ceil(n/2)개
for (const cat of RECIPE_CATS) for (const id of cat.ids) {
  const m0 = ITEMS[id].mats, m = {};
  for (const k in m0) { const b = BAR_OF[k]; if (b) m[b] = (m[b] || 0) + Math.ceil(m0[k] / ORE_PER_BAR); else m[k] = (m[k] || 0) + m0[k]; }
  ITEMS[id].mats = m;
}
export const isBar = (m) => !!BARS[m];
export const matHave = (m) => (isBar(m) ? P.bars[m] : P.stash[m]) || 0;
export const matName = (m) => (isBar(m) ? BARS[m].name : TILE[m].name);
export const matIcon = (m) => (isBar(m) ? barIcon[m] : oreIcon[m]);
export function matTake(m, n) { const box = isBar(m) ? P.bars : P.stash; box[m] = (box[m] || 0) - n; if (box[m] <= 0) delete box[m]; }

// 용광로 아이콘(창 머리글용)
ICON.furnace = sprite(16, 16, (p) => {
  const D = "#14151f";
  p(10, 0, 4, 5, D); p(11, 1, 2, 4, "#5b606e");
  p(1, 4, 14, 12, D); p(2, 5, 12, 10, "#8a5440"); p(2, 5, 12, 2, "#a8694f");
  for (const [x, y] of [[2, 8], [8, 8], [5, 11], [11, 11]]) p(x, y, 3, 1, "#5e3528");
  p(4, 9, 8, 6, D); p(5, 10, 6, 5, "#ff8a1f"); p(6, 11, 4, 4, "#ffd34d"); p(7, 12, 2, 3, "#fff3a8");
});
// 용광로 건물 (5칸 x 4칸, 16px 도트 기준 80 x 64)
export const furnaceImg = sprite(80, 64, (p) => {
  const D = "#14151f";
  // 바닥 돌판
  p(0, 60, 80, 4, D); p(1, 61, 78, 2, "#5b606e"); p(1, 61, 78, 1, "#7a8094");
  // 굴뚝
  p(44, 0, 12, 22, D); p(45, 1, 10, 21, "#4a4f63"); p(45, 1, 3, 21, "#5d6582"); p(42, 0, 16, 4, D); p(43, 1, 14, 2, "#6b7399");
  // 지붕(후드)
  p(10, 14, 52, 10, D); p(12, 15, 48, 8, "#5e3528"); p(12, 15, 48, 2, "#7a4a3a");
  for (let x = 14; x < 58; x += 6) p(x, 18, 3, 1, "#4a2c22");
  // 몸체: 붉은 벽돌
  p(6, 22, 60, 39, D); p(7, 23, 58, 37, "#8a5440");
  for (let y = 23, k = 0; y < 60; y += 4, k++) {
    p(7, y + 3, 58, 1, "#5e3528");
    for (let x = 7 + (k % 2 ? 4 : 0); x < 65; x += 8) { p(x, y, 1, 3, "#5e3528"); p(x + 1, y, 6, 1, "#a8694f"); }
  }
  // 아궁이(불은 실행 중에 그림)
  p(20, 34, 32, 26, D); p(22, 36, 28, 24, "#2a1510");
  p(24, 32, 24, 3, D); p(26, 30, 20, 3, D);
  p(22, 35, 28, 2, "#4a2c22");
  // 쇠테 장식
  p(18, 33, 36, 2, "#3a3f52"); p(18, 33, 36, 1, "#7a8094");
  for (const x of [20, 34, 50]) p(x, 32, 2, 2, "#c9ced8");
  // 풀무(왼쪽)
  p(0, 44, 8, 14, D); p(1, 45, 6, 12, "#8a5a3c"); p(1, 45, 6, 2, "#c08a5c"); for (let y = 48; y < 57; y += 3) p(1, y, 6, 1, "#5e3b25");
  // 석탄 더미(오른쪽)
  p(66, 52, 14, 9, D); p(67, 53, 12, 7, "#2b2d38");
  for (const [x, y] of [[68, 54], [72, 53], [75, 55], [70, 57], [74, 58]]) { p(x, y, 2, 2, "#4a4f63"); p(x, y, 1, 1, "#8a90a0"); }
  // 쇳물 홈통(앞쪽 오른쪽 아래)
  p(52, 54, 14, 4, D); p(53, 55, 12, 2, "#3a3f52");
});

export function furnaceSmelt(m, n) {
  const B = BARS[m], F = S.acct.furnace, L = FURNACE_LV[F.lv];
  const room = L.cap - F.q.length;
  const byOre = Math.floor((P.stash[B.ore] || 0) / ORE_PER_BAR), byCoal = Math.floor((P.stash[6] || 0) / B.coal);
  const k = Math.min(n, room, byOre, byCoal);
  if (room <= 0) return "대기열이 가득 찼어요 (최대 " + L.cap + "개)";
  if (byOre <= 0) return TILE[B.ore].name + " 원석이 " + ORE_PER_BAR + "개 이상 필요해요";
  if (byCoal <= 0) return "석탄이 부족해요 (주괴 1개에 " + B.coal + "개)";
  P.stash[B.ore] -= k * ORE_PER_BAR; if (P.stash[B.ore] <= 0) delete P.stash[B.ore];
  P.stash[6] -= k * B.coal; if (P.stash[6] <= 0) delete P.stash[6];
  if (F.q.length) furnaceTick(); else F.at = Date.now();          // 비어 있었으면 지금부터 셈
  for (let i = 0; i < k; i++) F.q.push({ m, left: B.time });
  saveNow(true, true);
  return B.name + " " + k + "개 재련 시작!";
}
export function furnaceClear() {                                   // 대기열 비우기: 재료를 돌려줌
  const F = S.acct.furnace;
  let n = 0;
  for (const j of F.q) {
    const B = BARS[j.m];
    P.stash[B.ore] = (P.stash[B.ore] || 0) + ORE_PER_BAR;
    P.stash[6] = (P.stash[6] || 0) + B.coal;
    n++;
  }
  F.q = [];
  saveNow(true, true);
  return n ? "대기열 " + n + "개를 취소하고 재료를 돌려받았어요" : "비울 대기열이 없어요";
}
export function furnaceSkillUp() {                                // 성공률 강화: 돈 + 주괴
  const F = S.acct.furnace, c = SKILL_COST[F.skill || 0];
  if (!c) return "성공률이 이미 최고예요";
  if (P.money < c.money) return "돈이 부족해요 (" + won(c.money) + ")";
  if ((P.bars[c.bar] || 0) < c.n) return BARS[c.bar].name + "이(가) " + c.n + "개 필요해요 (지금 " + (P.bars[c.bar] || 0) + "개)";
  P.money -= c.money; P.bars[c.bar] -= c.n; if (P.bars[c.bar] <= 0) delete P.bars[c.bar];
  F.skill = (F.skill || 0) + 1;
  saveNow(true, true);
  return "제련 숙련 Lv." + F.skill + "! 성공률 +" + Math.round(SKILL_STEP * 100) + "%";
}
export function furnaceUpgrade() {
  const F = S.acct.furnace, nx = FURNACE_LV[F.lv + 1];
  if (!nx) return "이미 최고 단계예요";
  if (P.money < nx.cost) return "돈이 부족해요 (" + won(nx.cost) + ")";
  furnaceTick();                                                   // 지금까지는 예전 속도로 계산해 두고 강화
  P.money -= nx.cost; F.lv++;
  saveNow(true, true);
  return "용광로 Lv." + F.lv + " 강화 완료!";
}
S.furnaceAnnounce = 0; S.furnaceFails = 0; S.furnaceSel = 0;
// 재련은 실제 시각(Date.now) 기준 (2026-11-29): 예전엔 프레임 시간(dt)으로만 줄여서 상점·창고 창, 탭 숨김, 휴대폰 화면 끔,
// 게임을 끈 동안엔 멈췄음. 이제 F.at(마지막으로 계산한 때, ms)부터 지난 시간 × 속도만큼 대기열을 한꺼번에 처리.
// F.at 은 세이브에 같이 들어가서(job.left 와 같은 순간 값) 껐다 켜면 밀린 만큼 완성됨.
export function furnaceTick(now) {
  const F = S.acct && S.acct.furnace;
  if (!F) return 0;
  const t = Number.isFinite(now) ? now : Date.now();
  if (!F.q.length || !(F.at > 0) || t < F.at) { F.at = t; return 0; }   // 쉬는 중 · 기록 없음 · 시계가 뒤로 감 → 지금부터 셈
  let left = (t - F.at) / 1000 * FURNACE_LV[F.lv].speed;            // 처리할 재련 시간(초)
  F.at = t;
  let ok = 0, bad = 0, last = null;
  while (F.q.length && left > 0) {
    const job = F.q[0];
    if (job.left > left) { job.left -= left; break; }
    left -= Math.max(0, job.left);                                   // 남은 시간은 다음 주괴로 넘김
    F.q.shift(); last = job.m;
    if (furnaceFinish(job)) ok++; else bad++;
  }
  if (!ok && !bad) return 0;
  const near = Math.abs(P.x - (BUILD_COLS[B_FURN][1] + 0.3) * T) < 6 * T && P.y < SURF * T;
  if (near && S.state === "play") {                                  // 한꺼번에 여러 개 나와도 글자는 하나만
    const one = ok + bad === 1;
    floaters.push({ x: (BUILD_COLS[B_FURN][1] + 0.3) * T, y: (SURF - 2) * T,
      text: !ok ? "제련 실패…" : one ? "+" + BARS[last].name : "+주괴 " + ok + "개", color: ok ? BARS[last].pal[1] : "#9aa3b8", life: 1.2 });
  }
  if (!F.q.length) furnaceDoneMsg();
  if (ok) checkQuests(false);
  return ok + bad;
}
function furnaceFinish(job) {                                       // 주괴 하나 끝: 성공이면 참
  const F = S.acct.furnace, L = FURNACE_LV[F.lv];
  if (Math.random() >= smeltRate(job.m)) {                          // 실패: 재료만 날아감 (성공률은 숙련으로 올림)
    S.acct.stats.smeltFail = (S.acct.stats.smeltFail || 0) + 1;
    S.furnaceFails = (S.furnaceFails || 0) + 1;
    return false;
  }
  P.bars[job.m] = (P.bars[job.m] || 0) + 1;
  S.acct.stats.smelted = (S.acct.stats.smelted || 0) + 1;
  S.furnaceAnnounce++;
  if (L.save > 0 && Math.random() < L.save) P.stash[6] = (P.stash[6] || 0) + BARS[job.m].coal;   // 강화: 석탄 절약
  addXP(2);
  return true;
}
// 매 프레임(어느 창이든) main.ts 가 부름. dt 는 화덕 불티에만 씀
export function updateFurnace(dt) {
  if (!S.acct || !S.acct.furnace || S.state === "account") return;
  furnaceTick(Date.now());
  if (S.state === "play" && S.acct.furnace.q.length && Math.random() < dt * 5)
    spawn((BUILD_COLS[B_FURN][1] + 0.3) * T + (Math.random() - 0.5) * 30, (SURF - 0.7) * T, (Math.random() - 0.5) * 60, -60 - Math.random() * 80, 0.6, Math.random() < 0.5 ? "#ffd34d" : "#ff8a1f", 2, 200);
}
function furnaceDoneMsg() {                                         // 대기열이 끝나면 한 번 알림 (성공·실패 개수)
  const ok = S.furnaceAnnounce, bad = S.furnaceFails || 0;
  say("용광로: 주괴 " + ok + "개 완성" + (bad ? " · 실패 " + bad + "개" : "") + "!");
  S.furnaceAnnounce = 0; S.furnaceFails = 0; saveNow(false, true);
}
// 용광로 창 열기 (마을 창의 "용광로" 탭. 그리기는 render/townUI.ts)
export function openFurnace() {
  S.state = "furnace"; keysReset(); sfx("open");
  S.stick = null; touch.l = touch.r = touch.u = touch.d = false;
  const F = S.acct && S.acct.furnace;
  if (F && F.q.length) S.furnaceSel = Math.max(0, BAR_KEYS.indexOf(F.q[F.q.length - 1].m));
}
// 창 안의 버튼/키에서 부르는 동작 (결과 메시지는 아래 상세 칸에 표시)
export function furnaceAct(kind, arg) {
  const F = S.acct.furnace, q0 = F.q.length, lv0 = F.lv, sk0 = F.skill || 0;
  if (kind === "smelt") say(furnaceSmelt(BAR_KEYS[S.furnaceSel], arg));
  else if (kind === "up") say(furnaceUpgrade());
  else if (kind === "skill") say(furnaceSkillUp());
  else if (kind === "clear") say(furnaceClear());
  const okk = kind === "smelt" ? F.q.length > q0 : kind === "up" ? F.lv > lv0 : kind === "skill" ? (F.skill || 0) > sk0 : q0 > 0;
  sfx(okk ? (kind === "clear" ? "click" : "buy") : "error");               // 됐으면 띵, 안 됐으면 삐
}
// 지금 고른 주괴를 몇 개까지 넣을 수 있는지
export function furnaceCan(k) {
  const B = BARS[k], F = S.acct.furnace, L = FURNACE_LV[F.lv];
  return Math.max(0, Math.min(L.cap - F.q.length, Math.floor((P.stash[B.ore] || 0) / ORE_PER_BAR), Math.floor((P.stash[6] || 0) / B.coal)));
}
