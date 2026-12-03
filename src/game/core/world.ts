// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "./config.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { BUILD_COLS, H, LAYERS, MINE_COL, SEED, SURF, TILE, W, inTown } from "./config.ts";

// =====================================================================
//  월드 생성 (시드 기반)
// =====================================================================
export function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
export const tiles = new Uint8Array(W * H);
export const baseTiles = new Uint8Array(W * H);  // 처음 생성된 모양(저장할 때 '바뀐 칸'만 고르려고 비교용)
export const seen = new Uint8Array(W * H);
export const rub = new Uint8Array(W * H);          // 붕괴로 다시 채워진 칸 = 1 (시간이 지나면 광물이 생길 수 있음)
export const rubSet = new Set();                   // rub=1 인 칸 목록 (맵이 커서 전체를 매번 훑지 않으려고)
export const setRub = (i, v) => { rub[i] = v ? 1 : 0; if (v) rubSet.add(i); else rubSet.delete(i); };
export const regenT = new Float32Array(W * H);     // 광물 재생까지 남은 시간(초, 저장 안 함)
export const warn = new Float32Array(W * H);       // 천장 불안정 누적 시간(초, 저장 안 함)
// 광물 분포(깊이 m 기준): start부터 한두 개씩(trace) 나오기 시작 → rs~re 구간에서 가장 많이(peak) → end까지 줄어서 tail로 유지
// 광물 분포 (2026-11-28 방치형 개편): 지층마다 그 지층 광물만 — 지층 경계 안에서만 나오고 다음 지층에선 안 나옴
//   (이전 지층 광물이 필요하면 자동 채굴기로 모음). v2 = 새 광물(다른 난수로 광맥) · trace 0 = 경계 밖 0
export const ORE_GEN = [
  { id: 6, start: 0, rs: 0, re: 59, end: 59, peak: 0.06, tail: 0, trace: 0.06 },   // 석탄 (흙층)
  { id: 2, start: 0, rs: 0, re: 59, end: 59, peak: 0.05, tail: 0, trace: 0.05 },   // 구리 (흙층)
  { id: 20, v2: 1, start: 0, rs: 0, re: 59, end: 59, peak: 0.03, tail: 0, trace: 0.03 },   // 석영 (흙층)
  { id: 3, start: 60, rs: 60, re: 139, end: 139, peak: 0.05, tail: 0, trace: 0.05 },   // 철 (점토층)
  { id: 8, start: 60, rs: 60, re: 139, end: 139, peak: 0.035, tail: 0, trace: 0.035 },   // 은 (점토층)
  { id: 21, v2: 1, start: 60, rs: 60, re: 139, end: 139, peak: 0.015, tail: 0, trace: 0.015 },   // 호박 (점토층)
  { id: 4, start: 140, rs: 140, re: 249, end: 249, peak: 0.035, tail: 0, trace: 0.035 },   // 금 (암석층)
  { id: 9, start: 140, rs: 140, re: 249, end: 249, peak: 0.025, tail: 0, trace: 0.025 },   // 에메랄드 (암석층)
  { id: 22, v2: 1, start: 140, rs: 140, re: 249, end: 249, peak: 0.03, tail: 0, trace: 0.03 },   // 자수정 (암석층)
  { id: 5, start: 250, rs: 250, re: 449, end: 449, peak: 0.025, tail: 0, trace: 0.025 },   // 다이아 (심층 코어)
  { id: 10, start: 250, rs: 250, re: 449, end: 449, peak: 0.02, tail: 0, trace: 0.02 },   // 루비 (심층 코어)
  { id: 23, v2: 1, start: 250, rs: 250, re: 449, end: 449, peak: 0.02, tail: 0, trace: 0.02 },   // 사파이어 (심층 코어)
  { id: 11, start: 450, rs: 450, re: 799, end: 799, peak: 0.02, tail: 0, trace: 0.02 },   // 미스릴 (용암 지대)
  { id: 24, v2: 1, start: 450, rs: 450, re: 799, end: 799, peak: 0.025, tail: 0, trace: 0.025 },   // 흑요석 (용암 지대)
  { id: 25, v2: 1, start: 450, rs: 450, re: 799, end: 799, peak: 0.012, tail: 0, trace: 0.012 },   // 화염석 (용암 지대)
  { id: 26, v2: 1, start: 800, rs: 800, re: 1299, end: 1299, peak: 0.025, tail: 0, trace: 0.025 },   // 수정 결정 (수정 동굴)
  { id: 27, v2: 1, start: 800, rs: 800, re: 1299, end: 1299, peak: 0.008, tail: 0, trace: 0.008 },   // 오팔 (수정 동굴)
  { id: 28, v2: 1, start: 1300, rs: 1300, re: 1899, end: 1899, peak: 0.018, tail: 0, trace: 0.018 },   // 아다만트 (고대 화석층)
  { id: 29, v2: 1, start: 1300, rs: 1300, re: 1899, end: 1899, peak: 0.007, tail: 0, trace: 0.007 },   // 고대 호박 (고대 화석층)
  { id: 30, v2: 1, start: 1900, rs: 1900, re: 2400, end: 2400, peak: 0.014, tail: 0.014, trace: 0.014 },   // 공허석 (심연)
  { id: 31, v2: 1, start: 1900, rs: 1900, re: 2400, end: 2400, peak: 0.004, tail: 0.004, trace: 0.004 },   // 별 조각 (심연)
];
export function oreProb(g, d) {
  if (d < g.start) return 0;
  if (d < g.rs) return g.trace + (g.peak - g.trace) * Math.pow((d - g.start) / (g.rs - g.start), 2);
  if (d <= g.re) return g.peak;
  if (d < g.end) return g.peak + (g.tail - g.peak) * ((d - g.re) / (g.end - g.re));
  return g.tail;
}
// 깊을수록 땅이 단단해짐: 400m까지는 흙 100m마다 +80%·광물 +40%, 그 아래는 4분의 1 속도로 (맵이 깊어져서 끝없이 단단해지지 않게)
export const hardOf = (id, r) => {
  const d = Math.max(0, r - SURF), k = id === 1 ? 0.008 : 0.004;
  return TILE[id].hard * (1 + Math.min(d, 400) * k + Math.max(0, d - 400) * k * 0.25);
};
export const ORE_SINGLE = 0.15, ORE_VEIN = 0.85;      // 낱개로 박힌 광물 / 광맥(덩어리) 비율
export const VEIN_SIZE = { 6: [5, 12], 2: [4, 9], 3: [4, 8], 8: [3, 7], 4: [3, 6], 9: [2, 5], 5: [2, 4], 10: [2, 4], 11: [1, 3],
  20: [3, 7], 21: [1, 3], 22: [2, 5], 23: [2, 4], 24: [3, 6], 25: [2, 4], 26: [2, 5], 27: [1, 2], 28: [2, 4], 29: [1, 2], 30: [1, 3], 31: [1, 1] };   // 광맥 크기(칸)
export const SHELL_P = { 4: 0.25, 9: 0.45, 5: 0.65, 10: 0.75, 11: 0.9, 23: 0.5, 25: 0.6, 26: 0.5, 28: 0.7, 30: 0.8, 31: 0.95 };   // 희귀 광물이 암석에 싸여 있을 확률
export const SHELL_STONE = { 10: 0.2, 11: 0.35, 30: 0.3, 31: 0.5 };                            // 그중 다이너마이트가 필요한 돌 껍질 확률
// =====================================================================
//  구역(32x32칸) 단위 생성
//   - 맵 전체를 한 번에 만들지 않고, 플레이어·화면 근처 구역만 그때그때 만듭니다(ensureAround / ensureRect).
//   - 구역 모양은 (시드, 구역 위치)만으로 정해져서 언제 어떤 순서로 만들어도 똑같음 → 저장은 '처음과 달라진 칸'만.
//   - 광맥·돌덩이는 이웃 구역으로 넘어갈 수 있어서, 구역을 만들 때 주변 3x3 구역의 광맥을 모두 계산해 자기 칸만 칠함.
// =====================================================================
export const CH = 32, CW = Math.ceil(W / CH), CHN = Math.ceil(H / CH);
export const genMask = new Uint8Array(CW * CHN);   // 만들어진 구역 = 1
export const WGEN = { seed: SEED, bands: [], feat: new Map(), caveOff: false, plan: null };   // caveOff: 테스트에서 굴을 직접 만들 때만 끔
export const PREGEN = { cx: 2, cy: 14 };           // 시작할 때 미리 만드는 범위(구역 수): 마을과 그 아래 448m
export const hash32 = (a, b, c, d) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be59b, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1) ^ Math.imul(d + 0x7f4a7c15, 0x27d4eb2d);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
};
const cellRand = (c, r, salt) => hash32(WGEN.seed, c, r, salt) / 4294967296;
// 칸 하나의 바탕(흙/낱개 광물/작은 빈 굴/암반). 광맥·돌은 그 위에 덮음
export function baseCell(c, r) {
  if (r < SURF) return 0;
  if (c === 0 || c === W - 1 || r >= H - 2) return 7;
  const d = r - SURF;
  if (d > 5 && cellRand(c, r, 1) < 0.02) return 0;
  let p = cellRand(c, r, 2);
  for (const g of ORE_GEN) { p -= oreProb(g, d) * ORE_SINGLE; if (p < 0) return g.id; }
  return 1;
}
// 구역 하나에서 시작하는 광맥/껍질/돌덩이 (이웃 구역 칸까지 걸칠 수 있음). 한 번 계산하면 기억
export function chunkFeatures(cx, cy) {
  const key = cy * CW + cx;
  const hit = WGEN.feat.get(key);
  if (hit) return hit;
  const rng = mulberry32(hash32(WGEN.seed, cx, cy, 0x51ed));
  const veins = [], stones = [];
  const r0 = Math.max(SURF + 2, cy * CH), r1 = Math.min(H - 4, cy * CH + CH - 1);
  const c0 = Math.max(1, cx * CH), c1 = Math.min(W - 2, cx * CH + CH - 1);
  const rng1 = rng, rng2 = mulberry32(hash32(WGEN.seed, cx, cy, 0x0e2a));   // 새 광물(v2)은 다른 난수 → 기존 광맥 배치가 그대로
  for (let pass = 0; pass < 2; pass++) for (let r = r0; r <= r1; r++) {
    const d = r - SURF;
    for (let c = c0; c <= c1; c++) {
      const rng = pass ? rng2 : rng1;
      for (const g of ORE_GEN) {
        if (!g.v2 !== !pass) continue;
        const [s0, s1] = VEIN_SIZE[g.id];
        const pr = oreProb(g, d) * ORE_VEIN / ((s0 + s1) / 2);
        if (pr <= 0 || rng() >= pr) continue;
        const n = s0 + ((rng() * (s1 - s0 + 1)) | 0);
        const cells = [[c, r]], has = new Set([r * W + c]);
        for (let tries = 0; cells.length < n && tries < n * 6; tries++) {
          const [x0, y0] = cells[(rng() * cells.length) | 0], m = (rng() * 4) | 0;
          const x = x0 + (m === 0 ? 1 : m === 1 ? -1 : 0), y = y0 + (m === 2 ? 1 : m === 3 ? -1 : 0);
          if (x > 0 && x < W - 1 && y > SURF + 1 && y < H - 2 && !has.has(y * W + x)) { has.add(y * W + x); cells.push([x, y]); }
        }
        const v = { id: g.id, cells, shell: null, shellId: 0 };
        // 희귀 광물 껍질: 덩어리를 경암(가끔 돌)이 감쌈
        if (SHELL_P[g.id] && rng() < SHELL_P[g.id]) {
          v.shellId = rng() < (SHELL_STONE[g.id] || 0) ? 12 : 16;
          v.shell = [];
          for (const [x, y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const xx = x + dx, yy = y + dy;
            if (xx <= 0 || xx >= W - 1 || yy < SURF + 2 || yy >= H - 2 || has.has(yy * W + xx)) continue;
            if (rng() < 0.8) v.shell.push([xx, yy]);
          }
        }
        veins.push(v);
      }
      // 돌 장애물: 드릴로 못 파고 다이너마이트로만 부숨
      if (!pass && r >= SURF + 8 && rng() < 0.006 + Math.min(0.012, d / 25000)) {
        let cc = c, rr = r;
        const n = 2 + ((rng() * 4) | 0);
        for (let k = 0; k < n; k++) { stones.push([cc, rr]); const q = rng(); if (q < 0.35) cc++; else if (q < 0.7) cc--; else rr++; }
      }
    }
  }
  const f = { veins, stones, caves: chunkCaves(cx, cy) };
  WGEN.feat.set(key, f);
  return f;
}
// ---- 동굴 ----
// 구역마다 0~2개: 꼬불꼬불한 굴(벌레 굴) 또는 넓은 방. 깊을수록 자주·크게.
// 광맥과 다른 난수를 써서 기존 광맥 모양은 그대로 (동굴만 새로 파임). 시작점에서 ±30칸 안에만 파서 이웃 구역까지만 걸침.
// 동굴 벽에는 가끔 광물이 드러나 있음 (탐험 보상)
export const CAVE_TOP = SURF + 12;                 // 이보다 얕은 곳엔 동굴 없음 (마을·지표 근처 보호)
export function chunkCaves(cx, cy) {
  const rng = mulberry32(hash32(WGEN.seed, cx, cy, 0xca7e)), caves = [];
  if (WGEN.caveOff || WGEN.plan) return caves;      // 설계된 동굴(planCaves)을 쓰면 예전 무작위 동굴은 안 만듦
  const y0 = Math.max(CAVE_TOP, cy * CH + 2), y1 = Math.min(H - 6, cy * CH + CH - 3);
  if (y0 > y1) return caves;
  const d = (y0 - SURF);
  const p = d < 60 ? 0.35 : d < 300 ? 0.55 : 0.75;
  for (let n = 0; n < 2 && rng() < (n === 0 ? p : p * 0.4); n++) {
    const ox = cx * CH + 2 + ((rng() * (CH - 4)) | 0), oy = y0 + ((rng() * (y1 - y0 + 1)) | 0);
    const set = new Set(), cells = [];
    const add = (x, y) => {
      if (x < 1 || x > W - 2 || y < CAVE_TOP || y > H - 4 || Math.abs(x - ox) > 30 || Math.abs(y - oy) > 30) return;
      const i = y * W + x;
      if (!set.has(i)) { set.add(i); cells.push([x, y]); }
    };
    const ellipse = (x0, y0e, rx, ry) => {
      for (let yy = Math.floor(y0e - ry); yy <= Math.ceil(y0e + ry); yy++) for (let xx = Math.floor(x0 - rx); xx <= Math.ceil(x0 + rx); xx++) {
        const dx = (xx - x0) / rx, dy = (yy - y0e) / ry;
        if (dx * dx + dy * dy <= 1.05) add(xx, yy);
      }
    };
    const room = rng() < 0.3 + Math.min(0.3, d / 3000);
    if (room) {                                                   // 넓은 방: 타원 몇 개를 겹침, 바닥은 평평한 편
      const k = 3 + ((rng() * 4) | 0), big = 1 + Math.min(1, d / 1500);
      for (let q = 0; q < k; q++) ellipse(ox + (rng() - 0.5) * 12 * big, oy + (rng() - 0.5) * 4, (2.5 + rng() * 3.5) * big, 1.6 + rng() * 1.6);
    } else {                                                      // 벌레 굴: 옆으로 기는 굴, 굵기가 조금씩 바뀜
      let x = ox, y = oy, ang = (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 1.2, rad = 0.9 + rng() * 0.8;
      const len = 16 + ((rng() * 36) | 0);
      for (let s = 0; s < len; s++) {
        ellipse(x, y, rad, Math.max(0.6, rad * 0.8));
        x += Math.cos(ang); y += Math.sin(ang) * 0.7;
        ang += (rng() - 0.5) * 0.7;
        rad = Math.max(0.6, Math.min(2.2, rad + (rng() - 0.5) * 0.5));
      }
    }
    // 벽에 드러난 광물
    const ores = [];
    for (const [x, y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (set.has(yy * W + xx) || rng() >= 0.05) continue;
      let pr = rng() * ORE_GEN.reduce((a, g) => a + oreProb(g, yy - SURF), 0);
      for (const g of ORE_GEN) { pr -= oreProb(g, yy - SURF); if (pr < 0) { ores.push([xx, yy, g.id]); break; } }
    }
    caves.push({ cells, ores });
  }
  return caves;
}


// =====================================================================
//  동굴 설계 (2026-12-02 동굴 탐험 개편, docs/decisions.md)
//   지층 하나 = 한 장(章): 가로로 긴 동굴 길(pass)이 S자로 이어지고, 마지막은 보스 방. 길 사이 폭 전체에 '폭탄 전용 바위 띠(slab)'.
//   - 뚫을 수 없는 칸은 없음: 바위 띠는 폭탄으로 깨면 됨 → 몬스터를 피해 곧장 파고 내려가도 폭탄(= 몬스터 전리품)이 든다.
//   - 보스 방 출구는 돌 마개(gate) → 보스를 잡으면 열림. 흙·광맥은 그대로.
//   설계는 (시드)만으로 정해지고 구역(chunk)은 자기 칸만 칠함 → 어떤 순서로 만들어도 같은 모양.
// =====================================================================
export const LAYER_MON = [["slime", "bat"], ["worm", "toad"], ["spider", "gasbug"], ["wisp", "turtle"], ["lizard", "snail"], ["jelly", "crystalgolem"], ["trilobite", "bonethrower"], ["tentacle", "eye"]];
export const LAYER_BOSS = ["kingslime", "mudgolem", "spiderqueen", "coreguard", "lavagolem", "hydra", "dragon", "voidheart"];
export const FLYING_MON = { bat: 1, wisp: 1, jelly: 1, eye: 1 };   // 공중에 떠 있는 종류 (나머지는 바닥)
export const SLAB_THICK = (li) => 5 + li;                           // 바위 띠 두께(칸) = 지름길에 드는 폭탄 수(작은 폭탄 기준, 지층이 깊을수록 두꺼움)
const vnoise = (seed, a, b, x) => {                                 // 매끈한 0~1 값 잡음 (4칸마다 새 값)
  const i = Math.floor(x / 4), f = x / 4 - i, u = f * f * (3 - 2 * f);
  const h = (n) => hash32(seed, a, b, n) / 4294967296;
  return h(i) * (1 - u) + h(i + 1) * u;
};
// 길 하나(lane)의 중심선 행: 시작(yc)에서 끝(yc+drop)으로 점점 내려가며 굽이침. 양 끝은 굽이를 줄여 위·아래 통로와 맞게 함
export function centerY(p, x) {
  const t = Math.max(0, Math.min(1, (x - p.x0) / ((p.x1 - p.x0) || 1))), seed = WGEN.seed;
  const e = Math.min(Math.abs(x - p.x0), Math.abs(x - p.x1)), env = Math.min(1, e / 10);
  const wob = (vnoise(seed, p.id, 3, x * 0.45) - 0.5) * 2 + (vnoise(seed, p.id, 4, x * 1.3) - 0.5) * 0.8;
  return Math.round(p.yc + p.drop * (t * t * (3 - 2 * t) * 0.6 + t * 0.4) + p.amp * wob * env);
}
// ---- 길 안쪽 모양: 중심선 둘레의 울퉁불퉁한 동굴 (천장 고드름 · 바닥 솟음 · 허공에 뜬 섬 · 넓은 방 · 높은 틈) ----
const vn2 = (seed, a, x, y) => {                                   // 2차원 값 잡음 0~1
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (i, j) => hash32(seed, a, i, j) / 4294967296;
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
};
export function caveCol(p, c) {                                    // 열 c 의 중심선 · 위/아래 반폭 (길 밖이면 null)
  const a = Math.min(p.x0, p.x1), b = Math.max(p.x0, p.x1);
  if (c < a || c > b) return null;
  const e = Math.min(c - a, b - c), seed = WGEN.seed, taper = Math.min(1, e / 8);
  const base = 4 + 4.5 * vnoise(seed, p.id, 1, c * 0.5), bulge = vnoise(seed, p.id, 5, c * 0.22) > 0.7 ? 2 : 0, pocket = vnoise(seed, p.id, 6, c * 0.2) > 0.7 ? 3 : 0;
  return { cy: centerY(p, c), hu: base * taper + bulge + pocket, hd: base * taper + bulge, e, stal: vnoise(seed, p.id, 7, c * 1.7), stag: vnoise(seed, p.id, 8, c * 1.5) };
}
export function caveAir(p, c, r, col) {
  const d = r - col.cy;
  if (Math.abs(d) <= 1 && col.e >= 2) return true;                 // 중심 통로는 늘 뚫려 있음 (끊김 방지)
  const seed = WGEN.seed, s = (d < 0 ? -d / col.hu : d / col.hd);
  if (s > 1.25) return false;
  const jit = (vn2(seed, p.id * 3 + 1, c * 0.35, r * 0.35) - 0.5) * 0.7 + (d < 0 ? 0.3 * Math.max(0, col.stal - 0.35) : 0.25 * Math.max(0, col.stag - 0.4));
  if (s + jit >= 1) return false;
  if (Math.abs(d) >= 3 && s < 0.78 && vn2(seed, p.id * 3 + 2, c * 0.22, r * 0.3) > 0.74) return false;   // 허공에 뜬 섬
  return true;
}
export function planCaves(seed) {
  const rng = mulberry32((seed ^ 0xca7e51) | 0), passes = [], slabs = [], shafts = [], gates = [], spawns = [];
  const last = LAYERS.length - 1, entrance = { x: MINE_COL + 9, r0: SURF, r1: SURF + 19 };
  let curX = entrance.x, dir = 1, cursor = SURF + 14, key = 0, prevExit = null;   // cursor = 다음 덩어리가 시작할 수 있는 첫 행
  const room = (x, d) => Math.max(0, d > 0 ? W - 24 - x : x - 24);
  const EXT = 22, LANE = 34;                                       // 길 하나가 차지하는 위아래 반폭 · 줄 사이 간격
  const clampX = (x) => Math.max(24, Math.min(W - 24, x));
  for (let li = 0; li <= last; li++) {
    const rEnd = (li < last ? SURF + LAYERS[li + 1].from : H - 10) - 1;
    const sl = SLAB_THICK(li), lanes = 1 + (li >= 1 ? 1 : 0) + (li >= 4 ? 1 : 0) + (li >= 7 ? 1 : 0);   // 깊을수록 갈래(줄) 수가 많음
    const dropMax = li === 0 ? 7 : 13, hBoss = 16 + 4 + sl + 3;
    for (let g = 0; ; g++) {
      const hG = 2 * EXT + (lanes - 1) * LANE + dropMax + 4 + sl + 3;
      if (!(cursor + hG + hBoss <= rEnd) && !(li <= 2 && g === 0)) break;
      // ---- 길 덩어리: 갈래 여러 줄이 같은 방향으로 내려가며 이어짐 ----
      const d0 = room(curX, dir) >= 50 ? dir : -dir; dir = d0;
      const amp = 2 + ((rng() * 2) | 0), drop = (li === 0 ? 4 : 6) + ((rng() * (dropMax - (li === 0 ? 4 : 6) + 1)) | 0);
      const len = 100 + ((rng() * 70) | 0), x0 = curX, x1 = clampX(curX + dir * Math.min(len, room(curX, dir)));
      const yc0 = cursor + EXT + amp;
      const lane = [];
      for (let j = 0; j < lanes; j++) {
        const id = passes.length, yc = yc0 + j * LANE;
        const sx = j === 0 ? x0 : clampX(x0 + dir * (3 + ((rng() * 10) | 0))), ex = j === 0 ? x1 : clampX(x1 - dir * ((rng() * 12) | 0));
        const p = { id, li, k: g, lane: j, boss: false, x0: sx, x1: ex, yc, dir, drop: j === 0 ? drop : Math.max(3, drop + ((rng() * 5 - 2) | 0)), amp, top: yc - EXT, bot: yc + drop + amp + EXT };
        p.bot = yc + p.drop + EXT; passes.push(p); lane.push(p);
        // 몬스터 자리: 이 길 안의 바닥(위가 트인 칸) · 천장 밑 · 허공 중에서 골라 둠 → 모양이 바뀌어도 늘 알맞은 자리
        const a = Math.min(p.x0, p.x1), b = Math.max(p.x0, p.x1), floors = [], ceils = [], airs = [];
        for (let c = a + 12; c < b - 12; c++) {
          const col = caveCol(p, c); if (!col) continue;
          const r0 = Math.floor(col.cy - col.hu - 1), r1 = Math.ceil(col.cy + col.hd + 1);
          let prev = false;
          const A = (r) => caveAir(p, c, r, col);
          for (let r = r0; r <= r1; r++) {
            const air = A(r);
            if (air && !A(r + 1) && A(r - 1) && A(r - 2) && A(r - 3)) floors.push([c, r]);
            if (air && !A(r - 1) && A(r + 1) && A(r + 2) && A(r + 3)) ceils.push([c, r]);
            if (air && (c + r) % 5 === 0 && A(r - 2) && A(r + 2) && A(r + 1) && A(r - 1)) airs.push([c, r]);
            prev = air;
          }
        }
        const pick = (arr, used) => {                                        // 서로 8칸 이상 떨어진 자리 하나 (없으면 아무 데나)
          for (let t = 0; t < 12 && arr.length; t++) { const q = arr[(rng() * arr.length) | 0]; if (!used.some((u) => Math.abs(u - q[0]) < 8)) { used.push(q[0]); return q; } }
          return arr.length ? arr[(rng() * arr.length) | 0] : null;
        };
        const used = [], n = 8 + (li >> 1) + ((rng() * 3) | 0);
        for (let q = 0; q < n; q++) {
          const type = LAYER_MON[li][rng() < 0.55 ? 0 : 1];
          const pos = type === "spider" ? pick(ceils, used) : FLYING_MON[type] ? pick(airs, used) : pick(floors, used);
          if (pos) spawns.push({ key: key++, c: pos[0], p: id, type, boss: false, li, r: pos[1] });
        }
        for (let q = 0; q < 2 + (li >> 2); q++) {                          // 천장 밑에서 떨어지는 몬스터
          const type = LAYER_MON[li][0], pos = pick(ceils, used);
          if (pos && !FLYING_MON[type]) spawns.push({ key: key++, c: pos[0], p: id, type, boss: false, li, r: pos[1] });
        }
      }
      if (li === 0 && g === 0) entrance.r1 = centerY(lane[0], lane[0].x0 + dir * 3) + 1;   // 입구 굴은 첫 길까지
      // 이전 덩어리 출구 → 첫 줄 입구
      if (prevExit) shafts.push({ x: prevExit.x, r0: prevExit.r0, r1: centerY(lane[0], lane[0].x0 + dir * 3) + 1, w: 4 });
      // 줄과 줄 사이 세로 연결 (시작 쪽 · 가운데 · 끝 쪽 중 둘) → 갈림길
      for (let j = 1; j < lanes; j++) {
        const A = lane[j - 1], B = lane[j], xs = [x0 + dir * 10, Math.round((x0 + x1) / 2 + (rng() - 0.5) * 30), x1 - dir * 8];
        for (let q = 0; q < 3; q++) {
          if (q === 1 || rng() < 0.6) { const cx = Math.max(Math.min(A.x0, A.x1, B.x0, B.x1) + 6, Math.min(Math.max(A.x0, A.x1, B.x0, B.x1) - 6, xs[q])); shafts.push({ x: cx, r0: centerY(A, cx) - 1, r1: centerY(B, cx) + 1, w: 3 }); }
        }
      }
      const exitX = clampX(x1 - dir * 3), lastL = lane[lanes - 1], bottom = lastL.bot;
      shafts.push({ x: exitX, r0: centerY(lane[0], exitX) - 2, r1: centerY(lastL, exitX) + 1, w: 4 });   // 맨 윗줄 끝에서 맨 아랫줄까지 관통
      prevExit = { x: exitX, r0: centerY(lastL, exitX) - 2 };
      slabs.push({ r0: bottom + 4, r1: bottom + 3 + sl, li, boss: false });
      cursor = bottom + 4 + sl; curX = exitX; dir = -dir;
    }
    // ---- 보스 방 ----
    const ax = Math.max(26, Math.min(W - 26, curX)), half = 22, yc = cursor + 9, id = passes.length;
    const bp = { id, li, k: 99, lane: 0, boss: true, x0: ax - half, x1: ax + half, yc, dir, drop: 0, amp: 0, top: yc - 7, bot: yc + 7, ax };
    passes.push(bp);
    if (prevExit) shafts.push({ x: prevExit.x, r0: prevExit.r0, r1: bp.top + 3, w: 4 });
    spawns.push({ key: "b" + li, c: ax, p: id, type: LAYER_BOSS[li], boss: true, li });
    const bx = Math.max(24, Math.min(W - 24, ax + (ax < W / 2 ? 17 : -17)));
    slabs.push({ r0: bp.bot + 4, r1: bp.bot + 3 + sl, li, boss: true });
    if (li < last) gates.push({ li, x: bx, r0: bp.bot + 1, r1: bp.bot + 3 });   // 돌 마개 (보스를 잡으면 열림)
    prevExit = { x: bx, r0: bp.bot - 6 };
    cursor = bp.bot + 4 + sl; curX = bx; dir = bx < W / 2 ? 1 : -1;
  }
  slabs.pop();                                                     // 마지막 보스 방 아래는 더 없음
  return { passes, slabs, shafts, gates, spawns, entrance };
}
// 길 한 줄의 열 x 에서 빈 곳 [위, 아래] (행). 없으면 null. 중심선을 따라 천장·바닥이 출렁이고(군데군데 넓은 방) 끝은 둥글게 좁아짐
export function passSpan(p, x) {
  const a = Math.min(p.x0, p.x1), b = Math.max(p.x0, p.x1);
  if (x < a || x > b) return null;
  if (p.boss) { const e = Math.min(x - a, b - x); return [p.top + (e < 2 ? 3 - e : 0), p.bot]; }
  const e = Math.min(x - a, b - x), seed = WGEN.seed, cy = centerY(p, x);
  const bulge = vnoise(seed, p.id, 5, x * 0.22) > 0.74 ? 2 : 0;       // 가끔 넓은 방
  const pocket = vnoise(seed, p.id, 6, x * 0.2) > 0.7 ? 4 : 0;        // 천장이 높이 솟은 틈 (위에서 몬스터가 내려옴)
  let hu = 3 + Math.round(3.5 * vnoise(seed, p.id, 1, x * 0.8)) + bulge + pocket, hd = 3 + Math.round(3.5 * vnoise(seed, p.id, 2, x * 0.8)) + bulge;
  if (e < 3) { hu = Math.min(hu, e); hd = Math.min(hd, e + 1); }
  if (hu <= 0 && hd <= 0) return null;
  return [cy - hu, cy + hd];
}
// 몬스터를 세울 행 (바닥 위 빈 칸)
export function spawnRow(sp) {
  const p = WGEN.plan.passes[sp.p], sv = passSpan(p, sp.c) || [p.yc, p.yc];
  return FLYING_MON[sp.type] ? Math.round((sv[0] + sv[1]) / 2) : sv[1];
}

// ---- 보물 상자 ----
// 구역마다 0~2개, 10m 아래부터. 깊을수록 조금 더 자주. 광맥·동굴과 다른 난수라 기존 배치는 그대로 (흙 칸만 상자로 바뀜)
export const CHEST_TOP = SURF + 10;
export function chunkChests(cx, cy) {
  const rng = mulberry32(hash32(WGEN.seed, cx, cy, 0xc4e5)), out = [];
  const y0 = Math.max(CHEST_TOP, cy * CH), y1 = Math.min(H - 4, cy * CH + CH - 1);
  if (y0 > y1) return out;
  const p = Math.min(0.75, 0.45 + (y0 - SURF) / 4000);
  for (let n = 0; n < 2 && rng() < (n === 0 ? p : p * 0.3); n++) {
    const x = Math.max(1, cx * CH) + ((rng() * (Math.min(W - 2, cx * CH + CH - 1) - Math.max(1, cx * CH) + 1)) | 0);
    out.push([x, y0 + ((rng() * (y1 - y0 + 1)) | 0)]);
  }
  return out;
}

// ---- 가스 주머니 ----
// 암석층(140m)부터 구역마다 0~3개. 광맥·동굴·상자와 다른 난수(salt 0x9a55)라 기존 배치는 그대로 (흙 칸만 바뀜)
export const GAS_TOP = SURF + 140;
export function chunkGas(cx, cy) {
  const rng = mulberry32(hash32(WGEN.seed, cx, cy, 0x9a55)), out = [];
  const y0 = Math.max(GAS_TOP, cy * CH), y1 = Math.min(H - 4, cy * CH + CH - 1);
  if (y0 > y1) return out;
  const p = Math.min(0.8, 0.5 + (y0 - GAS_TOP) / 3000);
  for (let n = 0; n < 3 && rng() < p; n++) {
    const x = Math.max(1, cx * CH) + ((rng() * (Math.min(W - 2, cx * CH + CH - 1) - Math.max(1, cx * CH) + 1)) | 0);
    out.push([x, y0 + ((rng() * (y1 - y0 + 1)) | 0)]);
  }
  return out;
}

// 가로 암석대(2칸 두께): 48칸마다 좁은 통로가 하나씩 있어서 찾아 돌아가거나 폭파해서 뚫음
export function makeBands(seed) {
  const rng = mulberry32((seed ^ 0x5f3759df) | 0), bands = [];
  for (let bd = 25 + ((rng() * 10) | 0); bd < H - SURF - 6; bd += 38 + ((rng() * 20) | 0)) {
    const gaps = [];
    for (let s = 0; s * 48 < W; s++) gaps.push(s * 48 + 2 + ((rng() * 42) | 0));
    bands.push({ r: SURF + bd, gaps });
  }
  return bands;
}
const putStone = (i, c, r) => {
  if (c < 1 || c > W - 2 || r < SURF + 8 || r >= H - 2) return;
  const v = tiles[i];
  if (v !== 0 && v !== 7 && v !== 12) tiles[i] = 12;
};
export function genChunk(cx, cy) {
  const k = cy * CW + cx;
  if (genMask[k]) return;
  const x0 = cx * CH, y0 = cy * CH, x1 = Math.min(W, x0 + CH), y1 = Math.min(H, y0 + CH);
  const inside = (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
  for (let r = y0; r < y1; r++) for (let c = x0; c < x1; c++) tiles[r * W + c] = baseCell(c, r);
  const near = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = cx + dx, ny = cy + dy;
    if (nx >= 0 && nx < CW && ny >= 0 && ny < CHN) near.push(chunkFeatures(nx, ny));
  }
  for (const f of near) for (const v of f.veins) for (const [x, y] of v.cells) if (inside(x, y) && tiles[y * W + x] === 1) tiles[y * W + x] = v.id;
  for (const f of near) for (const v of f.veins) if (v.shell) for (const [x, y] of v.shell) if (inside(x, y) && tiles[y * W + x] === 1) tiles[y * W + x] = v.shellId;
  for (const f of near) for (const [x, y] of f.stones) if (inside(x, y)) putStone(y * W + x, x, y);
  for (const b of WGEN.bands) for (let kk = 0; kk < 2; kk++) {
    const r = b.r + kk;
    if (r < y0 || r >= y1) continue;
    for (let c = Math.max(1, x0); c < Math.min(W - 1, x1); c++) {
      const g = b.gaps[(c / 48) | 0];
      const gap = kk === 0 ? (c === g || c === g + 1) : (c === g + 1 || c === g + 2);
      if (!gap) putStone(r * W + c, c, r);
    }
  }
  const pl = WGEN.plan;
  if (pl) {
    for (const sb of pl.slabs) {                                                              // 폭탄 전용 바위 띠: 폭 전체
      for (let r = Math.max(y0, sb.r0); r <= Math.min(y1 - 1, sb.r1); r++) for (let c = Math.max(1, x0); c < Math.min(W - 1, x1); c++) {
        const v = tiles[r * W + c];
        if (v !== 7) tiles[r * W + c] = 12;                                              // 자연 구멍(0)도 메움
      }
    }
    const carve = (c, r) => { if (c >= x0 && c < x1 && r >= y0 && r < y1 && c > 0 && c < W - 1 && tiles[r * W + c] !== 7) tiles[r * W + c] = 0; };
    const e = pl.entrance;
    for (let r = e.r0; r <= e.r1; r++) for (let c = e.x; c < e.x + 4; c++) if (r >= SURF && !inTown(c)) carve(c, r);
    for (const p of pl.passes) {
      if (p.bot < y0 - 2 || p.top > y1 + 2) continue;
      for (let c = Math.max(x0, Math.min(p.x0, p.x1)); c < Math.min(x1, Math.max(p.x0, p.x1) + 1); c++) {
        if (p.boss) { const sp = passSpan(p, c); if (sp) for (let r = Math.max(y0, sp[0]); r <= Math.min(y1 - 1, sp[1]); r++) carve(c, r); continue; }
        const col = caveCol(p, c); if (!col) continue;
        for (let r = Math.max(y0, Math.floor(col.cy - col.hu - 2)); r <= Math.min(y1 - 1, Math.ceil(col.cy + col.hd + 2)); r++) if (caveAir(p, c, r, col)) carve(c, r);
      }
    }
    for (const sh of pl.shafts) for (let r = Math.max(y0, sh.r0); r <= Math.min(y1 - 1, sh.r1); r++) for (let c = sh.x - 1; c < sh.x - 1 + sh.w; c++) carve(c, r);
    for (const g of pl.gates) for (let r = Math.max(y0, g.r0); r <= Math.min(y1 - 1, g.r1); r++) for (let c = g.x - 1; c < g.x + 3; c++) {   // 돌 마개
      if (c >= x0 && c < x1 && tiles[r * W + c] === 0) tiles[r * W + c] = 12;
    }
  }
  for (const f of near) for (const cv of f.caves) for (const [x, y] of cv.cells) {          // 동굴 파기 (암반은 남김)
    if (inside(x, y) && tiles[y * W + x] !== 7) tiles[y * W + x] = 0;
  }
  for (const f of near) for (const cv of f.caves) for (const [x, y, id] of cv.ores) {      // 동굴 벽 광물
    if (inside(x, y) && tiles[y * W + x] === 1) tiles[y * W + x] = id;
  }
  for (const [x, y] of chunkChests(cx, cy)) if (tiles[y * W + x] === 1) tiles[y * W + x] = 17;   // 보물 상자 (흙 칸만)
  for (const [x, y] of chunkGas(cx, cy)) if (tiles[y * W + x] === 1) tiles[y * W + x] = 18;      // 가스 주머니 (흙 칸만)
  for (let r = Math.max(y0, SURF); r <= SURF + 1 && r < y1; r++) for (let c = x0; c < x1; c++) {   // 마을 땅은 기초석(못 팜)
    if (inTown(c)) tiles[r * W + c] = 13;
  }
  for (let r = y0; r < y1; r++) baseTiles.set(tiles.subarray(r * W + x0, r * W + x1), r * W + x0);
  genMask[k] = 1;
}
// 처음부터 비어 있던 칸(자연 동굴·빈 틈) vs 플레이어가 판 칸. 자연 동굴은 무너지거나 떨어지지 않게 다르게 다룸
// 게임 중 월드 변경(파기·폭발·낙하·설치·재생)은 전부 setTile 로 → 멀티에서 다른 사람에게 알리는 자리(WORLD_HOOK.on).
// 월드 생성·불러오기는 (시드로 같은 결과가 나오므로) 이 함수를 거치지 않고 tiles 에 직접 씀.
export const WORLD_HOOK = { on: null };
export function setTile(i, v) { if (tiles[i] === v) return; tiles[i] = v; if (WORLD_HOOK.on) WORLD_HOOK.on(i, v); }
// 다른 사람이 알려 온 변경: 알림 없이 적용(되돌려 보내지 않게)
export function setTileQuiet(i, v) { tiles[i] = v; }
export const natAir = (i) => tiles[i] === 0 && baseTiles[i] === 0;
export const dugAir = (i) => tiles[i] === 0 && baseTiles[i] !== 0;
export const isGen = (c, r) => c >= 0 && c < W && r >= 0 && r < H && genMask[((r / CH) | 0) * CW + ((c / CH) | 0)] === 1;
// 칸 범위를 덮는 구역을 모두 만들어 둠
export function ensureRect(c0, r0, c1, r1) {
  const a = Math.max(0, Math.floor(c0 / CH)), b = Math.min(CW - 1, Math.floor(c1 / CH));
  const e = Math.max(0, Math.floor(r0 / CH)), f = Math.min(CHN - 1, Math.floor(r1 / CH));
  for (let cy = e; cy <= f; cy++) for (let cx = a; cx <= b; cx++) if (!genMask[cy * CW + cx]) genChunk(cx, cy);
}
// 플레이어 주변(구역 2칸 반경 = 약 64칸)을 미리 만들어서, 빠르게 떨어져도 아직 안 만든 땅에 닿지 않게
export const ensureAround = (c, r) => ensureRect(c - 2 * CH, r - 2 * CH, c + 2 * CH, r + 2 * CH);
// 시드로 월드를 새로 시작 (계정마다 시드가 달라서 다른 월드). 마을 근처만 바로 만들고 나머지는 다가가면 생성
export function genWorld(seed) {
  WGEN.seed = seed | 0; WGEN.plan = WGEN.caveOff ? null : planCaves(WGEN.seed); WGEN.bands = WGEN.plan ? [] : makeBands(WGEN.seed); WGEN.feat.clear();
  tiles.fill(0); baseTiles.fill(0); genMask.fill(0);
  ensureRect(0, 0, PREGEN.cx * CH - 1, PREGEN.cy * CH - 1);
  resetSeen();
  rub.fill(0); rubSet.clear(); warn.fill(0);
}
// 건물 자리(열 범위). 이 아래 두 줄은 기초석이라 부술 수 없음
export function fixFoundation() {
  for (let c = 0; c < W; c++) for (let r = SURF; r <= SURF + 1; r++) {
    if (!isGen(c, r)) continue;
    if (inTown(c)) tiles[r * W + c] = 13;
    else if (tiles[r * W + c] === 13) tiles[r * W + c] = 1;     // 예전 배치의 기초석이 광산 터에 남지 않게 흙으로
  }
}
export function resetSeen() {
  seen.fill(0);
  for (let r = 0; r < SURF + 4; r++) for (let c = 0; c < W; c++) seen[r * W + c] = 1;   // 지상 근처는 처음부터 밝음
}
export function legacySeen() {                                   // 예전 저장: 이미 뚫린 곳은 본 것으로 처리
  resetSeen();
  for (let r = SURF; r < H; r++) for (let c = 0; c < W; c++) {
    if (tiles[r * W + c] !== 0 || !isGen(c, r)) continue;           // 아직 안 만든 구역(0)은 빈 굴이 아님
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < H && cc >= 0 && cc < W) seen[rr * W + cc] = 1;
    }
  }
}

genWorld(SEED);

export const solid = (c, r) => {
  if (c < 0 || c >= W || r >= H) return true;
  if (r < 0) return false;
  const v = tiles[r * W + c];
  return v !== 0 && v !== 14 && v !== 15 && v !== 19;       // 지지대 · 사다리는 지나갈 수 있음
};
export const isAir = (c, r) => r >= SURF && c >= 0 && c < W && r < H && (tiles[r * W + c] === 0 || tiles[r * W + c] === 14 || tiles[r * W + c] === 15 || tiles[r * W + c] === 19);

