// @ts-nocheck — 새 파일이지만 몬스터·무기 자료가 느슨한 객체라 우선 nocheck (나중에 타입을 붙이면 좋음)
import "./update.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { HH, HW, LAYERS, PX, SURF, T, W, won } from "../core/config.ts";
import { sfx } from "../core/sound.ts";
import { P } from "../core/player.ts";
import { S } from "../core/state.ts";
import { STAT, floaters, parts, pushBanner, say, spawn } from "../core/stats.ts";
import { GUNS, gunMult } from "../data/items.ts";
import { FLYING_MON, LAYER_BOSS, LAYER_MON, WGEN, ensureRect, setTile, solid, spawnRow, tiles } from "../core/world.ts";
import { addXP } from "../data/progress.ts";
import { saveNow } from "../save/account.ts";
import { hurt } from "./update.ts";

// =====================================================================
//  몬스터 · 자동 사격 (2026-12-02 동굴 탐험 개편)
//   - 몬스터 자리는 world.ts 의 동굴 설계(planCaves)가 정함. 가까이 가면 나타나고, 잡으면 P.kills 에 남아 다시 안 나옴(그 광산에서만).
//   - 모든 공격은 맞기 전에 붉은 표시(delay)가 뜸. 패턴은 돌진·탄·낙하·장판·자폭 다섯 가지뿐 (폰에서도 피할 수 있게).
//   - 내 무기는 사거리 안 가장 가까운 적을 자동으로 쏨. 사람이 하는 건 움직이기뿐.
// =====================================================================
export const HPL = [1, 3, 9, 27, 70, 180, 450, 1100];                 // 지층별 체력 배율
export const dmgOf = (li) => Math.round(8 * (1 + 0.8 * li));          // 지층별 한 방 피해 (산소 기준: 기본 100 ~ 산소통 900)
export const ATTR_NAME = { fire: "불", ice: "냉기", elec: "전기", pierce: "관통", blast: "폭발" };
export const ATTR_COL = { fire: "#ff8a1f", ice: "#7fe0ff", elec: "#ffe84a", pierce: "#d6e4ff", blast: "#ff6a5a" };
// 몬스터 도감: hp 기본(×지층 배율) · sz 크기(px, 가로·세로) · spd 걸음(칸/초) · weak 약점 · col [몸, 어두운, 눈/밝은] · ai · dmgK 피해 배율
export const MON = {
  slime: { name: "점액 슬라임", hp: 40, sz: [44, 34], spd: 1.5, weak: "fire", col: ["#6ccf5a", "#3c8c3a", "#eaffd0"], ai: "crawl", shape: "blob" },
  slimelet: { name: "작은 슬라임", hp: 14, sz: [28, 22], spd: 2.2, weak: "fire", col: ["#6ccf5a", "#3c8c3a", "#eaffd0"], ai: "crawl", shape: "blob", mini: true },
  bat: { name: "동굴 박쥐", hp: 22, sz: [38, 24], spd: 3.4, weak: "elec", col: ["#5a4a6e", "#352c46", "#ff6b6b"], ai: "bat", shape: "fly" },
  worm: { name: "점토 지렁이", hp: 60, sz: [40, 40], spd: 0, weak: "blast", col: ["#c98a6a", "#8f5a40", "#fff0e0"], ai: "worm", shape: "long" },
  toad: { name: "진흙 두꺼비", hp: 70, sz: [50, 36], spd: 1.2, weak: "pierce", col: ["#8a7a3a", "#5a4e22", "#ffe066"], ai: "toad", shape: "blob" },
  spider: { name: "돌 거미", hp: 55, sz: [46, 30], spd: 2.6, weak: "blast", col: ["#6b6f80", "#3e4150", "#ff6b6b"], ai: "spider", shape: "fly" },
  gasbug: { name: "가스 벌레", hp: 40, sz: [40, 32], spd: 1.5, weak: "pierce", col: ["#a6c43a", "#6a8420", "#f4ffb0"], ai: "bloat", shape: "blob" },
  wisp: { name: "코어 정령", hp: 50, sz: [36, 36], spd: 2.0, weak: "ice", col: ["#b890ff", "#6a44b8", "#ffffff"], ai: "wisp", shape: "eye", ghost: true },
  turtle: { name: "수정 거북", hp: 110, sz: [54, 38], spd: 1.0, weak: "pierce", col: ["#5fc4c4", "#2f7c80", "#e0ffff"], ai: "turtle", shape: "blob" },
  lizard: { name: "불도마뱀", hp: 80, sz: [52, 30], spd: 2.4, weak: "ice", col: ["#e0502a", "#8c2a14", "#ffd34d"], ai: "lizard", shape: "long" },
  snail: { name: "마그마 달팽이", hp: 130, sz: [48, 34], spd: 0.8, weak: "ice", col: ["#ff8a3a", "#a8421a", "#ffe9a0"], ai: "snail", shape: "blob" },
  jelly: { name: "프리즘 해파리", hp: 36, sz: [38, 40], spd: 1.4, weak: "elec", col: ["#8fe8ff", "#4aa8c8", "#ffffff"], ai: "jelly", shape: "eye" },
  crystalgolem: { name: "수정 골렘", hp: 120, sz: [54, 56], spd: 1.0, weak: "blast", col: ["#9fb0ff", "#5a68c8", "#ffffff"], ai: "shard", shape: "tall" },
  trilobite: { name: "화석 삼엽충", hp: 100, sz: [56, 30], spd: 1.6, weak: "pierce", col: ["#a89878", "#6e6248", "#ffeec8"], ai: "roll", shape: "long" },
  bonethrower: { name: "뼈 투척병", hp: 80, sz: [40, 56], spd: 1.4, weak: "fire", col: ["#e8e0c8", "#a89e80", "#ff5a4a"], ai: "bone", shape: "tall" },
  tentacle: { name: "그림자 촉수", hp: 90, sz: [34, 50], spd: 0, weak: "fire", col: ["#3a2a5a", "#1c1230", "#c070ff"], ai: "tentacle", shape: "tall" },
  eye: { name: "심연의 눈", hp: 70, sz: [42, 42], spd: 2.2, weak: "blast", col: ["#2a2a44", "#14141f", "#ff3a5a"], ai: "eye", shape: "eye" },
  // 보스 (체력 ×12 · pats = 돌아가며 쓰는 패턴)
  kingslime: { name: "킹 슬라임", boss: true, hp: 40, sz: [110, 84], spd: 0.9, weak: "fire", col: ["#6ccf5a", "#3c8c3a", "#eaffd0"], pats: ["jump", "jump", "summon"], mins: "slimelet", shape: "blob" },
  mudgolem: { name: "머드 골렘", boss: true, hp: 40, sz: [96, 120], spd: 0.8, weak: "blast", col: ["#b0805a", "#6e4a30", "#fff0b0"], pats: ["swipe", "pool", "jump"], shape: "tall" },
  spiderqueen: { name: "갱도 거미 여왕", boss: true, hp: 40, sz: [120, 80], spd: 1.1, weak: "blast", col: ["#6b6f80", "#3e4150", "#ff6b6b"], pats: ["web", "summon", "fan"], mins: "spider", shape: "fly" },
  coreguard: { name: "코어 수호자", boss: true, hp: 40, sz: [100, 100], spd: 0.7, weak: "ice", col: ["#8a5ad8", "#4a2a8c", "#ffffff"], pats: ["laser", "summon", "fan"], mins: "wisp", float: true, shape: "eye" },
  lavagolem: { name: "용암 골렘", boss: true, hp: 40, sz: [110, 130], spd: 0.8, weak: "ice", col: ["#d84a24", "#7c200c", "#ffd34d"], pats: ["jump", "rain", "swipe"], shape: "tall" },
  hydra: { name: "크리스탈 히드라", boss: true, hp: 40, sz: [130, 100], spd: 0.7, weak: "elec", col: ["#7fe0e0", "#3a8c9c", "#ffffff"], pats: ["heads", "fan", "laser"], shape: "tall" },
  dragon: { name: "용골 드래곤", boss: true, hp: 40, sz: [150, 100], spd: 0.9, weak: "fire", col: ["#d8ccae", "#8c8068", "#ff5a4a"], pats: ["sweep", "rain", "fan", "jump"], shape: "long" },
  voidheart: { name: "공허의 심장", boss: true, hp: 40, sz: [120, 120], spd: 0.6, weak: "blast", col: ["#3a2a6a", "#14101f", "#c070ff"], pats: ["laser", "rain", "jump", "heads", "summon"], mins: "eye", float: true, shape: "eye" },
};
export const mons = [], pshots = [], eshots = [], zones = [], beams = [], corpses = [], fxs = [];   // corpses = 죽는 모습(그림 프레임) 재생 중인 것
const act = new Map();                                              // 번호 → 지금 나와 있는 몬스터
S.slowT = 0; S.gunCd = 0; S.spawnT = 0; S.bossBar = null; S.fireBlink = 0;
const rnd = Math.random;
const GRAV = 900 * PX;

// ---- 칸 충돌 ----
const boxHit = (x, y, w, h) => {
  const c0 = Math.floor((x - w / 2) / T), c1 = Math.floor((x + w / 2 - 0.001) / T), r0 = Math.floor((y - h / 2) / T), r1 = Math.floor((y + h / 2 - 0.001) / T);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (solid(c, r)) return true;
  return false;
};
const lineClear = (x0, y0, x1, y1) => {                              // 두 점 사이에 단단한 칸이 없나 (마지막 칸 빼고)
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 12);
  for (let i = 1; i < n; i++) { const k = i / n; if (solid(Math.floor((x0 + (x1 - x0) * k) / T), Math.floor((y0 + (y1 - y0) * k) / T))) return false; }
  return true;
};
export const monDmg = (m) => Math.round(dmgOf(m.li) * (m.def.boss ? 1.4 : 1) * (m.def.mini ? 0.6 : 1));
const pcx = () => P.x, pcy = () => P.y;

// ---- 몬스터 만들기 / 없애기 ----
function makeMon(type, x, y, li, key, plain) {
  const def = MON[type];
  const hp = Math.round(def.hp * HPL[li] * (def.boss ? 12 : 1));
  const m = { type, def, key, li, x, y, vx: 0, vy: 0, w: def.sz[0], h: def.sz[1], hp, max: hp, face: 1, t: rnd() * 2, cd: 1 + rnd() * 2, st: "", stT: 0,
    flash: 0, slowT: 0, onGround: false, ghost: !!def.ghost, boss: !!def.boss, hidden: false, shield: false, acc: 0, accT: 0, pi: 0, plain: !!plain };
  mons.push(m); if (key !== null && key !== undefined) act.set(key, m);
  return m;
}
export function spawnPlanned(dt) {
  const pl = WGEN.plan;
  if (!pl || P.dead > 0) return;
  S.spawnT -= dt; if (S.spawnT > 0) return;
  S.spawnT = 0.3;
  const px = P.x, py = P.y, near = 36 * T;
  for (const sp of pl.spawns) {
    if (act.has(sp.key) || P.kills[sp.key]) continue;
    const x = (sp.c + 0.5) * T;
    if (Math.abs(x - px) > near) continue;
    if (sp.r === undefined) sp.r = spawnRow(sp);
    const y = (sp.r + 0.5) * T;
    if (Math.hypot(x - px, y - py) > near) continue;
    ensureRect(sp.c - 3, sp.r - 3, sp.c + 3, sp.r + 3);
    const def = MON[sp.type], m = makeMon(sp.type, x, y, sp.li, sp.key);
    m.y = def.boss && !def.float ? (sp.r + 1) * T - m.h / 2 - 1 : (FLYING_MON[sp.type] || def.float ? y : (sp.r + 1) * T - m.h / 2 - 1);
    if (sp.type === "spider") { let cr = sp.r; while (cr > sp.r - 9 && !solid(sp.c, cr - 1)) cr--; m.ceil = true; m.y = cr * T + m.h / 2 + 2; }   // 거미는 천장에 매달림
    if (sp.type === "worm" || sp.type === "tentacle") m.anchor = true;
    m.home = { x, y: m.y };
    if (def.boss) bossGateCheck(sp.li);
  }
  for (let i = mons.length - 1; i >= 0; i--) {                       // 너무 멀어지면 거둠 (다시 오면 처음 모습으로)
    const m = mons[i], far = (m.boss ? 90 : 70) * T;
    if (Math.abs(m.x - px) > far || Math.abs(m.y - py) > far) removeMon(i, true);
  }
}
function removeMon(i, quiet) {
  const m = mons[i]; mons.splice(i, 1);
  if (m.key !== null && m.key !== undefined && act.get(m.key) === m) act.delete(m.key);
  if (!quiet) return;
}
export function clearMonsters() { mons.length = 0; act.clear(); pshots.length = 0; eshots.length = 0; zones.length = 0; beams.length = 0; corpses.length = 0; fxs.length = 0; S.bossBar = null; }
// 이미 잡은 보스의 돌 마개가 남아 있으면 열어 줌
function bossGateCheck(li) {
  if (!P.kills["b" + li]) return;
  openGate(li, true);
}
export function openGate(li, quiet) {
  const pl = WGEN.plan;
  if (!pl) return;
  let n = 0;
  for (const g of pl.gates) if (g.li === li) {
    ensureRect(g.x - 2, g.r0, g.x + 4, g.r1);
    for (let r = g.r0; r <= g.r1; r++) for (let c = g.x - 1; c < g.x + 3; c++) if (tiles[r * W + c] === 12) { setTile(r * W + c, 0); n++; }
    if (n && !quiet) { S.shakeT = 0.6; sfx("rumble"); }
  }
  return n;
}

// ---- 피해 주기 ----
function popText(m, amt, col) { m.acc += amt; if (col) m.accCol = col; }
export function hitMon(m, amount, attr, opt) {
  if (m.hp <= 0) return;
  if (m.hidden) return;
  if (m.shield) { floaters.push({ x: m.x, y: m.y - m.h / 2 - 8, text: "튕김", color: "#9aa0b4", life: 0.5 }); sfx("click"); return; }
  let d = amount, col = "#ffffff";
  if (attr && m.def.weak === attr) { d *= 1.5; col = ATTR_COL[attr]; if (!m.weakShown || S.animT - m.weakShown > 1.2) { m.weakShown = S.animT; floaters.push({ x: m.x, y: m.y - m.h / 2 - 20, text: "약점!", color: col, life: 0.7 }); } }
  m.hp -= d; m.flash = 0.1;
  if (opt && opt.slow) m.slowT = Math.max(m.slowT, opt.slow);
  popText(m, d, col);
  if (m.boss) { S.bossBar = { m, t: 3 }; }
  if (m.hp <= 0) killMon(m);
}
function killMon(m) {
  const i = mons.indexOf(m); if (i >= 0) mons.splice(i, 1);
  if (m.key !== null && m.key !== undefined) { act.delete(m.key); P.kills[m.key] = 1; }
  if (m.type === "slime" || m.type === "slimelet" || m.type === "kingslime") corpses.push({ x: m.x, y: m.y, w: m.w, h: m.h, t: 0, f: m.face || 1 });
  sfx(m.boss ? "boom" : "mdie");
  const col = m.def.col[0];
  for (let k = 0; k < (m.boss ? 40 : 14); k++) spawn(m.x + (rnd() - 0.5) * m.w, m.y + (rnd() - 0.5) * m.h, (rnd() - 0.5) * 300 * PX, -(60 + rnd() * 200) * PX, 0.5 + rnd() * 0.5, k % 3 ? col : m.def.col[2], 4, 700 * PX);
  if (m.def.ai === "shard") for (let a = 0; a < 8; a++) eshots.push({ x: m.x, y: m.y, vx: Math.cos(a * 0.785) * 4 * T, vy: Math.sin(a * 0.785) * 4 * T, dmg: Math.round(monDmg(m) * 0.7), r: 8, life: 1.4, col: "#9fb0ff" });
  if (m.type === "slime" || m.type === "kingslime") { if (m.type === "slime") for (let k = 0; k < 2; k++) { const s = makeMon("slimelet", m.x + (k ? 18 : -18), m.y - 6, m.li, null, true); s.vy = -260 * PX; s.vx = (k ? 1 : -1) * 120 * PX; } }
  if (m.plain) return;                                               // 보스가 불러낸 졸개·갈라진 새끼는 전리품 없음
  // 전리품: 돈 · 경험치 · 화약 조각 (폭탄 재료)
  const li = m.li, money = Math.round(25 * Math.pow(3.6, li) * (m.boss ? 30 : 1) * STAT.sell * (0.8 + rnd() * 0.4));
  P.money += money;
  if (S.acct) { S.acct.stats.earned = (S.acct.stats.earned || 0) + money; S.acct.stats.kills = (S.acct.stats.kills || 0) + 1; }
  addXP(Math.max(1, Math.round((m.boss ? 40 : 3) * (1 + li * 1.6))));
  let pw = 0;
  if (m.boss) pw = 10 + li * 4; else if (rnd() < 0.7) pw = 1 + (li >= 3 ? 1 : 0) + (li >= 6 ? 1 : 0);
  if (pw > 0) P.powder = (P.powder || 0) + pw;
  floaters.push({ x: m.x, y: m.y - m.h / 2, text: "+" + won(money) + (pw ? "  화약 +" + pw : ""), color: "#ffd34d", life: 1.4 });
  if (m.boss) bossDown(m);
  saveNow(true, true);
}
function bossDown(m) {
  const li = m.li;
  const first = !P.bp[li]; P.bp[li] = 1;
  S.bossBar = null; S.shakeT = 0.8;
  const g = Object.keys(GUNS).find((k) => GUNS[k].bp === li);
  pushBanner(m.def.name + " 처치!", (first && g ? "설계도 획득: " + GUNS[g].name + " · " : "") + (li < LAYER_BOSS.length - 1 ? "아래로 가는 문이 열렸어요" : "마지막 보스를 쓰러뜨렸어요!"), null, "#d9b8ff");
  if (li < LAYER_BOSS.length - 1) openGate(li, false);
  say(m.def.name + "을(를) 쓰러뜨렸어요!");
}

// ---- 위험 표시(장판)·탄 만들기 ----
const zc = (x, y, r, delay, dur, dmg, o) => zones.push({ k: "c", x, y, r, delay, dur, dmg, t: 0, tick: 0, once: !(o && o.pool), slow: !!(o && o.slow), done: false, col: (o && o.col) || "#ff4a3a" });
const zr = (x, y, w, h, delay, dur, dmg, o) => zones.push({ k: "r", x, y, w, h, delay, dur, dmg, t: 0, tick: 0, once: !(o && o.pool), slow: false, done: false, col: (o && o.col) || "#ff4a3a" });
const zb = (x, y, ang, len, w, delay, dur, dmg, spin) => zones.push({ k: "b", x, y, ang, len, w, delay, dur, dmg, spin: spin || 0, t: 0, tick: 0, once: false, done: false, col: "#ff4a3a" });
const zw = (x, y, vx, dmg, life) => zones.push({ k: "w", x, y, w: 34, h: 56, vx, delay: 0, dur: life, dmg, t: 0, once: false, tick: 0, done: false, col: "#ffb040" });
const shot = (x, y, tx, ty, spd, dmg, o) => {
  const a = Math.atan2(ty - y, tx - x);
  eshots.push({ x, y, vx: Math.cos(a) * spd * T, vy: Math.sin(a) * spd * T, dmg, r: (o && o.r) || 9, life: (o && o.life) || 4, slow: !!(o && o.slow), col: (o && o.col) || "#ff6a3a", back: o && o.back, t: 0 });
};
const floorY = (x, y) => { let r = Math.floor(y / T); for (let k = 0; k < 40 && !solid(Math.floor(x / T), r); k++) r++; return r * T; };   // x 열에서 y 아래 첫 바닥의 윗면 (px)

// ---- 몬스터 움직임 도우미 ----
function bodyMove(m, dt, ground) {
  const sl = m.slowT > 0 ? 0.5 : 1;
  m.x += m.vx * dt * sl;
  m.blocked = false;
  if (!m.ghost && boxHit(m.x, m.y, m.w, m.h)) { m.x -= m.vx * dt * sl; m.blocked = true; if (ground) m.vx = 0; }
  if (ground) {
    m.vy = Math.min(m.vy + GRAV * dt, 900 * PX);
    m.y += m.vy * dt * sl;
    m.onGround = false;
    if (boxHit(m.x, m.y, m.w, m.h)) { m.y -= m.vy * dt * sl; if (m.vy > 0) m.onGround = true; m.vy = 0; }
  } else {
    m.y += m.vy * dt * sl;
    if (!m.ghost && boxHit(m.x, m.y, m.w, m.h)) { m.y -= m.vy * dt * sl; m.vy = 0; }
  }
}
function walkToward(m, dt, spd, jump) {
  const dir = Math.sign(pcx() - m.x) || 1; m.face = dir;
  m.vx = dir * spd * T;
  if (m.blocked && m.onGround && jump) m.vy = -jump * PX;
  bodyMove(m, dt, true);
}
function flyToward(m, dt, spd, keep, wob) {
  const dx = pcx() - m.x, dy = pcy() - m.y, d = Math.hypot(dx, dy) || 1, dir = d > keep ? 1 : d < keep * 0.7 ? -1 : 0;
  m.face = Math.sign(dx) || m.face;
  m.vx = (dx / d) * dir * spd * T + Math.sin(m.t * 3) * (wob || 0) * T * 0.4;
  m.vy = (dy / d) * dir * spd * T + Math.cos(m.t * 2.3) * (wob || 0) * T * 0.4;
  bodyMove(m, dt, false);
}
const near = (m, tiles_) => Math.hypot(pcx() - m.x, pcy() - m.y) < tiles_ * T;

// ---- 몬스터별 행동 ----
function aiStep(m, dt) {
  const D = monDmg(m), ai = m.def.ai, spd = m.def.spd;
  m.t += dt; m.cd -= dt;
  switch (ai) {
    case "crawl": walkToward(m, dt, spd, 420); break;
    case "bat": {                                                     // 지그재그로 다가와 한 번 돌진 (붉은 선 예고)
      if (m.st === "tele") { m.stT -= dt; m.vx = m.vy = 0; if (m.stT <= 0) { m.st = "dash"; m.stT = 0.45; const a = Math.atan2(m.ty - m.y, m.tx - m.x); m.vx = Math.cos(a) * 10 * T; m.vy = Math.sin(a) * 10 * T; } bodyMove(m, dt, false); }
      else if (m.st === "dash") { m.stT -= dt; bodyMove(m, dt, false); if (m.stT <= 0) { m.st = ""; m.cd = 2.8; } }
      else { flyToward(m, dt, spd, 2.2, 3); if (m.cd <= 0 && near(m, 7)) { m.st = "tele"; m.stT = 0.6; m.tx = pcx(); m.ty = pcy(); zb(m.x, m.y, Math.atan2(m.ty - m.y, m.tx - m.x), 9 * T, 18, 0.6, 0.05, 0, 0); } }
      break;
    }
    case "worm": {                                                    // 땅속에 숨어 있다가 붉은 원 자리에서 솟구침
      m.hidden = m.st !== "up";
      if (m.st === "up") { m.stT -= dt; if (m.stT <= 0) { m.st = ""; m.cd = 2.4; } }
      else if (m.cd <= 0 && Math.abs(pcx() - m.x) < 9 * T && Math.abs(pcy() - m.y) < 6 * T) {
        const x = pcx(), y = floorY(x, pcy());
        zc(x, y - 20, 70, 0.8, 0.2, D, { col: "#ff4a3a" });
        m.cd = 3; m.pend = { x, y }; m.st = "tele"; m.stT = 0.8;
      }
      if (m.st === "tele") { m.stT -= dt; if (m.stT <= 0) { m.st = "up"; m.stT = 1.2; m.x = m.pend.x; m.y = m.pend.y - m.h / 2; m.hidden = false; } }
      break;
    }
    case "toad": {
      if (m.onGround && m.cd <= 0 && near(m, 9)) { m.vy = -560 * PX; m.cd = 1.6; m.vx = Math.sign(pcx() - m.x) * 3.2 * T; m.face = Math.sign(m.vx); }
      if (m.onGround && m.vy === 0 && m.cd > 0.9) m.vx *= 0.8;
      m.spit = (m.spit || 3) - dt; if (m.spit <= 0 && near(m, 9)) { m.spit = 3.5; shot(m.x, m.y - 6, pcx(), pcy(), 3.2, D, { r: 11, col: "#b6a23a", slow: true }); sfx("eshot"); }
      bodyMove(m, dt, true); break;
    }
    case "spider": {
      if (m.ceil) {                                                   // 천장을 기어 플레이어 위로 → 그림자 → 낙하
        if (m.st === "tele") { m.stT -= dt; if (m.stT <= 0) { m.ceil = false; m.st = "drop"; m.vy = 200 * PX; } }
        else { m.vx = Math.sign(pcx() - m.x) * spd * T; m.x += m.vx * dt; if (boxHit(m.x, m.y, m.w, m.h)) m.x -= m.vx * dt;
          if (Math.abs(pcx() - m.x) < 1.3 * T && Math.abs(pcy() - m.y) < 12 * T) { m.st = "tele"; m.stT = 0.8; zc(m.x, floorY(m.x, pcy()) - 14, 56, 0.8, 0.15, D); } }
      } else { if (m.st === "drop") { bodyMove(m, dt, true); if (m.onGround) m.st = ""; } else walkToward(m, dt, spd * 0.8, 420); }
      break;
    }
    case "bloat": {                                                   // 천천히 떠다니다 가까워지면 부풀어 터짐 (멀리서 터뜨리면 안전)
      if (m.st === "tele") { m.stT -= dt; m.pulse = 1 - m.stT / 0.9; if (m.stT <= 0) { zc(m.x, m.y, 2.5 * T, 0, 0.2, D); for (let k = 0; k < 14; k++) spawn(m.x, m.y, (rnd() - 0.5) * 400, (rnd() - 0.5) * 400, 0.5, "#a6c43a", 5, 0); sfx("boom", { vol: 0.4 }); const i = mons.indexOf(m); if (i >= 0) removeMon(i); if (m.key !== null && m.key !== undefined) P.kills[m.key] = 1; } }
      else { flyToward(m, dt, spd, 0.4, 1); if (near(m, 2.8)) { m.st = "tele"; m.stT = 0.9; zc(m.x, m.y, 2.5 * T, 0.9, 0.1, 0, { col: "#a6c43a" }); } }
      break;
    }
    case "wisp": {                                                    // 벽을 통과해 따라오며 느린 탄 세 발
      flyToward(m, dt, spd, 4.5, 2);
      if (m.cd <= 0 && near(m, 9)) { m.cd = 3; const a = Math.atan2(pcy() - m.y, pcx() - m.x); for (const o of [-0.35, 0, 0.35]) eshots.push({ x: m.x, y: m.y, vx: Math.cos(a + o) * 3 * T, vy: Math.sin(a + o) * 3 * T, dmg: D, r: 9, life: 4, col: "#c8a8ff", t: 0 }); sfx("eshot"); }
      break;
    }
    case "turtle": {                                                  // 껍질이 열린 순간(깜빡임)에만 피해 · 열리면 돌진
      m.cyc = (m.cyc || 0) + dt; const ph = m.cyc % 4.4;
      m.shield = ph > 1.6;
      if (!m.shield && ph < 0.1 && !m.dashed) { m.dashed = true; m.dashT = 0.6; m.dashDir = Math.sign(pcx() - m.x) || 1; }
      if (ph > 1.6) m.dashed = false;
      if (m.dashT > 0) { m.dashT -= dt; m.vx = m.dashDir * 6.5 * T; bodyMove(m, dt, true); } else walkToward(m, dt, spd, 380);
      break;
    }
    case "lizard": {
      m.vol = (m.vol || 0);
      if (m.st === "tele") { m.stT -= dt; m.vx = 0; bodyMove(m, dt, true); if (m.stT <= 0) { m.st = "dash"; m.stT = 0.5; m.dashDir = Math.sign(pcx() - m.x) || 1; } }
      else if (m.st === "dash") { m.stT -= dt; m.vx = m.dashDir * 8 * T; bodyMove(m, dt, true); if (m.stT <= 0) { m.st = ""; m.cd = 2.6; } }
      else { walkToward(m, dt, spd, 420);
        if (m.cd <= 0 && near(m, 9)) { m.n = (m.n || 0) + 1; if (m.n % 2) { shot(m.x, m.y - 4, pcx(), pcy(), 5, D, { r: 8, col: "#ff8a1f" }); m.fire2 = 0.25; m.cd = 1.6; } else { m.st = "tele"; m.stT = 0.6; zr(m.x + Math.sign(pcx() - m.x) * 4 * T, m.y, 8 * T, 36, 0.6, 0.05, 0); m.cd = 0; } } }
      if (m.fire2 > 0) { m.fire2 -= dt; if (m.fire2 <= 0) shot(m.x, m.y - 4, pcx(), pcy(), 5, D, { r: 8, col: "#ff8a1f" }); }
      break;
    }
    case "snail": {
      walkToward(m, dt, spd, 300);
      if (m.cd <= 0) { m.cd = 1.4; zc(m.x, m.y + m.h / 2 - 8, 34, 0, 3.5, Math.round(D * 0.4), { pool: true, col: "#ff6a1a" }); }
      break;
    }
    case "jelly": {                                                   // 떠다니다 붉은 선(예고) → 빛줄기
      flyToward(m, dt, spd, 5.5, 2);
      if (m.cd <= 0 && near(m, 9) && lineClear(m.x, m.y, pcx(), pcy())) { m.cd = 3.2; zb(m.x, m.y, Math.atan2(pcy() - m.y, pcx() - m.x), 11 * T, 22, 0.8, 0.25, D, 0); sfx("warn", { vol: 0.3 }); }
      break;
    }
    case "shard": walkToward(m, dt, spd, 300); break;
    case "roll": {
      if (m.st === "tele") { m.stT -= dt; m.vx = 0; bodyMove(m, dt, true); if (m.stT <= 0) { m.st = "dash"; m.stT = 0.75; m.dashDir = Math.sign(pcx() - m.x) || 1; } }
      else if (m.st === "dash") { m.stT -= dt; m.vx = m.dashDir * 11 * T; bodyMove(m, dt, true); if (m.blocked) m.dashDir *= -1; if (m.stT <= 0) { m.st = ""; m.cd = 2.8; } }
      else { walkToward(m, dt, spd, 300); if (m.cd <= 0 && near(m, 9)) { m.st = "tele"; m.stT = 0.7; zr(m.x + Math.sign(pcx() - m.x) * 5 * T, m.y, 10 * T, 34, 0.7, 0.05, 0); } }
      break;
    }
    case "bone": {                                                    // 거리를 두고 뼈 부메랑을 던짐 (돌아올 때도 맞으면 피해)
      const dx = pcx() - m.x; m.face = Math.sign(dx) || 1;
      m.vx = Math.abs(dx) < 4.5 * T ? -m.face * spd * T : Math.abs(dx) > 7 * T ? m.face * spd * T : 0;
      bodyMove(m, dt, true);
      if (m.cd <= 0 && near(m, 9)) { m.cd = 3; shot(m.x, m.y - 10, pcx(), pcy(), 6, D, { r: 11, col: "#e8e0c8", back: 1.0, life: 2.4 }); sfx("eshot"); }
      break;
    }
    case "tentacle": {
      if (m.cd <= 0 && near(m, 9)) { m.cd = 3.2; for (const o of [-2.6, 0, 2.6]) { const x = pcx() + o * T, y = floorY(x, pcy()); zc(x, y - 16, 52, 0.9, 0.2, D, { col: "#c070ff" }); } }
      break;
    }
    case "eye": {                                                     // 시야 밖에서 느린 탄 · 가까이 가면 달아남
      const d = Math.hypot(pcx() - m.x, pcy() - m.y);
      flyToward(m, dt, d < 4 * T ? spd * 1.6 : spd * 0.6, 6, 1.5);
      if (d < 4 * T) { m.vx *= -1; m.vy *= -1; bodyMove(m, dt, false); }
      if (m.cd <= 0 && d < 11 * T) { m.cd = 3.5; shot(m.x, m.y, pcx(), pcy(), 3, D, { r: 11, col: "#ff3a5a" }); sfx("eshot"); }
      break;
    }
  }
}

// ---- 보스 ----
const MIN_CAP = 4;
function bossStep(m, dt) {
  const def = m.def, D = monDmg(m);
  m.t += dt; m.cd -= dt;
  if (def.float) { flyToward(m, dt, def.spd, 4.5, 1.2); }
  else { if (m.st !== "air") walkToward(m, dt, def.spd, 0); else bodyMove(m, dt, true); }
  if (m.st === "air") { m.airT -= dt; if (m.airT <= 0) { m.st = ""; m.hidden = false; m.x = m.land.x; m.y = m.land.y; m.vx = m.vy = 0; waveBoth(m, D); S.shakeT = 0.35; sfx("boom", { vol: 0.5 }); } }
  if (m.cd > 0 || !near(m, 26)) return;
  m.cd = (m.hp < m.max * 0.5 ? 2.2 : 3.0);
  const pat = def.pats[m.pi++ % def.pats.length], px = pcx(), py = pcy();
  const fl = floorY(m.x, m.y);
  switch (pat) {
    case "jump": {                                                    // 그림자(붉은 원) 자리로 떨어져 충격파를 양쪽으로
      const x = px, y = floorY(x, py);
      zc(x, y - 10, 1.8 * T, 1.0, 0.2, D); m.st = "air"; m.airT = 1.0; m.land = { x, y: y - m.h / 2 - 1 }; m.hidden = true; m.vx = m.vy = 0; break;
    }
    case "swipe": {                                                   // 앞쪽 부채꼴(사각) 후려치기
      const dir = Math.sign(px - m.x) || 1; zr(m.x + dir * 2.2 * T, m.y + m.h / 4, 3.6 * T, 1.7 * T, 0.8, 0.12, D); break;
    }
    case "pool": zc(px, floorY(px, py) - 14, 1.5 * T, 1.0, 4, Math.round(D * 0.35), { pool: true, slow: true, col: "#b0805a" }); break;
    case "fan": { const a = Math.atan2(py - m.y, px - m.x); for (let k = -2; k <= 2; k++) eshots.push({ x: m.x, y: m.y, vx: Math.cos(a + k * 0.25) * 4 * T, vy: Math.sin(a + k * 0.25) * 4 * T, dmg: D, r: 10, life: 4, col: "#ff6a3a", t: 0 }); sfx("eshot"); break; }
    case "web": { shot(m.x, m.y, px, py, 3.4, D, { r: 14, col: "#e8e8f4", slow: true }); sfx("eshot"); break; }
    case "heads": { const a = Math.atan2(py - m.y, px - m.x); for (const h of [-0.7, 0, 0.7]) for (let k = -1; k <= 1; k++) eshots.push({ x: m.x + h * 40, y: m.y - 20, vx: Math.cos(a + h * 0.5 + k * 0.12) * 3.6 * T, vy: Math.sin(a + h * 0.5 + k * 0.12) * 3.6 * T, dmg: Math.round(D * 0.8), r: 9, life: 4, col: "#7fe0ff", t: 0 }); sfx("eshot"); break; }
    case "laser": { const a0 = Math.atan2(py - m.y, px - m.x) - 0.7; zb(m.x, m.y, a0, 14 * T, 26, 1.1, 2.2, Math.round(D * 0.8), 0.65); sfx("warn", { vol: 0.5 }); break; }
    case "rain": { for (let k = 0; k < 6; k++) { const x = px + (rnd() - 0.5) * 12 * T, y = floorY(x, py); zc(x, y - 12, 0.9 * T, 0.9 + k * 0.12, 0.2, D); } break; }
    case "sweep": { const dir = Math.sign(px - m.x) || 1; zr(m.x + dir * 4 * T, fl - 0.5 * T, 8 * T, 1.0 * T, 0.9, 0.15, D); break; }
    case "summon": {
      const n = mons.filter((q) => q.plain && q.li === m.li).length;
      if (n < MIN_CAP) for (let k = 0; k < 2; k++) { const s = makeMon(def.mins || LAYER_MON[m.li][0], m.x + (k ? 50 : -50), m.y - 10, m.li, null, true); s.vy = -200 * PX; if (FLYING_MON[s.type]) s.y = m.y; }
      break;
    }
  }
}
function waveBoth(m, D) { zw(m.x, m.y + m.h / 2 - 28, 7 * T, D, 1.2); zw(m.x, m.y + m.h / 2 - 28, -7 * T, D, 1.2); }

// ---- 위험 장판 · 탄 갱신 ----
function playerIn(z) {
  const x = pcx(), y = pcy();
  if (z.k === "c") return Math.hypot(x - z.x, y - z.y) < z.r + HW * 0.8;
  if (z.k === "r" || z.k === "w") return Math.abs(x - z.x) < z.w / 2 + HW * 0.8 && Math.abs(y - z.y) < z.h / 2 + HH * 0.8;
  const dx = Math.cos(z.ang), dy = Math.sin(z.ang), vx = x - z.x, vy = y - z.y, t = Math.max(0, Math.min(z.len, vx * dx + vy * dy));
  return Math.hypot(vx - dx * t, vy - dy * t) < z.w / 2 + HW * 0.7;
}
function updateZones(dt) {
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i];
    if (z.k === "fire") continue;                                     // 내 불 장판은 updateFire 가
    if (z.delay > 0) { z.delay -= dt; continue; }
    z.t += dt;
    if (z.k === "w") { z.x += z.vx * dt; if (solid(Math.floor(z.x / T), Math.floor(z.y / T))) z.t = z.dur; }
    if (z.k === "b" && z.spin) z.ang += z.spin * dt;
    if (P.dead <= 0 && playerIn(z)) {
      if (z.once) { if (!z.done) { z.done = true; if (z.dmg > 0) hurt(z.dmg, "공격에 맞아"); } }
      else { z.tick -= dt; if (z.tick <= 0) { z.tick = 0.5; if (z.dmg > 0) hurt(z.dmg, "공격에 맞아", false); if (z.slow) S.slowT = 1.5; } }
    }
    if (z.t >= z.dur) zones.splice(i, 1);
  }
}
function updateEshots(dt) {
  for (let i = eshots.length - 1; i >= 0; i--) {
    const s = eshots[i]; s.t = (s.t || 0) + dt; s.life -= dt;
    if (s.back && s.t > s.back && !s.turned) { s.turned = true; s.vx *= -1; s.vy *= -1; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.life <= 0 || solid(Math.floor(s.x / T), Math.floor(s.y / T))) { eshots.splice(i, 1); continue; }
    if (P.dead <= 0 && Math.abs(s.x - pcx()) < s.r + HW * 0.8 && Math.abs(s.y - pcy()) < s.r + HH * 0.8) {
      hurt(s.dmg, "탄에 맞아"); if (s.slow) S.slowT = 2;
      eshots.splice(i, 1);
    }
  }
}

// ---- 내 무기 (자동 사격) ----
export const gunNow = () => (STAT.gunId && GUNS[STAT.gunId]) || null;
function pickTarget(range) {
  let best = null, bd = 1e9;
  const ox = pcx(), oy = pcy() - 4;
  for (const m of mons) {
    if (m.hp <= 0 || m.hidden) continue;
    const d = Math.hypot(m.x - ox, m.y - oy) - Math.max(m.w, m.h) / 2;
    if (d > range * T || d >= bd) continue;
    if (!lineClear(ox, oy, m.x, m.y) && !m.ghost) continue;
    best = m; bd = d;
  }
  return best;
}
function fireGun(g, tg) {
  const lv = gunMult((P.gunLv || {})[STAT.gunId]), ox = pcx(), oy = pcy() - 4, dmg = g.dmg * lv;
  const a = Math.atan2(tg.y - oy, tg.x - ox);
  fxs.push({ k: "muzzle", x: ox + Math.cos(a) * 26, y: oy + Math.sin(a) * 26, a, t: 0, dur: 0.1, sc: g.kind === "shotgun" || g.kind === "missile" ? 1.3 : 0.9 });
  S.fireBlink = 0.08; S.aimA = a; S.aimT = S.animT; P.facing = tg.x >= ox ? 1 : -1;
  sfx("gun", { pitch: g.kind === "beam" ? 0.6 : g.kind === "shotgun" ? 0.7 : g.rate > 5 ? 1.3 : 1 });
  switch (g.kind) {
    case "bullet": case "slow": case "shotgun": {
      for (let k = 0; k < g.pellets; k++) {
        const o = g.pellets > 1 ? (k - (g.pellets - 1) / 2) * (g.spread || 0.4) / (g.pellets - 1) * 2 : 0, j = (g.spreadJit ? (rnd() - 0.5) * g.spreadJit * 2 : 0);
        pshots.push({ x: ox, y: oy, vx: Math.cos(a + o + j) * g.speed * T, vy: Math.sin(a + o + j) * g.speed * T, dmg, life: g.range / g.speed + 0.1, attr: g.attr, slow: g.kind === "slow" ? 2 : 0, col: g.col, r: g.pellets > 1 ? 4 : 5, kind: "b" });
      }
      break;
    }
    case "lob": {                                                     // 곡사: 목표까지 포물선 (중력 있음), 닿은 자리에 불 장판
      const dx = tg.x - ox, t = Math.max(0.35, Math.min(1.1, Math.abs(dx) / (g.speed * T))), vx = dx / t, vy = (tg.y - oy) / t - 0.5 * 700 * PX * t;
      pshots.push({ x: ox, y: oy, vx, vy, dmg, life: 2, attr: g.attr, col: g.col, r: 7, kind: "lob", grav: 700 * PX });
      break;
    }
    case "chain": {
      const hit = [tg]; let cur = tg;
      for (let k = 1; k < g.chain; k++) { let nx = null, nd = 4.5 * T; for (const m of mons) if (m.hp > 0 && !m.hidden && !hit.includes(m)) { const d = Math.hypot(m.x - cur.x, m.y - cur.y); if (d < nd) { nd = d; nx = m; } } if (!nx) break; hit.push(nx); cur = nx; }
      let px = ox, py = oy;
      for (const m of hit.slice()) { beams.push({ x0: px, y0: py, x1: m.x, y1: m.y, t: 0.14, col: g.col, w: 3, zig: true }); px = m.x; py = m.y; hitMon(m, dmg, g.attr); }
      break;
    }
    case "beam": {                                                    // 일직선 관통: 벽에서 멈춤
      const L = g.range * T; let len = L;
      for (let d = 12; d < L; d += 12) if (solid(Math.floor((ox + Math.cos(a) * d) / T), Math.floor((oy + Math.sin(a) * d) / T))) { len = d; break; }
      const ex = ox + Math.cos(a) * len, ey = oy + Math.sin(a) * len;
      beams.push({ x0: ox, y0: oy, x1: ex, y1: ey, t: 0.18, col: g.col, w: 5 });
      for (const m of mons.slice()) if (m.hp > 0 && !m.hidden) {
        const vx = m.x - ox, vy = m.y - oy, t = Math.max(0, Math.min(len, vx * Math.cos(a) + vy * Math.sin(a)));
        if (Math.hypot(vx - Math.cos(a) * t, vy - Math.sin(a) * t) < Math.max(m.w, m.h) / 2 + 6) hitMon(m, dmg, g.attr);
      }
      break;
    }
    case "missile": pshots.push({ x: ox, y: oy - 6, vx: Math.cos(a - 0.9) * g.speed * T, vy: Math.sin(a - 0.9) * g.speed * T, dmg, life: 3, attr: g.attr, col: g.col, r: 7, kind: "m", aoe: g.aoe * T, tgt: tg, spd: g.speed * T }); break;
  }
}
function explodeAt(s, g) {
  fxs.push({ k: "boom", x: s.x, y: s.y, a: 0, t: 0, dur: 0.6, sc: Math.max(1.5, (s.aoe || 2 * T) * 2.3 / 32) });
  for (let k = 0; k < 16; k++) spawn(s.x, s.y, (rnd() - 0.5) * 360, (rnd() - 0.5) * 360, 0.4, k % 2 ? "#ff8a1f" : "#ffe066", 5, 0);
  sfx("boom", { vol: 0.3 });
  for (const m of mons.slice()) if (m.hp > 0 && !m.hidden && Math.hypot(m.x - s.x, m.y - s.y) < s.aoe + Math.max(m.w, m.h) / 2) hitMon(m, s.dmg, s.attr);
}
function updatePshots(dt) {
  for (let i = pshots.length - 1; i >= 0; i--) {
    const s = pshots[i]; s.life -= dt;
    if (s.kind === "lob") s.vy += s.grav * dt;
    if (s.kind === "m") {                                             // 유도: 처음 위로 떴다가 목표 쪽으로 휘어짐
      if (!s.tgt || s.tgt.hp <= 0) s.tgt = pickTarget(14);
      if (s.tgt) { const a = Math.atan2(s.tgt.y - s.y, s.tgt.x - s.x), cur = Math.atan2(s.vy, s.vx); let d = a - cur; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; const na = cur + Math.max(-6 * dt, Math.min(6 * dt, d)); s.vx = Math.cos(na) * s.spd; s.vy = Math.sin(na) * s.spd; }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    let end = s.life <= 0, hitM = null;
    if (solid(Math.floor(s.x / T), Math.floor(s.y / T))) end = true;
    if (!end || s.kind === "lob" || s.kind === "m") for (const m of mons) {
      if (m.hp <= 0 || m.hidden) continue;
      if (Math.abs(s.x - m.x) < m.w / 2 + s.r && Math.abs(s.y - m.y) < m.h / 2 + s.r) { hitM = m; break; }
    }
    if (hitM) {
      if (s.kind === "m") { explodeAt(s); end = true; }
      else if (s.kind === "lob") end = true;
      else { fxs.push({ k: s.attr === "ice" || s.slow ? "hit_ice" : s.attr === "elec" ? "hit_elec" : "hit", x: s.x, y: s.y, a: 0, t: 0, dur: 0.24, sc: 0.9 }); hitMon(hitM, s.dmg, s.attr, { slow: s.slow }); for (let k = 0; k < 3; k++) spawn(s.x, s.y, (rnd() - 0.5) * 160, (rnd() - 0.5) * 160, 0.25, hitM.def.col[0], 3, 0); end = true; }
    }
    if (end) {
      if (s.kind === "lob") { fxs.push({ k: "boom", x: s.x, y: s.y, a: 0, t: 0, dur: 0.45, sc: 1.8 }); if (hitM) hitMon(hitM, s.dmg * 0.6, s.attr); { zones.push({ k: "fire", x: s.x - s.vx * dt, y: s.y - s.vy * dt, r: 1.1 * T, delay: 0, dur: 3, dmg: s.dmg, t: 0, tick: 0, once: false, done: false, col: "#ff8a1f", mine: true, attr: s.attr }); sfx("boom", { vol: 0.2, pitch: 1.6 }); } }
      if (s.kind === "m" && !hitM) explodeAt(s);
      pshots.splice(i, 1);
    }
  }
  for (let i = beams.length - 1; i >= 0; i--) { beams[i].t -= dt; if (beams[i].t <= 0) beams.splice(i, 1); }
}
// 내 불 장판: 안에 있는 몬스터에게 0.4초마다 피해 (zones 와 따로 돌림)
function updateFire(dt) {
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i]; if (z.k !== "fire") continue;
    z.t += dt; z.tick -= dt;
    if (z.tick <= 0) { z.tick = 0.4; for (const m of mons) if (m.hp > 0 && !m.hidden && Math.hypot(m.x - z.x, m.y - z.y) < z.r + m.w / 2) hitMon(m, z.dmg * 0.18, z.attr); }
    if (z.t >= z.dur) zones.splice(i, 1);
  }
}

// ---- 메인 갱신 (update.ts 가 매 스텝 부름) ----
export function updateCombat(dt) {
  for (let i = fxs.length - 1; i >= 0; i--) { fxs[i].t += dt; if (fxs[i].t > fxs[i].dur) fxs.splice(i, 1); }
  for (let i = corpses.length - 1; i >= 0; i--) { corpses[i].t += dt; if (corpses[i].t > 0.7) corpses.splice(i, 1); }
  if (S.slowT > 0) S.slowT -= dt;
  if (S.fireBlink > 0) S.fireBlink -= dt;
  if (S.bossBar) { S.bossBar.t -= dt; if (S.bossBar.t <= 0 || S.bossBar.m.hp <= 0) S.bossBar = null; }
  if (P.dead > 0) { eshots.length = 0; for (let i = zones.length - 1; i >= 0; i--) if (zones[i].k !== "fire") zones.splice(i, 1); }
  spawnPlanned(dt);
  if (!mons.length && !eshots.length && !zones.length && !pshots.length) return;
  for (const m of mons.slice()) {
    if (m.hp <= 0) continue;
    if (m.flash > 0) m.flash -= dt;
    if (m.slowT > 0) m.slowT -= dt;
    m.accT -= dt; if (m.accT <= 0 && m.acc > 0) { floaters.push({ x: m.x + (rnd() - 0.5) * 12, y: m.y - m.h / 2 - 6, text: String(Math.max(1, Math.round(m.acc))), color: m.accCol || "#ffffff", life: 0.6 }); m.acc = 0; m.accT = 0.25; m.accCol = null; }
    if (m.st === "air") { bossStep(m, dt); continue; }
    if (m.boss) bossStep(m, dt); else aiStep(m, dt);
    // 몸에 닿으면 피해
    if (P.dead <= 0 && !m.hidden && m.hp > 0 && !(m.def.ai === "bloat" && m.st === "tele") && Math.abs(m.x - pcx()) < m.w / 2 + HW * 0.8 && Math.abs(m.y - pcy()) < m.h / 2 + HH * 0.8) hurt(Math.round(monDmg(m) * 0.8), m.def.name + "에게");
  }
  updateZones(dt); updateFire(dt); updateEshots(dt); updatePshots(dt);
  // 자동 사격
  const g = gunNow();
  S.gunCd -= dt;
  if (g && P.dead <= 0 && S.gunCd <= 0 && Math.floor(P.y / T) >= SURF) {
    const tg = pickTarget(g.range);
    if (tg) { fireGun(g, tg); S.gunCd = 1 / g.rate; }
  }
}
