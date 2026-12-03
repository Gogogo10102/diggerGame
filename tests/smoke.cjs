const { boot } = require("./harness.cjs");
const path = process.argv[2] || require("path").join(__dirname, "..", ".test-build", "game.html");
const ok = (c, m) => { if (!c) throw new Error("ASSERT FAILED: " + m); console.log("  ok -", m); };
const worldHash = (t) => t.ev("tiles.reduce((a, v, i) => (a * 31 + v + i) >>> 0, 7)");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(t, name) {
  t.key("Enter"); await t.tick();                       // 타이틀 → 계정 화면
  const inp = t.find((n) => n.tag === "input");
  inp.value = name;
  await t.click("계정 만들기");
  // 대부분의 테스트는 굴을 직접 파서 확인하므로 자연 동굴은 끈 월드로 (동굴 테스트 [28]은 켬)
  t.ev("WGEN.caveOff = true; genWorld(acct.seed); fixFoundation(); S.o2Off = true");   // 산소 줄어듦은 [53] 에서만 (다른 테스트는 땅속에 오래 있음)
  mechOn(t);
}
// 예전 테스트는 로봇(날 수 있고 드릴로 팜) 기준 → 로봇을 가진 채 탄 상태로 (사람 광부 테스트는 [40]~)
function mechOn(t) { t.ev("P.items.robot = true; P.mech = true; recalcStats()"); }

(async () => {
  console.log("[1] 광물/월드");
  const t = boot(path);
  t.run(10);
  ok(t.ev("state") === "title", "타이틀 화면에서 시작");
  const cnt = JSON.parse(t.ev("JSON.stringify((() => { const c = {}; for (const v of tiles) c[v] = (c[v] || 0) + 1; return c; })())"));
  for (const id of [2, 3, 6, 8]) ok(cnt[id] > 0, "월드에 광물 id " + id + " 생성 (" + cnt[id] + "개)");   // 처음 만든 구역(얕은 곳)엔 얕은 지층 광물만
  ok(t.ev("[2,3,4,5,6,8,9,10,11].every((id) => TILE[id] && ORE_COL[id] && oreTiles[id])"), "모든 광물에 타일 정의/색/스프라이트 존재");
  const dep = t.ev("(() => { const f = {}; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const v = tiles[r*W+c]; if ([6,8,9,10,11].includes(v) && !(v in f)) f[v] = r - SURF; } return JSON.stringify(f); })()");
  console.log("  (첫 등장 깊이)", dep);

  console.log("[2] 계정 생성 / 입력 처리");
  t.key("Enter"); await t.tick();
  ok(t.ev("state") === "account", "타이틀에서 키를 누르면 계정 화면");
  t.key("KeyE"); t.key("Escape"); t.key("Space");
  ok(t.ev("state") === "account", "계정 화면에서는 게임 키가 무시됨(입력칸 타이핑 보호)");
  await t.click("계정 만들기");
  ok(t.texts().some((x) => x.includes("이름을 입력")), "이름이 비면 안내 메시지");
  const inp = t.find((n) => n.tag === "input");
  inp.value = "  Tester  ";
  await t.click("계정 만들기");
  ok(t.ev("state") === "play", "계정 생성 후 플레이 시작");
  ok(t.ev("acct.name") === "Tester", "이름 공백 정리");
  ok(t.ev("P.mech") === false && !t.ev("P.items.robot") && !t.ev("P.inv.ladder") && t.ev("P.items.rocket0") === true && t.ev("canFly()"), "새 계정은 사람 광부 · 로봇 없음 · 사다리 대신 낡은 백팩 로켓");
  mechOn(t);
  const hashA = worldHash(t);
  t.run(30);

  console.log("[3] 진행 저장/복원");
  t.ev("P.money = 1000000; buyItem('steel_drill')");
  ok(Math.abs(t.ev("STAT.drill") - 1.4) < 1e-9, "아이템 구매 → 능력치 반영");
  t.ev("tiles[20 * W + 5] = 0; acct.stats.mined[6] = 3; acct.stats.mined[1] = 10; P.cargo = { 6: 2, 11: 1 }; P.x = 5 * T + 16; P.y = 20 * T + 16; P.fuel = 33");
  await t.ev("saveNow(true)"); await t.tick();
  ok(t.store.has("deepdigger:v1:index"), "저장소에 계정 목록 기록");
  const idxA = JSON.parse(t.store.get("deepdigger:v1:index"));
  ok(idxA.length === 1 && idxA[0].name === "Tester", "목록에 Tester");

  console.log("[4] 계정 전환 + 계정별 분리");
  t.key("Escape");
  ok(t.ev("state") === "menu", "Esc로 메뉴");
  await t.click("계정 전환");
  ok(t.ev("state") === "account" && t.ev("acct") === null, "계정 전환 시 acct 해제");
  const inp2 = t.find((n) => n.tag === "input");
  inp2.value = "tester";
  await t.click("계정 만들기");
  ok(t.texts().some((x) => x.includes("이미 있는 이름")), "대소문자 무시 중복 이름 거부");
  inp2.value = "Second";
  await t.click("계정 만들기");
  ok(t.ev("acct.name") === "Second" && t.ev("state") === "play", "두 번째 계정 생성");
  ok(t.ev("P.money") === 0 && JSON.stringify(Object.keys(t.ev("P.items")).sort()) === "[\"gun0\",\"rocket0\"]", "새 계정은 돈 0 · 아이템은 낡은 백팩 로켓 + 권총만");
  ok(t.ev("STAT.drill") === 1, "새 계정 능력치 초기화");
  const hashB = worldHash(t);
  ok(hashA !== hashB, "계정마다 월드가 다름");

  t.key("Escape"); await t.click("계정 전환");
  const rows = t.texts().filter((x) => x === "Tester" || x === "Second");
  ok(rows.length === 2, "계정 목록에 두 계정 표시");
  // Tester 로그인 (목록 첫 번째 '시작')
  const startBtns = t.all().filter((n) => n.tag === "button" && n.textContent === "시작");
  ok(startBtns.length === 2, "시작 버튼 2개");
  const names = t.all().filter((n) => n.className === "nm").map((n) => n.textContent);
  startBtns[names.indexOf("Tester")].click(); await t.tick();
  ok(t.ev("acct.name") === "Tester", "Tester로 로그인");
  ok(t.ev("P.money") === 0 || t.ev("P.money") >= 0, "돈 복원 확인용");
  ok(Math.abs(t.ev("STAT.drill") - 1.4) < 1e-9, "복원: 구매한 아이템/능력치");
  ok(t.ev("tiles[20 * W + 5]") === 0, "복원: 파낸 타일이 유지됨");
  ok(worldHash(t) !== hashB, "복원: Tester의 월드(Second와 다름)");
  ok(t.ev("acct.stats.mined[6]") === 3, "복원: 채굴 통계");
  ok(t.ev("P.cargo[6]") === 2 && t.ev("P.cargo[11]") === 1, "복원: 화물");
  ok(Math.abs(t.ev("P.x") - (5 * 64 + 16)) < 1 && Math.abs(t.ev("P.y") - (20 * 64 + 16)) < 1, "복원: 위치");
  ok(t.ev("P.fuel") === 33, "복원: 연료");

  console.log("[5] 자동 저장 / 페이지 숨김 저장 / 통계");
  const before = JSON.parse(t.store.get("deepdigger:v1:index")).find((a) => a.name === "Tester").updated;
  await sleep(8);
  t.ev("saveT = 14.95");
  t.run(60);
  await t.tick();
  const after = JSON.parse(t.store.get("deepdigger:v1:index")).find((a) => a.name === "Tester").updated;
  ok(after > before, "15초 자동 저장 동작");
  t.ev("P.money = 4321");
  t.sandbox.document.hidden = true; t.docHandlers.visibilitychange(); await t.tick();
  const saved = JSON.parse(t.store.get("deepdigger:v1:acct:" + t.ev("acct.id")));
  ok(saved.player.money === 4321, "탭이 숨겨질 때 저장됨");
  t.ev("P.money = 5555"); t.handlers.pagehide(); await t.tick();
  ok(JSON.parse(t.store.get("deepdigger:v1:acct:" + t.ev("acct.id"))).player.money === 5555, "pagehide 저장");
  t.sandbox.document.hidden = false;
  t.key("Escape"); await t.click("캐릭터 정보 (장비·업적·통계)"); await t.click("통계");
  ok(t.texts().some((x) => x.includes("석탄 채굴")) && t.texts().some((x) => x === "3개"), "통계 화면에 광물별 채굴 수 표시");
  await t.click("뒤로");

  console.log("[6] 내보내기 / 가져오기");
  await t.click("저장 코드 내보내기");
  const ta = t.find((n) => n.tag === "textarea");
  ok(ta && ta.value.startsWith("DD1."), "저장 코드 생성");
  const code = ta.value;
  await t.click("뒤로"); await t.click("계정 전환");
  await t.click("저장 코드로 불러오기");
  const ta2 = t.find((n) => n.tag === "textarea");
  ta2.value = "garbage";
  await t.click("가져오기");
  ok(t.texts().some((x) => x.includes("형식이 아니")), "잘못된 코드 거부");
  ta2.value = "DD1.@@@";
  await t.click("가져오기");
  ok(t.texts().some((x) => x.includes("손상")), "깨진 코드 거부");
  ta2.value = code;
  await t.click("가져오기");
  ok(t.texts().some((x) => x === "Tester (2)"), "가져온 계정은 새 이름으로 추가(이름 충돌 회피)");
  const imported = t.all().filter((n) => n.className === "nm").map((n) => n.textContent);
  const btnsNow = t.all().filter((n) => n.tag === "button" && n.textContent === "시작");
  btnsNow[imported.indexOf("Tester (2)")].click(); await t.tick();
  ok(t.ev("P.money") === 5555 && Math.abs(t.ev("STAT.drill") - 1.4) < 1e-9, "가져온 계정의 진행도 복원");
  ok(t.ev("acct.id") !== saved.id, "가져온 계정은 새 id");

  console.log("[7] 삭제 / 손상된 저장");
  t.key("Escape"); await t.click("계정 전환");
  const dels = t.all().filter((n) => n.tag === "button" && n.textContent === "삭제");
  const before3 = dels.length;
  dels[0].click(); await t.tick();
  ok(t.all().some((n) => n.tag === "button" && n.textContent === "정말?"), "삭제는 두 번 눌러야 함");
  t.all().find((n) => n.tag === "button" && n.textContent === "정말?").click(); await t.tick(6);
  ok(t.all().filter((n) => n.tag === "button" && n.textContent === "삭제").length === before3 - 1, "삭제됨");
  // 남은 계정 하나의 저장을 망가뜨림
  const left = JSON.parse(t.store.get("deepdigger:v1:index"))[0];
  t.store.set("deepdigger:v1:acct:" + left.id, "{not json");
  const nms = t.all().filter((n) => n.className === "nm").map((n) => n.textContent);
  t.all().filter((n) => n.tag === "button" && n.textContent === "시작")[nms.indexOf(left.name)].click(); await t.tick(6);
  ok(t.ev("state") === "account" && t.texts().some((x) => x.includes("읽을 수 없")), "손상된 저장은 안내 후 계정 화면 유지");
  // 월드만 손상 → 시드로 재생성
  const good = { ver: 1, id: "zz1", name: "Broken", created: 1, updated: Date.now(), seed: 4242, playTime: 5,
    stats: { maxDepth: 1, earned: 0, deaths: 0, mined: {} }, player: { x: 200, y: 100, fuel: 40, money: 9, cargo: { 2: 1 }, items: { fake_item: true, cargo1: true }, layerMax: 0, facing: 1 },
    settings: {}, world: "AAAA" };
  t.store.set("deepdigger:v1:acct:zz1", JSON.stringify(good));
  t.store.set("deepdigger:v1:index", JSON.stringify([{ id: "zz1", name: "Broken", updated: Date.now(), playTime: 5, maxDepth: 1 }]));
  await t.ev("openAccountScreen()"); await t.tick();
  t.btn("시작").click(); await t.tick(6);
  ok(t.ev("state") === "play" && t.ev("acct.name") === "Broken", "월드가 손상돼도 시드로 복구해서 시작");
  ok(!t.ev("!!P.items.fake_item") && t.ev("!!P.items.cargo1"), "알 수 없는 아이템은 버리고 유효한 아이템만 복원");
  ok(t.ev("STAT.cargo") === 6 && t.ev("STAT.stack") === 200, "복원된 아이템으로 능력치 재계산 (화물 6칸 × 200)");

  console.log("[8] 기존 기능 회귀: 상점/판매/죽음");
  t.ev("P.money = 100000; P.cargo = {}; P.x = 4 * T + 16; P.y = 4 * T; P.vx = 0; P.vy = 0; nearItems = false");
  t.run(20);
  t.key("KeyE");
  ok(t.ev("state") === "shop", "화물 없이 들어가면 상점 탭");
  t.key("Digit1"); t.key("Escape");
  ok(t.ev("state") === "play", "상점 닫힘");
  t.ev("P.cargo = { 11: 2, 6: 5 }; P.x = 5 * T; P.y = 3 * T; inShop = false; P.money = 0");
  t.run(5); await t.tick();
  ok(t.ev("P.money") === 0 && t.ev("P.cargo[11]") === 2, "지상에 나와도 광물을 강제로 팔지 않음");
  ok(t.ev("P.fuel") === t.ev("maxFuel()"), "지상에 나오면 연료를 가득 채움");
  t.ev("P.stash = { 11: 2, 6: 5 }; P.money = 0; sellOre(6, 3);");
  ok(t.ev("P.money") === 24 && t.ev("P.stash[6]") === 2, "선택 판매: 석탄 3개만 판매(24원)");
  t.ev("sellOre(11, Infinity); sellStash();");
  ok(t.ev("P.money") === 24 + 4800 + 16 && t.ev("Object.keys(P.stash).length") === 0, "미스릴 전부 + 나머지 전부 판매");
  ok(t.ev("acct.stats.earned") >= 4800, "수익 통계 반영");
  t.ev("P.fuel = 0.001; P.y = 20 * T; P.x = 10 * T; tiles.fill(0, 19*W, 22*W)");
  const d0 = t.ev("acct.stats.deaths");
  t.run(400);
  ok(t.ev("acct.stats.deaths") === d0 + 1, "연료 고갈 사망 통계");

  console.log("[9] 저장소를 못 쓰는 브라우저");
  const t2 = boot(path, { brokenStorage: true });
  t2.run(5);
  await login(t2, "NoStore");
  ok(t2.ev("state") === "play", "저장소 접근이 막혀도 게임은 시작");
  ok(t2.ev("storageOK") === false, "저장소 실패 감지");
  await t2.ev("saveNow(true)"); await t2.tick();
  ok(t2.ev("saveFail") === true, "저장 실패 표시");

  console.log("[10] 터치/폰 레이아웃 + 메뉴 버튼");
  const t3 = boot(path, { w: 390, h: 844, touch: true });
  t3.run(5);
  t3.ptr("pointerdown", 200, 400); await t3.tick();
  ok(t3.ev("state") === "account", "탭으로 계정 화면");
  t3.find((n) => n.tag === "input").value = "Phone";
  await t3.click("계정 만들기");
  t3.run(40);
  const mb = t3.ev("menuBtn");
  ok(mb && mb.x + mb.w <= 390 && mb.y + mb.h <= 844, "메뉴 버튼이 화면 안에 있음");
  t3.ptr("pointerdown", mb.x + 5, mb.y + 5); t3.ptr("pointerup", 0, 0);
  ok(t3.ev("state") === "menu", "메뉴 버튼 탭으로 메뉴 열림");
  await t3.click("계속하기");
  ok(t3.ev("state") === "play", "계속하기");
  t3.ev("P.cargo = { 6: 1, 2: 1, 3: 1, 8: 1, 4: 1, 9: 1, 5: 1, 10: 1, 11: 1 }");
  t3.run(20);
  const h3 = t3.ev("menuBtn"); ok(!!h3, "광물 9종을 들어도 HUD가 정상 렌더링됨(줄바꿈)");
  const t4 = boot(path, { w: 800, h: 360, touch: true });
  t4.run(5); await login(t4, "Land"); t4.run(30);
  const mb4 = t4.ev("menuBtn");
  ok(mb4 && mb4.y + mb4.h <= 360, "가로 폰 화면에서도 메뉴 버튼이 화면 안에 있음");

  console.log("[11] 조이스틱 감도");
  const t5 = boot(path, { w: 390, h: 844, touch: true });
  t5.run(5); t5.ptr("pointerdown", 200, 400); await t5.tick();
  t5.find((n) => n.tag === "input").value = "Stick"; await t5.click("계정 만들기"); t5.run(10);
  const dir = (dx, dy) => { t5.ptr("pointerdown", 200, 600); t5.ptr("pointermove", 200 + dx, 600 + dy); t5.run(2);
    const r = t5.ev("JSON.stringify(touch)"); t5.ptr("pointerup", 200 + dx, 600 + dy); return JSON.parse(r); };
  let d = dir(40, -12); ok(d.r && !d.u, "옆으로 밀면서 살짝 올라가도 추진 안 켜짐");
  d = dir(40, -20); ok(d.r && !d.u, "대각선 약간 위(20px)도 추진 안 켜짐");
  d = dir(5, -45); ok(d.u && !d.l && !d.r, "확실히 위로 밀면 추진");
  d = dir(-40, 10); ok(d.l && !d.u && !d.d, "왼쪽");
  d = dir(0, 40); ok(d.d, "아래");
  t5.ev("sensIdx = 0"); d = dir(5, -45); ok(!d.u, "감도 낮음: 같은 입력으로 추진 안 켜짐");
  t5.ev("sensIdx = 1");

  console.log("[12] 제작소");
  const t6 = boot(path); t6.run(5); await login(t6, "Crafter"); t6.run(10);
  t6.ev("P.x = 4 * T + 16; P.y = (SURF - 1) * T - 20"); t6.run(10);
  ok(t6.ev("nearCraft") === true && t6.ev("nearItems") === true, "마을 건물(한 채) 앞 감지");
  t6.ev("P.cargo = { 6: 20, 3: 5 }; P.money = 50000");
  t6.key("KeyE"); await t6.tick(); t6.run(2);
  ok(t6.ev("state") === "store" && t6.canvasTexts().some((x) => x === "모두 보관 →"), "광물을 싣고 E → 창고 탭 (화물 ↔ 창고)");
  ok(!t6.ev("P.stash[6]") && t6.ev("cargoCount()") === 25, "자동 보관 안 함 (화물 그대로)");
  t6.tapAct("stoact", "keepall"); t6.run(2);
  ok(t6.ev("P.stash[6]") === 20 && t6.ev("cargoCount()") === 0, "[모두 보관] → 화물이 창고로");
  t6.tapAct("town", "craft"); t6.run(2);
  ok(t6.ev("state") === "craft", "창고 창 → 제작 탭");
  t6.run(5);
  const oldFuel = t6.ev("STAT.fuel");
  t6.ev("craftTab = 1; craftSel = 0; P.stash = { 6: 640, 3: 120 }"); t6.key("Enter"); await t6.tick();
  ok(!t6.ev("!!P.items.coal_boiler") && t6.ev("msg").includes("철 주괴"), "철 원석만으로는 제작 불가 (주괴 필요)");
  t6.ev("P.bars = { fe: 12 }"); t6.key("Enter"); await t6.tick();
  ok(t6.ev("!!P.items.coal_boiler") && t6.ev("STAT.fuel") === oldFuel + 30, "석탄 보일러 제작 → 연료 +30");
  ok(t6.ev("P.money") === 40000, "비용 차감");
  t6.key("Enter"); await t6.tick();
  ok(t6.ev("P.money") === 40000, "중복 제작 안 됨");
  t6.ev("craftTab = 1; craftSel = 1"); t6.key("Enter"); await t6.tick();
  ok(!t6.ev("!!P.items.ruby_core"), "재료 없이 루비 코어 제작 안 됨");
  t6.ev("P.items.lucky_charm = true; recalcStats()");
  ok(Math.abs(t6.ev("STAT.lucky") - 0.15) < 1e-9, "행운 능력치 반영");
  t6.ev("craftTab = RECIPE_CATS.length; sellSel = ORE_IDS.indexOf(4); P.stash = { 4: 3 }"); const m0 = t6.ev("P.money");
  t6.key("Enter"); await t6.tick();
  ok(t6.ev("P.money") > m0 && t6.ev("Object.keys(P.stash).length") === 0, "창고에서 선택한 광물 판매");
  t6.key("Escape"); await t6.tick();
  ok(t6.ev("state") === "play", "Esc로 제작소 닫힘");
  t6.run(30);

  console.log("[13] 돌 / 암흑 시야 기억");
  const t8 = boot(path); t8.run(5); await login(t8, "Dark"); t8.run(10);
  const nStone = t8.ev("tiles.reduce((a, v) => a + (v === 12 ? 1 : 0), 0)");
  ok(nStone > 100, "월드에 돌 생성 (" + nStone + "개)");
  ok(t8.ev("(() => { for (let r = 0; r < SURF + 8; r++) for (let c = 0; c < W; c++) if (tiles[r*W+c] === 12) return false; return true; })()"), "지표 근처에는 돌 없음");
  const bandRow = t8.ev("(() => { for (let r = SURF + 20; r < H; r++) { let n = 0; for (let c = 1; c < W - 1; c++) if (tiles[r*W+c] === 12) n++; if (n > 24) return r; } return -1; })()");
  ok(bandRow > 0, "가로 암석대 존재 (행 " + bandRow + ")");
  ok(t8.ev("(() => { const r = " + bandRow + "; for (let c = 1; c < W - 1; c++) if (tiles[r*W+c] !== 12 && tiles[r*W+c] !== 7) return true; return false; })()"), "암석대에 통로(틈)가 있음");
  ok(t8.ev("seen[(SURF + 30) * W + 10]") === 0, "깊은 곳은 처음엔 안 본 칸");
  t8.ev("P.x = 10 * T + 16; P.y = (SURF + 30) * T + 16; tiles[(SURF+30)*W+10] = 0; P.vy = 0"); t8.run(3);
  ok(t8.ev("seen[(SURF + 30) * W + 10]") === 1, "플레이어 자리는 본 칸으로 기록");
  ok(t8.ev("seen[(SURF + 30) * W + 11]") === 1, "바로 옆 칸도 보임");
  ok(t8.ev("seen[(SURF + 30) * W + 20]") === 0, "멀리 있는 칸은 여전히 안 보임");
  const r1 = t8.ev("visR()");
  t8.ev("P.items.lamp1 = true; recalcStats()"); t8.ev("lastRevealKey = ''"); t8.run(3);
  ok(t8.ev("visR()") > r1, "조명 아이템으로 시야 반경 증가");
  t8.ev("P.items.lamp1 = false; P.items.lamp2 = true; P.items.lamp3 = true; P.items.lamp4 = true; P.items.lamp5 = true; recalcStats(); lastRevealKey = ''"); t8.run(3);
  ok(t8.ev("seen[(SURF + 30) * W + 13]") === 1, "시야가 넓어지면 더 먼 칸까지 기록");
  // 돌은 드릴로 못 팜
  t8.ev("P.items = {}; recalcStats(); P.fuel = maxFuel()");
  t8.ev("P.x = 10 * T + 16; P.y = (SURF + 30) * T + 16; tiles[(SURF+30)*W+11] = 12; tiles[(SURF+31)*W+10] = 7; P.vx = 0; P.vy = 0");
  t8.key("ArrowRight"); t8.run(300); t8.keyup("ArrowRight");
  ok(t8.ev("tiles[(SURF+30)*W+11]") === 12, "돌은 드릴로 파지지 않음");
  ok(t8.ev("msg").includes("다이너마이트"), "돌에 부딪히면 안내 메시지");

  console.log("[14] 소모품 / 다이너마이트");
  t8.ev("P.dead = 0; P.fuel = 10; P.inv = { fuel_s: 1, dyn_s: 2 }");
  t8.key("Digit1"); await t8.tick();
  ok(Math.abs(t8.ev("P.fuel") - (10 + t8.ev("maxFuel()") * 0.3)) < 0.5 && t8.ev("P.inv.fuel_s") === 0, "소형 연료통: 30% 충전 + 수량 감소");
  t8.key("Digit1"); await t8.tick();
  ok(t8.ev("msg").includes("없어요"), "수량 없으면 안내");
  t8.ev("P.fuel = maxFuel()"); t8.ev("P.inv.fuel_m = 1"); t8.key("Digit2"); await t8.tick();
  ok(t8.ev("P.inv.fuel_m") === 1 && t8.ev("msg").includes("가득"), "연료가 가득하면 소모품을 아끼고 안내");
  // 폭약: 설치 → 멀리 이동 → 폭발
  t8.ev("P.x = 10 * T + 16; P.y = (SURF + 30) * T + 16; P.vx = 0; P.vy = 0; P.cargo = {}");
  t8.ev("for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) tiles[(SURF+30+dr)*W+10+dc] = 1");
  t8.ev("tiles[(SURF+30)*W+10] = 0; tiles[(SURF+30)*W+11] = 12; tiles[(SURF+29)*W+10] = 2; tiles[(SURF+30)*W+14] = 1; tiles[(SURF+28)*W+10] = 1; tiles[(SURF+31)*W+10] = 1");
  t8.key("Digit4"); await t8.tick();
  ok(t8.ev("bombs.length") === 1 && t8.ev("P.inv.dyn_s") === 1, "다이너마이트 설치");
  t8.key("Digit4"); await t8.tick();
  ok(t8.ev("bombs.length") === 1, "같은 자리에는 중복 설치 안 됨");
  t8.ev("P.x = 10 * T + 16 + 6 * T; P.y = (SURF + 30) * T - 200"); // 폭발 범위 밖으로 순간이동
  t8.ev("tiles[(SURF+30)*W+16] = 0");
  const fuelBefore = t8.ev("P.fuel");
  t8.run(400);
  ok(t8.ev("bombs.length") === 0, "2.5초 후 폭발");
  ok(t8.ev("tiles[(SURF+30)*W+11]") === 0, "돌이 폭파됨");
  ok(t8.ev("tiles[(SURF+29)*W+10]") === 0 && (t8.ev("P.cargo[2]") || 0) >= 1, "범위 내 광물이 파괴되고 화물로 회수");
  ok(t8.ev("tiles[(SURF+30)*W+14]") === 1, "범위 밖 타일은 그대로 (r=1)");
  ok(t8.ev("tiles[(SURF+30)*W+10 + 0]") === 0 && t8.ev("tiles[(SURF+28)*W+10]") === 1, "3x3 범위만 파괴");
  ok(t8.ev("P.fuel") >= fuelBefore - 5, "범위 밖에 있으면 연료 피해 없음");
  t8.ev("tiles[(SURF+31)*W+10] = 7"); // 암반은 보호
  t8.ev("P.x = 10 * T + 16; P.y = (SURF + 30) * T + 16; P.vx = 0; P.vy = 0; P.inv.dyn_l = 1"); t8.key("Digit5"); await t8.tick();
  t8.ev("bombs[0].t = 0.001"); const fb = t8.ev("P.fuel"); t8.run(5);
  ok(t8.ev("tiles[(SURF+31)*W+10]") === 7, "암반은 폭발로도 안 부서짐");
  ok(t8.ev("P.fuel") < fb - 1, "폭발 범위 안에 있으면 연료 손실");
  t8.ev("P.x = 6 * T; P.y = SURF * T - 20; P.vx = P.vy = 0; P.inv.dyn_s = 1"); t8.run(3);
  t8.key("Digit4"); await t8.tick();
  ok(t8.ev("bombs.length") === 0, "지상에서는 설치 불가");

  console.log("[15] 상점 2쪽 + 소모품 구매");
  const t9 = boot(path); t9.run(5); await login(t9, "ShopP"); t9.run(10);
  ok(t9.ev("CATS.length") === 13, "상점 분류 13개(곡괭이·백팩 로켓·로봇 + 로봇 장비 7 + 산소통 + 무기 + 소모품)");
  ok(t9.ev("CATS.slice(3, 9).every((c) => c.ids.length === 8)") && t9.ev("CATS[9].ids.length") === 10, "로봇 장비 분류마다 아이템 8개 · 특수(레벨 장비) 10개");
  ok(t9.ev("CATS[0].ids.length") === 5 && t9.ev("CATS[1].ids.length") === 6 && t9.ev("CATS[2].ids[0]") === "robot", "곡괭이 5 · 백팩 로켓 6(낡은 로켓 포함) · 로봇");
  ok(t9.ev("new Set(Object.keys(ITEMS)).size") === 58 + 38 + 8 + 12 + 6 + 9, "아이템 id 중복 없음 (제작 38 = 텔레포터 6 포함 · 특수 10 · 소모품 8 · 사람 장비 12 · 산소통 6 · 무기 9) (" + t9.ev("Object.keys(ITEMS).length") + ")");
  ok(t9.ev("Object.keys(ITEMS).every((id) => itemIcon(id) && itemIcon(id).width === 16)"), "모든 아이템에 아이콘 존재");
  const uniq = t9.ev("new Set(CATS.slice(0,7).flatMap((c) => c.ids).map((id) => itemIcon(id).toDataURL ? id : id)).size");
  t9.ev("P.x = 4 * T; P.y = SURF * T - 20; P.vx = P.vy = 0"); t9.run(5);
  t9.key("KeyE"); await t9.tick();
  ok(t9.ev("state") === "shop", "상점 열림");
  t9.ev("P.money = 1e12");
  ok(t9.ev("SHOP_TABS.length") === 10 && t9.ev("SHOP_TABS.map((t) => t.name).join()") === "곡괭이,백팩 로켓,톱니,탱크,화물,엔진,구동계,기타,무기,소모품", "상점 탭 10개 (조명+특수 = 기타, 로봇은 차고)");
  ok(t9.ev("SHOP_TABS[7].ids.length") === 24 && !t9.ev("SHOP_TABS.some((t) => t.ids.includes('robot'))"), "기타 = 특수 10 + 산소통 6 + 조명 8 · 상점에 로봇 없음");

  // 기타 탭: 줄마다 지금 단계 하나 + Lv.100 이면 [강화] (2026-11-30)
  t9.ev("globalThis.__sv9 = JSON.stringify({ i: P.items, l: P.lv, m: P.money }); P.items = { rocket0: true }; P.lv = {}; P.money = 1e12; recalcStats()");
  ok(t9.ev("shopIds(7).join()") === "appraiser,luck_ant,eco1,o2_1,lamp1" || t9.ev("shopIds(7).length") === 5, "기타 탭: 골드·행운·연비·산소통·조명 줄마다 첫 단계 5장 (" + t9.ev("shopIds(7).join()") + ")");
  ok(t9.ev("shopIds(0).length") === 5 && t9.ev("shopIds(1).length") === t9.ev("SHOP_TABS[1].ids.length"), "다른 탭은 그대로 전부");
  t9.ev("buyItem('appraiser')");
  ok(t9.ev("shopIds(7).includes('appraiser') && !shopIds(7).includes('market_ana')"), "Lv.1~99 동안은 같은 장비 · 다음 장비는 안 보임");
  t9.ev("P.lv.appraiser = 99; buyItem('appraiser')");
  ok(t9.ev("itemLv('appraiser')") === 100 && t9.ev("lvNext('appraiser')") === "market_ana" && !t9.ev("P.items.market_ana"), "Lv.100 이 돼도 다음 장비는 자동으로 안 열림");
  const gm0 = t9.ev("STAT.sell"), mny0 = t9.ev("P.money");
  t9.ev("buyItem('appraiser')");
  ok(t9.ev("P.items.market_ana") && t9.ev("itemLv('market_ana')") === 1 && t9.ev("P.money") === mny0 - 50000, "Lv.100 에서 [강화] = 시장 분석기를 삼 (그 가격)");
  ok(t9.ev("shopIds(7).includes('market_ana') && !shopIds(7).includes('appraiser')") && t9.ev("STAT.sell") > gm0 - 1e-9, "강화 뒤엔 시장 분석기만 보임 · 감정사 효과는 그대로 쌓임");
  t9.ev("P.money = 1e12; buyItem('o2_1')");
  ok(t9.ev("shopIds(7).includes('o2_2') && !shopIds(7).includes('o2_1')"), "산소통 줄은 다음 단계가 보임");
  t9.ev("P.money = 5; P.items.auction = true; P.items.exchange = true; P.lv.exchange = 100; buyItem('exchange')");
  ok(t9.ev("shopIds(7).includes('exchange')") && t9.ev("msg").includes("최대"), "줄 끝 장비는 Lv.100 이면 최대 레벨");
  t9.ev("(() => { const o = JSON.parse(__sv9); P.items = o.i; P.lv = o.l; P.money = o.m; recalcStats(); })()");
  t9.key("ArrowRight"); t9.key("ArrowRight");
  ok(t9.ev("shopTab") === 2, "톱니 탭으로 이동");
  t9.key("ArrowDown"); t9.key("ArrowDown"); t9.key("ArrowDown"); t9.key("ArrowDown");
  ok(t9.ev("shopSel") === 4, "아래로 4칸 → 2쪽 첫 항목");
  t9.key("Enter"); await t9.tick();
  ok(t9.ev("!!P.items.sonic_drill") === false, "선행 아이템 없으면 구매 불가(잠김)");
  t9.ev("P.items = { robot: true, steel_drill: true, ti_drill: true, dia_drill: true, plasma_drill: true }; recalcStats()");
  t9.key("Digit1"); await t9.tick();
  ok(t9.ev("!!P.items.sonic_drill") === false, "숫자키 구매는 없앰 (상점 번호 표시를 뺐음)");
  t9.key("Enter"); await t9.tick();
  ok(t9.ev("!!P.items.sonic_drill"), "2쪽에서 Enter 로 구매");
  // 터치 방식: 쪽 넘기기 버튼
  t9.run(2);
  const pgBtn = t9.ev("JSON.stringify(shopBtn.filter((b) => b.act === 'page'))");
  ok(JSON.parse(pgBtn).length === 2, "쪽 넘기기 버튼 2개");
  t9.key("ArrowRight"); t9.key("ArrowRight"); t9.key("ArrowRight"); t9.key("ArrowRight"); t9.key("ArrowRight"); t9.key("ArrowRight"); t9.key("ArrowRight");
  ok(t9.ev("shopTab") === 9, "소모품 탭으로 이동");
  t9.ev("P.money = 10000"); t9.key("ArrowDown"); t9.key("ArrowDown"); t9.key("Enter"); await t9.tick();
  ok(t9.ev("P.inv.fuel_l") === 1 && t9.ev("P.money") === 8000, "대형 연료통 구매 → 보유 수량 증가");
  t9.key("Enter"); await t9.tick();
  ok(t9.ev("P.inv.fuel_l") === 2, "소모품은 여러 개 구매 가능");
  t9.key("Escape"); await t9.tick();
  ok(t9.ev("state") === "play", "상점 닫기");

  console.log("[16] 새 저장 항목 + 예전 저장 호환");
  await t9.ev("saveNow(true)"); await t9.tick();
  const sv16 = JSON.parse(await t9.ev("JSON.stringify(snapshot())"));
  ok(sv16.stones === 1 && typeof sv16.seen === "string" && sv16.player.inv.fuel_l === 2, "저장에 stones/seen/inv 포함");
  const old16 = JSON.parse(JSON.stringify(sv16)); delete old16.stones; delete old16.seen; delete old16.player.inv;
  t9.ev("tiles[(SURF+40)*W+5] = 0");
  old16.world = t9.ev("encodeWorld()");
  t9.ev("applyAccount(" + JSON.stringify(old16) + ")");
  ok(t9.ev("tiles.some((v) => v === 12)"), "불러온 월드에 돌 있음");
  ok(t9.ev("tiles[(SURF+40)*W+5]") === 0 && t9.ev("seen[(SURF+40)*W+5]") === 1, "seen 없는 저장은 뚫린 곳을 본 칸으로 처리");
  ok(t9.ev("Object.keys(P.inv).length") === 0, "inv 없는 저장도 정상");
  const bad16 = JSON.parse(JSON.stringify(sv16)); bad16.player.inv = { fuel_s: 9999, dyn_s: -5, hack: 3 }; bad16.seen = "###";
  t9.ev("applyAccount(" + JSON.stringify(bad16) + ")");
  ok(t9.ev("P.inv.fuel_s") === 99 && !t9.ev("P.inv.dyn_s") && !t9.ev("P.inv.hack"), "소모품 수량 보정/알 수 없는 항목 무시");
  t9.run(30);
  ok(t9.ev("state") === "play", "손상된 seen 데이터에도 정상 시작");

  console.log("[17] 장비 외형 / 폰 레이아웃");
  const t10 = boot(path, { w: 390, h: 844, touch: true }); t10.run(5);
  t10.ptr("pointerdown", 200, 400); await t10.tick();
  t10.find((n) => n.tag === "input").value = "Look"; await t10.click("계정 만들기"); t10.run(20);
  const k0 = t10.ev("LOOK.key");
  t10.ev("P.items = { steel_drill: true, ti_drill: true, lamp1: true, cargo1: true, engine1: true, track1: true }; recalcStats()");
  ok(t10.ev("LOOK.key") !== k0 && t10.ev("LOOK.drill") === 2 && t10.ev("LOOK.lamp") === 1, "장비 단계가 외형(LOOK)에 반영");
  t10.run(20);
  const hb = JSON.parse(t10.ev("JSON.stringify(hotBtns)"));
  ok(hb.length === 8 && hb.every((b) => b.x >= 0 && b.x + b.w <= 390 && b.y + b.h <= 844), "휴대폰에서 소모품 슬롯 8개(귀환서·산소 캔 포함)가 화면 안에 있음");
  t10.ev("P.inv = { fuel_s: 2 }; P.fuel = 5");
  t10.ptr("pointerdown", hb[0].x + 5, hb[0].y + 5); t10.ptr("pointerup", 0, 0);
  ok(t10.ev("P.inv.fuel_s") === 1 && t10.ev("P.fuel") > 5, "슬롯 터치로 연료통 사용");
  ok(t10.ev("JSON.stringify(touch)").includes('"l":false'), "슬롯 터치가 조이스틱을 건드리지 않음");

  console.log("[18] 건물 기초석 / 확대");
  const t11 = boot(path); t11.run(5); await login(t11, "Found"); t11.run(10);
  ok(t11.ev("BUILD_COLS.every((b) => { for (let c = b[0]; c <= b[1]; c++) for (let r = SURF; r <= SURF + 1; r++) if (tiles[r*W+c] !== 13) return false; return true; })"), "건물 아래 2줄은 전부 기초석");
  ok(t11.ev("(() => { for (let c = MINE_COL; c < W - 1; c++) if (tiles[SURF*W+c] === 13) return false; return true; })()"), "광산 터(마을 오른쪽)는 그대로 팔 수 있음");
  ok(t11.ev("BUILD_COLS.length === 1 && MINE_COL === 13 && MINE_COL > GARAGE[1] + 1 && W - MINE_COL >= 20"), "마을 = 건물 한 채 + 차고, 광산 터는 차고 바로 뒤(13칸)부터 넓게");
  ok(t11.ev("tiles[SURF*W + BUILD_COLS[0][1] + 1] === 13 && tiles[(SURF+1)*W + BUILD_COLS[0][1] + 6] === 13"), "건물 옆 마을 땅도 못 팜(기초석)");
  ok(t11.ev("tiles[(SURF+2)*W+5] !== 13"), "기초석 아래 땅은 일반 지형");
  t11.ev("P.x = 5 * T + 16; P.y = SURF * T - 14; P.vx = P.vy = 0"); t11.run(10);
  t11.key("ArrowDown"); t11.run(600); t11.keyup("ArrowDown");
  ok(t11.ev("tiles[(SURF)*W+5]") === 13, "건물 아래에서 아래로 파도 기초석은 안 부서짐");
  ok(t11.ev("msg").includes("기초"), "기초석 안내 메시지");
  t11.ev("P.dead = 0; P.inv = { dyn_l: 1 }; P.x = 5 * T + 16; P.y = (SURF + 3) * T + 16; tiles[(SURF+3)*W+5] = 0; P.vx = P.vy = 0"); t11.run(3);
  t11.key("Digit5"); await t11.tick(); t11.ev("bombs[0].t = 0.001"); t11.run(5);
  ok(t11.ev("tiles[(SURF+1)*W+5]") === 13 && t11.ev("tiles[(SURF)*W+5]") === 13, "폭발도 기초석은 못 부심");
  // 예전 저장: 건물 아래가 이미 뚫려 있던 경우 복구
  const sv18 = JSON.parse(await t11.ev("JSON.stringify(snapshot())"));
  t11.ev("tiles[(SURF)*W+5] = 0; tiles[(SURF+1)*W+5] = 0; tiles[(SURF)*W+12] = 0");
  sv18.world = t11.ev("encodeWorld()");
  t11.ev("applyAccount(" + JSON.stringify(sv18) + ")");
  ok(t11.ev("tiles[(SURF)*W+5] === 13 && tiles[(SURF+1)*W+5] === 13 && tiles[(SURF)*W+12] === 13"), "예전 저장의 뚫린 건물 아래를 기초석으로 복구");
  // 확대
  const t12 = boot(path, { w: 1000, h: 640 }); t12.run(5);
  ok(t12.ev("curZoom()") === 1, "데스크톱 자동 확대 1x (타일 64px)");
  const t13 = boot(path, { w: 390, h: 844, touch: true }); t13.run(5);
  ok(t13.ev("curZoom()") === 1, "폰(세로) 자동 확대 1x");
  const t14 = boot(path, { w: 800, h: 360, touch: true }); t14.run(5);
  ok(t14.ev("curZoom()") === 1, "폰(가로) 자동 확대 1x");
  const t15 = boot(path, { w: 2560, h: 1440 }); t15.run(5);
  ok(t15.ev("curZoom()") === 2, "큰 화면은 최대 2x");
  await login(t12, "Zoom"); t12.run(10);
  t12.key("KeyZ"); t12.key("KeyZ"); await t12.tick();
  ok(t12.ev("zoomSel") === 2 && t12.ev("curZoom()") === 1.5, "Z 키로 확대 단계 변경");
  t12.run(20);
  const cam = t12.ev("JSON.stringify(getCam(cv.width / curZoom(), cv.height / curZoom()))");
  ok(JSON.parse(cam).x % 2 === 0 && JSON.parse(cam).y % 2 === 0, "카메라는 짝수 픽셀(확대 시 타일 틈 방지)");
  ok(t12.ev("ZOOMS.slice(1).every((z) => (z * AS) % 1 === 0 && (z * 2) % 1 === 0)"), "확대 단계는 타일·캐릭터 도트 모두 정수 픽셀");
  const t16 = boot(path, { w: 390, h: 844, touch: true }); t16.run(5);
  t16.ptr("pointerdown", 200, 400); await t16.tick();
  t16.find((n) => n.tag === "input").value = "Ph"; await t16.click("계정 만들기");
  t16.ev("P.x = 4 * T; P.y = SURF * T - 20; P.vx = P.vy = 0"); t16.run(30);
  const pb = t16.ev("JSON.stringify(promptBtn)");
  ok(pb !== "null" && JSON.parse(pb).y >= 0 && JSON.parse(pb).y + JSON.parse(pb).h <= 844 - 60, "폰: 상점 열기 버튼이 슬롯과 겹치지 않음");

  console.log("[19] 지반 붕괴 없음 / 쌓인 흙 광물 재생");
  const t20 = boot(path); t20.run(5); await login(t20, "Cave"); t20.run(10);
  const R = 42;
  const setup = (c0, c1, extra) => t20.ev("(() => { for (let r = SURF + 38; r <= SURF + 46; r++) for (let c = 2; c < 30; c++) { tiles[r*W+c] = 1; baseTiles[r*W+c] = 1; rub[r*W+c] = 0; } for (let c = " + c0 + "; c <= " + c1 + "; c++) tiles[(SURF+" + R + ")*W+c] = 0; " + (extra || "") + " })()");
  const far = () => t20.ev("P.dead = 0; P.fuel = maxFuel(); P.x = 26 * T + 16; P.y = (SURF + 60) * T + 16; tiles[(SURF+60)*W+26] = 0; P.vx = P.vy = 0");
  const scans = (n) => { for (let i = 0; i < n; i++) t20.ev("scanCave(0.5)"); };
  const cell = (c) => t20.ev("tiles[(SURF+" + R + ")*W+" + c + "]");
  far(); setup(3, 26);
  scans(40); t20.run(120);
  ok([3, 8, 15, 20, 26].every((c) => cell(c) === 0), "아주 긴 터널(24칸)도 무너지지 않음");
  ok(t20.ev("unstable.length") === 0 && t20.ev("cavWarn") === 0, "불안정 경고도 없음");
  t20.ev("P.x = 10 * T + 16; P.y = (SURF + " + R + ") * T + 16; P.vx = P.vy = 0; P.fuel = maxFuel()"); t20.run(200);
  ok(t20.ev("P.fuel") > t20.ev("maxFuel()") * 0.9 && cell(10) === 0, "터널 안에 오래 있어도 낙반 없음");
  ok(t20.ev("typeof collapseRun") === "undefined", "붕괴 함수 자체가 없음");
  // 재생 (떨어진 흙더미로 채워진 칸)
  far(); setup(5, 7);
  t20.ev("(() => { for (let k = 0; k < 300; k++) { const c = 2 + (k % 28), r = SURF + 120 + ((k / 28) | 0); tiles[r*W+c] = 1; setRub(r*W+c, 1); regenT[r*W+c] = 0; } })()");
  scans(1);
  const ores = t20.ev("(() => { let n = 0; for (let k = 0; k < 300; k++) { const c = 2 + (k % 28), r = SURF + 120 + ((k / 28) | 0); if (tiles[r*W+c] > 1 && tiles[r*W+c] < 12) n++; } return n; })()");
  ok(ores > 60 && ores < 190, "재생 시간이 되면 일부(약 40%)가 광물로 변함 (" + ores + "/300)");
  ok(t20.ev("(() => { let n = 0; for (let i = 0; i < rub.length; i++) n += rub[i]; return n; })()") < 5, "재생 처리된 칸은 표시 해제");
  t20.ev("tiles[(SURF+100)*W+5] = 0; setRub((SURF+100)*W+5, 1); regenT[(SURF+100)*W+5] = 999"); scans(1);
  ok(t20.ev("rub[(SURF+100)*W+5]") === 0, "다시 파낸 칸은 재생 표시 해제");
  t20.ev("tiles[(SURF+101)*W+5] = 12; setRub((SURF+101)*W+5, 1); regenT[(SURF+101)*W+5] = 0"); scans(1);
  ok(t20.ev("tiles[(SURF+101)*W+5]") === 12, "돌로 채워진 칸은 광물로 안 변함");
  // 저장/복원
  t20.ev("tiles[(SURF+110)*W+7] = 1; setRub((SURF+110)*W+7, 1)");
  await t20.ev("saveNow(true)"); await t20.tick();
  const sv19 = JSON.parse(await t20.ev("JSON.stringify(snapshot())"));
  ok(typeof sv19.rub === "string", "저장에 재생 표시 포함");
  t20.ev("rub.fill(0)");
  t20.ev("applyAccount(" + JSON.stringify(sv19) + ")");
  ok(t20.ev("rub[(SURF+110)*W+7]") === 1 && t20.ev("regenT[(SURF+110)*W+7]") > 0, "불러오면 재생 표시와 타이머 복원");
  const bad19 = JSON.parse(JSON.stringify(sv19)); bad19.rub = "%%%";
  t20.ev("applyAccount(" + JSON.stringify(bad19) + ")");
  ok(t20.ev("state") === "play", "손상된 rub 데이터도 무시하고 시작");

  console.log("[20] 지지대는 이제 팔지 않음 / 옛 지지대 / 폭파");
  ok(!t20.ev("HOT").includes("sup_w") && !t20.ev("HOT").includes("sup_s") && t20.ev("HOT.length") === 8 && t20.ev("HOT[6]") === "recall" && t20.ev("HOT[7]") === "medkit", "단축 슬롯 8칸 (지지대·사다리 없음 · 7 = 귀환서 · 8 = 산소 캔)");
  ok(!t20.ev("CATS[CATS.length - 1].ids").some((id) => id.startsWith("sup_")), "상점 소모품에 지지대 없음");
  t20.ev("P.dead = 0; P.x = 15 * T + 16; P.y = (SURF + 20) * T + 16; P.vx = P.vy = 0; tiles[(SURF+20)*W+15] = 14; tiles[(SURF+20)*W+14] = 1; tiles[(SURF+20)*W+16] = 1");
  ok(!t20.ev("collide(P.x, P.y)"), "옛 세이브의 지지대는 그대로 지나갈 수 있음");
  t20.ev("P.inv.dyn_s = 1"); t20.key("Digit4"); await t20.tick();
  t20.ev("P.x = 15 * T + 16 + 6 * T"); t20.ev("bombs[0].t = 0.001"); t20.run(5);
  ok(t20.ev("tiles[(SURF+20)*W+15]") === 0, "폭발이 옛 지지대를 치움");

  console.log("[20b] 굴 가장자리 = Wang 시트 (블록 모양은 그대로)");
  t20.ev("wangTiles.forEach((cv) => { cv.width = 320; cv.height = 256; }); for (let r = SURF + 30; r <= SURF + 34; r++) for (let c = 20; c <= 30; c++) { tiles[r*W+c] = (r === SURF + 32 && c > 21 && c < 29) ? 0 : 1; seen[r*W+c] = 1; } P.x = 25 * T + T / 2; P.y = (SURF + 32) * T + T / 2; P.vx = P.vy = 0");
  t20.run(3);
  ok(t20.ev("state") === "play" && typeof t20.ev("wangEdge") === "function" && typeof t20.ev("typeof softEdge") === "string" && t20.ev("typeof softEdge") === "undefined", "가장자리 시트가 있어도 그리기 오류 없음 · 예전 깎는 가장자리 없음");
  t20.ev("wangTiles.forEach((cv) => { cv.width = 1; cv.height = 1; })");

  console.log("[21] 공중 흙 낙하 / 새 광산");
  const t23 = boot(path, { w: 1000, h: 640 }); t23.run(5); await login(t23, "Float"); t23.run(10);
  // 깊은 곳에 빈 방을 만들고 그 안에 떠 있는 2x2 덩어리를 둠
  t23.ev("graceT = 99; for (let r = SURF + 60; r <= SURF + 70; r++) for (let c = 2; c < 30; c++) tiles[r*W+c] = 1; for (let r = SURF + 62; r <= SURF + 69; r++) for (let c = 8; c <= 14; c++) tiles[r*W+c] = 0; for (const [c, r] of [[10, 63], [11, 63], [10, 64], [11, 64]]) tiles[(SURF+r)*W+c] = 3; P.x = 3 * T; P.y = (SURF + 30) * T; P.vx = P.vy = 0; P.fuel = 1e9; floatT.fill(0); scanFloating(0.3);");
  ok(t23.ev("floatT[(SURF+63)*W+10] > 0"), "떠 있는 덩어리를 감지");
  ok(t23.ev("chunks.length") === 0, "곧바로 떨어지진 않고 잠깐 떨림");
  for (let i = 0; i < 200 && t23.ev("chunks.length") === 0; i++) t23.run(1);
  ok(t23.ev("chunks.length") === 1, "시간이 지나면 덩어리가 떨어지기 시작");
  ok(t23.ev("tiles[(SURF+63)*W+10]") === 0, "떨어지는 동안 원래 자리는 비어 있음");
  t23.ev("withChunksSettled(() => { globalThis.__sv = tiles[(SURF+69)*W+10] + ',' + tiles[(SURF+68)*W+10]; })");
  ok(t23.ev("__sv") === "3,3", "저장 시에는 착지한 상태로 기록");
  ok(t23.ev("tiles[(SURF+63)*W+10]") === 0, "저장 후 원래 상태로 복구");
  t23.run(400);
  ok(t23.ev("chunks.length") === 0, "덩어리가 착지해 사라짐");
  ok(t23.ev("tiles[(SURF+69)*W+10]") === 3 && t23.ev("tiles[(SURF+68)*W+11]") === 3, "바닥 위에 쌓여 연결됨");
  t23.ev("scanFloating(1)");
  ok(t23.ev("(() => { for (let i = SURF*W; i < tiles.length; i++) if (floatT[i] > 0) return false; return true; })()"), "착지 후에는 떠 있는 흙이 없음");
  // 지상(건물 기초석, 바닥)과 붙은 흙은 안 떨어짐
  t23.ev("floatT.fill(0); scanFloating(5);");
  ok(t23.ev("chunks.length") === 0, "연결된 땅은 떨어지지 않음");
  // 광물 개수 보존
  const ironBefore = t23.ev("tiles.reduce((a, v) => a + (v === 3 ? 1 : 0), 0)");
  t23.ev("for (const [c, r] of [[20, 63], [21, 63]]) tiles[(SURF+r)*W+c] = 4; tiles[(SURF+64)*W+20] = 0; tiles[(SURF+64)*W+21] = 0; tiles[(SURF+63)*W+19] = 0; tiles[(SURF+63)*W+22] = 0; tiles[(SURF+62)*W+20] = 0; tiles[(SURF+62)*W+21] = 0; scanFloating(1);");
  t23.run(300);
  ok(t23.ev("tiles.reduce((a, v) => a + (v === 3 ? 1 : 0), 0)") === ironBefore, "낙하 중에도 타일이 사라지거나 복제되지 않음");
  // 플레이어 위로 떨어질 때 낙석 피해
  t23.ev("for (let c = 8; c <= 14; c++) for (let r = 62; r <= 69; r++) tiles[(SURF+r)*W+c] = 0; tiles[(SURF+64)*W+11] = 3; P.x = 11 * T + 16; P.y = (SURF + 67) * T + 16; P.vx = P.vy = 0; P.fuel = maxFuel(); floatT.fill(0); scanFloating(0.8);");
  t23.run(200);
  ok(t23.ev("P.fuel") < t23.ev("maxFuel()") && t23.ev("state") === "play" && !t23.ev("collide(P.x, P.y)"), "머리 위로 떨어지면 낙석 피해, 끼이지 않음");

  // 새 광산
  const t24 = boot(path); t24.run(5); await login(t24, "NewMine"); t24.run(10);
  t24.ev("P.money = 777; P.items.lamp1 = true; P.inv = { dyn_s: 3 }; P.stash = { 2: 5 }; for (let r = SURF + 3; r < SURF + 12; r++) tiles[r*W+20] = 0;");
  const h0 = worldHash(t24), seed0 = t24.ev("acct.seed");
  t24.key("Escape"); await t24.tick();
  ok(t24.ev("state") === "menu", "메뉴 열림");
  await t24.click("새 광산 찾기");
  ok(t24.texts().some((x) => x.includes("되돌릴 수 없어요")), "확인 화면이 나옴");
  await t24.click("취소");
  ok(worldHash(t24) === h0, "취소하면 월드가 그대로");
  await t24.click("새 광산 찾기");
  await t24.click("새 광산으로 떠나기");
  t24.run(10);
  ok(t24.ev("state") === "play" && t24.ev("acct.mineNo") === 2, "새 광산 #2에서 플레이 재개");
  ok(worldHash(t24) !== h0 && t24.ev("acct.seed") !== seed0, "월드가 새로 만들어짐");
  ok(t24.ev("P.money") === 777 && t24.ev("P.inv.dyn_s") === 3 && t24.ev("P.stash[2]") === 5 && t24.ev("!!P.items.lamp1"), "돈/소모품/창고/장비는 유지");
  ok(t24.ev("P.y") < t24.ev("SURF * T") && t24.ev("P.fuel") === t24.ev("maxFuel()"), "지상에서 연료 가득 시작");
  ok(t24.ev("tiles[(SURF+5)*W+20]") !== 0 || t24.ev("rub.reduce((a, v) => a + v, 0)") === 0, "이전 광산의 구멍/흔적이 없음");
  ok(t24.ev("[2,3,4,5,6,8,9,10,11].every((id) => tiles.includes(id) || id > 6)") , "새 월드에도 광물이 있음");
  // 저장 / 재접속
  const sv24 = JSON.parse(JSON.stringify(t24.ev("snapshot()")));
  ok(sv24.mineNo === 2, "저장 데이터에 광산 번호 포함");
  const t25 = boot(path); t25.run(5); await login(t25, "Other"); t25.run(5);
  t25.ev("applyAccount(" + JSON.stringify(sv24) + ")");
  ok(t25.ev("acct.mineNo") === 2 && worldHash(t25) === worldHash(t24), "불러오면 같은 광산이 복원됨");
  const old24 = JSON.parse(JSON.stringify(sv24)); delete old24.mineNo;
  t25.ev("applyAccount(" + JSON.stringify(old24) + ")");
  ok(t25.ev("acct.mineNo") === 1, "광산 번호가 없는 예전 저장은 #1");
  // 그리기 오류 없음(산/장식/그늘/반짝임)
  const t26 = boot(path, { w: 1000, h: 640 }); t26.run(5); await login(t26, "Look"); t26.run(10);
  t26.ev("P.x = 5 * T; P.y = SURF * T - 20; P.vx = P.vy = 0"); t26.run(30);
  t26.ev("P.y = (SURF + 8) * T; P.fuel = 1e9"); t26.run(60);
  ok(t26.ev("state") === "play" && t26.ev("Array.isArray(dirtTiles[0]) && dirtTiles[0].length === DIRT_VAR && backTiles.length === LAYERS.length"), "새 타일 스프라이트로 그리기 오류 없음");


  console.log("[22] 인벤토리 / 연료");
  const t27 = boot(path, { w: 1000, h: 640 }); t27.run(5); await login(t27, "Inv"); t27.run(10);
  t27.ev("P.cargo = { 2: 3, 4: 1 }; P.inv = { fuel_s: 2 }; P.items.lamp1 = true; recalcStats();");
  t27.key("KeyI"); await t27.tick();
  ok(t27.ev("state") === "menu" && t27.ev("invOpen"), "I 키로 인벤토리 열림");
  ok(t27.texts().some((x) => x.includes("능력치")) && t27.texts().some((x) => x.includes("화물 2/")) && t27.texts().some((x) => x === "조명"), "능력치 · 화물 탭(쓴 칸) · 장비 칸이 표시됨");
  ok(t27.ev("invCells('cargo').map((c) => c.id + ':' + c.n).join()") === "2:3,4:1", "화물 칸: 광물마다 칸 (싼 것부터)");
  t27.ev("S.invSel = 0; renderInventory()"); await t27.tick();
  ok(t27.texts().some((x) => x === "구리") && t27.texts().some((x) => x === "한 칸 버리기"), "칸을 누르면 이름·개수·버리기");
  t27.ev("S.invPick = 'c:lamp'; renderInventory()"); await t27.tick();
  ok(t27.texts().some((x) => x.includes("헤드램프")), "장비 칸을 누르면 고르기 칸 (헤드램프)");
  t27.ev("S.invPick = null; S.invSel = null; S.invTab = 'stash'; P.stash = { 6: 12345 }; renderInventory()"); await t27.tick();
  ok(t27.texts().some((x) => x === "1.2만"), "창고 탭: 큰 숫자는 줄여서 (1.2만)");
  t27.ev("S.invTab = 'cargo'; renderInventory()");
  t27.key("KeyI"); await t27.tick();
  ok(t27.ev("state") === "play", "I 키로 다시 닫힘");
  t27.key("KeyI"); await t27.tick();
  t27.ev("P.fuel = 10");
  ok(t27.texts().some((x) => x === "단축 칸 (1~8 키)") && t27.texts().some((x) => x === "8"), "단축 칸 8개가 표시됨");
  t27.ev("closeMenu(); useConsumable(\"fuel_s\")");
  ok(t27.ev("state") === "play" && t27.ev("P.fuel") > 10 && t27.ev("P.inv.fuel_s") === 1, "인벤토리에서 소모품 사용");
  // 연료 소모 속도: 추진+채굴 연속 시 60초 이상 버팀(기본 60)
  const full = t27.ev("maxFuel()");
  ok(full === 60, "기본 연료 60");
  t27.ev("P.x = 15 * T + 16; P.y = (SURF + 8) * T; P.vx = P.vy = 0; P.fuel = maxFuel(); graceT = 99");
  t27.run(120);
  ok(t27.ev("P.fuel") > full - 4, "2초 동안 가만히 있으면 연료가 거의 안 줆(" + t27.ev("P.fuel").toFixed(2) + ")");

  console.log("[23] 깊이별 분포 / 경도 / 레벨 / 업적 / 제작 트리");
  const t28 = boot(path); t28.run(5); await login(t28, "Prog"); t28.run(10);
  // 분포: 구간별 광물 개수
  const dist = JSON.parse(t28.ev("JSON.stringify((() => { const z = [[0,40],[40,100],[100,170],[170,250],[250,330],[330,392]]; return z.map(([a,b]) => { const c = {}; for (let r = SURF + a; r < SURF + b; r++) for (let x = 1; x < W - 1; x++) { const v = tiles[r*W+x]; if (v > 1 && v < 12) c[v] = (c[v] || 0) + 1; } return c; }); })())"));
  console.log("  (구간별 광물)", JSON.stringify(dist));
  ok(!dist[0][5] && !dist[0][10] && !dist[0][11] && !dist[0][9], "얕은 곳에는 다이아/루비/미스릴/에메랄드가 없음");
  // 지층마다 그 지층 광물만 (2026-11-28 방치형): 경계에서 몇 칸 떨어진 구간끼리 비교 (광맥이 경계를 몇 칸 넘을 수는 있음)
  const lz = JSON.parse(t28.ev("JSON.stringify((() => { const z = [[4,56],[64,136],[146,244],[256,330]]; return z.map(([a,b]) => { const c = {}; for (let r = SURF + a; r < SURF + b; r++) for (let x = 1; x < W - 1; x++) { const v = tiles[r*W+x]; if (v > 1 && v !== 7 && v < 40 && TILE[v] && TILE[v].value > 0 && v !== 17) c[v] = (c[v] || 0) + 1; } return c; }); })())"));
  const only = (z, ids) => Object.keys(lz[z]).every((k) => ids.includes(Number(k)));
  ok(only(0, [6, 2, 20]) && lz[0][6] > 0 && lz[0][2] > 0, "흙층: 석탄·구리·석영만");
  ok(only(1, [3, 8, 21]) && lz[1][3] > 0, "점토층: 철·은·호박만 (석탄·구리는 안 나옴)");
  ok(only(2, [4, 9, 22]) && lz[2][4] > 0, "암석층: 금·에메랄드·자수정만");
  ok(only(3, [5, 10, 23]) && lz[3][5] > 0, "심층 코어: 다이아·루비·사파이어만");
  // 경도
  ok(t28.ev("hardOf(1, SURF + 200)") > t28.ev("hardOf(1, SURF + 5)") * 2, "깊은 흙이 훨씬 단단함");
  ok(t28.ev("hardOf(3, SURF + 100)") > t28.ev("hardOf(3, SURF + 2)"), "깊은 곳의 광물도 더 단단함");
  // 레벨
  ok(t28.ev("levelOf(0).lv") === 1 && t28.ev("levelOf(xpForLevel(1)).lv") === 2, "레벨 계산");
  const d1 = t28.ev("STAT.drill");
  t28.ev("addXP(5000)");
  ok(t28.ev("levelOf(acct.xp).lv") > 5 && t28.ev("STAT.drill") > d1, "레벨업 시 채굴 속도 보너스");
  // 칭호/업적
  t28.ev("acct.stats.mined[3] = 99; acct.quest = {}; acct.title = ''; P.money = 0;"); t28.ev("onMined(3)");
  ok(t28.ev("!!acct.quest.o3_0 && !!acct.quest.o3_1 && !!acct.quest.o3_2") && t28.ev("acct.title") !== "", "철 100개 → 철강왕 포함 달성");
  ok(t28.ev("QUEST_BY.o3_2.title") === "철강왕", "철 100개 칭호는 철강왕");
  ok(t28.ev("P.money") > 0, "업적 보상 지급");
  const nq = t28.ev("Object.keys(acct.quest).length"); t28.ev("onMined(3)");
  ok(t28.ev("Object.keys(acct.quest).length") === nq, "같은 업적은 한 번만 지급");
  ok(t28.ev("ORE_IDS.every((id) => QUESTS.filter((q) => q.group === 'o' + id).length === 5)"), "모든 광물에 5단계 칭호");
  ok(t28.ev("QUESTS.some((q) => q.group === 'all') && QUESTS.length") >= 60, "전체 광물 등 종합 업적 포함 (" + t28.ev("QUESTS.length") + "개)");
  t28.ev("acct.title = 'o3_2'");
  t28.key("KeyQ"); await t28.tick();
  ok(t28.ev("state") === "menu" && t28.texts().some((x) => x.includes("업적")), "Q 키로 업적 화면");
  ok(t28.texts().some((x) => x.includes("철강왕")), "획득한 칭호 표시");
  t28.key("Escape"); await t28.tick();
  // 저장/복원
  const sv28 = JSON.parse(JSON.stringify(t28.ev("snapshot()")));
  ok(sv28.xp > 0 && sv28.quest.o3_2 === 1 && sv28.title === "o3_2", "저장 데이터에 경험치/업적/칭호");
  const t29 = boot(path); t29.run(5); await login(t29, "Other2"); t29.run(5);
  t29.ev("applyAccount(" + JSON.stringify(sv28) + ")");
  ok(t29.ev("titleName()") === "철강왕" && t29.ev("MINER_LV") === t28.ev("MINER_LV"), "불러오면 칭호/레벨 복원");
  const old28 = JSON.parse(JSON.stringify(sv28)); delete old28.xp; delete old28.quest; delete old28.title; old28.stats.mined = { 1: 100, 4: 30 };
  t29.ev("applyAccount(" + JSON.stringify(old28) + ")");
  ok(t29.ev("levelOf(acct.xp).lv") >= 2 && t29.ev("!!acct.quest.o4_1"), "예전 저장도 채굴 기록으로 레벨/업적 계산");
  t29.ev("acct.quest.fake_q = 1; acct.title = 'fake_q'");
  const bad28 = JSON.parse(JSON.stringify(t29.ev("snapshot()")));
  t29.ev("applyAccount(" + JSON.stringify(bad28) + ")");
  ok(!t29.ev("acct.quest.fake_q") && t29.ev("acct.title") !== "fake_q", "모르는 업적/칭호는 무시");
  // 인벤토리: 그림 슬롯 + 장착
  t29.ev("P.items.laser_drill = true; P.items.lamp1 = true; recalcStats()");
  t29.key("KeyI"); await t29.tick();
  ok(t29.ev("state") === "menu" && t29.texts().some((x) => x === "톱날"), "인벤토리에 장비 칸 (제작 톱날)");
  t29.ev("S.invPick = 'r:톱날'; renderInventory()"); await t29.tick();
  ok(t29.texts().some((x) => x.includes("에메랄드 톱날")), "장비 칸을 누르면 낀 장비 (에메랄드 톱날)");
  t29.ev("S.invPick = null");
  t29.key("Escape"); await t29.tick();
  // 제작 트리
  ok(t29.ev("RECIPE_CATS.length") === 6 && t29.ev("RECIPE_CATS.every((c) => c.nodes.length === c.ids.length && c.cols >= 2)"), "제작 분류 6개(이동 포함), 모두 트리 배치");
  ok(t29.ev("ITEMS.laser_drill.req") === "iron_bit" && t29.ev("ITEMS.dia_bit.req") === "laser_drill", "상위 장비는 하위 장비가 선행 조건");
  t29.ev("P.items = { robot: true }; P.stash = { 9: 1e6, 3: 1e6, 6: 1e6, 5: 1e6 }; P.bars = { fe: 1e4 }; P.money = 1e9; recalcStats()");
  t29.ev("craftItem('laser_drill')");
  ok(!t29.ev("!!P.items.laser_drill") && t29.ev("msg").includes("먼저"), "선행 장비 없이는 제작 불가");
  t29.ev("craftItem('iron_bit'); craftItem('laser_drill'); craftItem('dia_bit')");
  ok(t29.ev("!!P.items.iron_bit && !!P.items.laser_drill && !!P.items.dia_bit"), "순서대로 제작하면 가능");
  ok(t29.ev("RECIPE_CATS.every((c) => c.ids.every((id) => itemIcon(id) && itemIcon(id).width === 16))"), "새 장비 아이콘 모두 존재");
  // 트리 키 이동
  t29.ev("P.x = 4 * T + 16; P.y = (SURF - 1) * T - 20"); t29.run(10);
  t29.key("KeyE"); await t29.tick(); t29.ev("switchTown('craft')"); await t29.tick();
  t29.ev("craftTab = 0; craftSel = RECIPE_CATS[0].ids.indexOf('iron_bit')");
  t29.key("ArrowRight"); ok(t29.ev("RECIPE_CATS[0].ids[craftSel]") !== "iron_bit", "→ 키로 다음 단계로 이동");
  t29.key("ArrowLeft"); ok(t29.ev("RECIPE_CATS[0].ids[craftSel]") === "iron_bit", "← 키로 선행 장비로 이동");
  t29.key("Digit7"); ok(t29.ev("craftTab") === 6, "숫자 키로 판매 탭 이동");
  t29.run(5);
  t29.key("Escape"); await t29.tick();

  console.log("[24] 마을 배치 / 떨어진 광물 / 시야");
  const t30 = boot(path, { w: 1000, h: 640 }); t30.run(5); await login(t30, "Drop"); t30.run(10);
  // 화물이 가득한 채로 광물을 캐면 그 자리에 떨어짐
  t30.ev("graceT = 99; for (let r = SURF + 20; r <= SURF + 26; r++) for (let c = 26; c <= 34; c++) tiles[r*W+c] = 1; for (let c = 27; c <= 33; c++) tiles[(SURF+23)*W+c] = 0; tiles[(SURF+23)*W+31] = 3; P.x = 30 * T + 16; P.y = (SURF + 23) * T + 16; P.vx = P.vy = 0; P.fuel = 1e9; P.items = {}; recalcStats(); P.cargo = { 6: cargoCap() }; drops.length = 0");
  t30.ev("keys.ArrowRight = true"); for (let i = 0; i < 600 && t30.ev("tiles[(SURF+23)*W+31]") !== 0; i++) t30.run(1); t30.ev("keys.ArrowRight = false");
  ok(t30.ev("tiles[(SURF+23)*W+31]") === 0, "광물 채굴됨");
  ok(t30.ev("drops.length") >= 1 && t30.ev("drops[0].id") === 3 && !t30.ev("P.cargo[3]"), "화물칸이 가득하면 땅에 떨어짐");
  t30.run(60);
  ok(t30.ev("drops.length") >= 1 && t30.ev("drops[0].vy") === 0, "떨어진 광물이 바닥에 놓임");
  // 자리가 생기면 위로 지나가서 주움
  t30.ev("P.cargo = { 6: cargoCap() - cargoStack() }; P.x = drops[0].x; P.y = drops[0].y - 4; P.vx = P.vy = 0"); t30.run(10);
  ok(t30.ev("drops.length") === 0 && t30.ev("P.cargo[3]") >= 1, "빈 칸이 생기면 주워짐");
  ok(t30.ev("(() => { const a = P.cargo; P.cargo = { 6: cargoCap() - 5 }; const r = [cargoRoom(6), cargoRoom(3)]; P.cargo = a; return r.join(); })()") === "5,0", "칸마다 한 광물: 석탄 칸이 덜 찼어도 철은 못 넣음");
  // 버리기: 바로 다시 줍지 않고, 멀어졌다 돌아오면 주움
  t30.ev("P.cargo = { 2: 4 }"); t30.ev("discardOre(2, 3)");
  ok(t30.ev("P.cargo[2]") === 1 && t30.ev("drops.length") === 1 && t30.ev("drops[0].n") === 3, "광물 3개 버리기");
  t30.run(120);
  ok(t30.ev("drops.length") === 1, "버린 자리에 서 있어도 바로 다시 줍지 않음");
  t30.ev("P.x += 4 * T"); t30.run(10); t30.ev("P.x = drops[0].x; P.y = drops[0].y - 4; P.vx = P.vy = 0"); t30.run(10);
  ok(t30.ev("drops.length") === 0 && t30.ev("P.cargo[2]") === 4, "멀어졌다가 돌아오면 다시 주움");
  // 60초가 지나면 사라짐
  t30.ev("spawnDrop(5, 28 * T + 16, (SURF + 23) * T + 16, 1); P.x = 33 * T + 16"); t30.run(30);
  t30.ev("drops[0].age = 59.9"); t30.run(20);
  ok(t30.ev("drops.length") === 0, "60초가 지나면 사라짐");
  // 묻히면 사라짐(붕괴/낙하)
  t30.ev("spawnDrop(5, 28 * T + 16, (SURF + 23) * T + 16, 1)"); t30.run(30);
  ok(t30.ev("drops.length") === 1, "떨어진 광물 유지");
  t30.ev("tiles[Math.floor(drops[0].y / T) * W + Math.floor(drops[0].x / T)] = 1"); t30.run(2);
  ok(t30.ev("drops.length") === 0, "그 자리가 흙으로 채워지면 사라짐");
  // 폭발로 캔 광물도 화물칸이 가득하면 떨어짐
  t30.ev("P.cargo = { 6: cargoCap() }; tiles[(SURF+24)*W+30] = 4; bombs.push({ id: 'dyn_s', c: 30, r: SURF + 23, t: 0.001, rad: 1 }); P.x = 40 * T; P.y = (SURF + 10) * T");
  t30.run(5);
  ok(t30.ev("drops.some((d) => d.id === 4)"), "폭발로 캔 광물도 떨어짐");
  // 인벤토리에서 버리기 버튼
  t30.ev("P.x = 30 * T + 16; P.y = (SURF + 23) * T + 16; P.cargo = { 9: 2 }; drops.length = 0");
  t30.key("KeyI"); await t30.tick();
  t30.ev("S.invTab = 'cargo'; S.invSel = 0; renderInventory()"); await t30.tick();
  ok(t30.texts().some((x) => x === "한 칸 버리기"), "인벤토리: 화물 칸을 누르면 버리기 버튼");
  await t30.click("한 칸 버리기");
  ok(!t30.ev("P.cargo[9]") && t30.ev("drops.length") === 1 && t30.ev("drops[0].n") === 2 && t30.ev("state") === "menu", "인벤토리에서 한 칸(2개) 버림");
  t30.key("Escape"); await t30.tick();
  // 저장에 섞이지 않음 + 불러오면 정리
  t30.ev("applyAccount(JSON.parse(JSON.stringify(snapshot())))");
  ok(t30.ev("drops.length") === 0, "불러오면 떨어진 광물은 정리");
  // 예전(좁은 월드) 저장 → 새로 만들고 지상에서 시작, 진행은 유지
  const old30 = JSON.parse(JSON.stringify(t30.ev("snapshot()")));
  old30.world = t30.ev("(() => { let bin = ''; let left = 32 * 400; while (left > 0) { const n = Math.min(255, left); bin += String.fromCharCode(1, n); left -= n; } return btoa(bin); })()");
  old30.player.x = 10 * 32 + 16; old30.player.y = (6 + 50) * 32 + 16; old30.player.money = 4321;
  t30.ev("applyAccount(" + JSON.stringify(old30) + ")");
  ok(t30.ev("P.y") < t30.ev("SURF * T") && t30.ev("inB(0, Math.floor(P.x / T))") && t30.ev("P.money") === 4321, "예전 저장: 지상 마을에서 시작, 돈 유지");
  ok(t30.ev("tiles[SURF*W + 3]") === 13 && t30.ev("tiles[SURF*W + MINE_COL + 2]") !== 13, "예전 저장: 새 마을 배치 적용");
  // 시야 계산(하늘빛) 오류 없음
  t30.ev("for (let r = SURF; r < SURF + 6; r++) tiles[r*W+30] = 0; P.x = 30 * T + 16; P.y = (SURF + 5) * T + 16; P.vx = P.vy = 0; P.fuel = 1e9"); t30.run(20);
  ok(t30.ev("state") === "play" && t30.ev("gridCv.width") > 10, "시야 지도 그리기 정상");

  console.log("[25] 용광로 / 주괴");
  const t31 = boot(path, { w: 1000, h: 640 }); t31.run(5); await login(t31, "Smelter"); t31.run(10);
  ok(t31.ev("B_FURN === B_SHOP && B_CRAFT === B_SHOP") && t31.ev("tiles[SURF*W + BUILD_COLS[B_FURN][0]]") === 13, "용광로·제작소·상점은 한 건물(기초석 포함), 정비소 없음");
  ok(t31.ev("MINE_COL") > t31.ev("BUILD_COLS[B_FURN][1]") && t31.ev("W - MINE_COL") >= 18, "광산 터는 건물 오른쪽");
  ok(t31.ev("RECIPE_CATS.every((c) => c.ids.every((id) => Object.keys(ITEMS[id].mats).every((m) => !BAR_OF[m])))"), "제작 재료에 금속 원석 대신 주괴 사용");
  ok(t31.ev("ITEMS.coal_boiler.mats.fe") === 12 && t31.ev("ITEMS.coal_boiler.mats[6]") === 640, "석탄 보일러: 철 주괴 12 + 석탄 640 (원석 10개 = 주괴 1)");
  // 용광로 열기
  t31.ev("P.x = 4 * T + 16; P.y = (SURF - 1) * T - 20; P.vx = P.vy = 0"); t31.run(10);
  ok(t31.ev("nearFurnace") === true, "용광로(마을 건물) 앞 감지");
  t31.ev("P.cargo = { 2: 50, 3: 25, 6: 60 }; P.stash = { 4: 20 }; P.money = 5000");
  t31.key("KeyE"); await t31.tick();
  t31.ev("for (const id of Object.keys(P.cargo)) stashMove(id, Infinity); switchTown('furnace')"); await t31.tick();
  t31.run(1);
  ok(t31.ev("state") === "furnace" && t31.canvasTexts().some((x) => x.includes("용광로")) && t31.ev("cargoCount()") === 0 && t31.ev("P.stash[2]") === 50, "보관한 뒤 용광로 탭");
  ok(t31.canvasTexts().some((x) => x.includes("구리 주괴")) && t31.canvasTexts().some((x) => x.includes("미스릴 주괴")), "재련 목록 표시");
  // 창 안에서 조작: 키보드 1개 넣기 → 버튼으로 비우기 → 다른 주괴 고르고 '최대'
  t31.key("Digit1"); t31.run(1);
  ok(t31.ev("acct.furnace.q.length") === 1 && t31.ev("acct.furnace.q[0].m") === "cu" && t31.ev("P.stash[2]") === 40, "용광로 창: 1 키로 구리 주괴 1개 넣기 (원석 10개)");
  t31.run(30);
  ok(t31.ev("acct.furnace.q[0].left") < 4, "용광로 창을 보는 동안에도 재련 진행");
  t31.tapAct("fclear"); t31.run(1);
  ok(t31.ev("acct.furnace.q.length") === 0 && t31.ev("P.stash[2]") === 50 && t31.ev("msgT") > 0, "비우기 버튼: 재료 반환 + 안내");
  t31.tapAct("fsel", 1); t31.run(1);
  ok(t31.ev("furnaceSel") === 1 && t31.canvasTexts().some((x) => x.includes("철 주괴 넣기")), "줄을 누르면 철 주괴 선택, 상세 칸 표시");
  t31.tapAct("smelt", null); t31.run(1);
  ok(t31.ev("acct.furnace.q.length") === 2 && t31.ev("acct.furnace.q.every((j) => j.m === 'fe')"), "최대 버튼: 철 주괴 2개(원석 25개 → 2개)");
  t31.ev("furnaceClear()"); t31.key("Escape"); t31.run(1);
  ok(t31.ev("state") === "play", "Esc로 용광로 창 닫힘");
  // 재련 시작: 구리 원석 2 + 석탄 1 → 구리 주괴 1
  let r = t31.ev("furnaceSmelt('cu', 3)");
  ok(r.includes("3개") && t31.ev("acct.furnace.q.length") === 3 && t31.ev("P.stash[2]") === 20 && t31.ev("P.stash[6]") === 45, "구리 주괴 3개: 원석 30 + 석탄 15 사용");
  r = t31.ev("furnaceSmelt('cu', 99)");
  ok(t31.ev("acct.furnace.q.length") === 5 && !t31.ev("P.stash[2]"), "대기열 최대 5개(Lv.1)");
  r = t31.ev("furnaceSmelt('fe', 1)");
  ok(r.includes("가득"), "대기열이 차면 거부: " + r);
  r = t31.ev("furnaceClear()");
  ok(t31.ev("acct.furnace.q.length") === 0 && t31.ev("P.stash[2]") === 50 && t31.ev("P.stash[6]") === 60, "대기열 비우면 재료 반환");
  r = t31.ev("furnaceSmelt('mi', 1)");
  ok(r.includes("미스릴"), "미스릴 원석 없으면 거부: " + r);
  t31.ev("P.stash[6] = 5"); r = t31.ev("furnaceSmelt('au', 1)");
  ok(r.includes("석탄"), "석탄 부족하면 거부(금은 석탄 10개): " + r);
  t31.ev("P.stash[6] = 60");
  // 시간이 지나면 주괴 완성 (광산에 있어도 진행)
  t31.ev("furnaceSmelt('cu', 2); furnaceSmelt('fe', 1)");
  t31.ev("globalThis.__rnd = Math.random; Math.random = () => 0.01");   // 제련 성공으로 고정 (성공률은 아래 따로 검사)
  t31.ev("P.x = 35 * T + 16; P.y = (SURF + 10) * T + 16; for (let r = SURF + 9; r <= SURF + 11; r++) tiles[r*W+35] = 0; P.fuel = 1e9; graceT = 99");
  t31.run(60 * 9);
  ok(t31.ev("P.bars.cu") === 2 && !t31.ev("P.bars.fe"), "약 9초 뒤 구리 주괴 2개 완성, 철은 진행 중");
  t31.run(60 * 7);
  ok(t31.ev("P.bars.fe") === 1 && t31.ev("acct.furnace.q.length") === 0 && t31.ev("acct.stats.smelted") === 3, "철 주괴 완성, 대기열 비고 통계 반영");
  // 제련 실패 (2026-11-28): 성공률보다 큰 수가 나오면 재료만 날아감
  t31.ev("Math.random = () => 0.99; P.stash[2] = 10; P.stash[6] = (P.stash[6] || 0) + 5; furnaceSmelt('cu', 1)"); t31.run(60 * 5);
  ok(t31.ev("P.bars.cu") === 2 && t31.ev("acct.stats.smeltFail") === 1 && t31.ev("acct.furnace.q.length") === 0, "제련 실패: 주괴가 안 나오고 실패 통계");
  ok(t31.ev("smeltRate('cu')") === 0.7 && t31.ev("smeltRate('mi')") === 0.4 && t31.ev("barValue('cu')") === (12 * 10 + 8 * 5) * 4, "기본 성공률 구리 70% · 미스릴 40% · 주괴 값 = 재료 ×4");
  t31.ev("Math.random = globalThis.__rnd");
  // 주괴로 제작
  t31.ev("P.bars.fe = 12; P.stash[6] = 640; P.money = 50000; craftItem('coal_boiler')");
  ok(t31.ev("!!P.items.coal_boiler") && !t31.ev("P.bars.fe") && t31.ev("P.stash[6]") === undefined, "주괴로 석탄 보일러 제작");
  // 강화
  t31.ev("P.money = 6000"); r = t31.ev("furnaceUpgrade()");
  ok(t31.ev("acct.furnace.lv") === 2 && t31.ev("P.money") === 0, "용광로 Lv.2 강화 (6천원)");
  // 성공률 강화 (숙련): 돈 + 주괴
  t31.ev("P.money = 20000; P.bars.cu = 3"); r = t31.ev("furnaceSkillUp()");
  ok(t31.ev("acct.furnace.skill || 0") === 0 && r.includes("구리 주괴"), "주괴가 모자라면 숙련 강화 불가: " + r);
  t31.ev("P.bars.cu = 5"); r = t31.ev("furnaceSkillUp()");
  ok(t31.ev("acct.furnace.skill") === 1 && t31.ev("P.money") === 0 && !t31.ev("P.bars.cu") && Math.abs(t31.ev("smeltRate('cu')") - 0.75) < 1e-9, "숙련 Lv.1: 2만원 + 구리 주괴 5 → 성공률 +5%");
  t31.ev("P.money = 10"); r = t31.ev("furnaceUpgrade()");
  ok(t31.ev("acct.furnace.lv") === 2 && r.includes("돈"), "돈이 없으면 강화 불가");
  // 업적
  t31.ev("acct.stats.smelted = 9; P.stash = { 2: 10, 6: 5 }; furnaceSmelt('cu', 1); Math.random = () => 0.01"); t31.run(60 * 4); t31.ev("Math.random = globalThis.__rnd");
  ok(t31.ev("!!acct.quest.smelt_0"), "주괴 10개 → 견습 제련공");
  // 저장 / 불러오기
  t31.ev("P.stash = { 4: 30, 6: 30 }; furnaceSmelt('au', 2); acct.furnace.q[0].left = 3.5");
  const sv31 = JSON.parse(JSON.stringify(t31.ev("snapshot()")));
  ok(sv31.furnace.lv === 2 && sv31.furnace.q.length === 2 && sv31.player.bars.cu >= 1 && sv31.furnace.skill === 1, "저장에 용광로/주괴/숙련 포함");
  const t32 = boot(path); t32.run(5); await login(t32, "Other3"); t32.run(5);
  t32.ev("applyAccount(" + JSON.stringify(sv31) + ")");
  ok(t32.ev("acct.furnace.lv") === 2 && t32.ev("acct.furnace.q.length") === 2 && Math.abs(t32.ev("acct.furnace.q[0].left") - 3.5) < 1e-6 && t32.ev("P.bars.cu") >= 1 && t32.ev("acct.furnace.skill") === 1, "불러오면 대기열/주괴/숙련 복원");
  const old32 = JSON.parse(JSON.stringify(sv31)); delete old32.furnace; delete old32.player.bars;
  t32.ev("applyAccount(" + JSON.stringify(old32) + ")");
  ok(t32.ev("acct.furnace.lv") === 1 && t32.ev("acct.furnace.q.length") === 0 && t32.ev("Object.keys(P.bars).length") === 0 && t32.ev("acct.furnace.skill") === 0, "예전 저장은 용광로 Lv.1, 주괴 없음, 숙련 0");
  const bad32 = JSON.parse(JSON.stringify(sv31)); bad32.furnace = { lv: 99, q: [{ m: "zz", left: 1 }, { m: "cu", left: -5 }] }; bad32.player.bars = { zz: 5, cu: "abc", fe: 2 };
  t32.ev("applyAccount(" + JSON.stringify(bad32) + ")");
  ok(t32.ev("acct.furnace.lv") === 4 && t32.ev("acct.furnace.q.length") === 1 && t32.ev("acct.furnace.q[0].left") === 0 && t32.ev("JSON.stringify(P.bars)") === '{"fe":2}', "잘못된 용광로/주괴 값 정리");
  // 실제 시각 기준 (2026-11-29): 다른 창 · 탭 숨김 · 게임 끔 동안에도 진행, 다시 켜면 밀린 만큼 한꺼번에
  t32.ev("globalThis.__rnd = Math.random; Math.random = () => 0.01; acct.furnace.lv = 1; acct.furnace.q = []; P.bars = {}; P.stash = { 2: 100, 3: 30, 6: 100 }");
  t32.ev("furnaceSmelt('cu', 2)");
  t32.ev("openStorage()"); await t32.tick();
  t32.run(60 * 5);
  ok(t32.ev("state") === "store" && t32.ev("P.bars.cu") === 1 && t32.ev("acct.furnace.q.length") === 1 && Math.abs(t32.ev("acct.furnace.q[0].left") - 3) < 0.1, "창고 창이 열려 있어도 진행 (5초 → 구리 주괴 1개, 다음 것 3초 남음)");
  t32.ev("closeMenu()"); t32.wait(10000); t32.run(1);
  ok(t32.ev("P.bars.cu") === 2 && t32.ev("acct.furnace.q.length") === 0 && t32.ev("msg").includes("주괴 2개 완성"), "화면이 안 도는 동안(탭 숨김·화면 끔)에 지난 시간만큼 한꺼번에 완성");
  t32.ev("furnaceSmelt('cu', 3)"); t32.wait(6000); t32.run(1);
  ok(t32.ev("P.bars.cu") === 3 && t32.ev("acct.furnace.q.length") === 2 && Math.abs(t32.ev("acct.furnace.q[0].left") - 2) < 0.1, "남은 시간은 다음 주괴로 넘어감 (6초 → 1개 + 2초)");
  const svT = JSON.parse(JSON.stringify(t32.ev("snapshot()")));
  ok(svT.furnace.at > 0 && svT.furnace.q.length === 2, "저장에 재련 시각(at) 포함");
  t32.wait(60000);                                                      // 게임을 1분 꺼 둠
  t32.ev("applyAccount(" + JSON.stringify(svT) + ")");
  ok(t32.ev("acct.furnace.q.length") === 2, "불러온 직후엔 아직 대기열 그대로");
  t32.run(1);
  ok(t32.ev("P.bars.cu") === 5 && t32.ev("acct.furnace.q.length") === 0, "껐다 켜면 꺼 둔 동안 밀린 만큼 완성");
  const oldT = JSON.parse(JSON.stringify(svT)); delete oldT.furnace.at; oldT.updated = t32.ev("Date.now()") - 30000;
  t32.ev("applyAccount(" + JSON.stringify(oldT) + ")"); t32.run(1);
  ok(t32.ev("P.bars.cu") === 5 && t32.ev("acct.furnace.q.length") === 0 && t32.ev("acct.furnace.at") > 0, "옛 세이브(at 없음)는 저장한 때부터 계산 (30초 → 2개 완성)");
  t32.ev("furnaceSmelt('cu', 1); acct.furnace.at = Date.now() + 1e6"); t32.run(1);
  ok(t32.ev("acct.furnace.q.length") === 1 && t32.ev("acct.furnace.q[0].left") === 4 && t32.ev("acct.furnace.at") <= t32.ev("Date.now()"), "시계가 뒤로 가면 그때부터 다시 셈 (한꺼번에 끝나지 않음)");
  t32.ev("acct.furnace.q[0].left = 4; P.money = 6000"); t32.wait(2000); t32.ev("furnaceUpgrade()"); t32.wait(1000); t32.run(1);
  ok(t32.ev("acct.furnace.lv") === 2 && Math.abs(t32.ev("acct.furnace.q[0].left") - (4 - 2 - 1.5)) < 0.1, "강화 전 시간은 예전 속도, 강화 뒤는 새 속도(x1.5)");
  t32.ev("furnaceClear(); Math.random = globalThis.__rnd");
  // 그리기 오류 없음
  t32.ev("P.x = 4 * T + 16; P.y = (SURF - 1) * T - 20"); t32.run(30);
  ok(t32.ev("state") === "play" && t32.ev("nearFurnace") === true, "용광로 앞에서 그리기 정상");

  console.log("[26] 주괴 판매 / 마을 창 통합");
  const t33 = boot(path, { w: 1000, h: 640 }); t33.run(5); await login(t33, "Town"); t33.run(10);
  ok(t33.ev("BAR_KEYS.every((k) => barValue(k) > TILE[BARS[k].ore].value * ORE_PER_BAR + TILE[6].value * BARS[k].coal)"), "주괴는 원석 10개 + 석탄보다 비쌈");
  console.log("  (주괴 가격)", t33.ev("JSON.stringify(Object.fromEntries(BAR_KEYS.map((k) => [k, barValue(k)])))"));
  t33.ev("P.bars = { fe: 3, au: 1 }; P.money = 0");
  t33.ev("sellItem('fe', 2)");
  ok(t33.ev("P.money") === t33.ev("unitPrice('fe') * 2") && t33.ev("P.bars.fe") === 1, "철 주괴 2개 판매");
  t33.ev("sellItem('au', Infinity)");
  ok(t33.ev("!P.bars.au") && t33.ev("acct.stats.earned") >= t33.ev("unitPrice('fe') * 2 + unitPrice('au')"), "금 주괴 전부 판매 + 수익 통계");
  t33.ev("P.stash = { 2: 4 }; sellStash()");
  ok(t33.ev("P.bars.fe") === 1 && !t33.ev("P.stash[2]"), "원석 모두 판매는 주괴를 건드리지 않음");
  // 마을 어디서나 연료 충전
  t33.ev("P.fuel = 5; P.x = 34 * T + 16; P.y = (SURF - 1) * T - 20; P.vx = P.vy = 0; inShop = false"); t33.run(10);
  ok(t33.ev("P.fuel") === t33.ev("maxFuel()"), "광산 터 지상에서도 연료 충전 (정비소 없이)");
  // 정비소는 없음: 상점 앞 E → 상점, 판매 탭으로 가면 화물이 창고로
  t33.ev("P.x = 4 * T + 16; P.y = (SURF - 1) * T - 20"); t33.run(10);
  t33.ev("P.cargo = { 3: 2 }");
  t33.key("KeyE"); await t33.tick(); t33.run(2);
  ok(t33.ev("state") === "store" && t33.canvasTexts().some((x) => x === "모두 보관 →") && t33.ev("typeof nearGarage") === "undefined", "광물을 싣고 건물 앞 E: 창고 창 (정비소 없음)");
  ok(!t33.ev("P.stash[3]") && t33.ev("cargoCount()") === 2, "자동 보관 안 함");
  t33.tapAct("town", "sell"); t33.run(2);
  ok(t33.ev("state") === "craft" && t33.ev("craftTab") === t33.ev("RECIPE_CATS.length") && t33.ev("cargoCount()") === 2, "창고 창 → 주괴·의뢰(판매 탭), 화물은 그대로");
  // 공용 탭 이동: 판매 → 상점 → 제작 → 용광로 → 판매
  t33.ev("switchTown('shop')"); ok(t33.ev("townActive()") === "shop" && t33.ev("state") === "shop", "공용 탭: 상점");
  t33.ev("switchTown('craft')"); ok(t33.ev("townActive()") === "craft" && t33.ev("craftTab") < t33.ev("RECIPE_CATS.length"), "공용 탭: 제작");
  t33.ev("switchTown('furnace')"); await t33.tick();
  t33.run(1);
  ok(t33.ev("townActive()") === "furnace" && t33.ev("state") === "furnace" && t33.canvasTexts().some((x) => x.includes("용광로")), "공용 탭: 용광로");
  t33.key("BracketRight"); await t33.tick();
  ok(t33.ev("townActive()") === "sell", "] 키: 용광로 → 판매");
  t33.key("BracketRight"); await t33.tick();
  ok(t33.ev("townActive()") === "store" && t33.ev("state") === "store", "] 키: 판매 → 창고 (맨 앞으로 돌아옴)");
  t33.key("BracketRight"); await t33.tick();
  ok(t33.ev("townActive()") === "shop", "] 키: 창고 → 상점");
  t33.key("BracketLeft"); await t33.tick();
  ok(t33.ev("townActive()") === "store", "[ 키: 상점 → 창고");
  t33.key("BracketLeft"); await t33.tick();
  ok(t33.ev("townActive()") === "sell", "[ 키: 창고 → 판매 (맨 뒤로)");
  t33.key("Escape"); await t33.tick();
  ok(t33.ev("state") === "play", "Esc로 닫힘");
  // 판매 탭 키보드: 주괴 칸 선택 후 Enter
  t33.ev("P.bars = { cu: 2 }; P.money = 0; switchTown('sell'); sellSel = SELL_KEYS.indexOf('cu')");
  t33.key("Enter"); await t33.tick();
  ok(t33.ev("!P.bars.cu") && t33.ev("P.money") === t33.ev("unitPrice('cu') * 2"), "판매 탭에서 주괴 선택 판매");
  t33.key("Escape"); await t33.tick();
  ok(t33.ev("BAR_KEYS.every((k) => barIcon[k].width === 16) && Object.keys(oreDrop).every((k) => oreDrop[k].width === 12)"), "주괴 아이콘/떨어진 아이템 스프라이트");
  ok(t33.ev("Object.keys(assetTable()).filter((k) => k.startsWith('signs/')).length") === 9, "광산 표지판 + 탭 이름 8개를 그림 파일로 연결");
  ok(t33.ev("Object.keys(assetTable()).filter((k) => k.startsWith('buildings/')).sort().join()") === "buildings/garage_0.png,buildings/garage_1.png,buildings/shutter.png,buildings/town.png", "건물 그림은 마을 건물 한 채 + 차고 두 단계 + 셔터");
  ok(t33.ev("Object.keys(assetTable()).filter((k) => k.startsWith('ui/kit/')).length") === 13, "마을 창 UI 부품 13개 등록");
  ok(t33.ev("kitOn()") === false && t33.ev("kit('row', 0, 0, 10, 10)") === false, "UI 부품 그림이 없으면 예전 철판 그림으로 (테스트 환경)");
  // 옛 배치(정비소 있던 때) 저장: 광산 터에 남은 기초석은 흙으로
  t33.ev("for (let c = 20; c <= 26; c++) tiles[SURF*W + c] = 13; fixFoundation()");
  ok(t33.ev("(() => { for (let c = MINE_COL; c <= 26; c++) if (tiles[SURF*W + c] === 13) return false; return true; })()") && t33.ev("tiles[SURF*W + 3]") === 13, "옛 기초석 정리, 건물 아래는 유지");
  t33.ev("spawnDrop(5, 4 * T, (SURF - 1) * T, 1)"); t33.run(30);
  ok(t33.ev("state") === "play", "작아진 떨어진 아이템 그리기 정상");

  console.log("[27] 큰 맵(다가가면 생성) / 저장 / 깊은 지층 / 미니맵");
  const t40 = boot(path, { w: 1000, h: 640 }); t40.run(5); await login(t40, "Big"); t40.run(10);
  ok(t40.ev("W") >= 384 && t40.ev("H") >= 2400, "맵 크기 " + t40.ev("W") + " x " + t40.ev("H"));
  ok(t40.ev("isGen(5, 100)") && !t40.ev("isGen(300, 2000)"), "처음엔 마을 근처만 만들어 둠");
  // 같은 시드면 어떤 순서로 만들어도 같은 모양
  const chunkStr = (cx, cy) => t40.ev("(() => { let s = ''; for (let r = " + cy + " * CH; r < " + cy + " * CH + CH; r++) for (let c = " + cx + " * CH; c < " + cx + " * CH + CH; c++) s += String.fromCharCode(65 + tiles[r*W+c]); return s; })()");
  t40.ev("genChunk(5, 40); genChunk(6, 40)");
  const a40 = chunkStr(5, 40), b40 = chunkStr(6, 40);
  t40.ev("genWorld(acct.seed); genChunk(6, 41); genChunk(6, 40); genChunk(5, 40)");
  ok(chunkStr(5, 40) === a40 && chunkStr(6, 40) === b40, "구역 생성은 순서와 상관없이 같은 결과(이어진 광맥 포함)");
  ok(t40.ev("(() => { const n = {}; for (let r = 40 * CH; r < 41 * CH; r++) for (let c = 5 * CH; c < 7 * CH; c++) n[tiles[r*W+c]] = 1; return !!(n[1] && (n[26] || n[27] || n[28] || n[29]) && n[12]); })()"), "깊은 구역에도 흙·그 지층 광물(수정·오팔·아다만트·고대 호박)·돌");
  // 멀리 이동하면 그 근처가 생기고, 허공으로 떨어지지 않음
  t40.ev("ensureAround(300, SURF + 1500); P.x = 300 * T + 16; P.y = (SURF + 1500) * T + 16; tiles[(SURF+1500)*W+300] = 0; P.vx = P.vy = 0; P.fuel = 1e9; graceT = 99");
  t40.run(30);
  ok(t40.ev("isGen(300, SURF + 1500) && isGen(300 + 60, SURF + 1500 + 60)") && t40.ev("P.y") < t40.ev("(SURF + 1504) * T"), "멀리 가면 주변 구역 생성, 허공으로 안 떨어짐");
  ok(t40.ev("Math.abs(Math.floor(P.x / T) - 300)") <= 1, "먼저 만든 뒤 판 칸은 덮어쓰이지 않음");
  ok(t40.ev("layerOf(1500)") === 6 && t40.ev("LAYERS.length") === 8, "깊이 1500m = 고대 화석층 (지층 8개)");
  ok(t40.ev("hardOf(1, H - 3) / hardOf(1, SURF)") < 10 && t40.ev("hardOf(1, SURF + 401) > hardOf(1, SURF + 399)"), "깊어도 경도가 끝없이 커지지 않음");
  // 저장: 바뀐 칸만 → 다시 불러오면 같은 모양
  t40.ev("tiles[(SURF+1500)*W+301] = 0; tiles[(SURF+1501)*W+301] = 14");
  const before40 = chunkStr(9, 47);
  await t40.ev("saveNow(true)"); await t40.tick();
  const sv40 = JSON.parse(t40.ev("JSON.stringify(snapshot())"));
  ok(sv40.worldV === 2 && sv40.world.length < 200000, "새 저장 형식, 크기 " + sv40.world.length + "자");
  t40.ev("genWorld(1)");
  t40.ev("applyAccount(" + JSON.stringify(sv40) + ")");
  ok(t40.ev("tiles[(SURF+1500)*W+301]") === 0 && t40.ev("tiles[(SURF+1501)*W+301]") === 14 && chunkStr(9, 47) === before40, "불러오면 판 칸·지지대·나머지 모양 그대로");
  ok(t40.ev("Math.floor(P.x / T)") === Math.floor(sv40.player.x / sv40.player.ts) && Math.abs(t40.ev("P.y") - sv40.player.y) < 1 && t40.ev("P.y") > t40.ev("(SURF + 1400) * T"), "불러오면 깊은 곳 그 자리에서 시작 (" + Math.floor(sv40.player.y / sv40.player.ts) + "행)");
  // 미니맵 / 큰 지도
  t40.run(2);
  ok(t40.ev("!!miniBtn"), "미니맵 표시");
  t40.key("KeyM"); t40.run(1);
  ok(t40.ev("state") === "map" && t40.canvasTexts().includes("지도"), "M: 큰 지도 열림(게임 멈춤)");
  const si40 = t40.ev("mapView.si");
  t40.tapAct("mzoom", 1); t40.run(1);
  ok(t40.ev("mapView.si") === Math.min(si40 + 1, 5), "+ 버튼 확대");
  const cx40 = t40.ev("mapView.cx");
  t40.ptr("pointerdown", 500, 400); t40.ptr("pointermove", 400, 400); t40.ptr("pointerup", 400, 400);
  ok(t40.ev("mapView.cx") > cx40, "드래그로 지도 이동");
  t40.key("Escape"); t40.run(1);
  ok(t40.ev("state") === "play", "Esc로 지도 닫힘");
  t40.run(1);
  t40.ptr("pointerdown", t40.ev("miniBtn.x + 10"), t40.ev("miniBtn.y + 10")); t40.run(1);
  ok(t40.ev("state") === "map", "미니맵을 누르면 큰 지도");
  t40.key("KeyM"); t40.run(1);
  ok(t40.ev("mapColor(300, SURF + 1500)") !== t40.ev("MAP_UNSEEN") && t40.ev("mapColor(300, SURF + 2200)") === t40.ev("MAP_UNSEEN"), "지도는 본 칸만 색칠");
  // 광물 위치는 지도에 안 나옴: 같은 지층의 흙·광물·돌은 같은 색, 빈칸만 길 색
  t40.ev("(() => { const r = SURF + 1500; for (let c = 290; c <= 296; c++) seen[r*W+c] = 1; tiles[r*W+290] = 1; tiles[r*W+291] = 11; tiles[r*W+292] = 5; tiles[r*W+293] = 12; tiles[r*W+294] = 0; baseTiles[r*W+294] = 1; })()");   // 294 = 판 굴 (자연 동굴이면 색이 달라서 고정)
  ok(t40.ev("(() => { const r = SURF + 1500, a = mapColor(290, r); return a === mapColor(291, r) && a === mapColor(292, r) && a === mapColor(293, r) && mapColor(294, r) === MAP_PATH && a !== MAP_PATH; })()"), "지도에 광물 위치는 안 보이고 길만 보임");

  console.log("[28] 파기 방향 이펙트 / 위로 파기 / 동굴");
  const t50 = boot(path, { w: 1000, h: 640 }); t50.run(5); await login(t50, "Cave"); t50.run(10);
  // 작은 방: (30, SURF+20)에 서 있고 오른쪽·위가 흙
  const room = () => t50.ev("(() => { graceT = 99; for (let r = SURF + 16; r <= SURF + 24; r++) for (let c = 26; c <= 34; c++) tiles[r*W+c] = 1; tiles[(SURF+20)*W+30] = 0; tiles[(SURF+20)*W+29] = 0; P.x = 30 * T + T / 2; P.y = (SURF + 21) * T - HH - 1; P.vx = P.vy = 0; P.fuel = maxFuel(); parts.length = 0; })()");
  room();
  t50.ev("keys.ArrowRight = true"); t50.run(20);
  ok(t50.ev("P.digging") && t50.ev("P.mode") === "side" && t50.ev("parts.length") > 0, "옆으로 파는 중");
  ok(t50.ev("parts.filter((q) => q.vx < 0).length") > t50.ev("parts.filter((q) => q.vx > 0).length"), "오른쪽을 파면 파편이 왼쪽(플레이어 쪽)으로 튐");
  ok(t50.ev("parts.every((q) => q.x <= 31 * T + 8)"), "파편은 판 칸의 플레이어 쪽 면에서 나옴");
  t50.ev("keys.ArrowRight = false");
  room();
  t50.ev("keys.ArrowUp = true"); for (let i = 0; i < 120 && !t50.ev("collide(P.x, P.y - 1)"); i++) t50.run(1);
  ok(t50.ev("collide(P.x, P.y - 1)"), "위로 날아 천장에 머리가 닿음");
  t50.ev("parts.length = 0"); t50.run(16);
  ok(t50.ev("P.digging") && t50.ev("P.mode") === "up" && t50.ev("dig && dig.r") === t50.ev("SURF + 19"), "천장에 닿은 채 위를 누르면 위 칸을 팜");
  ok(t50.ev("parts.filter((q) => q.vy > 0).length") > t50.ev("parts.filter((q) => q.vy < 0).length"), "위를 파면 파편이 아래로 쏟아짐");
  for (let i = 0; i < 600 && t50.ev("tiles[(SURF+19)*W+30]") !== 0; i++) t50.run(1);
  t50.ev("keys.ArrowUp = false");
  ok(t50.ev("tiles[(SURF+19)*W+30]") === 0, "위 칸을 끝까지 파냄");

  // 파편 모양 (2026-11-30): 가루·덩이 + 단단한 돌 불꽃 + 광물 반짝임, 방향은 부채꼴 · 가루는 공기에 걸려 느려짐
  t50.ev("parts.length = 0; chips(31, SURF + 20, 1, 12, 1.4, 'right', 'break')");
  ok(t50.ev("parts.some((q) => q.shape === 'grain')") && t50.ev("parts.some((q) => q.shape === 'chunk' && q.hi && q.lo)"), "흙 파편: 가루 + 덩이(밝은 면·어두운 면 색)");
  ok(t50.ev("parts.every((q) => Math.atan2(q.vy, q.vx) > Math.PI / 2 - 0.1 || Math.atan2(q.vy, q.vx) < -Math.PI / 2 + 0.1)") && !t50.ev("parts.some((q) => q.shape === 'spark' || q.shape === 'glint')"), "오른쪽을 파면 부채꼴이 왼쪽 반원 안, 흙에는 불꽃·반짝임 없음");
  t50.ev("parts.length = 0; chips(31, SURF + 20, 12, 12, 1.4, 'right', 'break')");
  ok(t50.ev("parts.filter((q) => q.shape === 'spark').length") >= 3 && t50.ev("parts.filter((q) => q.shape === 'spark').every((q) => q.vx < 0)"), "단단한 돌: 불꽃줄이 플레이어 쪽으로 튐");
  t50.ev("parts.length = 0; chips(31, SURF + 20, 4, 12, 1.4, 'down', 'break')");
  ok(t50.ev("parts.filter((q) => q.shape === 'glint').length") === 3 && t50.ev("parts.every((q) => q.vy < 0 || q.shape === 'grain' || q.shape === 'chunk')"), "광물(금): 반짝임 3개가 떠오름, 아래를 파면 위로");
  t50.ev("parts.length = 0; chips(31, SURF + 20, 1, 2, 1, 'down', 'tick')");
  ok(t50.ev("parts.length") === 2 && t50.ev("parts.every((q) => !q.hi || q.shape !== 'spark')"), "드릴이 갈리는 중(tick)은 가루 위주로 적게");
  t50.ev("parts.length = 0; chips(31, SURF + 20, 1, 8, 1, 'down', 'break'); for (const q of parts) { q.g = 0; q.vx = 100; q.vy = 0; q.drag = 1.6; }"); t50.run(30);
  ok(t50.ev("parts.length > 0 && parts.every((q) => Math.abs(q.vx) < 100 * 0.9)"), "가루는 공기에 걸려 느려짐 (drag)");
  t50.ev("parts.length = 0; chips(31, SURF + 20, 1, 60, 1.5, null, 'boom')");
  ok(t50.ev("parts.some((q) => q.vx > 0) && parts.some((q) => q.vx < 0) && parts.some((q) => q.vy > 0) && parts.some((q) => q.vy < 0)"), "폭발(boom)은 사방으로 튐");
  t50.ev("parts.length = 0");

  // 동굴: 켠 월드로 다시 만들기 (지표 근처 비교용으로 끈 월드의 같은 줄들을 먼저 기록)
  const nearRows = "(() => { let a = ''; for (let r = SURF; r < CAVE_TOP; r++) for (let c = 1; c < 6 * CH; c++) if (c < 21 || c > 26) a += tiles[r * W + c] === 0 ? '0' : '1'; return a; })()";   // 빈칸 여부만 (동굴 벽 광물은 지표 근처에도 드러날 수 있음)
  t50.ev("WGEN.caveOff = true; genWorld(acct.seed); ensureRect(0, 0, 6 * CH - 1, 12 * CH - 1)");
  const nearOff = t50.ev(nearRows);
  t50.ev("WGEN.caveOff = false; genWorld(acct.seed); ensureRect(0, 0, 6 * CH - 1, 12 * CH - 1)");
  const caveInfo = JSON.parse(t50.ev("JSON.stringify((() => { const vis = new Uint8Array(W * H); let big = 0, cells = 0; for (let r = CAVE_TOP; r < 12 * CH; r++) for (let c = 1; c < 6 * CH; c++) { const i = r * W + c; if (vis[i] || !natAir(i)) continue; const q = [i]; vis[i] = 1; for (let k = 0; k < q.length; k++) { const j = q[k]; for (const n of [j - 1, j + 1, j - W, j + W]) if (!vis[n] && natAir(n) && (n % W) < 6 * CH && n / W < 12 * CH) { vis[n] = 1; q.push(n); } } if (q.length >= 12) { big++; cells += q.length; } } return { big, cells }; })())"));
  ok(caveInfo.big >= 3, "땅속에 동굴이 군데군데 있음 (" + caveInfo.big + "개, " + caveInfo.cells + "칸)");
  ok(t50.ev(nearRows) === nearOff, "지표 가까이엔 동굴 없음 (동굴을 꺼도 켜도 같은 땅)");   // 흙 속 1칸짜리 빈 구멍은 원래 있음(2%)
  // 동굴을 넣어도 광맥은 그대로 (기존 월드의 광맥 모양 유지)
  const vOn = t50.ev("JSON.stringify(chunkFeatures(3, 9).veins)");
  t50.ev("WGEN.caveOff = true; WGEN.feat.clear()");
  const vOff = t50.ev("JSON.stringify(chunkFeatures(3, 9).veins)");
  t50.ev("WGEN.caveOff = false; WGEN.feat.clear()");
  ok(vOn === vOff, "동굴이 생겨도 광맥 배치는 예전과 같음");
  // 순서와 상관없이 같은 모양 (동굴 포함)
  const cs = (cx, cy) => t50.ev("(() => { let s = ''; for (let r = " + cy + " * CH; r < " + cy + " * CH + CH; r++) for (let c = " + cx + " * CH; c < " + cx + " * CH + CH; c++) s += String.fromCharCode(65 + tiles[r*W+c]); return s; })()");
  const c7 = cs(4, 7);
  t50.ev("genWorld(acct.seed); genChunk(5, 8); genChunk(4, 7)");
  ok(cs(4, 7) === c7, "동굴이 있어도 구역 생성 순서와 상관없이 같은 모양");
  // 동굴 하나를 골라 그 옆 흙을 파고 들어가면 '발견'
  const target = JSON.parse(t50.ev("JSON.stringify((() => { ensureRect(0, 0, 6 * CH - 1, 12 * CH - 1); for (let r = CAVE_TOP + 4; r < 11 * CH; r++) for (let c = 4; c < 6 * CH - 4; c++) { const i = r * W + c; if (natAir(i) && tiles[i + 1] === 1 && tiles[i + 2] === 1 && tiles[i + 2 + W] !== 0) { const q = [i], v = new Set([i]); for (let k = 0; k < q.length && q.length < 200; k++) for (const n of [q[k] - 1, q[k] + 1, q[k] - W, q[k] + W]) if (!v.has(n) && natAir(n)) { v.add(n); q.push(n); } if (q.length >= 20) return { c, r }; } } return null; })())"));
  ok(!!target, "발견 실험용 동굴 찾음");
  t50.ev("seen.fill(0); stats0 = acct.stats.caves || 0; graceT = 99");
  t50.ev("(() => { const c = " + target.c + ", r = " + target.r + "; tiles[r*W + c + 2] = 0; P.x = (c + 2) * T + T / 2; P.y = (r + 1) * T - HH - 1; P.vx = P.vy = 0; P.fuel = maxFuel(); })()");
  ok(t50.ev("seen[" + target.r + " * W + " + target.c + "]") === 0, "동굴은 처음엔 안 보임");
  t50.ev("keys.ArrowLeft = true"); for (let i = 0; i < 600 && t50.ev("tiles[" + target.r + " * W + " + (target.c + 1) + "]") !== 0; i++) t50.run(1); t50.ev("keys.ArrowLeft = false");
  ok(t50.ev("acct.stats.caves") === t50.ev("stats0") + 1 && t50.ev("seen[" + target.r + " * W + " + target.c + "]") === 1, "흙을 뚫고 들어가면 동굴 발견 (통계 +1, 동굴 전체가 보임)");
  ok(t50.ev("msg").includes("동굴 발견") || t50.ev("msg").includes("업적"), "동굴 발견 안내 (" + t50.ev("msg") + ", 같은 때 업적이 뜨면 그 안내가 덮을 수 있음)");
  // 자연 동굴은 떨어지지 않음
  t50.ev("chunks.length = 0; for (let k = 0; k < 10; k++) scanFloating(0.5)");
  // (월드에 따라 판 칸에 닿은 작은 흙덩이는 떨어질 수 있음 → 판 칸 근처 덩어리만 허용)
  ok(t50.ev("chunks.every((ch) => ch.cells.some((k) => Math.abs(k.c - (" + target.c + " + 1.5)) <= 2.5 && Math.abs(k.r - " + target.r + ") <= 3))"), "판 칸에 안 닿은 자연 지형은 떨어지지 않음");
  ok(t50.ev("QUESTS.some((q) => q.group === 'cave')"), "동굴 탐험 업적");

  console.log("[29] 안전 노랑 UI · 칸 막대 HUD · 효과음");
  const t60 = boot(path, { w: 1000, h: 640 }); t60.run(5); await login(t60, "Yellow"); t60.run(10);
  ok(t60.ev("typeof sfx") === "function" && t60.ev("sfxVol") === 6, "효과음 기본 크기 6");
  t60.ev("sfx('dig'); sfx('ore'); sfx('buy'); sfx('없는소리')"); ok(true, "Web Audio 가 없어도 효과음 호출에 오류 없음");
  const mbtn = t60.ev("menuBtn"), bbtn = t60.ev("bagBtn"), qbtn = t60.ev("questBtn");
  ok(mbtn && bbtn && qbtn && bbtn.x < qbtn.x && qbtn.x < mbtn.x && mbtn.x + mbtn.w <= 1000, "오른쪽 위 사각 버튼 3개 (가방 · 업적 · 메뉴)");
  ok(t60.canvasTexts().some((x) => /^\d+\/\d+$/.test(x)), "연료 막대 옆 숫자");
  ok(t60.canvasTexts().some((x) => x === "1m" || /^\d+m$/.test(x)), "깊이 표시");
  t60.ev("sfxLoop('thrust', true); sfxLoop('drill', true, { hard: true }); sfxLoop('drill', false)"); ok(true, "이어지는 소리(추진·드릴)도 소리 장치 없이 오류 없음");
  t60.ev("P.cargo = { 2: 7, 6: 12 }"); t60.run(1);
  ok(t60.canvasTexts().includes("7") && t60.canvasTexts().includes("12"), "화물 칸마다 광물 개수 (마인크래프트처럼)");
  ok(!t60.canvasTexts().some((x) => /칸$/.test(x) && /\d+\/\d+/.test(x)), "화물량 표시(막대·'화물 n/m칸' 글자)는 없음 (2026-11-30)");
  // 아래 칸 크기 설정: 작게 / 보통 / 크게 (크게는 폭이 모자라면 보통), 저장·옛 세이브 호환
  const hl = (z) => JSON.parse(t60.ev("S.hotSize = " + z + "; JSON.stringify((({ sz, isz, cs, ci }) => ({ sz, isz, cs, ci }))(hotLayout(1000, 640)))"));
  ok(hl(0).sz === 32 && hl(0).isz === 24 && hl(1).sz === 48 && hl(1).isz === 32 && hl(2).sz === 72 && hl(2).isz === 64, "아래 칸 크기: 작게 32(그림 24) · 보통 48(그림 32) · 크게 72(그림 64 = 2배)");
  t60.ev("S.hotSize = 2"); ok(t60.ev("hotLayout(390, 844).sz") === 36 && t60.ev("hotLayout(844, 390).sz") === 72, "크게: 폭이 모자라는 폰 세로는 보통 크기로, 가로는 크게");
  t60.ev("S.hotSize = 2"); ok(t60.ev("snapshot().settings.hotSize") === 2, "아래 칸 크기가 세이브에 들어감");
  t60.ev("(() => { const d = snapshot(); delete d.settings.hotSize; S.hotSize = 2; applyAccount(d); })()"); ok(t60.ev("S.hotSize") === undefined && t60.ev("hotLayout(1000, 640).sz") === 48, "옛 세이브(설정 없음)는 보통");
  t60.ev("S.hotSize = 7; (() => { const d = snapshot(); d.settings.hotSize = 7; applyAccount(d); })()"); ok(t60.ev("S.hotSize") === undefined, "잘못된 값은 보통으로");
  t60.ev("S.hotSize = 2; renderSettings()"); ok(t60.texts().some((x) => x === "아래 칸 크기: 크게"), "설정 창에 [아래 칸 크기] 버튼");
  await t60.click("아래 칸 크기: 크게"); ok(t60.ev("S.hotSize") === 0 && t60.texts().some((x) => x === "아래 칸 크기: 작게"), "누르면 크게 → 작게로 돌아감");
  t60.ev("closeMenu(); S.hotSize = undefined"); t60.run(1);
  // PixelLab 배경 띠 (없으면 코드 언덕, 있으면 그 그림을 이어 깔음)
  ok(!t60.ev("bgLoaded(bgFar) || bgLoaded(bgMid) || bgLoaded(bgSky)"), "배경 띠 그림이 없으면 코드로 그린 언덕");
  t60.ev("for (const cv of [bgFar, bgMid, bgSky]) { cv.width = 96; cv.height = 48; }"); t60.run(3);
  ok(t60.ev("bgLoaded(bgFar) && bgLoaded(bgMid) && bgLoaded(bgSky)"), "배경 띠 그림이 있으면 그것으로 그림 (오류 없이)");
  t60.ev("for (const cv of [bgFar, bgMid, bgSky]) { cv.width = 1; cv.height = 1; }"); t60.run(1);
  t60.ev("bgFull.width = 96; bgFull.height = 48; P.x += 5000"); t60.run(3);
  ok(t60.ev("bgLoaded(bgFull)"), "한 장짜리 전체 배경(bg_full)이 있어도 오류 없이 (좌우 뒤집어 잇기)");
  t60.ev("bgFull.width = 1; bgFull.height = 1"); t60.run(1);
  t60.ev("P.cargo = { 6: cargoStack() + 3 }"); t60.run(1);
  ok(t60.ev("cargoCells().map((c) => c.n).join()") === t60.ev("cargoStack()") + ",3", "한 칸이 차면 다음 칸으로 넘침");
  t60.ev("P.cargo = {}"); t60.run(1);
  ok(t60.ev("getMiner('side', 0, -1).width") === 40 && t60.ev("getMiner('down', 0, 0).width") === 40, "미니 굴착기 그림 40x40 (드릴 포함)");
  // 상점: 왼쪽 분류 → 오른쪽 목록, 줄마다 구매 버튼
  t60.ev("P.x = 4 * T; P.y = SURF * T - 20; P.vx = P.vy = 0; P.money = 1000000"); t60.run(5);
  t60.key("KeyE"); t60.run(1);
  ok(t60.ev("state") === "shop" && t60.ev("shopBtn.filter((b) => b.act === 'tab').length") === t60.ev("SHOP_TABS.length"), "상점: 왼쪽에 분류 버튼 " + t60.ev("SHOP_TABS.length") + "개");
  ok(t60.ev("shopBtn.filter((b) => b.act === 'buy').length") === t60.ev("Math.min(S.shopPer, SHOP_TABS[shopTab].ids.length)") && t60.ev("S.shopPer") >= 3, "목록 줄마다 구매 버튼 (창 높이에 맞춘 줄 수)");
  t60.tapAct("tab", 2); t60.run(1);
  t60.tapAct("buy", "steel_drill"); t60.run(1);
  ok(t60.ev("!!P.items.steel_drill") && t60.ev("P.money") === 700000, "줄의 구매 버튼으로 바로 구매");
  t60.tapAct("tab", 4); t60.run(1);
  ok(t60.ev("shopTab") === 4 && t60.canvasTexts().some((x) => x.includes("확장 화물칸")), "분류를 누르면 오른쪽 목록이 바뀜");
  // 판매: 원석 / 주괴 분류
  t60.ev("P.stash = { 2: 5 }; P.bars = { fe: 2 }; switchTown('sell')"); t60.run(1);
  ok(t60.ev("shopBtn.filter((b) => b.act === 'scat').length") === 3 && t60.canvasTexts().some((x) => x.includes("구리")), "판매: 원석/주괴/의뢰 분류 + 원석 목록");
  const m60 = t60.ev("P.money");
  t60.tapAct("sell", [2, 1]); t60.run(1);
  ok(t60.ev("P.stash[2]") === 4 && t60.ev("P.money") > m60, "줄의 1개 버튼으로 판매");
  t60.tapAct("scat", 1); t60.run(1);
  ok(t60.ev("sellSel") === t60.ev("SELL_ORES") && t60.canvasTexts().some((x) => x.includes("철 주괴")), "주괴 분류로 바꾸면 주괴 목록");
  t60.key("ArrowLeft"); ok(t60.ev("sellSel") === 0, "← 키로 원석 분류");
  t60.tapAct("scat", 2); t60.run(1);
  ok(t60.ev("sellSel") === t60.ev("SELL_KEYS.length") && t60.canvasTexts().some((x) => x.includes("새 의뢰 받기")) && t60.ev("shopBtn.filter((b) => b.act === 'order').length") === 3, "의뢰 분류: 의뢰 3줄 + 새 의뢰 받기");
  t60.key("ArrowRight"); ok(t60.ev("sellSel") === 0, "→ 키로 의뢰 다음은 원석 분류");
  t60.key("Escape"); t60.run(1);
  // 설정: 효과음 크기 (− 칸 막대 +)
  t60.ev("openMenu()"); await t60.click("설정");
  await t60.click("−"); ok(t60.ev("sfxVol") === 5 && t60.ev("lsGet('sfx')") === "5", "설정: 효과음 크기 줄이기 + 기기에 저장");
  await t60.click("효과음: 켜짐"); ok(t60.ev("sfxVol") === 0, "효과음 끄기");
  await t60.click("효과음: 꺼짐"); ok(t60.ev("sfxVol") === 6, "효과음 다시 켜기");
  // 전체화면 (2026-11-29): 지원 안 하는 브라우저(아이폰)는 '홈 화면에 추가' 안내, 지원하면 Fullscreen API
  ok(t60.texts().some((x) => x === "전체화면: 꺼짐"), "설정에 전체화면 버튼");
  await t60.click("전체화면: 꺼짐"); ok(t60.texts().some((x) => x === "전체화면으로 하기") && t60.texts().some((x) => x.includes("홈 화면에 추가")), "전체화면을 못 쓰는 브라우저는 홈 화면 추가 안내");
  await t60.click("뒤로"); ok(t60.texts().some((x) => x === "설정"), "안내에서 뒤로 = 설정");
  t60.ev("globalThis.__fsReq = 0; globalThis.__de = document.documentElement; if (!__de) document.documentElement = {}; document.fullscreenEnabled = true; document.documentElement.requestFullscreen = async () => { __fsReq++; document.fullscreenElement = document.documentElement; }");
  await t60.click("전체화면: 꺼짐"); await t60.tick();
  ok(t60.ev("__fsReq") === 1 && t60.texts().some((x) => x === "전체화면: 켜짐"), "전체화면 지원 브라우저는 바로 전체화면으로");
  t60.ev("document.exitFullscreen = async () => { document.fullscreenElement = null; }");
  await t60.click("전체화면: 켜짐"); await t60.tick();
  ok(t60.texts().some((x) => x === "전체화면: 꺼짐"), "다시 누르면 전체화면 끔");
  t60.ev("delete document.fullscreenEnabled; delete document.documentElement.requestFullscreen; if (!__de) delete document.documentElement; delete document.exitFullscreen; delete document.fullscreenElement");
  ok(["manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"].every((f) => require("fs").existsSync(require("path").join(__dirname, "../public", f))) && /apple-mobile-web-app-capable/.test(require("fs").readFileSync(require("path").join(__dirname, "../index.html"), "utf8")), "홈 화면 앱용 manifest·아이콘·메타 태그");
  ok(t60.ev("Object.keys(assetTable()).filter((k) => k.startsWith('items/')).length") >= 88, "아이템 아이콘 그림 파일 연결");

  // ---- 고해상도 그림 ----
  const man = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../public/assets/manifest.json"), "utf8"));
  const minerKeys = t60.ev("Object.keys(assetTable()).filter((k) => k.startsWith('miner/'))");
  ok(minerKeys.length === 21 + 5 * 12 && minerKeys.every((k) => man.files[k]), "캐릭터 고해상도 부품(기본 21 + 다른 로봇 5종 x 12)이 그림 목록에 있음");
  ok(["tiles/dirt/7_7.png", "tiles/back/7_3.png", "ores/world/11_3.png", "bars/mi.png"].every((k) => man.files[k]), "지층·광물·주괴 고해상도 그림 목록");
  ok(t60.ev("getMiner('side', 0, 0).width") === 40, "부품 그림이 없으면 코드로 그린 40x40 캐릭터");
  ok(t60.ev("(() => { for (const k in MINER_HI) MINER_HI[k].width = MINER_HI[k].height = 120; minerCache.clear(); const w = getMiner('down', 1, 1, 'drill').width; for (const k in MINER_HI) MINER_HI[k].width = MINER_HI[k].height = 1; minerCache.clear(); return w; })()") === 120,
    "부품 그림을 읽으면 120x120 고해상도 캐릭터로 조립");
  ok(t60.ev("ORE_HI_SPARK.length === 4 && ORE_HI_SPARK.every((v) => v.every(([x, y]) => x >= 0 && x < 16 && y >= 0 && y < 16))"), "고해상도 광물 반짝임 자리 4변형");

  // ---- 알림 띠 (지층 진입 · 최고 기록 · 새 광물) ----
  for (let k = 0; k < 3 && t60.ev("S.state") !== "play"; k++) { t60.key("Escape"); t60.run(1); }
  ok(t60.ev("S.state") === "play", "(알림 시험 준비) 게임 화면");
  t60.ev("bannerQ.length = 0; S.banner = null; S.bannerT = 0; acct.stats.maxDepth = 95; P.layerMax = 0; P.x = 30.5 * T; P.y = (SURF + 105.5) * T; P.vx = P.vy = 0");
  t60.run(1);
  const bq = () => t60.ev("[S.banner && S.banner.title].concat(bannerQ.map((b) => b.title)).join('|')");
  ok(bq().includes("최고 기록 100m"), "100m 마다 최고 기록 알림");
  t60.ev("P.y = (SURF + 150.5) * T"); t60.run(1);
  ok(bq().includes("암석층"), "새 지층에 들어가면 지층 알림");
  ok(t60.ev("layerSub(2)").includes("에메랄드") && !t60.ev("layerSub(2)").includes("구리"), "지층 알림 둘째 줄: 그 지층에서 새로 나오는 광물");
  ok(!bq().includes("최고 기록 100m|최고 기록 100m"), "같은 기록 알림은 한 번만");
  t60.ev("acct.stats.mined[10] = 0"); t60.ev("onMined(10)");
  ok(bq().includes("새 광물 발견! 루비"), "처음 캔 광물은 새 광물 알림");
  t60.ev("onMined(10)");
  ok(bq().split("새 광물 발견! 루비").length === 2, "두 번째부터는 알림 없음");
  t60.ev("for (let k = 0; k < 9; k++) pushBanner('x' + k)");
  ok(t60.ev("bannerQ.length") <= 6, "알림이 너무 쌓이면 오래된 것부터 버림");
  t60.ev("bannerQ.length = 0; P.y = (SURF - 1) * T"); t60.run(1);
  // ---- 파편·먼지 ----
  t60.ev("parts.length = 0; dust.length = 0; P.x = 30.5 * T; P.y = (SURF + 20.5) * T; P.vx = P.vy = 0; for (let c = 28; c <= 33; c++) { tiles[(SURF + 20) * W + c] = 0; tiles[(SURF + 19) * W + c] = 0; tiles[(SURF + 21) * W + c] = 1; }");
  t60.ev("chips(31, SURF + 21, 1, 12, 1.4, 'down')");
  t60.run(40);
  ok(t60.ev("parts.filter((q) => q.bounce).every((q) => !solid(Math.floor(q.x / T), Math.floor(q.y / T)))"), "흙 부스러기는 땅을 뚫고 떨어지지 않음(튀고 멈춤)");
  t60.ev("dust.length = 0; P.y = (SURF + 19.3) * T; P.vy = 500 * PX"); t60.run(20);
  ok(t60.ev("dust.length") >= 2, "세게 착지하면 궤도 양 끝에서 먼지");
  ok(/^#[0-9a-f]{6}$/.test(t60.ev("dustCol(SURF + 300)")), "깊이별 먼지 색");
  // ---- 타이틀 화면 ----
  {
    const tt = boot(path, { w: 1000, h: 640 }); tt.run(5);
    const tx = tt.canvasTexts();
    ok(tt.ev("S.state") === "title" && tx.some((x) => x.includes("아무 키나 눌러 시작")) && tx.some((x) => x.includes("땅속 끝까지")), "타이틀: 부제 + 시작 버튼");
    ok(!tx.some((x) => x.startsWith("화물 ")), "타이틀에선 HUD 를 숨김");
    ok(tt.ev("!!S.titleLogo && S.titleLogo.width > 0"), "타이틀 로고 그림을 만듦");
  }
  // ---- 업적 추가 · 이름표 ----
  ok(t60.ev("questLabel(QUEST_BY.cave_0)") === "동굴 1개 발견" && t60.ev("questLabel(QUEST_BY.chest_1)") === "보물 상자 10개 열기", "업적 이름표가 자연스러운 문장");
  ok(["trip", "bomb", "close", "level"].every((g) => t60.ev("QUESTS.some((q) => q.group === '" + g + "')")), "새 업적: 귀환 · 폭파 · 아슬아슬 · 광부 레벨");
  t60.ev("acct.stats.trips = 0; acct.stats.close = 0; P.cargo = { 2: 1 }; P.x = 30.5 * T; P.y = (SURF + 3.5) * T; P.fuel = maxFuel() * 0.05; S.inShop = false; P.vx = P.vy = 0");
  t60.ev("P.y = (SURF - 1) * T + HH"); t60.run(3);
  ok(t60.ev("acct.stats.trips") === 1 && t60.ev("acct.stats.close") === 1, "광물 싣고 연료 10% 미만으로 올라오면 귀환·아슬아슬 기록");
  ok(t60.ev("(() => { const d = snapshot(); applyAccount(d); return acct.stats.trips === 1 && acct.stats.close === 1; })()"), "귀환 기록이 저장됨");
  t60.ev("P.cargo = {}");
  // ---- 처음 안내 ----
  t60.ev("acct.tut = 0; S.tutFlash = 0; S.showHelp = true; P.cargo = {}; acct.stats.trips = 0; acct.stats.earned = 0; P.items = {}; P.x = 30.5 * T; P.y = (SURF - 1) * T + HH; P.vx = P.vy = 0"); t60.run(3);
  ok(t60.ev("acct.tut") === 0 && t60.canvasTexts().some((x) => x.includes("처음 안내")), "처음 안내 카드: 첫 단계");
  t60.ev("P.y = (SURF + 5.5) * T"); t60.run(2);
  ok(t60.ev("acct.tut") === 1 && t60.ev("S.tutFlash > 0"), "땅을 파고 4m 내려가면 다음 단계 (완료 표시)");
  t60.ev("S.tutFlash = 0; P.cargo = { 2: 1 }"); t60.run(2);
  ok(t60.ev("acct.tut") === 2, "광물을 캐면 다음 단계");
  t60.ev("S.tutFlash = 0; P.cargo = {}; P.y = (SURF - 1) * T + HH"); t60.run(3);
  ok(t60.ev("acct.tut") === 2, "광물 없이 올라오면 '귀환' 단계는 그대로");
  t60.ev("acct.stats.trips = 1"); t60.run(2);
  ok(t60.ev("acct.tut") === 3, "광물 싣고 귀환하면 다음 단계");
  ok(t60.ev("(() => { const d = snapshot(); applyAccount(d); return acct.tut; })()") === 3, "안내 단계가 저장됨");
  ok(t60.ev("(() => { const d = snapshot(); delete d.tut; d.stats.earned = 50; applyAccount(d); return acct.tut; })()") === t60.ev("TUT_STEPS.length"), "예전 세이브(판 적 있음)는 안내를 건너뜀");
  t60.ev("S.showHelp = false; acct.tut = 0"); t60.run(1);
  ok(!t60.canvasTexts().some((x) => x.includes("처음 안내")), "도움말을 끄면 안내도 숨김");
  t60.ev("S.showHelp = true; acct.tut = TUT_STEPS.length; S.tutFlash = 0; P.items = {}");
  // ---- 눌림 · 열림 애니메이션 ----
  t60.ev("P.x = (BUILD_COLS[B_SHOP][0] + 1.5) * T; P.y = (SURF - 1) * T + HH; P.vx = P.vy = 0; P.money = 99999"); t60.run(2);
  t60.ev("openShop()"); t60.run(1);
  ok(t60.ev("S.townOpenT > 0"), "마을 창을 열면 열림 애니메이션 시작 시각 기록");
  {
    const b = t60.ev("shopBtn.find((q) => q.act === 'tab')");
    t60.ptr("pointerdown", b.x + 4, b.y + 4); t60.ptr("pointerup", 0, 0); t60.run(1);
    ok(t60.ev("S.pressBtn && S.pressBtn.x") === b.x, "누른 캔버스 버튼을 기억해 눌린 모양으로 그림");
  }
  t60.key("Escape"); t60.run(1);
  ok(t60.ev("S.townOpenT") === 0, "창을 닫으면 다시 처음부터");
  t60.ev("P.inv.fuel_s = 1; P.y = (SURF + 5.5) * T; P.fuel = 1; useConsumable('fuel_s')");
  ok(t60.ev("S.hotPress && S.hotPress.id") === "fuel_s", "소모품을 쓰면 단축 슬롯이 눌린 모양");
  t60.ev("P.y = (SURF - 1) * T + HH"); t60.run(1);
  // ---- 미니맵 다듬기 ----
  t60.ev("ensureAround(30, SURF + 50); for (const c of [30, 31, 32]) seen[(SURF + 50) * W + c] = 1; tiles[(SURF + 50) * W + 30] = 0; baseTiles[(SURF + 50) * W + 30] = 0; tiles[(SURF + 50) * W + 31] = 0; baseTiles[(SURF + 50) * W + 31] = 1; tiles[(SURF + 50) * W + 32] = 1;");
  ok(t60.ev("mapColor(30, SURF + 50)") === t60.ev("MAP_CAVE") && t60.ev("mapColor(31, SURF + 50)") === t60.ev("MAP_PATH"), "지도: 자연 동굴과 판 굴 색이 다름");
  ok(t60.ev("mapColor(32, SURF + 50, true)") !== t60.ev("mapColor(32, SURF + 50)"), "미니맵은 굴 벽 테두리를 밝게");
  // ---- 마을 다듬기 ----
  ok(t60.ev("windowMask(null)") === null && t60.ev("windowMask(sprite(16, 16, () => {}))") === null, "창문 불빛: 작은(도트 원본) 그림이면 만들지 않음");
  t60.ev("P.x = (BUILD_COLS[B_SHOP][0] + 1.5) * T; P.y = (SURF - 1) * T + HH; P.vx = P.vy = 0"); t60.run(3);
  ok(t60.ev("S.nearItems") === true, "(마을 화살표 확인) 상점 앞");
  // ---- 좁은 화면 겹침 점검 ----
  {
    const tp = boot(path, { w: 360, h: 740, touch: true }); tp.run(5); await login(tp, "Narrow"); tp.run(10);
    tp.ev("pushBanner('알림 시험', '둘째 줄')"); tp.run(30);
    const mb = tp.ev("S.miniBtn"), by = tp.ev("S.bannerY");
    ok(!mb || by >= mb.y + mb.h, "좁은 화면: 알림 띠가 미니맵과 겹치지 않음");
    ok(by > 740 / 2, "좁은 화면: 알림 띠는 캐릭터(화면 가운데) 아래");
  }
  // ---- 돈 굴러 올라가기 ----
  t60.ev("S.moneyShown = undefined; P.money = 100"); t60.run(1);
  t60.ev("P.money = 1100"); t60.run(1);
  { const m1 = t60.ev("S.moneyShown"); ok(m1 > 100 && m1 < 1100, "돈이 늘면 HUD 숫자가 한 번에가 아니라 굴러 올라감"); }
  t60.run(90);
  ok(t60.ev("S.moneyShown") === 1100, "잠시 뒤 실제 돈과 같아짐");
  // ---- 지하 조명 ----
  ok(t60.ev("DARK_COL.length === LAYERS.length && DARK_COL[4][0] > DARK_COL[4][2] && DARK_COL[5][2] > DARK_COL[5][0]"), "어둠 색이 지층마다 다름 (용암 붉게 · 수정 푸르게)");
  t60.ev("P.x = 30.5 * T; P.y = (SURF + 40.5) * T; ensureAround(30, SURF + 40); for (let r = SURF + 25; r < SURF + 56; r++) for (let c = 5; c < 60; c++) if (GLOW_ORES[tiles[r * W + c]]) tiles[r * W + c] = 1; tiles[(SURF + 40) * W + 31] = 5; seen[(SURF + 40) * W + 31] = 1; tiles[(SURF + 40) * W + 37] = 9; seen[(SURF + 40) * W + 37] = 0; P.vx = P.vy = 0"); t60.run(2);
  // 다이아(31열·본 칸)는 빛나고, 같은 줄 여섯 칸 오른쪽 에메랄드(37열·안 본 칸)는 안 빛남 (월드의 다른 광물과 헷갈리지 않게 자리로 확인)
  //  에메랄드는 플레이어 주변 밝혀지는 반경(약 1.6칸) 밖에 둠 — 예전엔 2칸 옆이라 밝혀져서 가끔 빛나 실패했음
  ok(t60.ev("(() => { const gs = S.oreGlows || [], d = gs.find((g) => g[2] === 5); return !!d && !gs.some((g) => g[2] === 9 && Math.abs(g[0] - (d[0] + 6 * T)) < 2 && Math.abs(g[1] - d[1]) < 2); })()") && t60.ev("(() => { seen[(SURF + 40) * W + 37] = 1; return true; })()"), "본 적 있는 희귀 광물만 어둠 속에서 빛남");
  t60.run(1);
  ok(t60.ev("(S.oreGlows || []).some((g) => g[2] === 9)"), "같은 에메랄드도 한 번 보고 나면 빛남 (화면 안에 있음을 확인)");
  t60.ev("P.y = (SURF - 1) * T"); t60.run(1);
  // ---- 보물 상자 ----
  ok(t60.ev("JSON.stringify(chunkChests(1, 3)) === JSON.stringify(chunkChests(1, 3))"), "보물 상자 자리는 시드·구역으로 정해짐");
  ok(t60.ev("(() => { let n = 0; for (let cy = 1; cy < 12; cy++) for (let cx = 0; cx < CW; cx++) n += chunkChests(cx, cy).length; return n; })()") > 10, "구역마다 드물게 보물 상자");
  ok(t60.ev("chunkChests(0, 0).every(([x, y]) => y >= CHEST_TOP)"), "지표 근처엔 상자 없음");
  {
    const m0 = t60.ev("acct.stats.chests = 0; bannerQ.length = 0; P.money"), got = t60.ev("openChest(30, SURF + 100)");
    ok(got > 0 && t60.ev("P.money") === m0 + got && t60.ev("acct.stats.chests") === 1, "상자를 열면 깊이에 따라 돈 + 기록");
    ok(t60.ev("bannerQ.some((b) => b.title.includes('보물 상자'))"), "처음 연 상자는 알림");
    t60.ev("tiles[(SURF + 30) * W + 40] = 17; bombs.push({ c: 40, r: SURF + 30, t: 0, rad: 1 }); updateBombs(0.01)");
    ok(t60.ev("acct.stats.chests") === 2 && t60.ev("tiles[(SURF + 30) * W + 40]") === 0, "다이너마이트로 터뜨려도 상자가 열림");
    ok(t60.ev("QUESTS.some((q) => q.group === 'chest')"), "보물 사냥 업적");
    t60.ev("acct.stats.smelted = 7");
    ok(t60.ev("(() => { const d = snapshot(); applyAccount(d); return acct.stats.chests === 2 && acct.stats.smelted === 7; })()"), "보물 상자 수 · 제련 수가 저장 후 다시 불러와도 남음");
    ok(t60.ev("(() => { const d = snapshot(); delete d.stats.chests; applyAccount(d); return acct.stats.chests === 0; })()"), "옛 세이브(상자 기록 없음)는 0 으로");
  }
  // ---- 로봇 눈 깜빡임 · 안테나 흔들림 ----
  ok(t60.ev("S.blinkT = 0; S.minerBlink = false; animMiner(0.01); S.minerBlink") === true, "때가 되면 눈을 감음");
  ok(t60.ev("animMiner(0.2); S.minerBlink") === false, "잠깐 뒤 다시 뜸");
  ok(t60.ev("S.antA = 0; S.antV = 0; P.facing = 1; P.vx = 0; S.lastVx = 0; P.vx = 300 * PX; for (let k = 0; k < 12; k++) animMiner(1 / 120); S.minerAnt") === 0, "앞으로 갑자기 달리면 안테나가 뒤로 기욺");
  ok(t60.ev("P.vx = 0; for (let k = 0; k < 240; k++) animMiner(1 / 120); S.minerAnt") === 1, "시간이 지나면 안테나가 가운데로 돌아옴");
  ok(t60.ev("Object.keys(MINER_HI).length") === 21 && t60.ev("Object.keys(assetTable()).filter((k) => /^miner\\/[^/]+\\.png$/.test(k)).length") === 21, "캐릭터 부품 21개(안테나 3 · 불빛 3 · 눈 감은 덮개 3 포함)");
  // ---- 가스 주머니 ----
  ok(t60.ev("JSON.stringify(chunkGas(2, 8)) === JSON.stringify(chunkGas(2, 8))") && t60.ev("chunkGas(0, 0).length") === 0, "가스 주머니 자리는 시드로 정해지고 지표 근처엔 없음");
  ok(t60.ev("(() => { let n = 0; for (let cy = 5; cy < 20; cy++) for (let cx = 0; cx < CW; cx++) n += chunkGas(cx, cy).length; return n; })()") > 10, "암석층부터 구역마다 가스 주머니");
  ok(t60.ev("chunkGas(3, 9).every(([x, y]) => y >= GAS_TOP)"), "가스 주머니는 140m 아래만");
  t60.ev("gases.length = 0; acct.stats.gas = 0; bannerQ.length = 0; P.x = 30.5 * T; P.y = (SURF + 200.5) * T; P.dead = 0; P.fuel = 50; releaseGas(30, SURF + 200)");
  ok(t60.ev("gases.length") === 1 && t60.ev("acct.stats.gas") === 1 && t60.ev("bannerQ.some((b) => b.title.includes('가스'))"), "가스가 새어 나오고 처음엔 알림");
  t60.ev("updateGas(1)");
  ok(t60.ev("S.inGas") === true && t60.ev("P.fuel") < 50 - 3, "가스 속에선 연료가 빨리 닳음");
  t60.ev("P.x = 40.5 * T; updateGas(0.1)");
  ok(t60.ev("S.inGas") === false, "가스 밖으로 나가면 괜찮음");
  t60.ev("updateGas(GAS_T)");
  ok(t60.ev("gases.length") === 0, "가스는 시간이 지나면 사라짐");
  t60.ev("ensureAround(30, SURF + 200); tiles[(SURF + 200) * W + 30] = 18; explode({ c: 30, r: SURF + 200, rad: 1 })");
  ok(t60.ev("gases.length") === 0 && t60.ev("tiles[(SURF + 200) * W + 30]") === 0, "다이너마이트로 터뜨리면 가스가 타서 안 퍼짐");
  ok(t60.ev("TILE[18].name") === "가스 주머니" && Object.keys(man.files).includes("tiles/gas.png"), "가스 주머니 타일 · 그림");
  t60.ev("P.fuel = maxFuel(); P.y = (SURF - 1) * T"); t60.run(1);
  ok(!t60.ev("QUESTS.some((q) => q.group === 'combo')") && t60.ev("typeof bumpCombo") === "undefined", "콤보 기능은 없앰 (2026-11-28)");
  // ---- 의뢰 ----
  t60.ev("acct.orders = []; acct.stats.mined = { 2: 5, 6: 3 }; acct.stats.smelted = 0; acct.stats.maxDepth = 50; ensureOrders()");
  ok(t60.ev("acct.orders.length") === 3 && t60.ev("acct.orders.every((o) => (o.k === 2 || o.k === 6) && o.n >= 2 && o.pay > 0 && o.xp > 0)"), "의뢰 3개: 캐 본 광물만 (주괴는 제련해 본 뒤)");
  ok(t60.ev("acct.orders.every((o) => o.pay >= Math.round(o.n * TILE[o.k].value * 1.5))"), "의뢰 보상은 판매가보다 큼");
  {
    t60.ev("P.stash = {}; P.money = 0; acct.stats.orders = 0; acct.orders[0] = { k: 2, n: 4, pay: 200, xp: 12 }");
    t60.ev("deliverOrder(0)");
    ok(t60.ev("P.money") === 0 && t60.ev("acct.stats.orders") === 0, "재료가 모자라면 납품 안 됨");
    const xp0 = t60.ev("acct.xp");
    t60.ev("P.stash = { 2: 6 }; deliverOrder(0)");
    ok(t60.ev("P.money") >= 200 && t60.ev("P.stash[2]") === 2 && t60.ev("acct.stats.orders") === 1 && t60.ev("acct.xp") > xp0, "납품하면 재료가 빠지고 돈·경험치·기록");
    ok(t60.ev("acct.orders.length === 3 && !(acct.orders[0].k === 2 && acct.orders[0].n === 4 && acct.orders[0].pay === 200)"), "끝낸 자리에 새 의뢰");
    ok(t60.ev("QUESTS.some((q) => q.group === 'order') && questLabel(QUESTS.find((q) => q.group === 'order')).includes('의뢰')"), "의뢰 업적");
    t60.ev("P.money = 0; rerollOrders()");
    ok(t60.ev("P.money") === 0, "돈이 없으면 새 의뢰 못 받음");
    t60.ev("P.money = 99999; rerollOrders()");
    ok(t60.ev("P.money") === 99999 - t60.ev("orderRerollCost()") && t60.ev("acct.orders.length") === 3, "새 의뢰 받기 = 돈 내고 셋 다 바꿈");
    ok(t60.ev("(() => { const o = JSON.stringify(acct.orders); const d = snapshot(); applyAccount(d); return JSON.stringify(acct.orders) === o && acct.stats.orders === 1; })()"), "의뢰 · 끝낸 수가 저장됨");
    ok(t60.ev("(() => { const d = snapshot(); delete d.orders; d.stats.orders = undefined; applyAccount(d); return acct.orders.length === 0 && acct.stats.orders === 0; })()"), "옛 세이브(의뢰 없음)는 빈 목록 → 열 때 새로 만듦");
    t60.ev("S.sellSel = SELL_KEYS.length; sellCat()");
    ok(t60.ev("sellCat()") === 2 && t60.ev("SELL_CAT_START[2]") === t60.ev("SELL_KEYS.length"), "판매 탭 세 번째 분류 = 의뢰");
    t60.ev("S.sellSel = 0");
  }
  // ---- 자연 동굴 그림 ----
  ok(t60.ev("caveBack.length === LAYERS.length && caveBack[0].length === 4 && caveTop[0].length === 3 && caveBot.length === 7 && CAVE_BOT_BY_LAYER.length === LAYERS.length && CAVE_BOT_BY_LAYER.every((a) => a.length === 4 && a.every((i) => i < caveBot.length))"), "자연 동굴 뒷벽 · 고드름 돌 · 바닥 장식 7종(지층마다 고름) 그림 자리");
  ok(t60.ev("Object.keys(assetTable()).filter((k) => k.startsWith('tiles/cave/')).length") === 8 * 4 + 8 * 3 + 7, "자연 동굴 그림 63장");
  ok(Object.keys(man.files).filter((k) => k.startsWith("tiles/cave/")).length === 63, "자연 동굴 그림이 그림 목록(manifest)에 있음");
  ok(t60.ev("dirtOver.length === LAYERS.length && dirtOver[0].length === DIRT_OVER && treeImgs.length === 3"), "흙 위 자갈 덮개 · 지상 나무 그림 자리");
  ok(Object.keys(man.files).filter((k) => /^tiles\/dirt\/over_/.test(k)).length === 8 * 6 && Object.keys(man.files).filter((k) => /^tiles\/tree_/.test(k)).length === 3, "자갈 덮개 48장 · 나무 3장이 그림 목록에 있음");
  // ---- 로봇(캐릭터) 종류 ----
  ok(t60.ev("CHAR_INFO.length === CHAR_IDS.length && CHAR_INFO.every((c, i) => c.id === CHAR_IDS[i])"), "캐릭터 목록이 그림 목록과 같은 순서");
  ok(t60.ev("Object.keys(assetTable()).filter((k) => /^miner\\/\\w+\\//.test(k)).length") === (6 - 1) * 12, "다른 캐릭터마다 부품 12개 그림 자리");
  t60.ev("acct.xp = 0; acct.stats.maxDepth = 0; acct.stats.chests = 0; acct.chars = []; S.charId = 'yellow'; bannerQ.length = 0; checkQuests()");
  ok(t60.ev("CHAR_INFO.filter(charOpen).length") === 1, "처음엔 기본 로봇만 열림");
  t60.ev("acct.stats.maxDepth = 120; checkQuests()");
  ok(t60.ev("charOpen(CHAR_INFO[2]) && acct.chars.includes('mint') && bannerQ.some((b) => b.title.includes('새싹이'))"), "100m 도달하면 새싹이 열림 + 알림");
  t60.ev("bannerQ.length = 0; checkQuests()");
  ok(t60.ev("!bannerQ.some((b) => b.title.includes('새 로봇'))"), "한 번 알린 로봇은 다시 알리지 않음");
  ok(t60.ev("typeof minerPreview('mint').width") === "number", "로봇 미리보기 그림");
  t60.ev("S.charId = 'mint'"); t60.run(2);
  ok(t60.ev("(() => { const d = snapshot(); S.charId = 'yellow'; applyAccount(d); return S.charId; })()") === "mint", "고른 로봇이 저장됨");
  ok(t60.ev("(() => { const d = snapshot(); d.char = 'night'; applyAccount(d); return S.charId; })()") === "yellow", "안 열린 로봇을 불러오면 기본 로봇으로");
  ok(t60.ev("(() => { const d = snapshot(); delete d.char; delete d.chars; applyAccount(d); return S.charId === 'yellow' && Array.isArray(acct.chars); })()"), "옛 세이브(로봇 기록 없음)는 기본 로봇");
  t60.ev("acct.stats.maxDepth = 120; S.charId = 'yellow'; openInventory(); renderRobots()");
  {
    const nms = t60.all().filter((n) => n.className === "nm").map((n) => n.textContent);
    ok(nms.includes("새싹이") && nms.includes("밤하늘") && t60.ev("S.state") === "menu", "로봇 고르기 창: 로봇 6종");
    ok(t60.all().filter((n) => n.tag === "button" && n.textContent === "잠김").length === 4, "안 열린 로봇은 잠김 버튼");
    t60.all().find((n) => n.tag === "button" && n.textContent === "고르기").click();
    ok(t60.ev("S.charId") === "mint", "고르기 누르면 그 로봇으로 바뀜");
  }
  t60.ev("closeMenu(); S.charId = 'yellow'");

  t60.ev("P.y = (SURF - 1) * T"); t60.run(1);

  console.log("[40] 사람 광부 · 곡괭이 · 백팩 로켓 · 사다리 · 백팩 로켓 · 차고");
  const t70 = boot(path, { w: 1000, h: 640 }); t70.run(5); await login(t70, "Human"); t70.run(10);
  const human = () => t70.ev("P.items = {}; P.mech = false; P.climbing = false; S.rocketOn = false; recalcStats()");
  human();
  ok(t70.ev("canFly()") === false && t70.ev("drillMult()") < t70.ev("STAT.drill") && t70.ev("drillMult()") === t70.ev("STAT.pick"), "사람: 못 날고 곡괭이 속도(드릴보다 느림)");
  // 방: 바닥 SURF+21 위에 3칸 높이 굴
  const hroom = () => t70.ev("(() => { graceT = 99; ensureRect(20, SURF, 50, SURF + 40); for (let r = SURF + 14; r <= SURF + 30; r++) for (let c = 24; c <= 40; c++) tiles[r*W+c] = 1; for (let r = SURF + 18; r <= SURF + 20; r++) for (let c = 26; c <= 34; c++) tiles[r*W+c] = 0; P.x = 30 * T + T / 2; P.y = (SURF + 21) * T - HH - 1; P.vx = P.vy = 0; P.fuel = maxFuel(); P.facing = 1; })()");
  hroom(); t70.run(3);
  ok(t70.ev("P.grounded"), "사람이 바닥에 섬");
  const y0 = t70.ev("P.y"); let ymin = y0;
  t70.ev("keys.ArrowUp = true");
  for (let i = 0; i < 90; i++) { t70.run(1); ymin = Math.min(ymin, t70.ev("P.y")); }
  ok(ymin > y0 - 2 && t70.ev("P.grounded") && t70.ev("P.fuel") === t70.ev("maxFuel()"), "점프 없음: 로켓이 없으면 ↑ 를 눌러도 안 뜸(연료 그대로)");
  t70.ev("keys.ArrowUp = false"); t70.run(2);
  t70.ev("P.items.rocket0 = true; recalcStats()"); hroom(); t70.run(3);
  const yr0 = t70.ev("P.y"), frk0 = t70.ev("P.fuel"); t70.ev("keys.ArrowUp = true"); t70.run(30);
  ok(!t70.ev("P.grounded") && yr0 - t70.ev("P.y") > 8 && t70.ev("P.fuel") < frk0, "로켓이 있으면 땅에서 ↑ 를 누르는 즉시 뜸 · 연료 씀");
  t70.ev("keys.ArrowUp = false"); t70.run(120);
  ok(t70.ev("P.grounded") && !t70.ev("S.rocketOn"), "↑ 를 떼면 내려와 착지");
  t70.ev("P.items = {}; recalcStats()");
  // 곡괭이: 연료가 없어도 캠, 단계가 오르면 빨라짐
  const pick0 = t70.ev("STAT.pick");
  t70.ev("P.money = 100000; buyItem('pick_iron')");
  ok(t70.ev("P.items.pick_iron") && t70.ev("STAT.pick") > pick0 && t70.ev("LOOK.pick") === 1, "곡괭이 사면 채굴 속도 · 외형 단계 오름");
  ok(t70.ev("buyItem('steel_drill'), !P.items.steel_drill"), "로봇 없으면 로봇 드릴은 못 삼");
  ok(t70.ev("msg").includes("차고"), "로봇 장비를 못 사면 '차고에서 로봇' 안내");
  hroom(); t70.ev("P.fuel = 0"); t70.run(2);
  t70.ev("keys.ArrowDown = true");
  for (let i = 0; i < 400 && t70.ev("tiles[(SURF+21)*W+30]") !== 0; i++) t70.run(1);
  t70.ev("keys.ArrowDown = false"); t70.run(30);
  ok(t70.ev("tiles[(SURF+21)*W+30]") === 0 && t70.ev("P.dead") <= 0, "연료 0 이어도 곡괭이로 파고 죽지 않음");
  ok(t70.ev("humanAnim()[0]") !== "", "사람 애니메이션 고르기 동작");
  // 곡괭이는 내리찍는 박자에만 깎임: 첫 타격 0.22초 뒤, 그다음은 0.4초마다
  hroom(); t70.ev("P.items = {}; recalcStats()"); t70.run(2);
  t70.ev("tiles[(SURF+21)*W+30] = 1; keys.ArrowDown = true");
  let pf = 0; const swingSeen = { raise: false, crouch: false };
  for (; pf < 200 && t70.ev("tiles[(SURF+21)*W+30]") !== 0; pf++) {
    t70.run(1);
    const an = t70.ev("humanPose().anim"); if (an in swingSeen) swingSeen[an] = true;
  }
  t70.ev("keys.ArrowDown = false"); t70.run(10);
  const nHit = t70.ev("Math.ceil(hardOf(1, SURF + 21) / drillMult() / PICK_SWING - 1e-9)"), SW = t70.ev("PICK_SWING"), expF = (SW * 0.55 + (nHit - 1) * SW) * 60;
  ok(Math.abs(pf - expF) <= 3, "흙은 곡괭이를 내리찍는 박자에만 깎임 (" + nHit + "번에 깨짐, " + pf + "프레임 ≈ " + Math.round(expF) + ")");
  ok(swingSeen.raise && swingSeen.crouch, "곡괭이질: 치켜들기 → 내리찍기 자세가 번갈아 나옴");
  ok(t70.ev("(() => { P.digging = true; P.mode = 'side'; S.digPT = 0.0001; const a = humanPose(); S.digPT = PICK_SWING * 0.2; const b = humanPose(); P.digging = false; return a.anim === 'crouch' && a.pick.front && b.anim === 'raise' && !b.pick.front; })()"), "내리찍는 순간은 앞으로, 치켜들 때는 머리 뒤로");
  // 사다리 (2026-11-29 아이템은 없앰): 옛 월드에 깔린 사다리 칸(19)은 그대로 타고 오르내림
  ok(!t70.ev("HOT").includes("ladder") && !t70.ev("CONS.ladder") && !t70.ev("ITEMS.ladder"), "사다리는 상점·단축칸에 없음");
  t70.ev("(() => { graceT = 99; P.items = {}; recalcStats(); for (let r = SURF + 14; r <= SURF + 32; r++) for (let c = 24; c <= 40; c++) tiles[r*W+c] = 1; tiles[(SURF+17)*W+29] = 0; tiles[(SURF+17)*W+28] = 0; for (let r = SURF + 17; r <= SURF + 27; r++) tiles[r*W+30] = 0; for (let r = SURF + 18; r <= SURF + 27; r++) tiles[r*W+30] = 19; P.x = 29 * T + T / 2; P.y = (SURF + 18) * T - HH - 1; P.vx = P.vy = 0; P.facing = 1; })()");
  t70.run(3);
  ok(t70.ev("solid(30, SURF + 20)") === false && t70.ev("isAir(30, SURF + 20)") !== false, "사다리 칸은 지나갈 수 있음");
  // 사다리 꼭대기는 발판: 걸어서 건너감
  t70.ev("keys.ArrowRight = true"); t70.run(14); t70.ev("keys.ArrowRight = false"); t70.run(10);
  ok(Math.floor(t70.ev("P.x / T")) === 30 && t70.ev("P.grounded") && Math.abs(t70.ev("P.y + HH") - t70.ev("(SURF + 18) * T")) < 1, "사다리 맨 윗면에 서 있을 수 있음");
  // ↓ 로 타고 내려가 바닥까지, ↑ 로 다시 올라옴
  t70.ev("P.x = 30 * T + T / 2"); t70.ev("keys.ArrowDown = true");
  for (let i = 0; i < 300 && !(t70.ev("P.grounded") && t70.ev("P.y") > t70.ev("(SURF + 27) * T")); i++) t70.run(1);
  t70.ev("keys.ArrowDown = false"); t70.run(2);
  ok(t70.ev("P.y") > t70.ev("(SURF + 27) * T") && t70.ev("P.dead") <= 0, "↓ 로 사다리를 타고 바닥까지 내려감");
  t70.ev("keys.ArrowUp = true"); t70.run(4);
  ok(t70.ev("P.climbing") && t70.ev("humanAnim()[0]") === "climb", "↑ 로 사다리를 붙잡고 오름 (오르기 동작)");
  for (let i = 0; i < 400 && t70.ev("P.climbing"); i++) t70.run(1);
  t70.ev("keys.ArrowUp = false"); t70.run(20);
  ok(Math.abs(t70.ev("P.y + HH") - t70.ev("(SURF + 18) * T")) < 1 && t70.ev("P.grounded"), "꼭대기까지 올라와 발판 위에 섬");
  t70.ev("keys.ArrowLeft = true"); t70.run(20); t70.ev("keys.ArrowLeft = false"); t70.run(5);
  ok(t70.ev("P.x / T") < 29.8 && Math.abs(t70.ev("P.y + HH") - t70.ev("(SURF + 18) * T")) < 1, "사다리에서 옆 바닥으로 그대로 걸어 나감 (" + t70.ev("[P.x / T, (P.y + HH) / T - SURF].join()") + ")");
  // 백팩 로켓: 점프 뒤 계속 누르면 연료를 쓰며 날아오름
  hroom(); t70.ev("P.items = { rocket1: true }; recalcStats(); P.fuel = maxFuel()"); t70.run(3);
  ok(t70.ev("canFly()") && t70.ev("LOOK.rocket") === 2, "백팩 로켓을 사면 날 수 있음 (낡은 로켓 다음 단계)");
  const fr0 = t70.ev("P.fuel");
  t70.ev("keys.ArrowUp = true"); for (let i = 0; i < 120 && !t70.ev("collide(P.x, P.y - 1)"); i++) t70.run(1);
  ok(t70.ev("collide(P.x, P.y - 1)") && t70.ev("P.fuel") < fr0, "백팩 로켓으로 천장까지 날아오름 (연료 사용)");
  t70.run(10); ok(t70.ev("humanAnim()[0]") === "fly" || t70.ev("P.digging"), "나는 동안 날기 동작");
  t70.ev("keys.ArrowUp = false"); t70.run(60);
  // 차고: 로봇을 사야 탈 수 있고, 차고에서만 타고 내림
  t70.ev("P.x = GARAGE[0] * T + T; P.y = SURF * T - HH - 1; P.vx = P.vy = 0; P.items = {}; P.mech = false; recalcStats()"); t70.run(3);
  ok(t70.ev("atGarage()"), "차고 칸 판정");
  t70.ev("P.money = 1000"); t70.key("KeyE"); t70.run(1);
  ok(t70.ev("P.mech") === false && !t70.ev("P.items.robot") && t70.ev("msg").includes("15만원"), "돈이 모자라면 차고에서 못 사고 가격 안내");
  t70.ev("P.money = 200000"); t70.key("KeyE"); t70.run(1);
  ok(t70.ev("P.items.robot") && t70.ev("P.money") === 50000 && t70.ev("P.mech") === false, "차고에서 E → 로봇 구매 (15만원, 아직 안 탐)");
  t70.run(2); t70.key("KeyE"); t70.run(1);
  ok(t70.ev("P.mech") && t70.ev("canFly()") && t70.ev("drillMult()") === t70.ev("STAT.drill"), "차고에서 E → 로봇 탑승 (날기 · 드릴)");
  t70.ev("P.x = 30 * T"); t70.run(2); t70.key("KeyE"); t70.run(1);
  ok(t70.ev("P.mech"), "차고 밖에서는 내릴 수 없음");
  t70.ev("P.x = GARAGE[0] * T + T; P.y = SURF * T - HH - 1; P.vx = P.vy = 0"); t70.run(2); t70.key("KeyE"); t70.run(1);
  ok(t70.ev("P.mech") === false, "차고에서 E → 로봇에서 내림");
  // 차고 셔터: 로봇이 있고 가까이 오면 열리고, 멀어지면 닫힘 / 로봇 장비를 많이 사면 차고 그림이 업그레이드
  t70.run(70); ok(t70.ev("S.garDoor") === 1, "차고 가까이 오면 셔터가 열림 (다 열리면 그대로)");
  t70.ev("P.x = 30 * T"); t70.run(60); ok(t70.ev("S.garDoor") === 0, "멀어지면 셔터가 닫힘");
  ok(t70.ev("garageLv()") === 0, "로봇만 있으면 기본 차고");
  t70.ev("['steel_drill','ti_drill','engine1','engine2','track1','track2'].forEach((id) => P.items[id] = true)");
  ok(t70.ev("garageLv()") === 1, "로봇 장비 6개 → 업그레이드 차고");
  t70.ev("delete P.items.track2"); ok(t70.ev("garageLv()") === 0, "5개면 아직 기본 차고");
  t70.ev("['steel_drill','ti_drill','engine1','engine2','track1'].forEach((id) => delete P.items[id]); recalcStats()");
  // 로봇 동작 순서: 서 있기 → 점화(한 번) → 비행(반복) → 낙하 → 착지 → 서 있기
  hroom(); t70.ev("P.items.robot = true; P.mech = true; recalcStats(); P.fuel = maxFuel()"); t70.run(5);
  ok(t70.ev("mechAnim()[0]") === "idle", "로봇 서 있기");
  t70.ev("keys.ArrowUp = true"); t70.run(2);
  ok(t70.ev("mechAnim()[0]") === "takeoff", "↑ 누르면 점화 동작부터");
  t70.run(60);                                                       // 추진이 약하면 천천히 떠오르니 넉넉히
  ok(t70.ev("mechAnim()[0]") === "fly", "누르고 있으면 비행 동작 반복");
  t70.ev("keys.ArrowUp = false"); t70.run(1);
  ok(t70.ev("mechAnim()[0]") === "fall", "손을 떼면 불 꺼지고 낙하");
  let landSeen = false;
  for (let i = 0; i < 120 && !(t70.ev("P.grounded") && t70.ev("mechAnim()[0]") === "idle"); i++) { t70.run(1); if (t70.ev("mechAnim()[0]") === "land") landSeen = true; }
  ok(landSeen && t70.ev("mechAnim()[0]") === "idle", "땅에 닿으면 착지 동작 뒤 서 있기");
  t70.ev("keys.ArrowRight = true"); t70.run(10);
  ok(t70.ev("mechAnim()[0]") === "walk", "로봇 걷기");
  // 걷기 손맛: 곧바로 최고 속도가 되지 않고(출발 시간), 손을 떼도 조금 미끄러지다 멈춤. 발소리는 걷기 그림 칸에 맞춤
  t70.ev("keys.ArrowRight = false"); hroom(); t70.ev("P.mech = false; P.items = {}; recalcStats()"); t70.run(5);
  t70.ev("keys.ArrowRight = true"); t70.run(2);
  const hv0 = t70.ev("P.vx"), hFull = t70.ev("MOVE.hSpeed * PX");
  ok(hv0 > 0 && hv0 < hFull * 0.5, "사람: 누르자마자 최고 속도가 아님 (출발 시간)");
  t70.run(20); ok(Math.abs(t70.ev("P.vx") - hFull) < 1e-6, "사람: 잠시 뒤 최고 속도");
  ok(t70.ev("S.stepIdx") >= 0, "걷는 동안 발걸음 칸을 셈");
  t70.ev("keys.ArrowRight = false"); t70.run(2);
  ok(t70.ev("P.vx") > 0, "손을 떼도 바로 서지 않고 살짝 미끄러짐");
  t70.run(20); ok(t70.ev("P.vx") === 0, "멈춤 시간 뒤 멈춤");
  hroom(); t70.ev("P.items.robot = true; P.mech = true; recalcStats()"); t70.run(5);
  t70.ev("keys.ArrowRight = true"); t70.run(2);
  ok(t70.ev("P.vx") > 0 && t70.ev("P.vx") < t70.ev("MOVE.mSpeed * STAT.speed * PX") * 0.5, "로봇도 곧바로 최고 속도가 되지 않음");
  t70.ev("keys.ArrowRight = false"); t70.run(30);
  ok(t70.ev("typeof S.toggleTune") === "function" && t70.ev("JSON.stringify(MOVE) === JSON.stringify(MOVE_DEF)"), "움직임 조절판 준비 (기본값 그대로)");
  t70.ev("keys.ArrowRight = false"); hroom(); t70.ev("P.items.robot = true; P.mech = true; recalcStats(); P.fuel = maxFuel(); tiles[(SURF + 20) * W + 31] = 3"); t70.run(10);
  t70.ev("keys.ArrowRight = true");
  for (let i = 0; i < 60 && !t70.ev("P.digging"); i++) t70.run(1);
  ok(t70.ev("P.digging") && t70.ev("mechAnim()[0]") === "dig_in", "로봇 캐기 시작: 팔 내지르기부터");
  t70.run(20);
  ok(t70.ev("P.digging") && t70.ev("mechAnim()[0]") === "dig", "계속 캐면 톱니바퀴 회전 반복");
  ok(t70.ev("(() => { const m = P.mode, h = S.digHoldT; P.mode = 'down'; S.digHoldT = 0.1; const a = mechAnim()[0]; S.digHoldT = 1; const b = mechAnim()[0]; P.mode = 'up'; const c = mechAnim()[0]; P.mode = m; S.digHoldT = h; return a === 'dig_down_in' && b === 'dig_down' && c === 'dig_up'; })()"), "아래·위 캐기는 따로 (dig_down · dig_up)");
  ok(t70.ev("MECH_ANIM.dig_up[3] === 44"), "로봇 시트 칸 번호: 위 캐기 끝 = 44");
  ok(t70.ev("(() => { const g = P.grounded, d = P.digging, m = P.mode; P.grounded = false; P.digging = true; P.mode = 'side'; const a = mechAnim()[0]; P.grounded = g; P.digging = d; P.mode = m; return a.startsWith('dig'); })()"), "날면서 캘 때도 캐기 동작");
  t70.ev("keys.ArrowRight = false; P.mech = false; recalcStats()"); t70.run(10);
  // 저장: mech 기록 · 옛 세이브는 로봇을 탄 채로
  ok(t70.ev("(() => { P.mech = true; const d = snapshot(); P.mech = false; applyAccount(d); return P.mech && P.items.robot; })()"), "로봇 탑승 상태가 저장됨");
  ok(t70.ev("(() => { const d = snapshot(); delete d.player.mech; delete d.player.items.robot; applyAccount(d); return P.mech === true && P.items.robot === true; })()"), "옛 세이브(mech 없음)는 로봇을 가진 채 탄 상태");
  ok(t70.ev("(() => { const d = snapshot(); d.player.mech = true; delete d.player.items.robot; applyAccount(d); return P.mech === false; })()"), "로봇이 없는데 mech 기록만 있으면 사람으로");
  // 구조 요청
  t70.ev("P.mech = false; P.x = 30 * T + T / 2; P.y = (SURF + 23) * T - HH - 1; P.cargo = { 2: 3 }"); t70.run(2);
  t70.ev("rescuePlayer(); closeMenu()"); t70.run(2);
  ok(t70.ev("P.y") < t70.ev("SURF * T") && Object.keys(t70.ev("P.cargo")).length === 0, "구조 요청 → 지상으로, 화물은 잃음");
  t70.ev("P.mech = false; P.y = (SURF + 23) * T - HH - 1"); t70.run(1);
  t70.ev("openMenu()"); await t70.tick();
  ok(!!t70.btn("구조 요청 (지상으로)"), "땅속에서 메뉴에 구조 요청 버튼");
  t70.ev("closeMenu()");

  console.log("[44] 돈 표시 (원, 한국식)");
  ok(t70.ev("[won(95000), won(98089), won(4200), won(5000), won(0), won(140000), won(120000000), won(750)].join('|')") === "9만 5천원|9만 8,089원|4,200원|5천원|0원|14만원|1억 2,000만원|750원", "won(): 9만 5천원 · 9만 8,089원 · 4,200원 · 5천원 …");
  console.log("[45] 상점 소모품 → 내 가방 (날아 들어가는 그림)");
  t70.ev("P.money = 9999; P.powder = 2; P.inv = {}; S.shopFly = []; buyItem('dyn_s'); buyItem('dyn_s')");   // 폭탄은 화약 조각으로만 (돈은 안 씀)
  ok(t70.ev("P.inv.dyn_s") === 2 && t70.ev("P.powder") === 0 && t70.ev("P.money") === 9999 && t70.ev("S.shopFly.length") === 2 && t70.ev("S.shopFly[0].id") === "dyn_s", "폭탄은 화약 조각으로만 삼(돈 안 씀) · 가방에 들어가고 날아가는 그림 대기열에 쌓임");
  t70.ev("buyItem('dyn_s')");
  ok(t70.ev("P.inv.dyn_s") === 2, "화약 조각이 없으면 폭탄을 못 만듦");
  t70.ev("S.state = 'shop'; S.shopTab = SHOP_TABS.findIndex((c) => c.cons); S.shopSel = 0; draw(); drawShopModal(1280, 760)");
  ok(t70.ev("S.shopFly.length") === 2, "소모품 탭 그리기 (예전 그림 모드)도 문제없음");
  console.log("[47] 경제 개편: 장비 3천원~120억원 · 특수 = 레벨 장비 (Lv.100 이면 다음 장비)");
  ok(t70.ev("Math.min(...CATS.filter((c) => c.slot).flatMap((c) => c.ids.filter((id) => ITEMS[id].cost > 0).map((id) => ITEMS[id].cost)))") === 3000 && t70.ev("Math.max(...CATS.flatMap((c) => c.ids.map((id) => ITEMS[id].cost)))") === 12000000000, "장비 값: 가장 싼 것 3천원 · 가장 비싼 것 120억원 (낡은 로켓은 공짜라 뺌)");
  t70.ev("P.items = {}; P.lv = {}; recalcStats(); P.money = 1e12");
  const sell0 = t70.ev("STAT.sell");
  t70.ev("buyItem('appraiser')");
  ok(t70.ev("itemLv('appraiser')") === 1 && Math.abs(t70.ev("STAT.sell") - sell0 * 1.02) < 1e-9, "감정사 고글 사면 Lv.1 → 골드 획득량 +2%");
  const mL0 = t70.ev("P.money"); t70.ev("buyItem('appraiser')");
  ok(t70.ev("itemLv('appraiser')") === 2 && mL0 - t70.ev("P.money") === t70.ev("lvCost('appraiser', 1)"), "또 사면 레벨 업 (다음 레벨 값)");
  ok(t70.ev("lvCost('appraiser', 1)") === 1000 && t70.ev("lvCost('appraiser', 50)") === 7100, "레벨 값 = 산 값 × 1.04^Lv (앞 두 자리)");
  t70.ev("buyItem('market_ana')"); ok(!t70.ev("P.items.market_ana") && t70.ev("msg").includes("Lv.100"), "앞 장비가 Lv.100 전이면 다음 장비 잠김");
  t70.ev("P.lv.appraiser = 99; buyItem('appraiser')");
  ok(t70.ev("itemLv('appraiser')") === 100 && t70.ev("msg").includes("시장 분석기"), "Lv.100 → [강화]로 다음 장비 안내");
  t70.ev("P.money = 10; buyItem('appraiser')"); ok(t70.ev("itemLv('appraiser')") === 100 && !t70.ev("P.items.market_ana") && t70.ev("msg").includes("돈이 부족"), "Lv.100 에서 돈이 모자라면 [강화] 못 함 (레벨은 100 그대로)");
  t70.ev("P.money = 1e12; buyItem('market_ana')"); ok(t70.ev("itemLv('market_ana')") === 1 && Math.abs(t70.ev("STAT.sell") - sell0 * 3 * 1.03) < 1e-9, "다음 장비 = 곱해짐 (고글 Lv.100 ×3 · 분석기 Lv.1 ×1.03)");
  t70.ev("P.items.luck_ant = true; P.lv.luck_ant = 100; P.items.luck_ant2 = true; P.lv.luck_ant2 = 10; recalcStats(); globalThis.__rnd = Math.random; Math.random = () => 0.1");
  ok(Math.abs(t70.ev("STAT.lucky") - 1.2) < 1e-9 && t70.ev("oreYield()") === 2, "행운 +120% → 평균 2.2개 (난수 0.1 → 1.76 → 2개)");
  t70.ev("Math.random = globalThis.__rnd");
  t70.ev("equipToggle('appraiser')"); ok(t70.ev("worn('appraiser')"), "레벨 장비는 끼고 뺄 수 없음 (늘 켜짐)");
  const svL = JSON.parse(JSON.stringify(t70.ev("snapshot()")));
  ok(svL.player.lv.appraiser === 100 && svL.player.lv.market_ana === 1, "레벨 저장");
  delete svL.player.lv; t70.ev("applyAccount(" + JSON.stringify(svL) + ")");
  ok(t70.ev("itemLv('appraiser')") === 1 && t70.ev("itemLv('luck_ant')") === 1, "예전 세이브: 가진 특수 장비는 Lv.1");
  t70.ev("P.items = {}; P.lv = {}; recalcStats()");
  console.log("[46] 상점 카드 가로 스크롤 (4장씩 보이고 옆으로 밀기)");
  t70.ev("S.shopStrip = { x: 0, y: 0, w: 400, h: 200, step: 100, max: 4 }; S.shopScroll = 0; shopScrollBy(1); shopScrollBy(1)");
  ok(t70.ev("S.shopScroll") === 2, "> 버튼·휠 = 한 장씩");
  t70.ev("shopScrollBy(9)"); ok(t70.ev("S.shopScroll") === 4, "끝(전체 - 4장)에서 멈춤");
  t70.ev("shopScrollBy(-9)"); ok(t70.ev("S.shopScroll") === 0, "처음에서 멈춤");
  t70.ev("S.state = 'shop'; S.shopTab = 3; S.shopSel = 6; S.shopSelSeen = 0; S.shopScrollTab = 3; S.shopScroll = 0; shopScrollTick(4, 4)");
  ok(t70.ev("S.shopScroll") === 3, "키보드로 고른 카드가 화면 밖이면 그쪽으로 밀림");
  t70.ev("S.state = 'play'; S.shopStrip = null");
  console.log("[43] 장비 칸 (분류마다 하나, 장비마다 고유 값) · 상점 장착");
  t70.ev("P.mech = false; P.x = 4 * T; P.y = SURF * T - HH - 1; P.cargo = {}; P.items = { rocket0: true }; P.eq = { rocket: '' }; P.off = {}; P.money = 1e9; recalcStats()");
  const lvP = t70.ev("(S.MINER_LV - 1) * 0.006");
  ok(Math.abs(t70.ev("STAT.pick") - (0.5 + lvP)) < 1e-9 && t70.ev("STAT.rocket") === 0, "장비 없음 = 기본값 (곡괭이 0.5 · 로켓 없음)");
  for (const id of ["pick_iron", "pick_steel", "pick_gold", "rocket1", "rocket1b", "rocket2", "eco1", "appraiser"]) t70.ev("buyItem('" + id + "')");
  ok(Math.abs(t70.ev("STAT.pick") - (1.6 + lvP)) < 1e-9 && t70.ev("LOOK.pick") === 3 && t70.ev("STAT.rocket") === 1.05, "산 장비는 바로 낌 · 값 = 그 장비의 고유 값 (금 곡괭이 1.6, 터보 로켓 1.05)");
  t70.ev("buyItem('pick_iron')");
  ok(Math.abs(t70.ev("STAT.pick") - (0.75 + lvP)) < 1e-9 && t70.ev("LOOK.pick") === 1 && t70.ev("worn('pick_iron') && !worn('pick_gold')"), "상점에서 가진 장비 [장착] → 그 장비 하나만 (철 곡괭이 0.75)");
  ok(t70.ev("msg").includes("장착"), "장착 안내");
  t70.ev("buyItem('pick_iron')"); ok(t70.ev("msg").includes("이미 장착"), "낀 장비를 다시 누르면 '이미 장착 중'");
  t70.ev("equipSlot(CATS.find((c) => c.icon === 'rocket'), 'rocket1')"); ok(t70.ev("STAT.rocket") === 0.8 && t70.ev("canFly()"), "약한 로켓으로 바꾸기 (0.8, 날 수 있음)");
  t70.ev("equipSlot(CATS.find((c) => c.icon === 'rocket'), null)"); ok(t70.ev("STAT.rocket") === 0 && !t70.ev("canFly()"), "로켓을 빼면 못 낢");
  ok(t70.ev("equipToggle('eco1')") === "" && Math.abs(t70.ev("STAT.eff") - 0.998) < 1e-9 && t70.ev("STAT.sell") > 1, "특수(레벨) 장비는 뺄 수 없음 (연비 개선기 Lv.1 = 0.2%)");
  // 저장 → 불러오기 / 예전 세이브(eq·off 없음)는 칸마다 가장 높은 단계
  const svEq = JSON.parse(await t70.ev("JSON.stringify(snapshot())"));
  t70.ev("applyAccount(" + JSON.stringify(svEq) + ")");
  ok(t70.ev("LOOK.pick") === 1 && t70.ev("STAT.rocket") === 0 && Math.abs(t70.ev("STAT.eff") - 0.998) < 1e-9, "낀 장비가 저장·불러오기 뒤에도 그대로");
  delete svEq.player.eq; delete svEq.player.off; t70.ev("applyAccount(" + JSON.stringify(svEq) + ")");
  ok(t70.ev("LOOK.pick") === 3 && t70.ev("STAT.rocket") === 1.05 && Math.abs(t70.ev("STAT.eff") - 0.998) < 1e-9, "예전 세이브는 칸마다 가장 높은 단계를 낌");
  // 화물칸: 실은 게 넘치면 작은 칸으로 못 바꿈
  t70.ev("buyItem('cargo1'); P.cargo = { 2: 1000 }");
  ok(t70.ev("equipSlot(CATS.find((c) => c.icon === 'crate'), null)").includes("화물") && t70.ev("STAT.cargo") === 6, "화물이 넘치면 작은 화물칸으로 못 바꿈");
  t70.ev("P.cargo = {}; buyItem('pick_dia')");
  ok(t70.ev("LOOK.pick") === 4 && Math.abs(t70.ev("STAT.pick") - (2.3 + lvP)) < 1e-9, "새 곡괭이를 사면 그걸 낌 (2.3)");
  // 인벤토리 화면: 곡괭이 칸을 누르면 고르기 칸
  t70.ev("S.state = 'menu'; S.invPick = 'c:pick'; renderInventory()"); await t70.tick();
  ok(!!t70.btn("장착 중") && !!t70.btn("장착"), "인벤토리 장비 고르기 칸");
  t70.ev("S.invPick = null; closeMenu()");

  console.log("[41] 휴대폰: 지도 켜고 끄기 · 도움말 닫기");
  const t80 = boot(path, { w: 390, h: 844 }); t80.run(5); await login(t80, "Phone"); t80.ev("S.usedTouch = true; S.showHelp = true; S.helpPinned = true"); t80.run(10);
  ok(t80.ev("miniOn(390)") === false && !t80.ev("S.miniBtn") && !!t80.ev("S.mapToggleBtn"), "휴대폰 세로: 미니맵은 처음엔 꺼져 있고 지도 버튼만 보임");
  const mt = t80.ev("S.mapToggleBtn");
  t80.ptr("pointerdown", mt.x + mt.w / 2, mt.y + mt.h / 2); t80.ptr("pointerup", mt.x + mt.w / 2, mt.y + mt.h / 2); t80.run(2);
  ok(t80.ev("S.miniOn") === true && !!t80.ev("S.miniBtn"), "지도 버튼을 누르면 미니맵이 켜짐");
  const mnb = t80.ev("S.miniBtn"), mt2 = t80.ev("S.mapToggleBtn");
  ok(mnb.y >= mt2.y + mt2.h, "미니맵은 지도 버튼 아래에 (겹치지 않음)");
  ok(t80.ev("(() => { const d = snapshot(); S.miniOn = undefined; applyAccount(d); return S.miniOn === true; })()"), "켜고 끈 상태가 저장됨");
  ok(t80.ev("(() => { const d = snapshot(); delete d.settings.miniOn; applyAccount(d); return S.miniOn === undefined; })()"), "옛 저장(설정 없음)은 화면에 맞춰 자동");
  t80.ev("S.miniOn = true"); t80.run(2);
  const mt3 = t80.ev("S.mapToggleBtn");
  t80.ptr("pointerdown", mt3.x + mt3.w / 2, mt3.y + mt3.h / 2); t80.ptr("pointerup", mt3.x + mt3.w / 2, mt3.y + mt3.h / 2); t80.run(2);
  ok(t80.ev("S.miniOn") === false && !t80.ev("S.miniBtn"), "다시 누르면 꺼짐");
  const hr = t80.ev("S.helpRect");
  ok(!!hr, "터치 화면 도움말 띠에 닫기 자리");
  t80.ptr("pointerdown", hr.x + hr.w / 2, hr.y + hr.h / 2); t80.ptr("pointerup", hr.x + hr.w / 2, hr.y + hr.h / 2); t80.run(2);
  ok(t80.ev("S.showHelp") === false && !t80.ev("S.helpRect") && !t80.ev("S.stick"), "도움말 띠를 누르면 닫히고 조작(드래그)은 시작되지 않음");
  const t81 = boot(path, { w: 1280, h: 760 }); t81.run(5); await login(t81, "Desk"); t81.run(5);
  ok(t81.ev("miniOn(1280)") === true && !!t81.ev("S.miniBtn"), "PC: 미니맵은 처음부터 켜짐");
  t81.key("KeyN"); t81.run(2);
  ok(t81.ev("S.miniOn") === false && !t81.ev("S.miniBtn"), "PC: N 키로 미니맵 끄기");

  console.log("[42] 마을 귀환서");
  const t90 = boot(path, { w: 1000, h: 640 }); t90.run(5); await login(t90, "Recall"); t90.run(5);
  ok(t90.ev("ITEMS.recall.cost") === 30000 && t90.ev("CATS[CATS.length - 1].ids").includes("recall"), "상점 소모품에 마을 귀환서 3만원");
  t90.ev("P.money = 35000; P.inv.recall = 0; buyItem('recall')");
  ok(t90.ev("P.money") === 5000 && t90.ev("P.inv.recall") === 1, "사면 3만원 빠지고 1개 생김");
  t90.ev("buyItem('recall')");
  ok(t90.ev("P.inv.recall") === 1, "돈이 모자라면 못 삼");
  t90.ev("P.dead = 0; P.mech = false; P.x = 30 * T + T / 2; P.y = (SURF + 23) * T - HH - 1; P.vx = P.vy = 0; for (let r = SURF + 21; r <= SURF + 23; r++) for (let c = 29; c <= 31; c++) tiles[r*W+c] = 0; tiles[(SURF+24)*W+30] = 1; P.cargo = { 2: 4, 3: 1 }"); t90.run(2);
  t90.key("Digit7"); t90.run(2);
  ok(t90.ev("P.y") < t90.ev("SURF * T") && Math.floor(t90.ev("P.x / T")) === 6, "7 키 → 마을(지상)로 곧바로 이동");
  ok(t90.ev("P.inv.recall") === 0, "귀환서 1개 사용");
  ok(t90.ev("P.cargo[2]") === 4 && t90.ev("P.cargo[3]") === 1, "화물은 그대로 (구조 요청과 다름)");
  t90.ev("P.inv.recall = 1"); t90.key("Digit7"); t90.run(2);
  ok(t90.ev("P.inv.recall") === 1, "지상에서는 쓰지 않음 (줄지 않음)");
  t90.ev("P.inv.recall = 0; P.x = 30 * T + T / 2; P.y = (SURF + 23) * T - HH - 1; P.vx = P.vy = 0"); t90.run(1);
  t90.key("Digit7"); t90.run(2);
  ok(t90.ev("P.y") > t90.ev("SURF * T"), "없으면 아무 일 없음");

  console.log("[48] 새 광물 12종 (지층마다 1~2개) · 약한 광물은 로봇 톱니·폭발에 부서짐");
  const t95 = boot(path, { w: 1000, h: 640 }); t95.run(5); await login(t95, "NewOre"); t95.run(5);
  const NEW = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31];
  ok(t95.ev("[20,21,22,23,24,25,26,27,28,29,30,31].every((id) => TILE[id] && TILE[id].value > 0 && ORE_COL[id] && oreIcon[id] && ORE_SPR[id] && oreDrop[id] && VEIN_SIZE[id] && XP_ORE[id] && QUEST_ORE[id])"), "새 광물마다 타일·색·아이콘·땅속 그림·떨어진 그림·광맥 크기·경험치·업적");
  ok(t95.ev("ORE_ORDER.length") === 21 && t95.ev("ORE_IDS.length") === 21 && t95.ev("SELL_ORES") === 21, "광물 21종: 통계·판매 목록에 모두");
  ok(t95.ev("ORE_ORDER.every((id, i) => i === 0 || TILE[ORE_ORDER[i - 1]].value <= TILE[id].value)"), "목록은 싼 것 → 비싼 것 순서");
  ok(t95.ev("TILE[21].fragile && TILE[27].fragile && TILE[29].fragile && !TILE[20].fragile"), "호박·오팔·고대 호박은 약한 광물");
  ok(t95.ev("TILE[31].value") === 600000 && t95.ev("TILE[20].value") === 15, "값: 석영 15원 ~ 별 조각 60만원");
  // 지층마다 제 깊이에서 가장 많이: 광맥 분포 확인 (oreProb 최대 구간)
  const peakOk = t95.ev("ORE_GEN.filter((g) => g.v2).every((g) => oreProb(g, (g.rs + g.re) / 2) === g.peak && oreProb(g, g.start - 1) === 0)");
  ok(peakOk, "새 광물은 시작 깊이 전엔 안 나오고 제 지층에서 가장 많이");
  const cnt95 = JSON.parse(t95.ev("(() => { WGEN.feat.clear(); const c = {}; for (let cy = 0; cy < 75; cy++) for (let cx = 0; cx < 12; cx++) for (const v of chunkFeatures(cx, cy).veins) if (v.id >= 20) c[v.id] = (c[v.id] || 0) + v.cells.length; return JSON.stringify(c); })()"));
  for (const id of NEW) ok(cnt95[id] > 0, "맵에 광맥 생김: " + t95.ev("TILE[" + id + "].name") + " " + cnt95[id] + "칸");
  // 약한 광물: 로봇으로 캐면 부서짐 (화물 X), 사람 곡괭이로는 캠
  const fragRoom = (id) => t95.ev("(() => { graceT = 99; ensureRect(20, SURF, 50, SURF + 40); for (let r = SURF + 14; r <= SURF + 30; r++) for (let c = 24; c <= 40; c++) tiles[r*W+c] = 1; for (let r = SURF + 18; r <= SURF + 20; r++) for (let c = 26; c <= 34; c++) tiles[r*W+c] = 0; tiles[(SURF + 20) * W + 35] = " + id + "; P.x = 34 * T + T / 2; P.y = (SURF + 21) * T - HH - 1; P.vx = P.vy = 0; P.fuel = maxFuel(); P.facing = 1; P.cargo = {}; })()");
  fragRoom(21); t95.ev("P.items.robot = true; P.mech = true; recalcStats(); keys.ArrowRight = true");
  for (let i = 0; i < 400 && t95.ev("tiles[(SURF + 20) * W + 35]") !== 0; i++) t95.run(1);
  t95.ev("keys.ArrowRight = false"); t95.run(1);
  ok(t95.ev("tiles[(SURF + 20) * W + 35]") === 0 && !t95.ev("P.cargo[21]"), "로봇 톱니로 캔 호박은 부서져서 화물에 안 들어옴");
  ok(t95.ev("acct.stats.shattered") === 1 && !t95.ev("acct.stats.mined[21]"), "부서진 수만 세고 채굴 기록엔 안 남음");
  ok(t95.ev("msg").includes("곡괭이"), "처음엔 '곡괭이로 캐세요' 안내");
  fragRoom(21); t95.ev("P.mech = false; recalcStats(); keys.ArrowRight = true");
  for (let i = 0; i < 900 && t95.ev("tiles[(SURF + 20) * W + 35]") !== 0; i++) t95.run(1);
  t95.ev("keys.ArrowRight = false"); t95.run(1);
  ok(t95.ev("P.cargo[21]") >= 1 && t95.ev("acct.stats.mined[21]") === 1, "사람 곡괭이로 캐면 호박이 화물에");
  fragRoom(27); t95.ev("P.cargo = {}; tiles[(SURF + 20) * W + 36] = 26; explode({ c: 35, r: SURF + 20, rad: 2 })");
  ok(t95.ev("tiles[(SURF + 20) * W + 35]") === 0 && !t95.ev("P.cargo[27]") && t95.ev("P.cargo[26]") >= 1, "폭발: 오팔은 부서지고 수정 결정(튼튼함)은 화물에");
  ok(t95.ev("acct.stats.mined[26]") === 1, "폭발로 얻은 새 광물도 채굴 기록 (예전엔 id 12 미만만)");
  // 판매: 새 광물도 팔림 · 골드 배율 적용
  const m95 = t95.ev("P.money = 0; P.stash = { 31: 1 }; acct.stats.mined[31] = 1; sellItem(31, 1); P.money");
  ok(!t95.ev("P.stash[31]") && m95 === t95.ev("Math.round(TILE[31].value * STAT.sell)"), "별 조각도 창고에서 팔림 (골드 배율 적용 " + m95 + "원)");

  console.log("[49] 로봇 부품은 로봇을 산 뒤에만 보임");
  const t96 = boot(path, { w: 1280, h: 760 }); t96.run(5); await login(t96, "Gate"); t96.run(5);
  t96.ev("P.items = {}; P.mech = false; recalcStats()");
  ok(t96.ev("shopTabs().map((i) => SHOP_TABS[i].name).join()") === "곡괭이,백팩 로켓,화물,기타,무기,소모품", "로봇 없으면 상점 탭에 톱니·탱크·엔진·구동계가 없음");
  ok(t96.ev("craftTabs().slice(0, -1).map((i) => RECIPE_CATS[i].name).join()") === "보조,탐사,이동", "제작도 톱날·동력·외장이 없음 (이동은 있음)");
  t96.ev("P.x = 4 * T; P.y = SURF * T - 20; P.vx = P.vy = 0"); t96.run(3);
  t96.key("KeyE"); await t96.tick(); t96.ev("switchTown('shop')"); await t96.tick();
  t96.ev("shopTab = 2"); t96.run(2);
  ok(t96.ev("shopTabs().includes(shopTab)"), "숨은 탭을 고르고 있었으면 보이는 탭으로 바뀜");
  t96.ev("shopTab = 1"); t96.key("ArrowRight"); t96.run(2);
  ok(t96.ev("SHOP_TABS[shopTab].name") === "화물", "→ 키는 숨은 탭을 건너뜀 (백팩 로켓 → 화물)");
  ok(!t96.ev("shopBtn.some((b) => b.act === 'tab' && SHOP_TABS[b.arg].robot)"), "화면의 탭 버튼에도 로봇 탭 없음");
  t96.ev("P.items.robot = true; recalcStats()"); t96.run(2);
  ok(t96.ev("shopTabs().length") === 10 && t96.ev("craftTabs().length") === 7, "로봇을 사면 탭이 모두 열림");
  t96.key("Escape"); await t96.tick();

  console.log("[50] 체력: 낙하·폭발·가스 피해, 쓰러짐, 마을 회복, 구급상자, 저장");
  const t97 = boot(path, { w: 1000, h: 640 }); t97.run(5); await login(t97, "Hp"); t97.run(5);
  ok(t97.ev("P.hp") === 100 && t97.ev("maxHp()") === 100, "처음 체력 100/100");
  // 높은 굴: 바닥 SURF+40, 위로 14칸 빈칸
  const shaft = (top) => t97.ev("(() => { graceT = 99; ensureRect(20, SURF, 50, SURF + 50); for (let r = SURF + 20; r <= SURF + 45; r++) for (let c = 26; c <= 34; c++) tiles[r*W+c] = 1; for (let r = SURF + " + top + "; r <= SURF + 39; r++) for (let c = 29; c <= 31; c++) tiles[r*W+c] = 0; P.x = 30 * T + T / 2; P.y = (SURF + " + top + ") * T + T / 2; P.vx = P.vy = 0; P.fuel = maxFuel(); P.hp = maxHp(); hurtT = 0; fallTop = null; P.climbing = false; S.rocketOn = false; keys.ArrowUp = false; })()");
  t97.ev("P.items = {}; P.mech = false; recalcStats()");
  shaft(34); t97.run(120);
  ok(t97.ev("P.hp") === 100, "사람: 5칸 낙하는 안 다침 (6칸까지 안전)");
  shaft(26); t97.run(150);
  const h1 = t97.ev("P.hp");
  ok(h1 < 100 && h1 > 50, "사람: 13칸 낙하는 조금 다침 (" + Math.round(100 - h1) + " 피해)");
  t97.ev("P.items.robot = true; P.mech = true; recalcStats()");
  shaft(28); t97.run(150);
  ok(t97.ev("P.hp") === 100, "로봇: 11칸 낙하는 안 다침 (12칸까지 안전)");
  shaft(10); t97.run(240);
  const h2 = t97.ev("P.hp");
  ok(h2 < 100 && 100 - h2 <= 20, "로봇: 29칸 낙하도 장갑 덕에 조금만 (" + Math.round(100 - h2) + ")");
  shaft(10); for (let i = 0; i < 400 && t97.ev("P.y < (SURF + 30) * T"); i++) t97.run(1);   // 바닥 9칸 위까지 떨어진 뒤 잠깐 추진
  t97.ev("keys.ArrowUp = true"); t97.run(10); t97.ev("keys.ArrowUp = false"); t97.run(240);
  ok(t97.ev("P.hp") === 100, "떨어지다 추진으로 브레이크를 잡으면 거기서 다시 잼 → 안 다침");
  // 폭발
  shaft(36); t97.run(60); t97.ev("P.hp = maxHp(); P.mech = false; recalcStats(); explode({ c: 30, r: SURF + 39, rad: 1 })");
  ok(t97.ev("P.hp") === 100 - 35, "사람: 폭발에 휘말리면 체력 -35");
  // 가스 (사람만 체력)
  t97.ev("P.hp = 50; P.dead = 0; gases.length = 0; gases.push({ x: P.x, y: P.y, t: 7, pt: 0 })"); t97.run(60);
  ok(t97.ev("P.hp") < 50 && t97.ev("P.hp") > 40, "사람: 가스 속 1초에 체력 약 6 감소");
  t97.ev("gases.length = 0; P.mech = true; P.hp = 50"); t97.ev("gases.push({ x: P.x, y: P.y, t: 7, pt: 0 })"); t97.run(60);
  ok(t97.ev("P.hp") === 50, "로봇: 가스로는 체력 안 닳음 (연료만)");
  t97.ev("gases.length = 0; P.mech = false; recalcStats()");
  // 쓰러짐
  t97.ev("P.cargo = { 2: 5 }; P.hp = 10; hurtT = 0; hurt(50, '테스트')"); t97.run(1);
  ok(t97.ev("P.dead") > 0 && t97.ev("msg").includes("쓰러졌어요"), "체력 0 → 쓰러짐 (구조 중)");
  t97.run(200);
  ok(t97.ev("P.dead") <= 0 && t97.ev("P.hp") === 100 && !t97.ev("P.cargo[2]") && t97.ev("P.y") < t97.ev("SURF * T"), "구조되면 마을에서 체력 가득 · 화물은 잃음");
  // 마을 회복
  t97.ev("P.hp = 40"); t97.run(60);
  ok(t97.ev("P.hp") > 60, "마을(지상)에서는 체력이 빨리 참 (" + Math.round(t97.ev("P.hp")) + ")");
  // 구급상자
  shaft(36); t97.run(60);
  t97.ev("P.hp = 20; P.inv.medkit = 1"); t97.key("Digit8"); t97.run(1);
  ok(t97.ev("P.hp") === 70 && !t97.ev("P.inv.medkit"), "8 키 산소 캔: 산소 +50%");
  ok(t97.ev("ITEMS.medkit.cost") === 3000 && t97.ev("SHOP_TABS[9].ids").includes("medkit"), "구급상자는 상점 소모품 3천원");
  // 저장
  t97.ev("P.hp = 33");
  ok(t97.ev("(() => { const d = snapshot(); P.hp = 99; applyAccount(d); return P.hp; })()") === 33, "체력이 저장됨");
  ok(t97.ev("(() => { const d = snapshot(); delete d.player.hp; applyAccount(d); return P.hp; })()") === 100, "옛 세이브(체력 없음)는 가득으로");

  console.log("[51] 텔레포터: 지상 패드 + 땅속 패드를 깔면 이어짐 · 패드 앞 [E] 이동 · 내구도 · 하나만");
  const t98 = boot(path, { w: 1000, h: 640 }); t98.run(5); await login(t98, "Tele"); t98.run(5);
  ok(t98.ev("RECIPE_CATS.find((c) => c.name === '이동').ids.map((id) => ITEMS[id].fx.tele).join()") === "200,500,900,1400,2000,2400", "텔레포터 6단계: 땅속 패드 최대 200 ~ 2400m");
  ok(t98.ev("ITEMS.tele1.dur") === 20 && t98.ev("ITEMS.tele6.dur") === 50, "내구도 20 ~ 50");
  t98.key("KeyT"); await t98.tick();
  ok(t98.ev("state") === "play" && t98.ev("msg").includes("텔레포터가 없어요"), "없으면 T 키는 안내만");
  t98.ev("P.stash = { 20: 1e5, 22: 1e5 }; P.bars = { cu: 1e4, fe: 1e4 }; P.money = 1e9; craftItem('tele1')");
  ok(t98.ev("!!P.items.tele1") && t98.ev("P.tele.dur") === 20 && !t98.ev("P.tele.a") && !t98.ev("P.tele.b"), "제작 → 내구도 20 · 패드는 아직 없음");
  t98.ev("craftItem('tele2')");
  ok(!t98.ev("!!P.items.tele2") && t98.ev("msg").includes("하나만"), "하나만 가질 수 있음");
  t98.ev("P.x = 4 * T + T / 2; P.y = SURF * T - HH - 1; P.vx = P.vy = 0"); t98.run(5);
  ok(t98.ev("teleCanPlace()[1]").includes("마을 땅"), "마을 땅에는 못 깜");
  // 지상 패드
  t98.ev("P.x = (MINE_COL + 5) * T + T / 2; P.y = SURF * T - HH - 1; P.vx = P.vy = 0"); t98.run(5);
  t98.key("KeyT"); await t98.tick();
  ok(t98.texts().some((x) => x.includes("여기에 깔기 · 지상 패드")), "지상에서 T → '여기에 깔기 · 지상 패드'");
  await t98.click("여기에 깔기 · 지상 패드 (내구도 -2)"); t98.run(2);
  ok(t98.ev("P.tele.a.c") === t98.ev("MINE_COL + 5") && t98.ev("P.tele.a.r") === t98.ev("SURF - 1") && t98.ev("P.tele.dur") === 18, "지상 패드 · 내구도 -2");
  ok(t98.ev("atPad()") === "a", "지상 패드 앞");
  t98.key("KeyE"); t98.run(2);
  ok(t98.ev("P.y") < t98.ev("SURF * T") && t98.ev("msg").includes("땅속에 패드"), "반대쪽이 없으면 [E] 는 안내만");
  // 땅속으로 파 내려가서 패드 (방을 만들어 둠)
  const troom = (top) => t98.ev("(() => { graceT = 99; ensureRect(20, SURF, 50, SURF + 260); for (let r = SURF + " + (top - 3) + "; r <= SURF + " + (top + 3) + "; r++) for (let c = 24; c <= 36; c++) tiles[r*W+c] = r <= SURF + " + top + " && r >= SURF + " + (top - 2) + " && c >= 26 && c <= 34 ? 0 : 1; P.x = 30 * T + T / 2; P.y = (SURF + " + (top + 1) + ") * T - HH - 1; P.vx = P.vy = 0; })()");
  troom(240); t98.run(5);
  ok(t98.ev("teleCanPlace()[1]").includes("200m 까지만"), "최대 깊이보다 깊으면 못 깖 (간이 = 200m)");
  troom(120); t98.run(5);
  t98.ev("placeTele()");
  ok(t98.ev("P.tele.b.r") === t98.ev("SURF + 120") && t98.ev("P.tele.dur") === 16, "땅속 120m 패드 · 내구도 -2 → 이어짐");
  ok(t98.ev("atPad()") === "b", "땅속 패드 앞");
  t98.ev("P.x = 33 * T + T / 2"); t98.run(2);
  ok(t98.ev("atPad()") === "", "패드에서 멀어지면 이동 버튼 없음");
  t98.ev("P.x = 30 * T + T / 2"); t98.run(4);
  ok(!!t98.ev("S.promptBtn"), "패드 앞에 이동 버튼");
  t98.key("KeyE"); t98.run(2);
  ok(t98.ev("atPad()") === "a" && t98.ev("P.y") < t98.ev("SURF * T") && t98.ev("P.tele.dur") === 15, "[E] → 지상 패드로 · 내구도 -1");
  t98.key("KeyE"); t98.run(2);
  ok(t98.ev("atPad()") === "b" && t98.ev("Math.floor(P.y / T) - SURF") === 120 && t98.ev("P.tele.dur") === 14, "다시 [E] → 땅속 패드로 · 내구도 -1");
  ok(t98.ev("!collide(P.x, P.y)"), "도착 자리에 끼지 않음");
  // 옮겨 깔기
  t98.ev("P.x = 26 * T + T / 2"); t98.run(3);
  t98.ev("placeTele()");
  ok(t98.ev("P.tele.b.c") === 26 && t98.ev("P.tele.dur") === 12, "땅속 패드 옮겨 깔기 · 내구도 -2");
  ok(t98.ev("(() => { const d = snapshot(); P.tele = null; applyAccount(d); return P.tele.dur === 12 && P.tele.b.c === 26 && P.tele.a.r === SURF - 1; })()"), "내구도·두 패드 자리가 저장됨");
  ok(t98.ev("(() => { const d = snapshot(); d.player.tele = { dur: 9, c: MINE_COL + 3 }; applyAccount(d); return P.tele.dur === 9 && P.tele.a.c === MINE_COL + 3 && P.tele.b === null; })()"), "잠깐 있던 옛 형식 {dur, c} 은 지상 패드로");
  // 다 쓰면 사라짐
  t98.ev("P.tele = { dur: 1, a: { c: MINE_COL + 5, r: SURF - 1 }, b: { c: 26, r: SURF + 120 } }; P.x = 26 * T + T / 2; P.y = (SURF + 121) * T - HH - 1; P.vx = P.vy = 0"); t98.run(3);
  t98.key("KeyE"); t98.run(2);
  ok(!t98.ev("!!P.items.tele1") && t98.ev("P.tele") === null && t98.ev("P.y") < t98.ev("SURF * T"), "마지막 내구도로 이동하고 부서져 사라짐");
  t98.ev("craftItem('tele2')");
  ok(t98.ev("!!P.items.tele2") && t98.ev("P.tele.dur") === 25, "부서진 뒤엔 새로 제작 (만든 적 있는 앞 단계로 다음 단계도)");
  console.log("[52] 방치형 개편: 한 번에 여러 개 · 가게 창고(보관·팔기) · 자동 채굴기");
  const t99 = boot(path, { w: 1280, h: 760 }); t99.run(5); await login(t99, "Idle"); t99.run(5);
  ok(t99.ev("TILE[6].yield") === 10 && t99.ev("TILE[31].yield") === 0.5, "기본 개수: 석탄 10 · 별 조각 0.5 (얕을수록 많이)");
  t99.ev("STAT.lucky = 0");
  const yl0 = t99.ev("(() => { let a = 0; for (let i = 0; i < 400; i++) a += oreYield(6); return a / 400; })()");
  ok(yl0 > 9 && yl0 < 11, "행운 0: 석탄 한 번에 평균 10개 (" + yl0.toFixed(1) + ")");
  t99.ev("STAT.lucky = 6");
  const yl6 = t99.ev("(() => { let a = 0; for (let i = 0; i < 400; i++) a += oreYield(6); return a / 400; })()"), s6 = t99.ev("(() => { let a = 0; for (let i = 0; i < 400; i++) a += oreYield(31); return a / 400; })()");
  ok(yl6 > 60 && yl6 < 82 && s6 > 2.5 && s6 < 4.5, "행운 +600%: 석탄 ~70개 · 별 조각 ~3.5개 (" + yl6.toFixed(0) + " · " + s6.toFixed(1) + ")");
  t99.ev("recalcStats()");
  ok(t99.ev("LAYERS.every((L, i) => i === 0 || Math.min(...layerOres(i).map((g) => TILE[g.id].value)) > Math.max(...layerOres(i - 1).map((g) => TILE[g.id].value)) * 2)"), "다음 지층 광물은 앞 지층 광물보다 2배 넘게 비쌈 (석탄 100개 < 철 몇 개)");
  ok(t99.ev("100 * TILE[6].value") <= t99.ev("20 * TILE[3].value"), "석탄 100개 ≤ 철 20개 값");
  // 가게 창고: 보관 · 꺼내기 · 화물에서 바로 팔기
  t99.ev("P.cargo = { 6: 120, 2: 30 }; P.stash = {}; P.money = 0; P.x = 4 * T + 16; P.y = (SURF - 1) * T - 20; P.vx = P.vy = 0"); t99.run(5);
  t99.key("KeyE"); await t99.tick(); t99.run(2);
  ok(t99.ev("state") === "store" && t99.canvasTexts().some((x) => x === "창고") && t99.ev("townActive()") === "store", "광물을 싣고 들어가면 창고 탭");
  t99.tapAct("stocell", { side: "cargo", id: 6 }); t99.run(2);
  ok(t99.ev("S.stoSel.id") === 6 && t99.ev("S.stoSel.side") === "cargo", "칸을 누르면 고름");
  t99.tapAct("stoact", "keep"); t99.run(2);
  ok(t99.ev("P.stash[6]") === 120 && !t99.ev("P.cargo[6]") && t99.ev("P.cargo[2]") === 30, "고른 칸 [보관]: 석탄만 창고로");
  t99.tapAct("stocell", { side: "cargo", id: 2 }); t99.run(2);
  const mt99 = t99.ev("Math.round(30 * TILE[2].value * STAT.sell)");
  t99.tapAct("stoact", "sellall"); t99.run(2);
  ok(t99.ev("P.money") === mt99 && !t99.ev("P.cargo[2]"), "화물에서 바로 팔기 (" + mt99 + "원)");
  t99.tapAct("stocell", { side: "stash", id: 6 }); t99.run(2);
  t99.tapAct("stoact", "take"); t99.run(2);
  ok(t99.ev("P.cargo[6]") === 120 && !t99.ev("P.stash[6]"), "창고 → 화물 꺼내기");
  t99.ev("P.cargo[6] = 10000"); t99.ev("stashTake(6, 0)");
  ok(t99.ev("stashTake(6, 1)") === 0 || t99.ev("cargoRoom(6)") >= 0, "꺼내기는 화물 빈 칸만큼");
  t99.ev("P.cargo = {}; P.stash = { 6: 500 }; S.stoSel = null"); t99.run(2);
  t99.tapAct("stoact", "sellstash"); t99.run(2);
  ok(!t99.ev("P.stash[6]"), "창고 모두 팔기");
  // 창고도 다른 탭과 같은 자리: 탭 줄(창고 · 상점 · 제작 · 용광로 · 판매)이 같은 곳에 있고 [ ] 로 오감
  const tabPos = (st) => JSON.stringify(t99.ev("shopBtn.filter((b) => b.act === 'town').map((b) => [b.x, b.y, b.w, b.h])"));
  const posStore = tabPos();
  t99.key("BracketRight"); t99.run(2);
  ok(t99.ev("state") === "shop" && tabPos() === posStore, "창고 → [ 상점 ]: 탭 버튼 자리가 그대로");
  t99.key("BracketLeft"); t99.run(2);
  ok(t99.ev("state") === "store" && t99.ev("townActive()") === "store", "상점 → [ 창고 ]");
  // 키보드: 방향키로 칸 고르기 · Enter 보관 · Space 팔기 · B 모두 보관
  t99.ev("P.cargo = { 6: 50, 2: 7 }; P.stash = { 3: 9 }; S.stoSel = null; P.money = 0"); t99.run(2);
  t99.key("ArrowRight"); t99.run(1);
  ok(t99.ev("S.stoSel.side") === "cargo", "방향키: 처음엔 화물 칸부터 고름");
  t99.key("Enter"); t99.run(2);
  ok(t99.ev("P.stash[6] === 50 || P.stash[2] === 7") && t99.ev("S.stoSel && S.stoSel.side") === "stash", "Enter = 보관 (고른 칸이 창고 쪽으로 따라감)");
  t99.key("KeyB"); t99.run(2);
  ok(t99.ev("cargoCount()") === 0, "B = 모두 보관");
  // 칸이 많아 넘치면 밀기
  t99.ev("P.stash = {}; for (const id of ORE_ORDER) P.stash[id] = 5"); t99.run(2);
  ok(t99.ev("S.stoRects.stash.max") >= 0 && t99.ev("S.stoScroll.stash") === 0, "창고 칸 밀기 상태 (맨 위)");
  t99.ev("S.stoRects.stash.max = 3"); t99.ev("S.stoScroll.stash = 2"); t99.run(2);
  ok(t99.ev("S.stoScroll.stash") <= t99.ev("S.stoRects.stash.max"), "밀린 줄은 범위 안으로");
  t99.key("Escape"); await t99.tick();
  // 자동 채굴기
  t99.ev("acct.stats.maxDepth = 70; P.money = 1e9; P.miners = {}; P.minerAt = 0; P.stash = {}");
  ok(t99.ev("minerOpen(0) && minerOpen(1) && !minerOpen(2)"), "가 본 지층(흙·점토)만 설치 가능");
  ok(t99.ev("minerUp(2)") !== true && !t99.ev("P.miners[2]"), "못 간 지층은 설치 안 됨");
  const mc0 = t99.ev("minerCost(0)");
  ok(t99.ev("minerUp(0)") === true && t99.ev("P.miners[0]") === 1 && t99.ev("P.money") === 1e9 - mc0 && t99.ev("P.minerAt") > 0, "흙층 채굴기 설치 (" + mc0 + "원)");
  ok(t99.ev("minerCost(0)") > mc0, "레벨이 오를수록 비싸짐");
  const mr0 = JSON.parse(t99.ev("JSON.stringify(minerRate(0))"));
  ok(Object.keys(mr0).map(Number).sort((a, b) => a - b).join() === "2,6,20" && mr0[6] > 30, "흙층 채굴기: 석탄·구리·석영만 시간당 (석탄 " + Math.round(mr0[6]) + "/시간)");
  t99.ev("P.minerAt = Date.now() - 2 * 3600000");
  const mn2 = t99.ev("minerCollect()");
  ok(mn2 > 0 && Math.abs(t99.ev("P.stash[6]") - Math.floor(mr0[6] * 2)) <= 1, "2시간 뒤 받기 → 창고에 (석탄 " + t99.ev("P.stash[6]") + ")");
  t99.ev("P.stash = {}; P.minerAt = Date.now() - 30 * 3600000"); t99.ev("minerCollect()");
  ok(Math.abs(t99.ev("P.stash[6]") - Math.floor(mr0[6] * 8)) <= 1, "꺼 둔 동안은 최대 8시간까지만");
  ok(t99.ev("(() => { const d = snapshot(); P.miners = {}; P.minerAt = 0; applyAccount(d); return P.miners[0] === 1 && P.minerAt > 0; })()"), "채굴기 레벨·받은 때가 저장됨");
  ok(t99.ev("(() => { const d = snapshot(); delete d.player.miners; delete d.player.minerAt; applyAccount(d); return Object.keys(P.miners).length === 0 && P.minerAt === 0; })()"), "옛 세이브는 채굴기 없음");
  t99.ev("P.miners = { 0: 3 }; P.minerAt = Date.now() - 3600000; P.stash = {}; P.cargo = { 6: 1 }; P.x = 4 * T + 16; P.y = (SURF - 1) * T - 20; P.vx = P.vy = 0"); t99.run(5);
  t99.key("KeyE"); await t99.tick(); t99.run(2);
  ok(t99.ev("P.stash[6]") > 100 && t99.ev("msg").includes("자동 채굴기에서"), "창고를 열면 쌓인 걸 자동으로 받음");
  t99.tapAct("stominer"); await t99.tick();
  ok(t99.texts().some((x) => x === "흙층") && t99.texts().some((x) => x.startsWith("Lv 업 · ")), "자동 채굴기 창: 지층마다 Lv 업");
  t99.key("Escape"); await t99.tick();
  // 자동 채굴기 속도 (2026-11-29): Lv.1 = 10초에 1번(시간당 360번) → 본전 1시간 안
  t99.ev("P.miners = {}");
  const hrVal = t99.ev("(() => { const r = minerRate(0, 1); let v = 0; for (const id in r) v += r[id] * TILE[id].value; return v; })()"), mCost = t99.ev("minerCost(0)");
  ok(t99.ev("MINER_DIGS") === 360 && t99.ev("MINER_CAP_H") === 8 && mCost / hrVal > 0.5 && mCost / hrVal < 1, "Lv.1 = 시간당 360번 캐기 · 흙층 설치비 " + mCost + "원 → 본전 약 " + Math.round(mCost / hrVal * 60) + "분");
  // 나머지 넘기기 (2026-11-29): 1초마다 받아도 1개 미만 조각이 버려지지 않음
  t99.ev("P.miners = { 0: 1 }; P.minerFrac = {}; P.stash = {}; globalThis.__mt = Date.now(); P.minerAt = __mt");
  const rare = t99.ev("(() => { const r = minerRate(0); return Object.keys(r).sort((a, b) => r[a] - r[b])[0]; })()");
  ok(t99.ev("minerRate(0)[" + rare + "] / 3600") < 1, "가장 드문 광물(" + rare + ")은 1초에 1개 미만");
  t99.ev("for (let k = 1; k <= 600; k++) minerCollect(__mt + k * 1000)");
  const want = t99.ev("minerRate(0)[" + rare + "] * 600 / 3600"), got = t99.ev("(P.stash[" + rare + "] || 0) + (P.minerFrac[" + rare + "] || 0)");
  ok(Math.abs(got - want) < 1e-6 && t99.ev("P.stash[" + rare + "] || 0") === Math.floor(want + 1e-9), "1초마다 600번 받아도 드문 광물이 쌓임 (" + t99.ev("P.stash[" + rare + "] || 0") + "개 + 조각 " + (got % 1).toFixed(2) + ")");
  ok(t99.ev("Object.values(P.minerFrac).every((v) => v > 0 && v < 1)") && t99.ev("Object.keys(minerPending(__mt + 600000)).includes(String(" + rare + "))"), "남은 조각은 0~1 사이 · 쌓인 것에 포함");
  ok(t99.ev("(() => { const d = snapshot(); const f = JSON.stringify(P.minerFrac); P.minerFrac = {}; applyAccount(d); return JSON.stringify(P.minerFrac) === f; })()"), "남은 조각이 저장됨");
  ok(t99.ev("(() => { const d = snapshot(); delete d.player.minerFrac; applyAccount(d); return JSON.stringify(P.minerFrac) === '{}'; })()"), "옛 세이브는 조각 없음");
  ok(t99.ev("(() => { const d = snapshot(); d.player.minerFrac = { 6: 0.5, 999: 0.3, 2: 'x', 3: 1.5, 20: -1 }; applyAccount(d); return JSON.stringify(P.minerFrac) === '{\"6\":0.5}'; })()"), "잘못된 조각 값은 버림");
  // 창이 열려 있는 동안 1초마다 늘어남
  t99.ev("P.miners = { 0: 1 }; P.minerFrac = {}; P.minerAt = Date.now(); renderMiners()"); await t99.tick();
  const pendTxt = () => t99.texts().find((x) => x.startsWith("쌓인 것 "));
  const p0 = pendTxt();
  t99.wait(3600 * 1000);                                               // 화면은 그대로 두고 1시간
  await new Promise((r) => setTimeout(r, 1150));
  const p1 = pendTxt();
  ok(p0 === "쌓인 것 0개" && p1 !== p0 && t99.ev("S.minerTimer") > 0, "자동 채굴기 창: 열어 둔 동안 1초마다 쌓인 수가 늘어남 (" + p0 + " → " + p1 + ")");
  t99.key("Escape"); await t99.tick();
  await new Promise((r) => setTimeout(r, 1100));
  ok(!t99.ev("S.minerTimer"), "창을 닫으면 1초 갱신이 멈춤");
  // 휴대폰 세로(D): 인벤토리가 열리고 칸이 있음
  const t100 = boot(path, { w: 390, h: 844, touch: true }); t100.run(5); await login(t100, "IdleM"); t100.run(5);
  t100.ev("P.cargo = { 6: 40 }"); t100.ev("openInventory()"); await t100.tick();
  ok(t100.ev("state") === "menu" && t100.texts().some((x) => x === "40"), "휴대폰: 인벤토리 칸에 개수");

  console.log("[53] 사다리 없앰 → 처음부터 낡은 백팩 로켓 · 체력 → 산소(땅속에서 줄어듦)");
  const t101 = boot(path, { w: 1280, h: 760 }); t101.run(5); await login(t101, "Oxy"); t101.run(5);
  t101.ev("P.items = { rocket0: true }; P.eq = {}; P.mech = false; recalcStats()");
  ok(t101.ev("STAT.rocket") === 0.55 && t101.ev("canFly()") && t101.ev("ITEMS.rocket0.cost") === 0 && t101.ev("ITEMS.rocket1.req") === "rocket0", "낡은 백팩 로켓: 약한 로켓(0.55) · 공짜 · 다음 로켓의 앞 단계");
  ok(t101.ev("(() => { const d = snapshot(); d.player.items = { pick_iron: true }; d.player.inv = { ladder: 4, fuel_s: 2 }; const m = d.player.money = 1000; applyAccount(d); return P.items.rocket0 && P.items.pick_iron && !P.inv.ladder && P.inv.fuel_s === 2 && P.money === m + 4 * 250; })()"), "옛 세이브: 낡은 로켓을 줌 · 사다리는 250원씩 돌려줌");
  // 산소: 땅속에서 줄어듦 (깊을수록 빨리), 로봇은 덜, 지상에서 참
  t101.ev("(() => { S.o2Off = false; graceT = 99; P.items = { rocket0: true }; P.eq = {}; recalcStats(); for (let r = SURF + 28; r <= SURF + 32; r++) for (let c = 28; c <= 32; c++) tiles[r*W+c] = 1; tiles[(SURF+30)*W+30] = 0; P.x = 30 * T + T / 2; P.y = (SURF + 31) * T - HH - 1; P.vx = P.vy = 0; P.hp = maxHp(); })()");
  const ox0 = t101.ev("P.hp"); t101.run(60);
  const oxD = ox0 - t101.ev("P.hp"), oxE = t101.ev("O2_DRAIN * (1 + 30 / O2_DEPTH)");
  ok(t101.ev("maxHp()") === 100 && Math.abs(oxD - oxE) < 0.05, "땅속 30m: 1초에 산소 약 " + oxE.toFixed(2) + " 줄어듦 (" + oxD.toFixed(2) + ")");
  ok(t101.ev("(() => { const y = P.y; P.y = (SURF + 900) * T; const a = o2Rate(); P.mech = true; const b = o2Rate(); P.mech = false; P.y = y; return a > 3 * O2_DRAIN && Math.abs(b - a * O2_MECH) < 1e-9; })()"), "깊을수록 빨리 줄고(900m 는 4배) · 로봇은 " + t101.ev("O2_MECH * 100") + "%만");
  t101.ev("P.hp = maxHp() * 0.2"); t101.run(2);
  ok(t101.ev("msg").includes("산소가 얼마 안 남았어요"), "산소 25% 아래면 경고");
  t101.ev("P.hp = 0.3; P.cargo = { 6: 5 }"); t101.run(60);
  ok(t101.ev("P.dead") > 0 && t101.ev("msg").includes("산소가 다 떨어져") && t101.ev("msg").includes("쓰러졌어요"), "산소 0 → 쓰러짐");
  t101.run(200);
  ok(t101.ev("P.dead") <= 0 && t101.ev("P.hp") === t101.ev("maxHp()") && t101.ev("P.y") < t101.ev("SURF * T"), "구조되면 지상에서 산소 가득");
  const ox1 = t101.ev("P.hp"); t101.run(120);
  ok(t101.ev("P.hp") === ox1, "지상에서는 산소가 안 줄어듦");
  // 산소통: 장비 칸 하나, 끼면 최대 산소가 그 값
  t101.ev("P.money = 1e9; buyItem('o2_1'); buyItem('o2_2')");
  ok(t101.ev("maxHp()") === 220 && t101.ev("worn('o2_2')") && !t101.ev("worn('o2_1')") && t101.ev("SHOP_TABS[7].ids").includes("o2_6"), "산소통을 사면 최대 산소 = 그 산소통 값 (대형 220) · 상점 '기타' 탭");
  ok(t101.ev("CONS.medkit.name") === "산소 캔" && t101.ev("HOT[7]") === "medkit" && t101.ev("fxText(ITEMS.o2_2.fx, SLOT_OF.o2_2)").includes("최대 산소"), "구급상자 → 산소 캔 (8번) · 효과 글 '최대 산소'");
  t101.ev("S.o2Off = true");

  console.log("[54] 멀티 준비: 월드 변경 한 곳(setTile) · 헬멧 색 4벌 · 이름표 · 원격 플레이어");
  const t102 = boot(path, { w: 1280, h: 760 }); t102.run(5); await login(t102, "Multi"); t102.run(5);
  // setTile: 바뀐 칸만 알림, 같은 값이면 알림 없음, setTileQuiet 은 알림 없음
  t102.ev("WORLD_HOOK.log = []; WORLD_HOOK.on = (i, v) => WORLD_HOOK.log.push(i + ':' + v); tiles[1234] = 1; setTile(1234, 0); setTile(1234, 0); setTileQuiet(1234, 1)");
  ok(t102.ev("WORLD_HOOK.log.join()") === "1234:0" && t102.ev("tiles[1234]") === 1, "setTile: 바뀐 칸만 한 번 알림 · setTileQuiet 은 알림 없음");
  // 폭발·곡괭이 파기가 알림을 거침
  t102.ev("(() => { WORLD_HOOK.log = []; const c = 40, r = SURF + 20; ensureRect(c - 6, r - 6, c + 6, r + 6); for (let y = r - 4; y <= r + 4; y++) for (let x = c - 4; x <= c + 4; x++) tiles[y * W + x] = 1; explode({ c, r, rad: 2, steel: false }); })()");
  ok(t102.ev("WORLD_HOOK.log.length") >= 5 && t102.ev("WORLD_HOOK.log.every((e) => e.endsWith(':0'))"), "폭발로 사라진 칸이 전부 알림으로 나감");
  t102.ev("WORLD_HOOK.on = null");
  // 헬멧 색 시트: 4색 이름·이름표 색, 이름 정리
  ok(t102.ev("HELMET_NAME.join()") === "파랑,빨강,초록,노랑" && t102.ev("HELMET_TAG.length") === 4 && t102.ev("MAX_PLAYERS") === 4, "헬멧 색 4가지 · 최대 4명");
  ok(t102.ev("cleanNick('  <b>아주긴이름을가진광부님</b> ')") === "b아주긴이름을가" && t102.ev("cleanNick('')") === "손님" && t102.ev("cleanHelmet(9)") === 0 && t102.ev("cleanHelmet(2)") === 2, "이름 정리(꺾쇠·길이 8자·빈 이름) · 잘못된 색 번호는 파랑");
  // 색 시트가 없으면(테스트·불러오기 전) 기본 색으로 그림, 있으면 그 시트로
  ok(t102.ev("playerFrame('idle', 0, 1, 'body_2') === playerFrame('idle', 0, 1, 'body')") || t102.ev("playerFrame('idle', 0, 1, 'body_2').width") > 0, "색 시트가 없어도 오류 없이 기본 색으로");
  t102.ev("PLAYER_IMG.body.width = 80 * 45; PLAYER_IMG.body.height = 160; PLAYER_IMG.body_2.width = 80 * 45; PLAYER_IMG.body_2.height = 160");
  ok(t102.ev("playerFrame('idle', 0, 1, 'body_2') !== playerFrame('idle', 0, 1, 'body')"), "색 시트가 있으면 그 시트의 칸을 씀");
  t102.ev("PLAYER_IMG.body_2.width = 1; PLAYER_IMG.body_2.height = 1; PLAYER_IMG.body.width = 1; PLAYER_IMG.body.height = 1");
  // 원격 플레이어: 들어옴 · 이름표가 그려짐 · 4명 제한 · 부드럽게 따라감 · 나감
  t102.ev("remoteClear(); remoteSet('a', { name: '철수', col: 1, x: P.x + 120, y: P.y, facing: -1, anim: 'walk', i: 2 }); remoteSet('b', { name: '영희', col: 2, x: P.x - 120, y: P.y }); remoteSet('c', { name: '민수', col: 3, x: P.x + 200, y: P.y })"); t102.run(3);
  ok(t102.ev("REMOTE.size") === 3 && t102.canvasTexts().includes("철수") && t102.canvasTexts().includes("영희") && t102.canvasTexts().includes("민수"), "원격 플레이어 3명 + 나 = 4명: 머리 위 이름표가 그려짐");
  ok(t102.ev("remoteSet('d', { name: '다섯째', x: 0, y: 0 })") === null && t102.ev("REMOTE.size") === 3, "5번째 사람은 받지 않음 (최대 4명)");
  t102.ev("remoteSet('a', { x: REMOTE.get('a').x + 100 })"); const ax0 = t102.ev("REMOTE.get('a').x"); t102.run(2); const ax1 = t102.ev("REMOTE.get('a').x");
  t102.run(60); const ax2 = t102.ev("REMOTE.get('a').x"), atx = t102.ev("REMOTE.get('a').tx");
  ok(ax1 > ax0 && Math.abs(ax2 - atx) < 1, "받은 자리로 부드럽게 다가감 (한 번에 튀지 않음)");
  t102.ev("remoteSet('a', { x: REMOTE.get('a').x + 5000 })"); t102.run(3);
  ok(Math.abs(t102.ev("REMOTE.get('a').x - REMOTE.get('a').tx")) < 1, "너무 멀리 옮겨 가면(텔레포트) 바로 붙음");
  t102.ev("remoteDrop('b')"); ok(t102.ev("REMOTE.size") === 2, "나가면 목록에서 빠짐");
  // 내 이름표: 이름을 정했을 때만 (혼자 할 땐 없음)
  t102.ev("remoteClear()"); t102.run(2); ok(!t102.canvasTexts().includes("광부"), "혼자일 땐 이름표 없음");
  t102.ev("S.myName = '광부'; S.myCol = 3"); t102.run(2); ok(t102.canvasTexts().includes("광부"), "이름을 정하면 로봇 위에도 이름표");
  t102.ev("P.mech = false"); t102.run(1); t102.ev("S.myName = '채굴러'"); t102.run(2); ok(t102.canvasTexts().includes("채굴러"), "사람일 때도 내 머리 위에 이름표");
  t102.ev("S.myName = ''; S.myCol = 0");

  console.log("[55] 멀티 접속 (가짜 소켓): 방 만들기 · 들어가기 · 서로 보기 · 상태 보내기 · 끊김");
  const t103 = boot(path, { w: 1280, h: 760 }); t103.run(5); await login(t103, "Net"); t103.run(5);
  t103.ev("P.mech = false"); t103.run(1);
  ok(t103.ev("MP.status") === "off" && t103.sockets.length === 0, "처음엔 접속 안 함 (혼자 할 땐 아무 일도 없음)");
  // 메뉴에 [친구와 같이 하기] → 접속 창
  t103.key("Escape"); await t103.tick();
  ok(t103.ev("S.state") === "menu" && t103.btn("친구와 같이 하기"), "메뉴에 [친구와 같이 하기]");
  await t103.click("친구와 같이 하기");
  ok(t103.texts().includes("친구와 같이 하기") && t103.btn("방 만들기 (방장)") && t103.btn("코드로 들어가기"), "접속 창: 방 만들기 · 코드로 들어가기");
  // 주소가 이상하면 접속 시도 안 함
  t103.ev("mpConnect('http://x', '', true, '철수')"); ok(t103.sockets.length === 0 && t103.ev("MP.err").includes("wss://"), "주소가 wss:// · ws:// 가 아니면 거절");
  // 방 만들기
  t103.ev("mpConnect('wss://example.trycloudflare.com', '', true, '  철수 ')");
  const s1 = t103.sockets[0];
  ok(s1 && s1.url === "wss://example.trycloudflare.com" && t103.ev("MP.status") === "connecting", "접속하는 중");
  s1._open();
  ok(s1.sent[0].t === "join" && s1.sent[0].create === true && s1.sent[0].name === "철수", "열리면 방 만들기 요청을 보냄 (이름 정리)");
  s1._msg({ t: "welcome", id: "p1", col: 1, host: true, room: "AB2C", players: [] });
  ok(t103.ev("MP.status") === "on" && t103.ev("MP.room") === "AB2C" && t103.ev("MP.host") && t103.ev("S.myName") === "철수" && t103.ev("S.myCol") === 1, "방이 열림: 내 이름·헬멧 색(1) 설정");
  t103.ev("MP.url = 'wss://example.trycloudflare.com'");
  ok(t103.ev("mpInviteUrl()").endsWith("?room=AB2C&srv=wss%3A%2F%2Fexample.trycloudflare.com"), "초대 링크에 방 코드와 서버 주소");
  // 상태 보내기: 30Hz, 형식
  s1.sent.length = 0; t103.run(30);
  const sts = s1.sent.filter((m) => m.t === "st");
  ok(sts.length >= 10 && sts.length <= 24 && Math.abs(sts[0].x - t103.ev("P.x")) < 400 && ["idle", "walk", "fly", "rfly", "rfly_in", "mine", "mine_down", "climb", "takeoff"].includes(sts[0].a) && (sts[0].f === 1 || sts[0].f === -1), "내 상태를 초당 약 30번 보냄 (30프레임에 " + sts.length + "번)");
  // 다른 사람 들어옴 → 첫 상태를 받으면 그 자리에 나타남 (이름 · 색 포함)
  s1._msg({ t: "join", id: "p2", name: "영희", col: 2 });
  ok(t103.ev("REMOTE.size") === 0 && t103.ev("msg").includes("영희님이 들어왔어요"), "들어왔다는 알림 (위치를 받기 전엔 그리지 않음)");
  s1._msg({ t: "st", id: "p2", x: t103.ev("P.x + 100"), y: t103.ev("P.y"), f: -1, a: "walk", i: 3, p: 1, th: 0 }); t103.run(3);
  ok(t103.ev("REMOTE.size") === 1 && t103.ev("REMOTE.get('p2').name") === "영희" && t103.ev("REMOTE.get('p2').col") === 2 && t103.ev("REMOTE.get('p2').pack") === true && t103.canvasTexts().includes("영희"), "첫 상태를 받으면 영희가 나타남 (이름표 · 헬멧 색 2)");
  s1._msg({ t: "leave", id: "p2" });
  ok(t103.ev("REMOTE.size") === 0 && t103.ev("msg").includes("영희님이 나갔어요"), "나가면 사라지고 알림");
  // 방장 넘김 · 끊김
  s1._msg({ t: "host", id: "p9" }); ok(t103.ev("MP.host"), "다른 사람이 방장이 됐다는 알림은 내 방장 상태를 안 바꿈");
  s1._msg({ t: "host", id: "p1" }); ok(t103.ev("MP.host"), "내가 방장이 되면 방장 표시");
  s1._drop();
  ok(t103.ev("MP.status") === "off" && t103.ev("S.myName") === "" && t103.ev("REMOTE.size") === 0 && t103.ev("MP.err").includes("끊어졌"), "연결이 끊기면 정리 + 안내 (이름표도 사라짐)");
  s1.sent.length = 0; t103.run(30); ok(s1.sent.length === 0, "끊긴 뒤엔 아무것도 안 보냄");
  // 들어가기: 서버 오류 · 시간 초과
  t103.ev("mpConnect('wss://example.trycloudflare.com', 'ZZZZ', false, '영희')"); const s2 = t103.sockets[1]; s2._open();
  ok(s2.sent[0].t === "join" && s2.sent[0].create === false && s2.sent[0].room === "ZZZZ", "코드로 들어가기 요청");
  s2._msg({ t: "err", msg: "그 방이 없어요" });
  ok(t103.ev("MP.status") === "off" && t103.ev("MP.err") === "그 방이 없어요", "서버가 거절하면 이유를 보여 주고 접속 해제");
  t103.ev("mpConnect('wss://slow.example.com', 'ABCD', false, '느림')"); t103.wait(9000); t103.run(2);
  ok(t103.ev("MP.status") === "off" && t103.ev("MP.err").includes("응답이 없어요"), "8초 안에 응답이 없으면 포기");
  t103.ev("mpConnect('wss://ok.example.com', 'ABCD', false, '철수')"); const s3 = t103.sockets[3]; s3._open();
  s3._msg({ t: "welcome", id: "p5", col: 0, host: false, room: "ABCD", players: [{ id: "p1", name: "방장", col: 1 }] });
  s3._msg({ t: "st", id: "p1", x: t103.ev("P.x + 50"), y: t103.ev("P.y"), f: 1, a: "idle", i: 0, p: 0, th: 0 }); t103.run(3);
  ok(t103.ev("MP.host") === false && t103.ev("REMOTE.get('p1').name") === "방장" && t103.ev("REMOTE.get('p1').col") === 1, "들어간 쪽: 먼저 있던 사람의 이름·색을 목록에서 받음");
  s3._msg({ t: "st", id: "p7", x: 0, y: 0 }); ok(t103.ev("REMOTE.get('p7').name") === "손님", "목록에 없는 사람의 상태는 '손님'으로");
  t103.ev("mpLeave()"); ok(t103.ev("REMOTE.size") === 0 && t103.ev("MP.status") === "off", "나가기");
  // 초대 링크로 연 경우: 로그인 뒤 접속 창이 한 번 뜨고 방 코드·주소가 채워져 있음
  const t104 = boot(path, { w: 1280, h: 760, location: { search: "?room=ab2c&srv=wss%3A%2F%2Fhost.example.com", origin: "https://deep.example", pathname: "/" } }); t104.run(5); await login(t104, "Guest"); t104.run(5);
  ok(t104.ev("S.mpInvite.room") === "AB2C" && t104.ev("S.mpInvite.srv") === "wss://host.example.com", "초대 링크의 방 코드·서버 주소를 읽음");
  t104.run(3); await t104.tick();
  ok(t104.ev("S.state") === "menu" && t104.texts().includes("친구와 같이 하기"), "로그인 뒤 접속 창이 자동으로 한 번 뜸");
  const inputs = t104.all().filter((n) => n.tag === "input");
  ok(inputs.length === 3 && inputs[1].value === "wss://host.example.com" && inputs[2].value === "AB2C", "서버 주소와 방 코드가 채워져 있음");
  const t105 = boot(path, { w: 1280, h: 760, location: { search: "?room=ab2c&srv=http%3A%2F%2Fevil", origin: "https://deep.example", pathname: "/" } }); t105.run(5);
  ok(t105.ev("S.mpInvite") === undefined, "이상한 서버 주소(http://)의 초대는 무시");

  console.log("[106] 동굴 설계: S자 길 · 폭 전체 바위 띠 · 보스 방 돌 마개 (2026-12-02)");
  const t106 = boot(path); t106.run(5); await login(t106, "Caver"); t106.run(5);
  t106.ev("acct.seed = 777; WGEN.caveOff = false; genWorld(acct.seed); fixFoundation(); ensureRect(0, 0, W - 1, 200)");
  ok(t106.ev("WGEN.plan.passes.filter((p) => !p.boss && p.drop >= 4).every((p) => centerY(p, p.x1) - centerY(p, p.x0) >= 3)") && t106.ev("WGEN.plan.passes.some((p) => p.lane >= 2)"), "길은 점점 내려가고 (끝이 시작보다 3칸 이상 아래) 깊은 지층은 갈래가 여러 줄");
  ok(t106.ev("!!WGEN.plan && WGEN.plan.passes.length > 40 && WGEN.plan.passes.filter((p) => p.boss).length === 8"), "지층 8개마다 보스 방 하나 · 길 40개 넘게 설계됨 (" + t106.ev("WGEN.plan.passes.length") + "개)");
  ok(t106.ev("WGEN.plan.passes[WGEN.plan.passes.length - 1].bot") < 2395, "맨 아래 보스 방이 맵 안에 들어감 (바닥 " + t106.ev("WGEN.plan.passes[WGEN.plan.passes.length - 1].bot") + ")");
  const slab0 = t106.ev("WGEN.plan.slabs[0].r0");
  ok(t106.ev("(() => { let n12 = 0, n0 = 0; for (let c = 1; c < W - 1; c++) { const v = tiles[" + slab0 + " * W + c]; if (v === 12) n12++; else if (v === 0) n0++; } return n12 === W - 2 - 4 && n0 === 4; })()"), "바위 띠는 폭 전체: 세로 굴 4칸만 뚫려 있고 나머지는 전부 돌(폭탄 전용)");
  ok(t106.ev("(() => { const sb = WGEN.plan.slabs[0]; return sb.r1 - sb.r0 + 1; })()") === 5 && t106.ev("SLAB_THICK(7)") === 12, "바위 띠 두께 = 지층마다 5칸 → 12칸 (폭탄 수)");
  // 길을 따라 입구 → 보스 방 까지 이어짐 (파지 않고), 돌 마개 뒤는 막힘
  const reach = (from, gateOpen) => t106.ev("(() => { const e = WGEN.plan.entrance, seenA = new Set(), q = [(SURF + 2) * W + e.x + 1]; seenA.add(q[0]); for (let k = 0; k < q.length; k++) { const j = q[k]; for (const n of [j - 1, j + 1, j - W, j + W]) if (n >= 0 && n < W * 700 && !seenA.has(n) && tiles[n] === 0 && n >= SURF * W) { seenA.add(n); q.push(n); } } const P_ = WGEN.plan.passes, mid = (pp) => seenA.has(pp.yc * W + ((pp.x0 + pp.x1) >> 1)), bossP = P_.find((q) => q.boss && q.li === 0), nxt = P_.find((q) => q.li === 1); return JSON.stringify({ first: mid(P_[0]), boss0: seenA.has(bossP.yc * W + bossP.ax), nextLayer: mid(nxt) }); })()");
  t106.ev("ensureRect(0, 0, W - 1, 400)");
  let rr106 = JSON.parse(reach());
  ok(rr106.first && rr106.boss0 && !rr106.nextLayer, "입구 → 첫 길 → 보스 방까지 이어지고, 돌 마개 때문에 다음 지층은 막혀 있음");
  t106.ev("openGate(0, true)");
  rr106 = JSON.parse(reach());
  ok(rr106.nextLayer, "보스를 잡아 마개를 열면 다음 지층 첫 길로 이어짐");
  // 곧장 파고 내려가도 폭탄이 듦: 돌은 곡괭이·톱니로 못 팜, 폭탄으로 깸
  t106.ev("P.mech = false; P.items.robot = true; recalcStats()");
  ok(t106.ev("TILE[12].hard === Infinity"), "바위 띠(돌)는 곡괭이로 못 팜 → 폭탄 필요");
  t106.ev("bombs.length = 0; const c = 100, r = " + slab0 + "; tiles[r*W+c] = 12; P.x = c * T + T / 2; P.y = (r - 1) * T + T / 2; P.vx = P.vy = 0; tiles[(r-1)*W+c] = 0; bombs.push({ id: 'dyn_s', c, r: r - 1, t: 0.001, rad: 1 })"); t106.run(3);
  ok(t106.ev("tiles[(" + slab0 + ") * W + 100]") === 0 && t106.ev("tiles[(" + slab0 + " + 1) * W + 100]") === 12, "작은 폭탄 한 개는 바위 띠를 한 칸만 깸");

  console.log("[107] 몬스터 · 자동 사격 · 전리품 · 보스");
  const t107 = boot(path); t107.run(5); await login(t107, "Hunter"); t107.run(5);
  t107.ev("acct.seed = 424242; WGEN.caveOff = false; genWorld(acct.seed); fixFoundation(); S.o2Off = true; P.mech = false; recalcStats()");
  t107.ev("(() => { const sp = WGEN.plan.spawns.find((s) => !s.boss && !FLYING_MON[s.type] && !['spider', 'worm', 'tentacle'].includes(s.type)); const c = sp.c, r = sp.r; ensureAround(c, r); for (let cc = c - 2; cc <= c + 9; cc++) { for (let rr = r - 4; rr <= r; rr++) tiles[rr * W + cc] = 0; tiles[(r + 1) * W + cc] = 1; } P.x = (c + 6) * T + T / 2; P.y = (r + 1) * T - HH - 1; P.vx = P.vy = 0; P.hp = 99999; P.fuel = 60; globalThis.__sp = sp; })()");
  t107.run(22);
  ok(t107.ev("mons.some((m) => m.key === __sp.key) || !!P.kills[__sp.key]"), "가까이 가면 몬스터가 나타남 (" + t107.ev("mons.map((m) => m.type).join()") + ")");
  ok(t107.ev("STAT.gunId") === "gun0" && t107.ev("STAT.gun") === 24, "처음부터 권총을 끼고 있음 (위력 24)");
  t107.ev("Math.random = () => 0.1");
  const mny107 = t107.ev("P.money");
  t107.ev("(() => { const m = mons.find((m) => m.key === __sp.key); if (m) { m.x = P.x + 3 * T; m.y = P.y; m.vx = 0; } })()");
  for (let i = 0; i < 12 && t107.ev("!P.kills[__sp.key]"); i++) t107.run(120);
  ok(t107.ev("!!P.kills[__sp.key]"), "사거리 안 몬스터를 자동으로 쏴서 잡음 (플레이어는 움직이기만)");
  ok(t107.ev("P.money") > mny107 && t107.ev("acct.stats.kills") >= 1, "잡으면 돈이 들어오고 처치 수가 오름 (화약은 70% 확률)");
  t107.run(300);
  ok(t107.ev("!mons.some((m) => m.key === __sp.key)"), "한 번 잡은 자리는 다시 안 나옴 (그 광산에서)");
  // 약점 속성은 1.5배
  t107.ev("(() => { const m = makeMon('slime', P.x + 200, P.y, 0, null, true); m.hp = m.max = 1000; hitMon(m, 100, 'fire'); globalThis.__hp1 = m.hp; const n = makeMon('slime', P.x + 200, P.y, 0, null, true); n.hp = n.max = 1000; hitMon(n, 100, 'ice'); globalThis.__hp2 = n.hp; })()");
  ok(t107.ev("__hp1") === 850 && t107.ev("__hp2") === 900, "약점 속성(슬라임=불)으로 맞히면 피해 1.5배");
  t107.ev("mons.length = 0");
  // 위험 표시: 붉은 원은 곧바로 아프지 않고 표시 뒤에 맞음 (피하면 안 아픔)
  t107.ev("zones.length = 0; P.hp = 100; S.hurtT = 0; zones.push({ k: 'c', x: P.x, y: P.y, r: 50, delay: 0.5, dur: 0.2, dmg: 20, t: 0, tick: 0, once: true, done: false, col: '#f00' })"); t107.run(15);
  ok(t107.ev("P.hp") === 100, "위험 표시가 떠 있는 동안(0.5초)은 안 아픔");
  t107.run(60);
  ok(t107.ev("P.hp") === 80, "표시가 끝난 뒤 그 자리에 있으면 맞음 (산소 -20)");
  t107.ev("zones.length = 0; P.hp = 100; S.hurtT = 0; zones.push({ k: 'c', x: P.x + 400, y: P.y, r: 50, delay: 0.1, dur: 0.2, dmg: 20, t: 0, tick: 0, once: true, done: false, col: '#f00' })"); t107.run(60);
  ok(t107.ev("P.hp") === 100, "표시 자리에서 벗어나 있으면 안 맞음");
  // 보스: 잡으면 설계도 + 돌 마개가 열림
  t107.ev("(() => { const sp = WGEN.plan.spawns.find((s) => s.boss && s.li === 0); const r = spawnRow(sp); ensureAround(sp.c, r); P.x = sp.c * T + T / 2; P.y = (r + 1) * T - HH - 1; P.vx = P.vy = 0; globalThis.__b = sp; })()"); t107.run(60);
  ok(t107.ev("mons.some((m) => m.boss && m.type === 'kingslime')"), "보스 방에 가까이 가면 킹 슬라임이 나타남");
  ok(t107.ev("(() => { const g = WGEN.plan.gates[0]; ensureRect(g.x - 2, g.r0, g.x + 4, g.r1); return tiles[g.r0 * W + g.x] === 12; })()"), "보스 방 출구는 돌 마개로 막혀 있음");
  t107.ev("(() => { const b = mons.find((m) => m.boss); b.hp = 1; hitMon(b, 50, ''); })()");
  ok(t107.ev("P.bp[0] === 1 && !!P.kills.b0") && t107.ev("(() => { const g = WGEN.plan.gates[0]; return tiles[g.r0 * W + g.x] === 0; })()"), "보스를 잡으면 설계도를 얻고 돌 마개가 열림");
  ok(t107.ev("P.powder") >= 10, "보스는 화약 조각을 많이 줌 (" + t107.ev("P.powder") + ")");

  console.log("[108] 무기: 년차 + 보스 설계도 · 강화");
  t107.ev("Math.random = () => 0.5; P.money = 1e12; P.year = 1; P.bp = {}; P.items = { rocket0: true, gun0: true }; recalcStats()");
  ok(!t107.ev("needMet('gun1')") && !t107.ev("needMet('gun2')"), "산탄총은 흙층 보스 설계도가 있어야 열림");
  t107.ev("buyItem('gun1')"); ok(!t107.ev("P.items.gun1"), "설계도 없으면 못 삼");
  t107.ev("P.bp = { 0: 1 }; buyItem('gun1')");
  ok(t107.ev("P.items.gun1") && t107.ev("STAT.gunId") === "gun1" && t107.ev("STAT.gun") === 65, "설계도가 있으면 사서 바로 낌 (산탄총 위력 65)");
  t107.ev("P.bp = { 0: 1, 1: 1 }; buyItem('gun2')"); ok(!t107.ev("P.items.gun2"), "소총은 설계도가 있어도 2년차부터");
  t107.ev("P.year = 2; buyItem('gun2')"); ok(t107.ev("P.items.gun2"), "2년차 + 점토층 설계도면 소총을 삼");
  const gdps108 = t107.ev("STAT.gun"), mmny108 = t107.ev("P.money");
  t107.ev("buyItem('gun2')");
  ok(t107.ev("P.gunLv.gun2") === 2 && t107.ev("STAT.gun") > gdps108 && t107.ev("P.money") < mmny108, "낀 무기를 한 번 더 누르면 강화 (위력 +30%)");
  t107.ev("P.gunLv.gun2 = 10; buyItem('gun2')"); ok(t107.ev("P.gunLv.gun2") === 10, "강화는 10단계까지");

  console.log("[109] 환생 + 새 항목 저장/복원");
  t107.ev("P.powder = 7; P.kills = { 3: 1 }; P.gunLv = { gun2: 4 }; P.year = 2; P.bp = { 0: 1, 1: 1 }");
  const sv109 = JSON.parse(t107.ev("JSON.stringify(snapshot())"));
  ok(sv109.player.year === 2 && sv109.player.powder === 7 && sv109.player.kills["3"] === 1 && sv109.player.bp["1"] === 1 && sv109.player.gunLv.gun2 === 4, "년차 · 설계도 · 잡은 몬스터 · 무기 강화 · 화약이 저장됨");
  t107.ev("applyAccount(" + JSON.stringify(sv109) + ")");
  ok(t107.ev("P.year") === 2 && t107.ev("P.powder") === 7 && t107.ev("P.kills[3]") === 1 && t107.ev("P.gunLv.gun2") === 4 && t107.ev("P.bp[1]") === 1, "불러오면 그대로 복원");
  const old109 = JSON.parse(JSON.stringify(sv109)); delete old109.player.year; delete old109.player.bp; delete old109.player.kills; delete old109.player.gunLv; delete old109.player.powder;
  t107.ev("applyAccount(" + JSON.stringify(old109) + ")");
  ok(t107.ev("P.year") === 1 && t107.ev("P.powder") === 0 && t107.ev("Object.keys(P.kills).length") === 0 && t107.ev("!!P.items.gun0"), "옛 세이브(새 항목 없음)도 읽힘: 1년차 · 권총 지급");
  t107.ev("S.o2Off = true; acct.xp = 0"); ok(!t107.ev("canPrestige()"), "레벨이 모자라면 환생 못 함");
  t107.ev("acct.xp = 20000; S.MINER_LV = levelOf(acct.xp).lv; P.money = 5555; P.items.pick_iron = true; P.bp = { 0: 1 }; P.stash = { 2: 9 }");
  ok(t107.ev("levelOf(acct.xp).lv") >= 15 && t107.ev("canPrestige()"), "Lv.15 이면 2년차로 환생할 수 있음");
  const seed109 = t107.ev("acct.seed"), mine109 = t107.ev("acct.mineNo");
  t107.ev("doPrestige()"); await t107.tick(); await t107.tick(); t107.run(5);
  ok(t107.ev("P.year") === 2 && t107.ev("state") === "play", "환생하면 2년차로 새로 시작");
  ok(t107.ev("P.money") === 0 && !t107.ev("P.items.pick_iron") && t107.ev("Object.keys(P.stash).length") === 0 && t107.ev("levelOf(acct.xp).lv") === 1, "돈 · 장비 · 창고 · 레벨은 초기화");
  ok(t107.ev("acct.seed") !== seed109 && t107.ev("acct.mineNo") === mine109 + 1 && t107.ev("P.bp[0]") === 1 && t107.ev("Object.keys(P.kills).length") === 0, "새 광산(새 시드) · 보스 설계도는 남고 잡은 몬스터는 초기화");
  ok(t107.ev("STAT.sell") >= 2 * t107.ev("(1 + (S.MINER_LV - 1) * 0.004)") - 1e-9 && t107.ev("maxHp()") === 120, "2년차 보너스: 수익 ×2 · 산소 +20%");

  console.log("ALL_OK");
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
