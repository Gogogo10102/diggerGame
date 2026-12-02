// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "../art/buildings.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { CRAFT_ICON } from "../art/itemIcons.ts";
import { LAYERS, ORE_COL, PX, SURF, T, TILE, layerOf } from "./config.ts";
import { P } from "./player.ts";
import { S } from "./state.ts";
import { LOOK } from "../data/consumables.ts";
import { solid } from "./world.ts";
import { CATS, ITEMS, gunMult, itemLv } from "../data/items.ts";
import { cv } from "../render/util.ts";
import { updateDebris } from "../systems/collapseFx.ts";
import { lsSet } from "../ui/inventory.ts";

// 연료 소모(초당). 기본 연료·소모량은 여기서 조절
export const FUEL_BASE = 60, FUEL_IDLE = 0.12, FUEL_THRUST = 0.7, FUEL_DIG = 0.3;
S.MINER_LV = 1;                                   // 광부 레벨 (레벨당 채굴 +1.2%, 판매가 +0.4%)
export const PICK_BASE = 0.5;                     // 기본 곡괭이 채굴력 (로봇 기본 드릴 = 1)

// ---- 장비 칸: 분류마다 하나만 껴서 그 장비의 고유 값이 곧 능력치 (items.ts 의 slot 분류) ----
//  P.eq[분류 icon] = 낀 장비 id ("" = 안 낌 → 기본값). 기록이 없으면 가진 것 중 가장 높은 단계(예전 세이브·처음)
//  특수·제작 장비는 낀 값에 더해지는 보너스 → 하나씩 끼고 뺌 (P.off = 빼 둔 것)
export const HP_BASE = 100;            // 최대 산소 기본값 (2026-11-28 체력 → 2026-11-29 산소. 저장 이름은 hp 그대로)
export const SLOT_BASE = { gun: 0, hp: HP_BASE, pick: PICK_BASE, rocket: 0, drill: 1, fuel: FUEL_BASE, cargo: 4, stack: 50, thrust: 1, speed: 1, light: 1 };   // 화물 = 칸 4 × 칸당 50개 (2026-11-28)
export const SLOT_OF = {};                                       // 장비 id → 장비 칸 분류
for (const c of CATS) if (c.slot) for (const id of c.ids) SLOT_OF[id] = c;
export const EQUIP_FIXED = { robot: true };                     // 탈것은 빼는 대상이 아님
export function slotItem(cat) {                                 // 그 칸에 낀 장비 id (없으면 null)
  const e = P.eq && P.eq[cat.icon];
  if (e !== undefined) return e && P.items[e] ? e : null;
  let top = null;
  for (const id of cat.ids) if (P.items[id]) top = id;
  return top;
}
export const worn = (id) => !!P.items[id] && (SLOT_OF[id] ? slotItem(SLOT_OF[id]) === id : !!ITEMS[id].lv || !(P.off && P.off[id]));
//  바꾼 뒤 화물이 용량을 넘으면 되돌리고 이유를 돌려줌 (성공이면 "")
function equipCheck(undo) {
  recalcStats();
  const n = cargoUsed();
  if (n > STAT.cargo) { undo(); recalcStats(); return "화물이 " + n + "칸이라 더 작은 화물칸으로 못 바꿔요 (먼저 보관하거나 팔아요)"; }
  if (P.fuel > STAT.fuel) P.fuel = STAT.fuel;                   // 작은 탱크로 바꾸면 넘친 연료는 버림
  return "";
}
//  장비 칸에 끼기 (id = null 이면 빼기 → 기본값)
export function equipSlot(cat, id) {
  if (id && !P.items[id]) return "";
  const had = P.eq[cat.icon];
  P.eq[cat.icon] = id || "";
  return equipCheck(() => { if (had === undefined) delete P.eq[cat.icon]; else P.eq[cat.icon] = had; });
}
//  특수·제작 장비 하나씩 끼고 빼기 (장비 칸 장비면 그 칸에 끼기/빼기)
export function equipToggle(id) {
  if (!P.items[id] || EQUIP_FIXED[id] || ITEMS[id].lv) return "";   // 레벨 장비는 늘 켜져 있음 (끼고 뺄 수 없음)
  if (SLOT_OF[id]) return equipSlot(SLOT_OF[id], worn(id) ? null : id);
  const was = !!P.off[id];
  if (was) delete P.off[id]; else P.off[id] = true;
  return equipCheck(() => { if (was) P.off[id] = true; else delete P.off[id]; });
}
//  새로 사거나 만든 장비는 바로 낌
export function equipNew(id) {
  if (SLOT_OF[id]) P.eq[SLOT_OF[id].icon] = id;
  else delete P.off[id];
}

// 캔 광물 1칸에서 나오는 개수: 행운이 1.3 이면 2개 확정 + 30% 확률로 1개 더
// 한 번 캘 때 나오는 개수 (2026-11-28 방치형 개편): 광물마다 기본 개수(TILE.yield, 얕을수록 많음) × (1 + 행운 × LUCK_K) × 0.75~1.25
//   행운 장비를 다 올리면(행운 약 +600%) 석탄 ~70개 · 미스릴 ~28개 · 별 조각 ~3.5개. 소수 부분은 그 확률로 하나 더
export const LUCK_K = 1;
export const oreMean = (id) => (TILE[id] && TILE[id].yield ? TILE[id].yield : 1) * (1 + Math.max(0, STAT.lucky) * LUCK_K);
export const oreYield = (id) => { const m = oreMean(id) * (0.75 + Math.random() * 0.5); return Math.max(1, Math.floor(m) + (Math.random() < m % 1 ? 1 : 0)); };

// ---- 능력치: 장비 칸 값 + 보너스(특수·제작) + 레벨 ----
export const STAT = { gun: 0, drill: 1, fuel: FUEL_BASE, cargo: 4, stack: 50, thrust: 1, speed: 1, light: 1, eff: 1, sell: 1, lucky: 0, pick: PICK_BASE, rocket: 0, hp: HP_BASE };
// 경력 보너스 (환생 년차, 2026-12-02): 수익 ×2^(년차-1) · 산소 +20%/년
export const yearSell = () => Math.pow(2, Math.max(0, (P.year || 1) - 1));
export const yearO2 = () => 1 + 0.2 * Math.max(0, (P.year || 1) - 1);
export function recalcStats() {
  const s = { drill: 0, fuel: 0, cargo: 0, thrust: 0, speed: 0, light: 0, eff: 0, sell: 0, lucky: 0, pick: 0, rocket: 0, robot: 0, hp: 0, tele: 0 };
  const v = { ...SLOT_BASE };
  for (const c of CATS) if (c.slot) { const id = slotItem(c); if (id) { v[c.slot] = ITEMS[id].fx[c.slot]; if (ITEMS[id].fx.stack) v.stack = ITEMS[id].fx.stack; } }
  let sellMul = 1;                                                 // 레벨 장비(골드): 장비끼리 곱함 (고글 Lv.100 ×3 · 분석기 ×4 …)
  for (const id in P.items) {
    const it = ITEMS[id];
    if (it.lv) {                                                     // 레벨 장비는 늘 켜져 있음, 효과 = 레벨 1당 값 × 레벨
      const lv = itemLv(id);
      if (it.fx.sell) sellMul *= 1 + it.fx.sell * lv;
      if (it.fx.lucky) s.lucky += it.fx.lucky * lv;
      if (it.fx.eff) s.eff += it.fx.eff * lv;
      continue;
    }
    if (SLOT_OF[id] || !worn(id)) continue;
    for (const k in it.fx) s[k] += it.fx[k];
  }
  STAT.drill = v.drill + s.drill + (S.MINER_LV - 1) * 0.012;
  STAT.fuel = v.fuel + s.fuel;
  STAT.cargo = v.cargo + s.cargo;        // 화물 칸 수 (제작 장비는 칸을 더함)
  STAT.stack = v.stack;                  // 칸당 쌓는 수 (화물 장비 단계)
  STAT.thrust = v.thrust + s.thrust;
  STAT.speed = v.speed + s.speed;
  STAT.light = v.light + s.light;
  STAT.eff = Math.max(0.4, 1 - s.eff);   // 연료 소모 배율
  STAT.sell = (1 + s.sell + (S.MINER_LV - 1) * 0.004) * sellMul * yearSell();   // 판매가(골드 획득량) 배율
  STAT.lucky = s.lucky;                  // 광물이 더 나올 기대값 (1 넘으면 여러 개, oreYield)
  STAT.pick = v.pick + s.pick + (S.MINER_LV - 1) * 0.006;   // 사람: 곡괭이
  STAT.rocket = v.rocket + s.rocket;     // 사람: 백팩 로켓 추진력 (0 = 로켓 없음 → 못 낢)
  STAT.hp = (v.hp + s.hp) * yearO2();    // 최대 산소 (산소통 장비 칸 값 + 보너스) × 경력 보너스
  { const gid = slotItem(CATS.find((c) => c.icon === "gun")); STAT.gunId = gid; STAT.gun = gid ? ITEMS[gid].fx.gun * gunMult((P.gunLv || {})[gid]) : 0; }   // 낀 무기와 그 위력(dps, 강화 포함)
  {                                      // 로봇 외형: 장비 단계에 따라 달라짐
    const lk = { drill: 0, tracks: 0, lamp: 0, crate: 0, engine: 0, pick: 0, rocket: 0 };
    for (const cat of CATS) {
      if (cat.cons || lk[cat.icon] === undefined) continue;
      cat.ids.forEach((id, i) => { if (worn(id)) lk[cat.icon] = Math.max(lk[cat.icon], i + 1); });
    }
    for (const id in CRAFT_ICON) {
      const k = CRAFT_ICON[id][0];
      if (worn(id) && lk[k] !== undefined) lk[k] = Math.max(lk[k], CRAFT_ICON[id][1] + 1);
    }
    Object.assign(LOOK, lk);
    LOOK.key = [lk.drill, lk.tracks, lk.lamp, lk.crate, lk.engine].join(",");   // (로봇 그림 캐시 키. 곡괭이·로켓 단계 LOOK.pick · LOOK.rocket 은 사람 그림용)
  }
}
recalcStats();
export const maxFuel = () => STAT.fuel;
export const maxHp = () => STAT.hp;
// 텔레포터: 가진 것 중 가장 깊이 갈 수 있는 m (없으면 0). 끼고 빼기와 상관없이 가지고만 있으면 됨
export const teleId = () => { for (const id in P.items) if (ITEMS[id] && ITEMS[id].fx && ITEMS[id].fx.tele) return id; return null; };   // 가진 텔레포터 (하나만)
export const teleMax = () => { let m = 0; for (const id in P.items) { const t = ITEMS[id] && ITEMS[id].fx && ITEMS[id].fx.tele; if (t > m) m = t; } return m; };
// ---- 화물 = 칸 × 칸당 쌓기 (2026-11-28, 마인크래프트처럼). 한 광물이 여러 칸을 쓸 수 있음 ----
export const cargoSlots = () => STAT.cargo;
export const cargoStack = () => STAT.stack;
export const cargoCap = () => STAT.cargo * STAT.stack;             // 다 채우면 들어가는 총 개수
export const cargoUsed = () => { let u = 0; for (const id in P.cargo) u += Math.ceil(P.cargo[id] / STAT.stack); return u; };   // 쓰는 칸 수
// 이 광물을 더 넣을 수 있는 개수 (쓰던 칸의 빈자리 + 빈 칸)
export const cargoRoom = (id) => { const n = P.cargo[id] || 0, part = n % STAT.stack ? STAT.stack - (n % STAT.stack) : 0; return part + Math.max(0, STAT.cargo - cargoUsed()) * STAT.stack; };
export const cargoFull = () => cargoUsed() >= STAT.cargo && Object.keys(P.cargo).every((id) => P.cargo[id] % STAT.stack === 0);
// 넣을 수 있는 만큼 넣고 넣은 개수를 돌려줌
export function cargoAdd(id, n) { const k = Math.max(0, Math.min(n, cargoRoom(id))); if (k > 0) P.cargo[id] = (P.cargo[id] || 0) + k; return k; }
// 지금 파는 힘: 로봇에 타 있으면 드릴, 사람이면 곡괭이
export const drillMult = () => (P.mech ? STAT.drill : STAT.pick);
export const canFly = () => P.mech || STAT.rocket > 0;
export const cargoCount = () => Object.values(P.cargo).reduce((a, b) => a + b, 0);
S.dig = null;
export const ZOOMS = [0, 1, 1.5, 2];                          // 0 = 자동. 0.5 단위라야 도트가 깨지지 않음 (타일이 커서 1배가 기본)
S.zoomSel = 0;
export function autoZoom() {
  const short = Math.min(cv.width, cv.height), n = short < 520 ? 7 : 8.5;   // 짧은 쪽에 보이는 타일 수 목표
  return Math.max(1, Math.min(2, Math.floor(2 * short / (T * n)) / 2));
}
export const curZoom = () => (S.zoomSel > 0 ? ZOOMS[S.zoomSel] : autoZoom());
export const zoomName = () => (S.zoomSel > 0 ? ZOOMS[S.zoomSel] + "x" : "자동(" + autoZoom() + "x)");
export function cycleZoom() {
  S.zoomSel = (S.zoomSel + 1) % ZOOMS.length;
  lsSet("zoom", String(S.zoomSel));
  say("화면 확대: " + zoomName());
}
export const SHOP_PER = 4;                                   // 상점 한 쪽에 보이는 아이템 수
export const bombs = [], flashes = [];
S.shakeT = 0; S.stoneHintT = 0; S.lastRevealKey = "";
S.inShop = true;
S.nearItems = false; S.nearCraft = false; S.nearFurnace = false;
S.shopTab = 0; S.shopSel = 0; S.craftTab = 0; S.craftSel = 0; S.sellSel = 0; S.shopPer = 0; S.townU = 1; S.townLast = null; S.townCloseT = 0; S.townCloseState = null; S.townDimDone = false;
S.state = "title";       // title | play
S.showHelp = true;
S.msg = ""; S.msgT = 0;
S.bannerText = ""; S.bannerT = 0; S.banner = null;
S.animT = 0; S.digPT = 0; S.playT = 0;
export const say = (s) => { S.msg = s; S.msgT = 2.5; };
// 화면 위 알림 띠(지층 진입 · 최고 기록 · 새 광물 · 레벨 업 · 칭호). 한꺼번에 생기면 차례로 하나씩 보여 줌
//  icon: 왼쪽 칸에 그릴 그림(캔버스), col: 제목 색
export const BANNER_T = 3.5;
export const bannerQ = [];
export function pushBanner(title, sub = "", icon = null, col = "#ffd34d") {
  if (bannerQ.length >= 6) bannerQ.shift();                    // 너무 쌓이면 오래된 것부터 버림
  bannerQ.push({ title, sub, icon, col });
}

// 파티클 / 떠오르는 글자
export const parts = [];
export const floaters = [];
export function spawn(x, y, vx, vy, life, color, size, g) {
  const q = { x, y, vx, vy, life, max: life, color, size, g, bounce: false };
  parts.push(q);
  if (parts.length > 500) parts.splice(0, parts.length - 500);   // 너무 많아지면 오래된 것부터
  return q;
}
// 색 섞기 (#rrggbb): amt > 0 이면 흰색 쪽으로, < 0 이면 검정 쪽으로. 다른 모양의 색이면 그대로
function shade(hex, amt) {
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("");
}
// 파는 방향 → 파낸 칸에서 파편이 나오는 쪽(바깥 방향)의 단위 벡터. 아래를 파면 위로, 위를 파면 아래로, 옆을 파면 플레이어 쪽으로
export function faceN(dir) { return dir === "down" ? [0, -1] : dir === "up" ? [0, 1] : dir === "left" ? [1, 0] : [-1, 0]; }
// 파편 (2026-11-30 다시 만듦): 드릴·곡괭이가 닿은 면에서 부채꼴로 튀어나옴
//   dir = 파는 방향 ("down" 아래 칸 / "up" 위 칸 / "left" 왼쪽 칸 / "right" 오른쪽 칸), 방향 없으면 폭발처럼 사방
//   kind = "tick"(드릴이 갈리는 중 · 가루 위주) / "hit"(곡괭이 한 번 · 덩이 섞임) / "break"(칸이 부서짐 · 큰 덩이) / "boom"(폭발, 사방)
//   모양(q.shape): grain 가루 · chunk 덩이(밝은 윗면·어두운 아랫면 + 그림자) · spark 단단한 돌에 튀는 불꽃줄 · glint 광물 반짝임
export function chips(c, r, id, n, power, dir, kind) {
  const L = LAYERS[layerOf(r - SURF)];
  const base = id === 17 ? ["#8a5a30", "#b07a44", "#ffcc33"] : id >= 12 && !ORE_COL[id] ? ["#8a90a0", "#5b606e", "#b0b6c6"] : id > 1 ? [ORE_COL[id][1], L.base, ORE_COL[id][0]] : [L.base, L.hi, L.lo];   // 17 보물 상자 = 나무·금 조각
  const kd = kind || (n >= 10 ? "break" : n >= 5 ? "hit" : "tick"), boom = kd === "boom" || !dir;
  const [nx, ny] = faceN(dir || "down"), tx = -ny, ty = nx;           // (nx,ny) = 바깥 방향 · (tx,ty) = 면을 따라가는 방향
  const k = PX * power, rnd = Math.random;
  const spread = kd === "break" ? 1.7 : kd === "hit" ? 1.25 : 0.85;   // 부채꼴 각도(라디안)
  const ang0 = Math.atan2(ny, nx), cx = (c + 0.5) * T, cy = (r + 0.5) * T;
  const hardBlk = id === 12 || id === 13 || id === 16;                // 돌·기초·경암: 불꽃이 튐
  for (let i = 0; i < n; i++) {
    let x, y, ang;
    if (boom) { x = cx + (rnd() - 0.5) * T * 0.7; y = cy + (rnd() - 0.5) * T * 0.7; ang = rnd() * Math.PI * 2; }
    else {                                                           // 칸의 바깥 면(안쪽 2~8px) 위 한 점에서 시작
      const off = T / 2 - 2 - rnd() * 6, u = (0.12 + rnd() * 0.76 - 0.5) * T;
      x = cx + nx * off + tx * u; y = cy + ny * off + ty * u;
      ang = ang0 + (rnd() - 0.5) * spread;
    }
    const q0 = rnd(), shape = q0 < (kd === "tick" ? 0.7 : kd === "hit" ? 0.5 : 0.35) ? "grain" : "chunk";
    const sp = (shape === "grain" ? 70 + rnd() * 150 : 50 + rnd() * (kd === "break" ? 170 : 120)) * k;
    const col = base[(rnd() * base.length) | 0];
    const size = shape === "grain" ? 2 : kd === "break" && rnd() < 0.35 ? 8 : [4, 6, 6][(rnd() * 3) | 0];
    const p = spawn(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp - (boom ? 40 * k : 0), (shape === "grain" ? 0.35 : 0.55) + rnd() * 0.4, col, size, (shape === "grain" ? 560 : 760) * PX);
    p.shape = shape; p.hi = shade(col, 0.28); p.lo = shade(col, -0.38);
    p.drag = shape === "grain" ? 1.6 : 0.5;                          // 가루는 공기에 걸려 금방 느려짐
    p.bounce = shape === "chunk";                                    // 덩이는 바닥에 떨어져 톡 튀고 멈춤
  }
  if (hardBlk && !boom && kd !== "tick") {                           // 단단한 돌: 노란 불꽃줄
    for (let i = 0, m = kd === "break" ? 5 : 3; i < m; i++) {
      const a = ang0 + (rnd() - 0.5) * 1.4, sp = (170 + rnd() * 150) * k, off = T / 2 - 4, u = (rnd() - 0.5) * T * 0.6;
      const p = spawn(cx + nx * off + tx * u, cy + ny * off + ty * u, Math.cos(a) * sp, Math.sin(a) * sp, 0.14 + rnd() * 0.14, rnd() < 0.5 ? "#fff6c8" : "#ffd45a", 2, 260 * PX);
      p.shape = "spark"; p.drag = 2;
    }
  }
  if (id > 1 && ORE_COL[id] && !boom && kd !== "tick") {             // 광물: 제 색 반짝임이 떠오름
    for (let i = 0, m = kd === "break" ? 3 : 1; i < m; i++) {
      const p = spawn(cx + nx * (T / 2 - 8) + tx * (rnd() - 0.5) * T * 0.6, cy + ny * (T / 2 - 8) + ty * (rnd() - 0.5) * T * 0.6, nx * (14 + rnd() * 26) * PX, ny * (14 + rnd() * 26) * PX - 10 * PX, 0.45 + rnd() * 0.25, ORE_COL[id][0], 8, -30 * PX);
      p.shape = "glint";
    }
  }
}
export function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    q.vy += q.g * dt;
    if (q.drag) { const f = Math.max(0, 1 - q.drag * dt); q.vx *= f; q.vy *= f; }
    if (q.bounce) {                                                // 덩이: 축마다 따로 움직여 옆 벽·천장에 부딪혀 튕김 (처음부터 박혀 있던 칸 안에서는 그대로 통과)
      const px = q.x, py = q.y, emb = solid(Math.floor(px / T), Math.floor(py / T));
      q.life -= dt;
      q.x += q.vx * dt;
      if (!emb && solid(Math.floor(q.x / T), Math.floor(py / T))) { q.x = px; q.vx *= -0.3; }
      q.y += q.vy * dt;
      if (!emb && q.vy < 0 && solid(Math.floor(q.x / T), Math.floor(q.y / T))) { q.y = py; q.vy *= -0.2; }
    } else { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
    if (q.bounce && q.vy > 0 && solid(Math.floor(q.x / T), Math.floor(q.y / T))) {
      q.y = Math.floor(q.y / T) * T - 1;                           // 바닥 위로 올려놓고
      q.vy = q.vy > 120 * PX ? -q.vy * 0.32 : 0;                   // 세게 떨어지면 한 번 더 튀고, 아니면 멈춤
      q.vx *= 0.45;
      if (q.vy === 0) { q.g = 0; q.vx = 0; q.life = Math.min(q.life, 0.35); }   // 바닥에 남았다가 곧 사라짐
    }
    if (q.life <= 0) parts.splice(i, 1);
  }
  updateDebris(dt);
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 36 * dt; f.life -= dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
  // 떠오르는 글자끼리 겹치면(한꺼번에 여러 개: 보물+레벨 업+칭호 등) 먼저 생긴 것을 위로 밀어 줄을 띄움
  for (let i = 0; i < floaters.length; i++) for (let j = i + 1; j < floaters.length; j++) {
    const a = floaters[i], b = floaters[j], dy = a.y - b.y;
    if (Math.abs(a.x - b.x) < 160 && Math.abs(dy) < 20) {
      const up = 20 - Math.abs(dy);
      if (dy <= 0) a.y -= up; else b.y -= up;                         // 위에 있는 쪽을 더 위로
    }
  }
}

