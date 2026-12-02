// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "./worldSave.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { BUILD_COLS, B_CRAFT, B_FURN, B_SHOP, H, HH, LAYERS, MINE_COL, SURF, T, TILE, W, inB } from "../core/config.ts";
import { P } from "../core/player.ts";
import { S } from "../core/state.ts";
import { sfx } from "../core/sound.ts";
import { FUEL_BASE, SLOT_OF, bannerQ, pushBanner, bombs, flashes, floaters, maxFuel, maxHp, parts, recalcStats, say, teleId } from "../core/stats.ts";
import { fixFoundation, genWorld, legacySeen, regenT, rub, rubSet, warn } from "../core/world.ts";
import { HOT } from "../data/consumables.ts";
import { GUNS, GUN_LV_MAX, ITEMS, LV_MAX, START_GUN } from "../data/items.ts";
import { clearMonsters } from "../systems/combat.ts";
import { checkQuests, initProgress, levelOf } from "../data/progress.ts";
import { SAVE_VER } from "./config.ts";
import { MINER_MAX } from "../systems/town.ts";
import { decodeRLE, decodeSeen, decodeWorld, encodeRLE, encodeSeen, encodeWorld } from "./worldSave.ts";
import { REGEN_MAX, REGEN_MIN } from "../systems/cave.ts";
import { debrisList, debrisT, dust } from "../systems/collapseFx.ts";
import { drops } from "../systems/drops.ts";
import { chunks, floatT, withChunksSettled } from "../systems/floating.ts";
import { BARS } from "../systems/furnace.ts";
import { TUT_STEPS, collide, gases, revealAround } from "../systems/update.ts";
import { SaveStore, lsSet } from "../ui/inventory.ts";
import { hideOv, openAccountScreen } from "../ui/overlay.ts";

// ---- 현재 계정 ----
S.acct = null;                  // {id, name, created, seed, playTime, stats}
S.saveT = 0; S.lastSave = 0; S.saveFlash = 0; S.saveFail = false;
export const newId = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const cleanName = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 12);

export function snapshot() {
  return withChunksSettled(() => ({
    ver: SAVE_VER, id: S.acct.id, name: S.acct.name, created: S.acct.created, updated: Date.now(),
    seed: S.acct.seed, playTime: Math.floor(S.acct.playTime), stats: S.acct.stats,
    player: { ts: T, x: P.x, y: P.y, fuel: P.fuel, hp: P.hp, tele: P.tele, made: P.made, money: P.money, cargo: P.cargo, stash: P.stash, bars: P.bars, inv: P.inv, items: P.items, eq: P.eq, off: P.off, lv: P.lv, miners: P.miners, minerAt: P.minerAt, minerFrac: P.minerFrac, layerMax: P.layerMax, facing: P.facing, mech: !!P.mech, year: P.year, bp: P.bp, kills: P.kills, gunLv: P.gunLv, powder: P.powder },
    settings: { showHelp: S.showHelp, miniOn: S.miniOn === undefined ? null : S.miniOn, hotSize: S.hotSize === undefined ? null : S.hotSize },
    world: encodeWorld(),
    stones: 1, worldV: 2,
    seen: encodeSeen(),
    rub: encodeRLE(rub),
    mineNo: S.acct.mineNo || 1,
    furnace: S.acct.furnace,
    xp: S.acct.xp, quest: S.acct.quest, title: S.acct.title || "",
    tut: S.acct.tut | 0,                                       // 처음 안내 진행 단계
    char: S.charId || "yellow", chars: S.acct.chars || [],     // 고른 캐릭터 · 열려서 알린 캐릭터
    orders: S.acct.orders || [],                               // 의뢰 3개
  }));
}
export function saveNow(force, quiet) {
  if (!S.acct || S.state === "account") return Promise.resolve(false);
  const t = performance.now();
  if (!force && t - S.lastSave < 1500) return Promise.resolve(false);
  S.lastSave = t; S.saveT = 0;
  return SaveStore.save(snapshot()).then(
    (ok) => { if (!quiet || !ok) { S.saveFlash = 1.8; S.saveFail = !ok; } return ok; },
    () => { S.saveFlash = 1.8; S.saveFail = true; return false; });
}

export function applyAccount(d) {
  const pl = d.player || {}, st = d.stats || {};
  S.acct = {
    id: d.id, name: d.name, created: d.created || Date.now(), seed: d.seed | 0, mineNo: Math.max(1, Math.min(9999, d.mineNo | 0)),
    playTime: Number(d.playTime) || 0,
    stats: {
      maxDepth: Number(st.maxDepth) || 0, earned: Number(st.earned) || 0, deaths: Number(st.deaths) || 0, crafted: Number(st.crafted) || 0, collapses: Number(st.collapses) || 0, caves: Number(st.caves) || 0, chests: Number(st.chests) || 0, smelted: Number(st.smelted) || 0, bombs: Number(st.bombs) || 0, trips: Number(st.trips) || 0, close: Number(st.close) || 0, orders: Number(st.orders) || 0, gas: Number(st.gas) || 0, smeltFail: Number(st.smeltFail) || 0,   // orders: 끝낸 의뢰 수 · chests: 연 보물 상자 수 (옛 세이브는 0) · smelted 는 예전에 불러올 때 빠져 있었음
      mined: st.mined && typeof st.mined === "object" ? st.mined : {},
    },
  };
  initProgress(d);
  let regenWorld = false;
  genWorld(S.acct.seed);                                          // 같은 시드로 마을 근처를 만들고, 저장된 구역의 바뀐 칸을 덮어씀
  if (!(typeof d.world === "string" && decodeWorld(d.world))) { genWorld(S.acct.seed); regenWorld = typeof d.world === "string"; }   // 예전 형식(작은 맵) → 새로
  else if (!(typeof d.seen === "string" && decodeSeen(d.seen))) legacySeen();
  fixFoundation();                                                 // 건물 기초석 보정
  if (regenWorld || !(typeof d.rub === "string" && decodeRLE(d.rub, rub, 1))) rub.fill(0);
  rubSet.clear();
  for (let i = 0; i < rub.length; i++) if (rub[i]) { rubSet.add(i); regenT[i] = REGEN_MIN + Math.random() * (REGEN_MAX - REGEN_MIN); }
  warn.fill(0); floatT.fill(0); chunks.length = 0; drops.length = 0; debrisT.fill(0); debrisList.length = 0; dust.length = 0; S.floatScanT = 0; S.unstable = []; S.graceT = 6; S.cavWarn = 0; S.scanT = 0;     // 불러온 직후 잠깐은 붕괴 유예
  P.items = {};
  for (const id in (pl.items || {})) if (ITEMS[id] && pl.items[id]) P.items[id] = true;   // 모르는 아이템은 무시
  P.items[START_ROCKET] = true; P.items[START_GUN] = true;      // 모두에게 낡은 로켓 + 권총 (2026-12-02)                                   // 사다리를 없애서(2026-11-29) 모두에게 낡은 백팩 로켓 (옛 세이브 포함)
  P.eq = {};                                                       // 장비 칸에 낀 것 (예전 세이브엔 없음 → 칸마다 가장 높은 단계)
  for (const k in (pl.eq || {})) { const id = pl.eq[k]; if (id === "" || (P.items[id] && SLOT_OF[id] && SLOT_OF[id].icon === k)) P.eq[k] = id; }
  P.off = {};                                                      // 빼 둔 특수·제작 장비
  for (const id in (pl.off || {})) if (P.items[id] && pl.off[id] && !SLOT_OF[id]) P.off[id] = true;
  P.lv = {};                                                       // 레벨 장비의 레벨 (예전 세이브: 가진 특수 장비는 Lv.1)
  for (const id in P.items) if (ITEMS[id].lv) P.lv[id] = Math.max(1, Math.min(LV_MAX, Math.floor(Number((pl.lv || {})[id]) || 1)));
  // 사람 광부 이전 세이브(mech 기록 없음)는 원래 로봇으로 놀던 것 → 로봇을 가진 채 타고 있는 상태로
  if (pl.mech === undefined) { P.items.robot = true; P.mech = true; }
  else P.mech = !!pl.mech && !!P.items.robot;
  P.climbing = false; S.rocketOn = false; S.thrustOn = false;
  P.year = Math.max(1, Math.min(YEAR_MAX, Math.floor(Number(pl.year) || 1)));       // 경력 년차 · 보스 설계도 · 잡은 몬스터 · 무기 강화 · 화약 (2026-12-02, 옛 세이브는 기본값)
  P.bp = {}; if (pl.bp && typeof pl.bp === "object") for (const k in pl.bp) if (pl.bp[k] && k >= 0 && k < LAYERS.length) P.bp[k] = 1;
  P.kills = {}; if (pl.kills && typeof pl.kills === "object") for (const k in pl.kills) if (pl.kills[k]) P.kills[k] = 1;
  P.gunLv = {}; if (pl.gunLv && typeof pl.gunLv === "object") for (const k in pl.gunLv) if (GUNS[k]) P.gunLv[k] = Math.max(1, Math.min(GUN_LV_MAX, Math.floor(Number(pl.gunLv[k]) || 1)));
  P.powder = Math.max(0, Math.floor(Number(pl.powder) || 0));
  clearMonsters();
  recalcStats();
  P.money = Math.max(0, Math.floor(Number(pl.money) || 0));
  P.cargo = {};
  for (const id in (pl.cargo || {})) {
    const n = Math.max(0, Math.floor(Number(pl.cargo[id]) || 0));
    if (TILE[id] && TILE[id].value > 0 && n > 0) P.cargo[id] = n;
  }
  P.stash = {};
  for (const id in (pl.stash || {})) {
    const n = Math.max(0, Math.floor(Number(pl.stash[id]) || 0));
    if (TILE[id] && TILE[id].value > 0 && n > 0) P.stash[id] = n;
  }
  P.bars = {};
  for (const k in (pl.bars || {})) {
    const n = Math.max(0, Math.floor(Number(pl.bars[k]) || 0));
    if (BARS[k] && n > 0) P.bars[k] = n;
  }
  P.inv = {};
  const oldLad = Math.max(0, Math.min(99, Math.floor(Number((pl.inv || {}).ladder) || 0)));   // 옛 세이브의 사다리는 산 값(250원)으로 돌려줌
  if (oldLad > 0) P.money += oldLad * 250;
  for (const id of HOT) {
    const n = Math.max(0, Math.min(99, Math.floor(Number((pl.inv || {})[id]) || 0)));
    if (n > 0) P.inv[id] = n;
  }
  P.fuel = Number.isFinite(pl.fuel) ? Math.min(maxFuel(), pl.fuel) : maxFuel();
  {                                                               // 텔레포터 (2026-11-28): 가진 것의 내구도 · 설치한 열 (없으면 -1). 만든 적 있는 제작 장비 기록
    const tid = teleId(), t = pl.tele && typeof pl.tele === "object" ? pl.tele : null, mx = tid ? ITEMS[tid].dur : 0;
    const end = (e, ground) => (e && Number.isFinite(e.c) && Number.isFinite(e.r) && e.c >= 1 && e.c < W - 1 && e.r >= 0 && e.r < H - 2 && (e.r < SURF) === ground ? { c: Math.floor(e.c), r: Math.floor(e.r) } : null);
    P.tele = tid ? { dur: t && Number.isFinite(t.dur) ? Math.max(1, Math.min(mx, Math.floor(t.dur))) : mx,
      a: t ? end(t.a, true) || (Number.isFinite(t.c) && t.c >= MINE_COL ? { c: Math.floor(t.c), r: SURF - 1 } : null) : null,   // (잠깐 있던 {dur, c} 형식은 지상 패드로)
      b: t ? end(t.b, false) : null } : null;
    P.made = {}; if (pl.made && typeof pl.made === "object") for (const k in pl.made) if (ITEMS[k] && ITEMS[k].craft) P.made[k] = 1;
    for (const k in P.items) if (ITEMS[k] && ITEMS[k].craft) P.made[k] = 1;
  }
  P.miners = {};                                                  // 자동 채굴기 (2026-11-28, 옛 세이브는 없음)
  if (pl.miners && typeof pl.miners === "object") for (const k in pl.miners) { const i = Math.floor(Number(k)), v = Math.floor(Number(pl.miners[k])); if (i >= 0 && i < LAYERS.length && v > 0) P.miners[i] = Math.min(MINER_MAX, v); }
  P.minerAt = Number.isFinite(pl.minerAt) && pl.minerAt > 0 ? Math.min(Date.now(), pl.minerAt) : 0;
  P.minerFrac = {};                                               // 받고 남은 조각 (2026-11-29, 옛 세이브는 없음 → 빈 것)
  if (pl.minerFrac && typeof pl.minerFrac === "object") for (const k in pl.minerFrac) { const v = Number(pl.minerFrac[k]); if (TILE[k] && v > 0 && v < 1) P.minerFrac[k] = v; }
  P.hp = Number.isFinite(pl.hp) ? Math.max(0, Math.min(maxHp(), pl.hp)) : maxHp();   // 체력 (2026-11-28, 옛 세이브는 가득)
  P.layerMax = Math.max(0, Math.min(LAYERS.length - 1, pl.layerMax | 0));
  P.facing = pl.facing < 0 ? -1 : 1;
  const sx = 6 * T + T / 2, sy = SURF * T - HH - 1;
  // 위치는 px 로 저장됨. 타일 크기가 다를 때 저장된 것(예전 32px)은 같은 칸·발 위치가 되도록 바꿈
  const ps = Number(pl.ts) > 0 ? Number(pl.ts) : 32;
  P.x = Number.isFinite(pl.x) ? pl.x * T / ps : sx;
  P.y = Number.isFinite(pl.y) ? (pl.y + HH) * T / ps - HH : sy;
  const broken = regenWorld || P.x < 0 || P.x > W * T || P.y < -200 || P.y > H * T || collide(P.x, P.y);
  if (broken || !(P.fuel > 0) || !(P.hp > 0)) {
    P.x = sx; P.y = sy;                                           // 연료가 바닥났거나 쓰러졌던 저장은 구조된 상태로 시작
    if (!(P.fuel > 0) || !(P.hp > 0)) { P.cargo = {}; P.fuel = maxFuel(); P.hp = maxHp(); }
  }
  P.vx = 0; P.vy = 0; P.dead = 0; P.digging = false;
  S.dig = null; parts.length = 0; floaters.length = 0;
  bombs.length = 0; flashes.length = 0; S.shakeT = 0; S.lastRevealKey = ""; gases.length = 0; S.inGas = false;
  S.showHelp = !(d.settings && d.settings.showHelp === false);
  S.miniOn = d.settings && typeof d.settings.miniOn === "boolean" ? d.settings.miniOn : undefined;
  S.hotSize = d.settings && (d.settings.hotSize === 0 || d.settings.hotSize === 1 || d.settings.hotSize === 2) ? d.settings.hotSize : undefined;   // 없으면 보통   // 없으면 화면에 맞춰 자동
  // 처음 안내: 저장된 단계, 예전 세이브(기록 없음)는 이미 팔아 본 적이 있으면 끝난 것으로
  S.acct.tut = d.tut !== undefined ? Math.max(0, d.tut | 0) : (S.acct.stats.earned > 0 ? TUT_STEPS.length : 0);
  S.tutFlash = 0;
  const row = Math.floor(P.y / T), col = Math.floor(P.x / T);
  S.inShop = row < SURF;
  S.nearItems = row < SURF && inB(B_SHOP, col);
  S.nearCraft = row < SURF && inB(B_CRAFT, col);
  S.nearFurnace = row < SURF && inB(B_FURN, col);
  revealAround();
  S.msgT = 0; S.bannerT = 0; S.banner = null; bannerQ.length = 0; S.playT = 0; S.saveT = 0; S.lastSave = performance.now();
  S.state = "play";
  checkQuests(true);
  if (regenWorld) say("맵이 넓어져서 광산을 새로 만들었어요 (돈·장비·업적은 그대로)");
}

export const YEAR_MAX = 5;
export const PRESTIGE_LV = [0, 15, 28, 40, 52, 0];                 // 환생해서 (인덱스+1)년차가 되려면 필요한 광부 레벨 (MAX_LV 60 안에서)
export const canPrestige = () => !!S.acct && P.year < YEAR_MAX && levelOf(S.acct.xp).lv >= PRESTIGE_LV[P.year];
// 환생: 새 시드의 새 광산 · 돈 장비 소모품 창고 주괴 레벨 초기화. 년차 · 설계도 · 업적 · 도감(통계) · 칭호 · 캐릭터는 남김
export async function doPrestige() {
  if (!canPrestige()) return;
  const old = S.acct, year = P.year + 1, bp = { ...P.bp };
  const d = newAccountData(old.name);
  Object.assign(d, { id: old.id, created: old.created, playTime: old.playTime, mineNo: Math.min(9999, (old.mineNo || 1) + 1), stats: old.stats, quest: old.quest, title: old.title, tut: TUT_STEPS.length, char: S.charId || "yellow", chars: old.chars || [], xp: 0 });
  d.player = Object.assign({}, d.player, { year, bp, kills: {}, gunLv: {}, powder: 0 });
  d.settings = { showHelp: S.showHelp, miniOn: S.miniOn === undefined ? null : S.miniOn, hotSize: S.hotSize === undefined ? null : S.hotSize };
  await SaveStore.save(d);
  enterGame(d);
  pushBanner(year + "년차 시작!", "수익 ×" + Math.pow(2, year - 1) + " · 산소 +" + (year - 1) * 20 + "% · 새 광산에서 다시 시작해요", null, "#ffd34d");
  sfx("levelup");
}
export const START_ROCKET = "rocket0";                            // 새 광부는 낡은 백팩 로켓을 메고 시작 (2026-11-29 사다리 대신)
export function newAccountData(name) {
  const seed = ((Math.random() * 2147483647) | 0) || 1;
  genWorld(seed);
  const now = Date.now();
  return {
    ver: SAVE_VER, id: newId(), name, created: now, updated: now, seed, mineNo: 1, xp: 0, quest: {}, title: "", playTime: 0, tut: 0,
    stats: { maxDepth: 0, earned: 0, deaths: 0, crafted: 0, collapses: 0, caves: 0, mined: {} },
    player: { ts: T, x: 6 * T + T / 2, y: SURF * T - HH - 1, fuel: FUEL_BASE, money: 0, cargo: {}, stash: {}, bars: {}, inv: {}, items: { [START_ROCKET]: true }, layerMax: 0, facing: 1, mech: false },
    settings: { showHelp: true },
    world: encodeWorld(),
    stones: 1, worldV: 2,
    seen: encodeSeen(),
    rub: encodeRLE(rub),
  };
}
export function enterGame(d) { applyAccount(d); lsSet("last", d.id); hideOv(); }
export async function createAccount(rawName) {
  const name = cleanName(rawName);
  if (!name) return "이름을 입력해 주세요";
  const list = await SaveStore.list();
  if (list.some((a) => a.name.toLowerCase() === name.toLowerCase())) return "이미 있는 이름이에요";
  const d = newAccountData(name);
  await SaveStore.save(d);
  enterGame(d);
  return null;
}
export async function loginAccount(id) {
  const d = await SaveStore.load(id);
  if (!d || typeof d !== "object" || typeof d.name !== "string") return openAccountScreen("계정 데이터를 읽을 수 없어요");
  enterGame(d);
}

