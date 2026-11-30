import "./menu.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
// 멀티플레이 접속 (친구끼리 최대 4명): 방장 컴퓨터의 중계 서버(server/relay.mjs)에 WebSocket 으로 접속해
// 서로의 위치·모습·이름을 주고받음. 월드는 아직 각자 따로(같이 파기는 다음 단계).
import { P } from "../core/player.ts";
import { HELMET_NAME, MAX_PLAYERS, cleanHelmet, cleanNick, remoteClear, remoteDrop, remoteSet } from "../core/remote.ts";
import { S } from "../core/state.ts";
import { STAT, say } from "../core/stats.ts";
import { humanPose } from "../render/draw.ts";
import { lsGet, lsSet } from "./inventory.ts";
import { renderMenu } from "./menu.ts";
import { el, keysReset, mkBtn, showOv } from "./overlay.ts";
// overlay·menu 는 아직 타입이 없어 인자가 전부 필수로 잡힘 → 선택 인자로 다시 선언
const mpEl = el as (tag: string, cls?: string | null, text?: string) => any;
const mpMenu = renderMenu as (note?: string) => void;

interface Mate { name: string; col: number }
export const MP = {
  ws: null as any,
  status: "off" as "off" | "connecting" | "on",
  url: "", room: "", id: "", col: 0, host: false, name: "",
  roster: new Map<string, Mate>(),     // 방에 있는 다른 사람들(이름·색). 위치는 첫 상태를 받으면 REMOTE 에 생김
  err: "", sendT: 0, t0: 0,
};
const SEND_EVERY = 1 / 30;              // 상태를 초당 30번 보냄 (끊겨 보이지 않게)
const CONNECT_MS = 8000;

// ---- 초대 링크: ?room=ABCD&srv=wss://주소 (방장이 친구에게 보냄) ----
try {
  if (typeof location !== "undefined" && location.search) {
    const q = new URLSearchParams(location.search), room = (q.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4), srv = q.get("srv") || "";
    if (room.length === 4 && /^wss?:\/\/[^\s]+$/.test(srv)) S.mpInvite = { room, srv };
  }
} catch (e) { /* 주소를 못 읽으면 초대 없음 */ }

export const mpInviteUrl = () => {
  const base = typeof location !== "undefined" ? location.origin + location.pathname : "";
  return base + "?room=" + MP.room + "&srv=" + encodeURIComponent(MP.url);
};

function form() {
  let saved: any = {}; try { saved = JSON.parse(lsGet("mp") || "{}"); } catch (e) { /* 저장값이 깨졌으면 새로 */ }
  const inv = S.mpInvite;
  return { srv: (inv && inv.srv) || saved.srv || "ws://localhost:8787", name: saved.name || (S.acct && S.acct.name) || "광부", room: (inv && inv.room) || "" };
}

export function mpLeave() {
  const ws = MP.ws; MP.ws = null; MP.status = "off"; MP.id = ""; MP.room = ""; MP.host = false; MP.roster.clear();
  remoteClear(); S.myName = ""; S.myCol = 0;
  if (ws) { try { ws.onclose = null; ws.close(); } catch (e) { /* 이미 닫힘 */ } }
}

export function mpConnect(url: string, room: string, create: boolean, name: string, col = 0) {
  mpLeave(); MP.err = "";
  if (typeof WebSocket !== "function") { MP.err = "이 브라우저는 멀티플레이를 지원하지 않아요"; return; }
  if (!/^wss?:\/\/[^\s]+$/.test(url)) { MP.err = "서버 주소는 wss:// 또는 ws:// 로 시작해야 해요"; return; }
  let ws: any;
  try { ws = new WebSocket(url); } catch (e) { MP.err = "서버 주소가 올바르지 않아요"; return; }
  MP.ws = ws; MP.status = "connecting"; MP.url = url; MP.name = cleanNick(name); MP.t0 = Date.now();
  ws.onopen = () => { if (MP.ws === ws) ws.send(JSON.stringify({ t: "join", room, create, name: MP.name, col: cleanHelmet(col) })); };
  ws.onmessage = (e: any) => { if (MP.ws !== ws) return; let m: any; try { m = JSON.parse(e.data); } catch (err) { return; } mpHandle(m); };
  ws.onerror = () => { if (MP.ws === ws && MP.status === "connecting") MP.err = "서버에 연결하지 못했어요. 방장의 중계 서버·터널이 켜져 있는지, 주소가 맞는지 확인하세요"; };
  ws.onclose = () => {
    if (MP.ws !== ws) return;
    const was = MP.status; mpLeave();
    if (was === "on") { MP.err = "연결이 끊어졌어요"; say("멀티플레이 연결이 끊어졌어요"); }
    else if (!MP.err) MP.err = "서버에 연결하지 못했어요";
    mpRefresh();
  };
}

function mpHandle(m: any) {
  if (m.t === "welcome") {
    MP.status = "on"; MP.id = String(m.id); MP.col = cleanHelmet(m.col); MP.host = !!m.host; MP.room = String(m.room);
    MP.roster.clear(); for (const p of m.players || []) MP.roster.set(String(p.id), { name: cleanNick(p.name), col: cleanHelmet(p.col) });
    S.myName = MP.name; S.myCol = MP.col;
    say("방 " + MP.room + (MP.host ? " 을(를) 열었어요" : " 에 들어왔어요"));
    mpRefresh();
  } else if (m.t === "join") {
    MP.roster.set(String(m.id), { name: cleanNick(m.name), col: cleanHelmet(m.col) });
    say(cleanNick(m.name) + "님이 들어왔어요"); mpRefresh();
  } else if (m.t === "leave") {
    const who = MP.roster.get(String(m.id)); MP.roster.delete(String(m.id)); remoteDrop(String(m.id));
    if (who) say(who.name + "님이 나갔어요"); mpRefresh();
  } else if (m.t === "host") {
    if (String(m.id) === MP.id) { MP.host = true; say("이제 내가 방장이에요"); mpRefresh(); }
  } else if (m.t === "st") {
    const id = String(m.id), who = MP.roster.get(id) || { name: "손님", col: 0 };
    remoteSet(id, { name: who.name, col: who.col, x: m.x, y: m.y, facing: m.f, anim: m.a, i: m.i, pack: m.p === 1, thrust: m.th === 1 });
  } else if (m.t === "err") {
    MP.err = String(m.msg || "방에 들어가지 못했어요"); const ws = MP.ws; mpLeave(); try { ws && ws.close(); } catch (e) { /* 이미 닫힘 */ } mpRefresh();
  }
}

// 매 프레임(main.ts) — 상태 보내기 · 연결 시간 초과 · 초대 링크로 열렸으면 접속 창 한 번 띄움
export function mpTick(dt: number) {
  if (S.mpInvite && !S.mpInviteShown && S.state === "play" && S.acct) { S.mpInviteShown = true; S.state = "menu"; keysReset(); renderMulti(); }
  if (MP.status === "connecting" && Date.now() - MP.t0 > CONNECT_MS) { MP.err = "서버 응답이 없어요. 주소와 방장의 서버·터널을 확인하세요"; mpLeave(); mpRefresh(); return; }
  if (MP.status !== "on" || !MP.ws || MP.ws.readyState !== 1) return;
  MP.sendT += dt; if (MP.sendT < SEND_EVERY) return; MP.sendT = 0;
  const ps = humanPose();
  MP.ws.send(JSON.stringify({ t: "st", x: Math.round(P.x), y: Math.round(P.y), f: P.facing, a: ps.anim, i: Math.abs(ps.i | 0) % 900, p: STAT.rocket > 0 ? 1 : 0, th: S.thrustOn ? 1 : 0 }));
}

// ---- 접속 창 (메뉴 → 친구와 같이 하기) ----
const mpWindowOpen = () => S.ovRoot && S.ovRoot.__mp;
function mpRefresh() { if (mpWindowOpen() && S.state === "menu") renderMulti(); }
S.mpOpen = () => renderMulti();         // menu.ts 의 버튼이 부름 (menu.ts 가 이 모듈을 import 하면 순서가 꼬이므로)

export function renderMulti(note?: string) {
  const root: any = mpEl("div"); root.__mp = true;
  root.appendChild(mpEl("h2", null, "친구와 같이 하기"));
  const msg = note || MP.err; if (msg) root.appendChild(mpEl("p", "warn", msg));
  const bs = mpEl("div", "btns");
  if (MP.status === "on") {
    root.appendChild(mpEl("p", null, "방 " + MP.room + " · " + (MP.roster.size + 1) + "/" + MAX_PLAYERS + "명" + (MP.host ? " · 내가 방장" : "")));
    root.appendChild(mpEl("p", null, "● " + MP.name + " (나) · 헬멧 " + HELMET_NAME[MP.col]));
    for (const m of MP.roster.values()) root.appendChild(mpEl("p", null, "● " + m.name + " · 헬멧 " + HELMET_NAME[m.col]));
    if (MP.host) {
      if (MP.url.startsWith("ws://")) root.appendChild(mpEl("p", "warn", "지금 주소(ws://)는 친구가 인터넷으로 못 들어와요. Cloudflare Tunnel 의 wss:// 주소로 방을 다시 만들어 주세요."));
      root.appendChild(mpEl("p", "dim", "친구에게 이 링크를 보내세요:"));
      root.appendChild(mpEl("p", null, mpInviteUrl()));
      bs.appendChild(mkBtn("링크 복사", async () => {
        try { await (navigator as any).clipboard.writeText(mpInviteUrl()); renderMulti("링크를 복사했어요"); }
        catch (e) { renderMulti("복사하지 못했어요. 위 링크를 길게 눌러 복사하세요"); }
      }, "pri"));
    } else root.appendChild(mpEl("p", "dim", "방장이 월드를 저장해요. 지금은 서로의 모습만 보이고, 같이 파기는 다음 단계예요."));
    bs.appendChild(mkBtn("방에서 나가기", () => { mpLeave(); MP.err = ""; renderMulti("방에서 나갔어요"); }, "del"));
  } else if (MP.status === "connecting") {
    root.appendChild(mpEl("p", null, "접속하는 중이에요…"));
    bs.appendChild(mkBtn("취소", () => { mpLeave(); MP.err = ""; renderMulti(); }, "back"));
  } else {
    const f = form();
    root.appendChild(mpEl("p", "dim", "방장은 [방 만들기], 친구는 방장이 보낸 링크로 열거나 코드를 넣고 [코드로 들어가기]. 최대 " + MAX_PLAYERS + "명."));
    const inp = (ph: string, val: string, max: number) => { const i: any = document.createElement("input"); i.type = "text"; i.maxLength = max; i.placeholder = ph; i.value = val; root.appendChild(i); return i; };
    const nameI = inp("내 이름 (최대 8자)", f.name, 8), srvI = inp("서버 주소 (wss://… 또는 ws://localhost:8787)", f.srv, 200), roomI = inp("방 코드 (4글자, 들어갈 때만)", f.room, 4);
    const go = (create: boolean) => {
      const room = String(roomI.value).toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!create && room.length !== 4) return renderMulti("방 코드 4글자를 넣어 주세요");
      lsSet("mp", JSON.stringify({ srv: srvI.value.trim(), name: nameI.value.trim() }));
      S.mpInvite = null;
      mpConnect(srvI.value.trim(), room, create, nameI.value, 0);
      renderMulti();
    };
    bs.appendChild(mkBtn("방 만들기 (방장)", () => go(true), "pri"));
    bs.appendChild(mkBtn("코드로 들어가기", () => go(false), "info"));
  }
  bs.appendChild(mkBtn("뒤로", () => mpMenu(), "back"));
  root.appendChild(bs);
  showOv(root);
}

