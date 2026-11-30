// Deep Digger 멀티플레이 중계 서버 (방장 컴퓨터에서 실행) — 외부 패키지 없이 Node 기본 기능만 씀.
//   실행:  npm run relay          (기본 포트 8787, PORT=1234 로 바꿈)
//   방 만들기·참가·상태 전달만 하고, 게임 규칙은 모름(각자 브라우저가 계산). 친구끼리 쓰는 용도.
//   인터넷 접속은 Cloudflare Tunnel 로 wss:// 주소를 열어서 (docs/multiplayer-host.md)
//
// 메시지(JSON, 한 줄 한 객체):
//   클라 → 서버  {t:"join", room, name, col, create}   방 만들기(create:true) / 들어가기
//               {t:"st", x, y, f, a, i, p, th}        내 상태 (위치·방향·동작·칸·로켓 착장·분사)
//   서버 → 클라  {t:"welcome", id, col, host, room, players:[{id,name,col}]}
//               {t:"join", id, name, col} · {t:"leave", id} · {t:"st", id, ...} · {t:"err", msg}
import http from "node:http";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";

export const MAX_PLAYERS = 4;
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_FRAME = 16 * 1024;            // 한 메시지 최대 크기
const MAX_BUFFER = 64 * 1024;           // 받는 중인 조각 최대
const RATE = 60;                        // 초당 받는 메시지 한도 (넘으면 버림, 오래 넘으면 끊음)
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // 헷갈리는 글자(0 O 1 I L) 뺌

const num = (v, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0; };
export const cleanNick = (s) => Array.from(String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim()).slice(0, 8).join("") || "손님";
export const cleanRoom = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);

// ---- WebSocket 프레임 ----
function frame(op, payload) {
  const len = payload.length;
  const head = len < 126 ? Buffer.from([0x80 | op, len]) : Buffer.from([0x80 | op, 126, len >> 8, len & 255]);
  return Buffer.concat([head, payload]);
}

export function startRelay({ port = 8787, host = "0.0.0.0", origins = (process.env.ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean), log = () => {} } = {}) {
  const rooms = new Map();              // 코드 → { code, host: id, players: Map(id → conn) }
  let nextId = 1;
  const socks = new Set();              // 방에 못 들어간 연결까지 포함한 모든 웹소켓 (닫을 때 정리)

  const server = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("Deep Digger relay OK\n방 " + rooms.size + "개 · 접속 " + [...rooms.values()].reduce((a, r) => a + r.players.size, 0) + "명\n");
  });

  server.on("upgrade", (req, socket) => {
    const key = req.headers["sec-websocket-key"];
    if (!key || String(req.headers.upgrade).toLowerCase() !== "websocket") { socket.destroy(); return; }
    if (origins.length && !origins.includes(req.headers.origin || "")) { socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); socket.destroy(); return; }
    const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
    socket.setNoDelay(true);
    attach(socket);
  });

  function attach(socket) {
    const c = { socket, id: "", room: null, name: "", col: 0, alive: true, buf: Buffer.alloc(0), frag: null, tokens: RATE, at: Date.now(), over: 0 };
    const send = (obj) => { if (socket.destroyed) return; if (obj.t === "st" && socket.writableLength > 256 * 1024) return; socket.write(frame(1, Buffer.from(JSON.stringify(obj)))); };
    c.send = send;
    socket.on("data", (d) => {
      c.buf = Buffer.concat([c.buf, d]);
      if (c.buf.length > MAX_BUFFER) return close(1009);
      for (;;) {
        const f = parse(c); if (f === null) break; if (f === false) return close(1002);
        handleFrame(c, f);
        if (socket.destroyed) return;
      }
    });
    socks.add(socket); socket.on("close", () => { socks.delete(socket); leave(c); });
    socket.on("error", () => leave(c));
    function close(code = 1000) { try { socket.write(frame(8, Buffer.from([code >> 8, code & 255]))); } catch {} socket.destroy(); }
    c.close = close;
  }

  // 받은 바이트에서 프레임 하나 꺼냄: 모자라면 null, 잘못되면 false
  function parse(c) {
    const b = c.buf; if (b.length < 2) return null;
    const op = b[0] & 15, fin = (b[0] & 128) !== 0, masked = (b[1] & 128) !== 0; let len = b[1] & 127, p = 2;
    if (!masked) return false;                               // 브라우저는 항상 마스크해서 보냄
    if (len === 126) { if (b.length < 4) return null; len = b.readUInt16BE(2); p = 4; }
    else if (len === 127) return false;                      // 64비트 길이는 안 받음
    if (len > MAX_FRAME) return false;
    if (b.length < p + 4 + len) return null;
    const mask = b.subarray(p, p + 4), data = Buffer.from(b.subarray(p + 4, p + 4 + len));
    for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
    c.buf = b.subarray(p + 4 + len);
    return { op, fin, data };
  }

  function handleFrame(c, f) {
    if (f.op === 8) return c.close(1000);
    if (f.op === 9) return c.socket.write(frame(10, f.data));          // ping → pong
    if (f.op === 10) { c.alive = true; return; }
    if (f.op === 1 || f.op === 0) {                                     // 글자 (조각이면 이어 붙임)
      c.frag = f.op === 1 ? f.data : Buffer.concat([c.frag || Buffer.alloc(0), f.data]);
      if (c.frag.length > MAX_FRAME) return c.close(1009);
      if (!f.fin) return;
      const text = c.frag.toString("utf8"); c.frag = null;
      const now = Date.now(); c.tokens = Math.min(RATE, c.tokens + (now - c.at) * RATE / 1000); c.at = now;   // 초당 RATE 개씩 채워짐
      if (--c.tokens < 0) { if (++c.over > RATE * 5) c.close(1008); return; }   // 너무 잦음: 버림
      let m; try { m = JSON.parse(text); } catch { return; }
      if (m && typeof m === "object") onMessage(c, m);
    }
  }

  function onMessage(c, m) {
    if (m.t === "join") return join(c, m);
    if (!c.room) return;
    if (m.t === "st") {
      const out = { t: "st", id: c.id, x: num(m.x, -1e6, 1e6), y: num(m.y, -1e6, 1e6), f: m.f < 0 ? -1 : 1, a: /^[a-z_]{1,16}$/.test(m.a) ? m.a : "idle", i: num(m.i, 0, 999) | 0, p: m.p ? 1 : 0, th: m.th ? 1 : 0 };
      for (const o of c.room.players.values()) if (o !== c) o.send(out);
    }
  }

  function join(c, m) {
    if (c.room) return c.send({ t: "err", msg: "이미 방에 있어요" });
    const code = cleanRoom(m.room);
    if (m.create) {
      let k = code;
      if (k.length !== 4 || rooms.has(k)) {                              // 코드가 없거나 겹치면 새로 뽑음
        if (code.length === 4 && rooms.has(code)) return c.send({ t: "err", msg: "그 방 코드는 이미 있어요" });
        do { k = Array.from({ length: 4 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join(""); } while (rooms.has(k));
      }
      rooms.set(k, { code: k, host: null, players: new Map() });
      return enter(c, rooms.get(k), m, true);
    }
    const room = rooms.get(code);
    if (!room) return c.send({ t: "err", msg: "그 방이 없어요. 방장이 방을 열었는지, 코드가 맞는지 확인하세요" });
    if (room.players.size >= MAX_PLAYERS) return c.send({ t: "err", msg: "방이 가득 찼어요 (최대 " + MAX_PLAYERS + "명)" });
    enter(c, room, m, false);
  }

  function enter(c, room, m, isHost) {
    const used = new Set([...room.players.values()].map((p) => p.col));
    let col = Number.isInteger(m.col) && m.col >= 0 && m.col < MAX_PLAYERS && !used.has(m.col) ? m.col : -1;
    if (col < 0) for (col = 0; used.has(col); col++);
    c.id = "p" + nextId++; c.name = cleanNick(m.name); c.col = col; c.room = room;
    if (isHost) room.host = c.id;
    const players = [...room.players.values()].map((p) => ({ id: p.id, name: p.name, col: p.col }));
    room.players.set(c.id, c);
    c.send({ t: "welcome", id: c.id, col, host: room.host === c.id, room: room.code, players });
    for (const o of room.players.values()) if (o !== c) o.send({ t: "join", id: c.id, name: c.name, col });
    log("입장", room.code, c.name, room.players.size + "명");
  }

  function leave(c) {
    const room = c.room; if (!room) return; c.room = null;
    room.players.delete(c.id);
    for (const o of room.players.values()) o.send({ t: "leave", id: c.id });
    if (room.host === c.id) { const n = room.players.values().next().value; room.host = n ? n.id : null; if (n) n.send({ t: "host", id: n.id }); }   // 방장이 나가면 다음 사람이 방장
    if (!room.players.size) rooms.delete(room.code);
    log("퇴장", room.code, c.name, room.players.size + "명");
  }

  // 연결이 조용히 끊긴 사람 정리(터널·절전): 20초마다 ping, 다음 번까지 답이 없으면 끊음
  const timer = setInterval(() => {
    for (const r of rooms.values()) for (const c of [...r.players.values()]) {
      if (!c.alive) { c.close(1001); continue; }
      c.alive = false; try { c.socket.write(frame(9, Buffer.alloc(0))); } catch {}
    }
  }, 20000);
  timer.unref();

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve({
      port: server.address().port, rooms,
      close: () => new Promise((r) => { clearInterval(timer); for (const k of socks) k.destroy(); server.close(() => r()); server.closeAllConnections?.(); }),   // 열려 있는 HTTP 연결(keep-alive)도 끊어야 닫힘
    }));
  });
}

// 직접 실행했을 때
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8787;
  startRelay({ port, log: (...a) => console.log(new Date().toLocaleTimeString("ko-KR"), ...a) })
    .then((r) => console.log("Deep Digger 중계 서버 시작: ws://localhost:" + r.port + "  (확인: http://localhost:" + r.port + ")"))
    .catch((e) => { console.error("시작 실패:", e.message); process.exit(1); });
}
