// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "../art/itemIcons.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { ITEM_ICON } from "../art/itemIcons.ts";
import { ICON, sprite } from "../art/sprites.ts";
import { STAT } from "../core/stats.ts";
import { CATS, GUNS, ITEMS, ROBOT_CATS } from "./items.ts";
import { P } from "../core/player.ts";
import { RECIPE_CATS } from "./recipes.ts";

// ---- 소모품 (연료통 / 다이너마이트) ----
export const jerry = (p, x, y, w, h, c1, c2, c3, gem) => {
  p(x, y, w, h, "#14151f"); p(x + 1, y + 1, w - 2, h - 2, c1); p(x + 1, y + 1, w - 2, 2, c2); p(x + 1, y + h - 3, w - 2, 2, c3);
  p(x + w - 4, y - 3, 3, 3, "#8b93a6"); p(x + w - 4, y - 3, 3, 1, "#cfd6e4");
  p(x + (w >> 1) - 1, y + (h >> 1) - 1, 2, 3, gem);
};
ICON.fuelcan = sprite(16, 16, (p) => jerry(p, 3, 4, 10, 11, "#d9453a", "#ff7a6b", "#7b241c", "#ffd34d"));
ICON.fuel_s = sprite(16, 16, (p) => jerry(p, 5, 6, 7, 8, "#d9453a", "#ff7a6b", "#7b241c", "#ffd34d"));
ICON.fuel_m = sprite(16, 16, (p) => { jerry(p, 3, 4, 10, 11, "#d9453a", "#ff7a6b", "#7b241c", "#ffd34d"); p(4, 9, 8, 1, "#ffd34d"); });
ICON.fuel_l = sprite(16, 16, (p) => { jerry(p, 2, 3, 12, 12, "#ffb02e", "#fff3a8", "#b87818", "#d9453a"); p(3, 8, 10, 1, "#7b241c"); p(3, 12, 10, 1, "#7b241c"); p(7, 0, 2, 1, "#5ef2ff"); });
export const stickD = (p, x, y) => {
  p(x, y, 4, 9, "#14151f"); p(x + 1, y + 1, 2, 7, "#d9453a"); p(x + 1, y + 1, 1, 7, "#ff7a6b"); p(x, y + 4, 4, 2, "#f2f6fa");
  p(x + 1, y - 2, 1, 2, "#c9a26b");
};
ICON.dyn_s = sprite(16, 16, (p) => { stickD(p, 6, 5); p(7, 1, 3, 1, "#ffe066"); p(8, 0, 1, 1, "#ff8a1f"); });
ICON.dyn_l = sprite(16, 16, (p) => { stickD(p, 1, 5); stickD(p, 6, 5); stickD(p, 11, 5); p(0, 9, 16, 2, "#c9a26b"); p(0, 9, 16, 1, "#e8c78f"); p(7, 1, 3, 1, "#ffe066"); p(8, 0, 1, 1, "#ff8a1f"); });
ICON.dyn_x = sprite(16, 16, (p) => {
  p(5, 4, 6, 10, "#14151f"); p(3, 6, 10, 6, "#14151f"); p(4, 5, 8, 8, "#14151f");
  p(5, 6, 6, 6, "#2b2f45"); p(4, 7, 8, 4, "#2b2f45"); p(5, 6, 2, 2, "#7a82a6");
  p(3, 9, 10, 1, "#ffd34d"); p(4, 8, 8, 1, "#c98f1a"); p(8, 2, 1, 3, "#c9a26b"); p(7, 0, 3, 2, "#ff8a1f"); p(8, 0, 1, 1, "#ffe066");
});
ICON.medkit = sprite(16, 16, (p) => {                             // 산소 캔: 하늘색 캔 + 흰 O₂ 띠
  p(4, 3, 8, 12, "#14151f"); p(6, 1, 4, 3, "#14151f"); p(7, 2, 2, 1, "#c9ccd8");
  p(5, 4, 6, 10, "#4cc4e6"); p(5, 4, 2, 10, "#9eeaff"); p(9, 4, 2, 10, "#2a8fb0");
  p(5, 7, 6, 3, "#f4f4f8"); p(6, 8, 2, 1, "#2a8fb0"); p(9, 8, 1, 1, "#2a8fb0");
});
ICON.o2 = sprite(16, 16, (p) => {                                // 산소 막대 아이콘: 공기 방울
  p(4, 2, 8, 12, "#14151f"); p(2, 4, 12, 8, "#14151f"); p(3, 3, 10, 10, "#14151f");
  p(4, 4, 8, 8, "#6fd8ee"); p(3, 5, 10, 6, "#6fd8ee"); p(5, 3, 6, 10, "#6fd8ee");
  p(5, 4, 3, 2, "#e8fbff"); p(4, 5, 2, 2, "#e8fbff"); p(8, 10, 4, 2, "#2a8fb0"); p(11, 8, 1, 3, "#2a8fb0");
  p(12, 12, 3, 3, "#14151f"); p(13, 13, 1, 1, "#9eeaff");
});
ICON.heart = sprite(16, 16, (p) => {
  p(2, 3, 5, 6, "#14151f"); p(9, 3, 5, 6, "#14151f"); p(1, 4, 14, 5, "#14151f"); p(3, 9, 10, 2, "#14151f"); p(5, 11, 6, 2, "#14151f"); p(7, 13, 2, 1, "#14151f");
  p(3, 4, 3, 4, "#ff4d5e"); p(10, 4, 3, 4, "#ff4d5e"); p(2, 5, 12, 3, "#ff4d5e"); p(4, 8, 8, 2, "#e8263a"); p(6, 10, 4, 2, "#c41a2e"); p(3, 5, 2, 2, "#ffb4bc");
});
export const CONS = {
  fuel_s: { name: "소형 연료통", kind: "fuel", frac: 0.3, cost: 400, desc: "연료 30% 즉시 충전" },
  fuel_m: { name: "중형 연료통", kind: "fuel", frac: 0.6, cost: 1000, desc: "연료 60% 즉시 충전" },
  fuel_l: { name: "대형 연료통", kind: "fuel", frac: 1.0, cost: 2000, desc: "연료 100% 즉시 충전" },
  // 폭탄은 돈으로 못 삼 — 몬스터 전리품 '화약 조각'으로만 만듦 (2026-12-02). 큰 폭탄일수록 한 번에 더 많이 깨지만 개수당 화약은 더 듦
  dyn_s: { name: "다이너마이트", kind: "bomb", rad: 1, cost: 0, powder: 1, desc: "화약 1 · 설치 2.5초 후 폭발 · 3x3" },
  dyn_l: { name: "강력 다이너마이트", kind: "bomb", rad: 2, cost: 0, powder: 4, desc: "화약 4 · 설치 2.5초 후 폭발 · 5x5" },
  dyn_x: { name: "초강력 폭약", kind: "bomb", rad: 3, cost: 0, powder: 9, desc: "화약 9 · 설치 2.5초 후 폭발 · 7x7" },
  recall: { name: "마을 귀환서", kind: "recall", cost: 30000, desc: "읽으면 곧바로 마을로 · 화물은 그대로" },
  medkit: { name: "산소 캔", kind: "heal", frac: 0.5, cost: 3000, desc: "산소 50% 즉시 채움" },   // id 는 세이브 때문에 medkit 그대로 (2026-11-29 구급상자 → 산소 캔)
  sup_w: { name: "나무 지지대", kind: "support", steel: false, cost: 150, desc: "(더 이상 팔지 않음)" },
  sup_s: { name: "강철 지지대", kind: "support", steel: true, cost: 600, desc: "(더 이상 팔지 않음)" },
};
// 단축 슬롯(1~8) = 상점 소모품 (7 = 마을 귀환서, 8 = 산소 캔). 사다리는 2026-11-29 없앰(처음부터 낡은 백팩 로켓). 지지대(sup_w/sup_s)는 지반 붕괴를 없애면서 뺐음 (옛 세이브 호환용으로 CONS 에만 남김)
export const HOT = ["fuel_s", "fuel_m", "fuel_l", "dyn_s", "dyn_l", "dyn_x", "recall", "medkit"];   // 8 = 산소 캔
{
  const ids = [];
  for (const id of HOT) {
    const c = CONS[id];
    ITEMS[id] = { id, name: c.name, cost: c.cost, desc: c.desc, icon: id, req: null, cons: true, powder: c.powder || 0 };
    ITEM_ICON[id] = ICON[id];
    ids.push(id);
  }
  CATS.push({ name: "소모품", icon: "fuelcan", ids, cons: true });
}
// 무기 아이콘 (임시 도트 · 종류별 모양 + 무기 색). 디자인은 나중에 PNG(items/<id>.png)로 갈아끼움
{
  const body = (p, c) => { p(2, 8, 11, 3, "#14151f"); p(3, 8, 9, 2, c); p(4, 11, 3, 4, "#14151f"); p(5, 11, 1, 3, "#6b7080"); };
  const shapes = {
    bullet: (p, c) => { body(p, c); p(12, 8, 2, 2, "#14151f"); },
    shotgun: (p, c) => { p(1, 7, 13, 2, "#14151f"); p(1, 10, 13, 2, "#14151f"); p(2, 7, 11, 1, c); p(2, 10, 11, 1, c); p(1, 12, 4, 3, "#8a5a30"); },
    slow: (p, c) => { body(p, c); p(11, 6, 4, 6, "#7fe0ff"); p(12, 7, 2, 4, "#14151f"); },
    lob: (p, c) => { p(5, 4, 6, 10, "#14151f"); p(6, 6, 4, 7, c); p(7, 2, 2, 3, "#c9a26b"); p(7, 1, 2, 1, "#ff8a1f"); },
    chain: (p, c) => { p(6, 1, 4, 14, "#14151f"); for (let i = 0; i < 4; i++) p(5 + (i % 2) * 3, 2 + i * 3, 5, 2, c); },
    beam: (p, c) => { p(0, 7, 16, 4, "#14151f"); p(1, 8, 14, 2, c); p(2, 11, 4, 4, "#14151f"); p(13, 6, 2, 6, "#7fe0ff"); },
    missile: (p, c) => { p(3, 6, 10, 5, "#14151f"); p(4, 7, 8, 3, c); p(12, 7, 3, 3, "#ffd34d"); p(1, 5, 3, 7, "#14151f"); p(2, 6, 1, 5, "#8a90a0"); },
  };
  ICON.gun = sprite(16, 16, (p) => shapes.bullet(p, "#d6dbea"));
  for (const id in GUNS) ITEM_ICON[id] = sprite(16, 16, (p) => (shapes[GUNS[id].kind] || shapes.bullet)(p, GUNS[id].col));
}
// 상점 탭 (2026-11-28): 장비 칸 분류(CATS)를 상점에서는 묶어서 보여 줌 → 탭 수를 줄임
//   조명 + 특수 = 기타 · 로봇 본체는 상점에서 빼고 차고에서 삼(update.ts toggleMech)
//   카드의 능력치 칸은 탭이 아니라 그 아이템의 분류(SLOT_OF)로 판단
export const SHOP_TABS = [
  ["곡괭이", "pick", ["pick"]], ["백팩 로켓", "rocket", ["rocket"]], ["톱니", "drill", ["drill"]],
  ["탱크", "fuel", ["fuel"]], ["화물", "crate", ["crate"]], ["엔진", "engine", ["engine"]], ["구동계", "tracks", ["tracks"]],
  ["기타", "special", ["special", "o2", "lamp"]], ["무기", "gun", ["gun"]], ["소모품", "fuelcan", ["fuelcan"]],
].map(([name, icon, keys]) => {
  const cs = keys.map((k) => CATS.find((c) => c.icon === k));
  return { name, icon, cats: cs, ids: cs.flatMap((c) => c.ids), cons: !!cs[0].cons, slot: cs.length === 1 ? cs[0].slot : null, robot: keys.some((k) => ROBOT_CATS[k]) };
});
// 기타 탭은 줄(골드·행운·연비·산소통·조명)마다 '지금 단계' 하나만 보여 줌 (2026-11-30, 24장 → 5장)
//   레벨 장비 줄: 다음 장비를 아직 안 샀으면 지금 장비(Lv.100 이면 [강화]로 다음 장비를 삼) · 장비 칸 줄(산소통·조명): 아직 안 산 첫 단계(다 샀으면 마지막)
//   다른 탭은 그대로 전부. 가진 낮은 단계 장비는 인벤토리 장비 칸에서 바꿔 낌
export function shopIds(i) {
  const t = SHOP_TABS[i];
  if (t.icon !== "special") return t.ids;
  const out = [];
  for (const c of t.cats) {
    const chains = [];
    for (const id of c.ids) {
      const ch = chains.find((a) => a[a.length - 1] === ITEMS[id].req);
      if (ch) ch.push(id); else chains.push([id]);
    }
    for (const ch of chains) {
      const lvLine = !!ITEMS[ch[0]].lv;
      let k = lvLine ? ch.findIndex((id, j) => !P.items[ch[j + 1]]) : ch.findIndex((id) => !P.items[id]);
      out.push(ch[k < 0 ? ch.length - 1 : k]);
    }
  }
  return out;
}
export const shopCat = (i) => ({ ...SHOP_TABS[i], ids: shopIds(i) });
// 보이는 탭 번호 (로봇 부품 탭은 로봇을 산 뒤에만). S.shopTab·S.craftTab 은 전체 목록의 번호 그대로 씀
export const shopTabs = () => SHOP_TABS.map((t, i) => i).filter((i) => !SHOP_TABS[i].robot || !!P.items.robot);
export const craftTabs = () => [...RECIPE_CATS.map((c, i) => i).filter((i) => !RECIPE_CATS[i].robot || !!P.items.robot), RECIPE_CATS.length];   // 맨 끝 = 판매
// 지금 탭이 숨은 탭이면 첫 보이는 탭으로 · 옆 탭으로 (d = ±1)
export const fixTab = (cur, list) => (list.includes(cur) ? cur : list[0]);
export const stepTab = (cur, list, d) => { const k = list.indexOf(cur); return list[((k < 0 ? 0 : k + d) + list.length) % list.length]; };

export const VIS_BASE = 3.6;                                     // 기본 시야 반경(타일)
export const visR = () => VIS_BASE * STAT.light;
export const LOOK = { drill: 0, tracks: 0, lamp: 0, crate: 0, engine: 0, pick: 0, rocket: 0, key: "" };   // 로봇 외형(장비 단계) · 사람 곡괭이/로켓 단계

