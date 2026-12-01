// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "../core/player.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { icon } from "../render/util.ts";
import { P } from "../core/player.ts";

// ---- 아이템 카탈로그 ----
// 항목: [id, 이름, 효과, 가격, (선택) 선행 아이템 id]
// 장비 칸 분류(slot 이 있는 분류: 곡괭이·로켓·드릴·탱크·화물·엔진·궤도·조명)는 효과가 '그 장비의 고유 값'입니다.
//   한 칸에 하나만 껴서 그 값이 곧 능력치 (예: 금 곡괭이 = 곡괭이 채굴력 1.6). 안 끼면 기본값(stats.ts 의 SLOT_BASE).
// 특수·제작 장비의 효과는 낀 장비 값에 더해지는 보너스 (판매가·연비·행운은 %).
// 효과 키: drill 로봇 드릴 채굴력, fuel 최대 연료, cargo 화물칸, thrust 로봇 추진력, speed 로봇 이동 속도,
//          light 시야, eff 연료 소모 감소, sell 판매가, pick 곡괭이 채굴력, rocket 백팩 로켓 추진력, robot 로봇 본체
// chain=true 인 분류는 위에서부터 순서대로 사야 합니다.
export const ITEMS = {};
export const CATS = [];
export function addCat(name, icon, list, chain, slot) {
  const cat = { name, icon, ids: [], slot: slot || null };   // slot: 장비 칸이면 그 능력치 키 (한 칸에 하나만 낌)
  list.forEach((it, i) => {
    const req = it[4] !== undefined ? it[4] : (chain && i > 0 ? list[i - 1][0] : null);
    ITEMS[it[0]] = { id: it[0], name: it[1], fx: it[2], cost: it[3], icon, req };
    cat.ids.push(it[0]);
  });
  CATS.push(cat);
}
// 사람 장비: 곡괭이(처음엔 기본 곡괭이 · 무료) · 백팩 로켓(있어야 날 수 있음, 연료 씀) / 로봇(마을 차고에서 타는 탈것)
// 가격 = 2026-11-28 경제 개편 사다리: 곡괭이 3천원부터 로봇 부품 마지막 단계 120억원까지 (docs/decisions.md 밸런스 메모)
addCat("곡괭이", "pick", [
  ["pick_iron", "철 곡괭이", { pick: 0.75 }, 3000],
  ["pick_steel", "강철 곡괭이", { pick: 1.1 }, 9000],
  ["pick_gold", "금 곡괭이", { pick: 1.6 }, 25000],
  ["pick_dia", "다이아 곡괭이", { pick: 2.3 }, 70000],
  ["pick_mith", "미스릴 곡괭이", { pick: 3.3 }, 200000],
], true, "pick");
addCat("백팩 로켓", "rocket", [
  ["rocket0", "낡은 백팩 로켓", { rocket: 0.55 }, 0],          // 2026-11-29 사다리를 없애며 처음부터 줌(못 삼, 모든 광부가 가짐). 약해서 천천히 떠오름
  ["rocket1", "백팩 로켓", { rocket: 0.8 }, 6000],
  ["rocket1b", "강화 백팩 로켓", { rocket: 0.9 }, 15000],      // 2026-11-28 추가 (PixelLab 그림 5종). id 는 세이브 때문에 기존 것 그대로 두고 사이에 끼움
  ["rocket2", "터보 백팩 로켓", { rocket: 1.05 }, 40000],
  ["rocket3", "제트 백팩", { rocket: 1.35 }, 100000],
  ["rocket4", "플라즈마 백팩", { rocket: 1.75 }, 300000],
], true, "rocket");
addCat("로봇", "robot", [
  ["robot", "굴착 로봇", { robot: 1 }, 150000],
], true);
// 아래 드릴 · 엔진 · 궤도는 로봇 장비 (로봇을 사야 살 수 있음). 탱크(연료) · 화물 · 조명 · 특수는 사람·로봇 공용
addCat("톱니", "drill", [   // 예전 "드릴" — 로봇 팔이 톱니바퀴라 이름도 톱니 (id·icon 키는 세이브 때문에 그대로)
  ["steel_drill", "강철 톱니", { drill: 1.4 }, 300000, "robot"],
  ["ti_drill", "티타늄 톱니", { drill: 2.0 }, 1400000],
  ["dia_drill", "다이아 톱니", { drill: 3.0 }, 6200000],
  ["plasma_drill", "플라즈마 톱니", { drill: 3.8 }, 28000000],
  ["sonic_drill", "소닉 톱니", { drill: 4.8 }, 130000000],
  ["gravity_drill", "중력 톱니", { drill: 6.0 }, 580000000],
  ["antimatter_drill", "반물질 톱니", { drill: 7.5 }, 2600000000],
  ["singularity_drill", "특이점 톱니", { drill: 9.5 }, 12000000000],
], true, "drill");
addCat("탱크", "fuel", [
  ["aux_tank", "보조 탱크", { fuel: 80 }, 3000],
  ["big_tank", "대형 탱크", { fuel: 120 }, 26000],
  ["power_cell", "고출력 배터리", { fuel: 200 }, 230000],
  ["comp_tank", "압축 탱크", { fuel: 320 }, 2000000],
  ["plasma_cell", "플라즈마 셀", { fuel: 500 }, 18000000],
  ["fusion_core", "핵융합 코어", { fuel: 760 }, 160000000],
  ["dark_tank", "암흑물질 탱크", { fuel: 1140 }, 1400000000],
  ["inf_reactor", "무한 동력로", { fuel: 1740 }, 12000000000],
], true, "fuel");
addCat("화물", "crate", [
  ["cargo1", "확장 화물칸", { cargo: 6, stack: 200 }, 4000],
  ["cargo2", "대형 화물칸", { cargo: 8, stack: 1000 }, 34000],
  ["cargo3", "압축 화물칸", { cargo: 10, stack: 5000 }, 280000],
  ["cargo4", "합금 화물칸", { cargo: 12, stack: 20000 }, 2400000],
  ["cargo5", "자석 화물칸", { cargo: 16, stack: 100000 }, 20000000],
  ["cargo6", "공간 압축 화물칸", { cargo: 20, stack: 500000 }, 170000000],
  ["cargo7", "차원 화물칸", { cargo: 24, stack: 3000000 }, 1400000000],
  ["cargo8", "블랙홀 화물칸", { cargo: 30, stack: 20000000 }, 12000000000],
], true, "cargo");
addCat("엔진", "engine", [
  ["engine1", "강화 엔진", { thrust: 1.2 }, 300000, "robot"],
  ["engine2", "터보 엔진", { thrust: 1.5 }, 1400000],
  ["engine3", "제트 엔진", { thrust: 2.0 }, 6200000],
  ["engine4", "플라즈마 엔진", { thrust: 2.4 }, 28000000],
  ["engine5", "이온 엔진", { thrust: 2.9 }, 130000000],
  ["engine6", "핵 엔진", { thrust: 3.5 }, 580000000],
  ["engine7", "반중력 엔진", { thrust: 4.3 }, 2600000000],
  ["engine8", "초광속 엔진", { thrust: 5.3 }, 12000000000],
], true, "thrust");
addCat("구동계", "tracks", [   // 예전 "궤도" — 다리를 바꾸면 외형이 안 바뀌어서 몸속 부품으로
  ["track1", "고속 서보 모터", { speed: 1.15 }, 300000, "robot"],
  ["track2", "강화 기어박스", { speed: 1.35 }, 1400000],
  ["track3", "유압 액추에이터", { speed: 1.6 }, 6200000],
  ["track4", "합금 관절 모터", { speed: 1.8 }, 28000000],
  ["track5", "자기부상 코일", { speed: 2.0 }, 130000000],
  ["track6", "호버 안정기", { speed: 2.25 }, 580000000],
  ["track7", "반중력 모듈", { speed: 2.55 }, 2600000000],
  ["track8", "차원 도약 장치", { speed: 2.9 }, 12000000000],
], true, "speed");
addCat("조명", "lamp", [
  ["lamp1", "헤드램프", { light: 1.3 }, 5000],
  ["lamp2", "탐사 라이트", { light: 1.7 }, 40000],
  ["lamp3", "광자 램프", { light: 2.3 }, 300000],
  ["lamp4", "크세논 램프", { light: 2.6 }, 2500000],
  ["lamp5", "레이저 서치라이트", { light: 2.9 }, 20000000],
  ["lamp6", "플라즈마 조명", { light: 3.3 }, 160000000],
  ["lamp7", "태양광 램프", { light: 3.7 }, 1300000000],
  ["lamp8", "초신성 램프", { light: 4.2 }, 10000000000],
], true, "light");
// 특수 = 레벨 장비 (2026-11-28): 사면 Lv.1, 같은 장비를 또 사면 레벨이 오름(최대 LV_MAX). 효과(fx)는 레벨 1당 값.
//   Lv.100 을 찍으면 같은 줄의 다음 장비가 열림 → 골드 획득량 · 행운 · 연비 세 줄. 골드는 장비끼리 곱해짐(stats.ts)
addCat("특수", "special", [
  ["appraiser", "감정사 고글", { sell: 0.02 }, 1000, null],
  ["market_ana", "시장 분석기", { sell: 0.03 }, 50000, "appraiser"],
  ["auction", "경매 계약서", { sell: 0.04 }, 2000000, "market_ana"],
  ["exchange", "황금 거래 허가증", { sell: 0.05 }, 100000000, "auction"],
  ["luck_ant", "행운 안테나", { lucky: 0.01 }, 1500, null],
  ["luck_ant2", "클로버 수신탑", { lucky: 0.02 }, 100000, "luck_ant"],
  ["luck_ant3", "보석 행운탑", { lucky: 0.03 }, 5000000, "luck_ant2"],
  ["eco1", "연비 개선기", { eff: 0.002 }, 2000, null],
  ["eco2", "냉각 코어", { eff: 0.002 }, 200000, "eco1"],
  ["superwire", "초전도 배선", { eff: 0.002 }, 20000000, "eco2"],
], false);
// 산소통 (2026-11-29): 땅속에선 산소가 줄어듦(깊을수록 빨리, update.ts O2_DRAIN) → 최대 산소 = 낀 산소통 값 (안 끼면 100)
addCat("산소통", "o2", [
  ["o2_1", "산소통", { hp: 150 }, 5000],
  ["o2_2", "대형 산소통", { hp: 220 }, 40000],
  ["o2_3", "압축 산소통", { hp: 320 }, 300000],
  ["o2_4", "산소 재생기", { hp: 460 }, 2500000],
  ["o2_5", "재호흡 장치", { hp: 650 }, 25000000],
  ["o2_6", "산소 합성 코어", { hp: 900 }, 250000000],
], true, "hp");

// ---- 무기 (2026-12-02 동굴 탐험 개편): 원거리만, 사거리 안 가장 가까운 적을 자동으로 쏨 (systems/combat.ts) ----
//  kind: bullet 한 발 · shotgun 부채꼴 · lob 곡사(닿으면 불 장판) · chain 번개가 튐 · slow 맞으면 느려짐 · beam 일직선 관통 · missile 유도 + 범위 폭발
//  attr = 약점 속성(몬스터 약점과 같으면 ×1.5): fire 불 · ice 냉기 · elec 전기 · pierce 관통 · blast 폭발
//  need = 열리는 조건: 환생 년차(year) + 그 층 보스 설계도(bp = 보스를 처음 잡으면 얻음, 환생해도 남음)
//  위력 dps = dmg × pellets × rate (카드에 보이는 값). 숫자는 초안 → docs/decisions.md '밸런스 메모'
export const GUNS = {
  gun0: { name: "권총", kind: "bullet", dmg: 8, pellets: 1, rate: 3, range: 7, speed: 14, attr: "", cost: 0, year: 1, bp: -1, col: "#ffe066", desc: "균형 잡힌 한 발 연사" },
  gun1: { name: "산탄총", kind: "shotgun", dmg: 10, pellets: 5, rate: 1.3, range: 5, speed: 13, spread: 0.55, attr: "", cost: 20000, year: 1, bp: 0, col: "#ffb36b", desc: "가까울수록 세다" },
  gun2: { name: "소총", kind: "bullet", dmg: 110, pellets: 1, rate: 1.1, range: 11, speed: 20, attr: "pierce", cost: 150000, year: 2, bp: 1, col: "#d6e4ff", desc: "멀리서 강한 한 발" },
  gun3: { name: "화염병 투척기", kind: "lob", dmg: 280, pellets: 1, rate: 0.9, range: 8, speed: 9, attr: "fire", cost: 900000, year: 2, bp: 2, col: "#ff8a1f", desc: "떨어진 자리에 불 장판" },
  gun4: { name: "기관단총", kind: "bullet", dmg: 70, pellets: 1, rate: 9, range: 8, speed: 18, spreadJit: 0.12, attr: "", cost: 5000000, year: 3, bp: 3, col: "#ffe066", desc: "빠른 연사" },
  gun5: { name: "전기 코일", kind: "chain", dmg: 1400, pellets: 1, rate: 1.2, range: 7, speed: 0, chain: 3, attr: "elec", cost: 28000000, year: 3, bp: 4, col: "#9be8ff", desc: "번개가 근처 세 마리까지 튐" },
  gun6: { name: "냉각총", kind: "slow", dmg: 1800, pellets: 1, rate: 2, range: 9, speed: 16, attr: "ice", cost: 180000000, year: 4, bp: 5, col: "#7fe0ff", desc: "맞은 적이 느려짐" },
  gun7: { name: "레일건", kind: "beam", dmg: 6000, pellets: 1, rate: 0.8, range: 14, speed: 0, attr: "pierce", cost: 1100000000, year: 4, bp: 6, col: "#ffffff", desc: "일직선 관통" },
  gun8: { name: "유도 미사일", kind: "missile", dmg: 12000, pellets: 1, rate: 0.7, range: 12, speed: 8, aoe: 2, attr: "blast", cost: 7000000000, year: 5, bp: 7, col: "#ff6a5a", desc: "반드시 맞고 범위 폭발" },
};
export const START_GUN = "gun0";                                   // 새 광부는 권총을 가지고 시작 (무료, 상점에서 못 삼)
export const GUN_LV_MAX = 10;
export const gunUpCost = (id, lv) => Math.round(Math.max(1, GUNS[id].cost || 5000) * 0.35 * Math.pow(1.5, lv - 1) / 100) * 100 + 500;   // 강화: Lv.n → n+1
export const gunMult = (lv) => 1 + 0.3 * ((lv || 1) - 1);          // 레벨당 위력 +30%
addCat("무기", "gun", Object.keys(GUNS).map((id) => [id, GUNS[id].name, { gun: GUNS[id].dmg * GUNS[id].pellets * GUNS[id].rate }, GUNS[id].cost, null]), false, "gun");
for (const id in GUNS) { ITEMS[id].gun = GUNS[id]; ITEMS[id].need = { year: GUNS[id].year, bp: GUNS[id].bp }; }
// 로봇이 있어야 쓰는 분류 (2026-11-28): 로봇을 사기 전엔 상점 탭·가방 장비 칸·제작 분류가 아예 안 보임
export const ROBOT_CATS = { robot: 1, drill: 1, fuel: 1, engine: 1, tracks: 1 };
export const catOpen = (icon) => !ROBOT_CATS[icon] || !!P.items.robot;
export const LV_MAX = 100, LV_UP = 1.04;                          // 레벨 장비: 최대 레벨 · 다음 레벨 값 배율
for (const id of CATS.find((c) => c.icon === "special").ids) ITEMS[id].lv = true;   // (특수 분류 = 레벨 장비)
export const itemLv = (id) => (P.lv && P.lv[id]) || (P.items[id] ? 1 : 0);
// 다음 레벨 값 (Lv.n → n+1): 산 값 × 1.04^n, 앞 두 자리로 반올림 (버튼에 짧게)
export const lvCost = (id, lv = itemLv(id)) => {
  const v = ITEMS[id].cost * Math.pow(LV_UP, lv), p = Math.pow(10, Math.max(2, Math.floor(Math.log10(v)) - 1));
  return Math.round(v / p) * p;
};
// 같은 줄의 다음 장비 (레벨 장비 Lv.100 → [강화]로 넘어갈 곳), 없으면 undefined
export const lvNext = (id) => CATS.find((c) => c.ids.includes(id)).ids.find((k) => ITEMS[k].req === id);
// 열렸나: 앞 장비가 레벨 장비면 Lv.100 이어야, 아니면 갖고만 있으면
// 무기는 환생 년차 + 그 층 보스 설계도가 있어야 열림 (need). 년차·설계도는 P.year · P.bp (환생해도 남음)
export const needMet = (id) => { const n = ITEMS[id].need; return !n || ((P.year || 1) >= n.year && (n.bp < 0 || !!(P.bp && P.bp[n.bp]))); };
export const reqMet = (id) => { if (!needMet(id)) return false; const r = ITEMS[id].req; return !r || (!!P.items[r] && (!ITEMS[r].lv || itemLv(r) >= LV_MAX)); };

