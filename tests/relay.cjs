// 중계 서버(server/relay.mjs) 테스트: 진짜 서버를 띄우고 Node 의 WebSocket 클라이언트로 접속해 봄
const ok = (c, m) => { if (!c) throw new Error("ASSERT FAILED: " + m); console.log("  ok -", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function client(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + port), msgs = [];
    const c = {
      ws, msgs, closed: false,
      send: (o) => ws.send(typeof o === "string" ? o : JSON.stringify(o)),
      // 조건에 맞는 메시지가 올 때까지 기다림(이미 온 것 포함)
      wait: async (pred, ms = 1500) => { const t0 = Date.now(); for (;;) { const m = msgs.find(pred); if (m) return m; if (Date.now() - t0 > ms) return null; await sleep(5); } },
      count: (pred) => msgs.filter(pred).length,
    };
    ws.onmessage = (e) => msgs.push(JSON.parse(e.data));
    ws.onclose = () => { c.closed = true; };
    ws.onopen = () => resolve(c);
    ws.onerror = () => reject(new Error("접속 실패"));
  });
}

(async () => {
  const { startRelay, cleanNick, cleanRoom, MAX_PLAYERS } = await import("../server/relay.mjs");
  const R = await startRelay({ port: 0, host: "127.0.0.1" });
  const port = R.port;
  console.log("[R1] 중계 서버: 방 · 입장 · 상태 전달");

  const res = await fetch("http://127.0.0.1:" + port + "/"); const body = await res.text();
  ok(res.status === 200 && body.includes("Deep Digger relay OK"), "주소를 열면 '중계 서버 OK' (터널이 잘 이어졌는지 확인용)");
  ok(MAX_PLAYERS === 4 && cleanNick("  <b>아주긴이름을가진광부님</b> ") === "b아주긴이름을가" && cleanNick("") === "손님" && cleanRoom("ab-c d9z!") === "ABCD", "이름 정리 · 방 코드 정리");

  const a = await client(port);
  a.send({ t: "join", create: true, name: "철수", col: 2 });
  const wa = await a.wait((m) => m.t === "welcome");
  ok(wa && wa.host === true && wa.room.length === 4 && /^[A-HJKMNP-Z2-9]{4}$/.test(wa.room) && wa.col === 2 && wa.players.length === 0, "방 만들기: 방장 · 4글자 코드(헷갈리는 글자 없음) · 원하는 헬멧 색(2) 받음");
  const code = wa.room;

  const b = await client(port);
  b.send({ t: "join", room: code.toLowerCase(), name: "영희", col: 2 });
  const wb = await b.wait((m) => m.t === "welcome");
  ok(wb && wb.host === false && wb.room === code && wb.col === 0 && wb.players.length === 1 && wb.players[0].name === "철수" && wb.players[0].col === 2, "코드로 들어가기(소문자도 됨): 이미 쓰는 색(2)이면 비는 가장 작은 색(0) · 먼저 있던 사람 목록");
  const ja = await a.wait((m) => m.t === "join");
  ok(ja && ja.name === "영희" && ja.col === 0 && ja.id === wb.id, "먼저 있던 사람에게 '들어왔어요' 알림");

  a.send({ t: "st", x: 123.4, y: 567, f: -1, a: "walk", i: 3, p: 1, th: 0 });
  const sb = await b.wait((m) => m.t === "st");
  ok(sb && sb.id === wa.id && sb.x === 123.4 && sb.y === 567 && sb.f === -1 && sb.a === "walk" && sb.i === 3 && sb.p === 1 && sb.th === 0, "내 상태가 다른 사람에게 전달 (id 는 서버가 붙임)");
  await sleep(50);
  ok(a.count((m) => m.t === "st") === 0, "내 상태는 나에게 돌아오지 않음");
  a.send({ t: "st", id: "p999", x: 1e12, y: "abc", f: 5, a: "<script>", i: -4, p: 0, th: 1 });
  const sb2 = await b.wait((m) => m.t === "st" && m.th === 1);
  ok(sb2 && sb2.id === wa.id && sb2.x === 1e6 && sb2.y === 0 && sb2.f === 1 && sb2.a === "idle" && sb2.i === 0, "엉뚱한 값은 서버가 걸러냄 (남의 id 사칭 · 범위 밖 · 이상한 동작 이름)");

  console.log("[R2] 방 규칙: 가득 참 · 없는 방 · 겹치는 코드 · 나감");
  const c = await client(port); c.send({ t: "join", room: code, name: "민수" }); const wc = await c.wait((m) => m.t === "welcome");
  const d = await client(port); d.send({ t: "join", room: code, name: "지수" }); const wd = await d.wait((m) => m.t === "welcome");
  ok(wc && wd && new Set([wa.col, wb.col, wc.col, wd.col]).size === 4, "4명이 서로 다른 헬멧 색");
  const e = await client(port); e.send({ t: "join", room: code, name: "다섯째" });
  const ee = await e.wait((m) => m.t === "err");
  ok(ee && ee.msg.includes("가득") && !e.msgs.some((m) => m.t === "welcome"), "5번째 사람은 거절 (최대 4명)");
  const f = await client(port); f.send({ t: "join", room: "ZZZZ", name: "길손" });
  ok((await f.wait((m) => m.t === "err")).msg.includes("방이 없어요"), "없는 방 코드는 안내와 함께 거절");
  const g = await client(port); g.send({ t: "join", create: true, room: code, name: "도둑" });
  ok((await g.wait((m) => m.t === "err")).msg.includes("이미 있어요"), "이미 있는 코드로 방을 또 만들 수 없음");
  g.send({ t: "join", create: true, name: "새방장" });
  const wg = await g.wait((m) => m.t === "welcome");
  ok(wg && wg.room !== code && wg.host, "코드를 안 주면 서버가 새 코드를 뽑아 줌");
  await g.ws.close(); await sleep(60);
  ok(!R.rooms.has(wg.room), "방이 비면 사라짐");

  a.ws.close();                                                            // 방장이 나감
  const la = await b.wait((m) => m.t === "leave" && m.id === wa.id);
  ok(la && b.msgs.some((m) => m.t === "host") && R.rooms.get(code).host === wb.id, "방장이 나가면 알림 + 다음 사람이 방장");
  const h = await client(port); h.send({ t: "join", room: code, name: "새얼굴", col: 2 });
  const wh = await h.wait((m) => m.t === "welcome");
  ok(wh && wh.col === 2 && wh.players.length === 3, "자리가 비면 다시 들어올 수 있음 · 비어 있는 색(2)을 받음");

  console.log("[R3] 튼튼함: 이상한 입력 · 너무 잦은 입력");
  const x = await client(port); x.send("이건 JSON 이 아님"); x.send("[1,2]"); x.send("null"); x.send({ t: "st", x: 1 });   // 방에 들어가기 전에 상태를 보냄
  x.send({ t: "join", room: code, name: "<b>" + "가".repeat(40) + "</b>" });
  const ex = await x.wait((m) => m.t === "err");
  ok(ex && ex.msg.includes("가득"), "깨진 입력이 와도 서버는 멀쩡 (방이 가득 차서 거절)");
  await d.ws.close(); await sleep(60);
  x.send({ t: "join", room: code, name: "<b>" + "가".repeat(40) + "</b>" });
  const wx = await x.wait((m) => m.t === "welcome");
  ok(wx && c.msgs.some((m) => m.t === "join" && m.name === "b가가가가가가가"), "이름의 꺾쇠·길이 정리 (8자)");
  const before = c.count((m) => m.t === "st");
  for (let i = 0; i < 400; i++) x.send({ t: "st", x: i, y: 0, f: 1, a: "idle", i: 0 });
  await sleep(400);
  const got = c.count((m) => m.t === "st") - before;
  ok(got > 0 && got < 400, "한꺼번에 400개를 보내도 일부만 전달(초당 한도) — 서버는 살아 있음 (" + got + "개)");
  const big = await client(port); big.send({ t: "join", room: code, name: "큰값" }); await big.wait((m) => m.t === "err" || m.t === "welcome");
  const y = await client(port); y.ws.send("x".repeat(20000)); await sleep(150);
  ok(y.closed, "너무 큰 메시지(16KB 초과)는 연결을 끊음");
  const ok2 = await fetch("http://127.0.0.1:" + port + "/"); ok(ok2.status === 200, "그래도 서버는 계속 응답");

  for (const q of [b, c, h, x, big]) q.ws.close();
  await sleep(80);
  ok(R.rooms.size === 0, "모두 나가면 방이 하나도 안 남음");
  await R.close();
  console.log("RELAY_OK");
  process.exit(0);
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
