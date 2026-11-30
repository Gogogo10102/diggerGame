// 방장용 한 번에 켜기: 중계 서버 + 게임 화면 + 터널 2개를 한꺼번에 켜고, Ctrl+C 한 번에 전부 끔.
//   실행: npm run host        (처음엔 빌드도 함. 코드를 바꿨으면 npm run host -- --build)
//   필요: cloudflared (brew install cloudflared)
import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startRelay } from "../server/relay.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const WEB = Number(process.env.WEB_PORT) || 8080, RELAY = Number(process.env.PORT) || 8787;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".gif": "image/gif", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const kids = [];
let closing = false;
function stop() {
  if (closing) return; closing = true;
  console.log("\n끄는 중…");
  for (const k of kids) { try { k.kill(); } catch {} }
  setTimeout(() => process.exit(0), 300);
}
process.on("SIGINT", stop); process.on("SIGTERM", stop);

if (spawnSync("cloudflared", ["--version"], { stdio: "ignore" }).error) {
  console.error("cloudflared 가 없어요. 먼저:  brew install cloudflared"); process.exit(1);
}
if (process.argv.includes("--build") || !fs.existsSync(path.join(dist, "index.html"))) {
  console.log("게임을 빌드하는 중… (1~2분)");
  const b = spawnSync("npm", ["run", "build"], { cwd: root, stdio: "inherit" });
  if (b.status !== 0) { console.error("빌드 실패"); process.exit(1); }
}

await startRelay({ port: RELAY, log: (...a) => console.log(new Date().toLocaleTimeString("ko-KR"), ...a) });
http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || "/").split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const f = path.join(dist, path.normalize(p).replace(/^(\.\.[/\\])+/, ""));
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("404"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-cache" });
  fs.createReadStream(f).pipe(res);
}).listen(WEB);

// 터널을 열고 trycloudflare 주소가 나올 때까지 기다림
function tunnel(port) {
  return new Promise((resolve, reject) => {
    const k = spawn("cloudflared", ["tunnel", "--url", "http://localhost:" + port], { stdio: ["ignore", "ignore", "pipe"] });
    kids.push(k); let done = false, buf = "";
    k.stderr.on("data", (d) => { buf += d; const m = buf.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/); if (m && !done) { done = true; resolve(m[0]); } });
    k.on("exit", () => { if (!done) reject(new Error("터널이 열리지 않았어요")); else if (!closing) { console.log("터널이 끊겼어요. 다시 켜 주세요."); stop(); } });
    setTimeout(() => { if (!done) reject(new Error("터널 주소를 못 받았어요(시간 초과)")); }, 40000);
  });
}
try {
  console.log("터널을 여는 중…");
  const [relayUrl, gameUrl] = await Promise.all([tunnel(RELAY), tunnel(WEB)]);
  const srv = relayUrl.replace("https://", "wss://");
  console.log("\n==============================================");
  console.log(" 게임 주소 (나·친구 모두 이걸로 접속): " + gameUrl);
  console.log(" 서버 주소 (친구와 같이 하기 창에 넣음): " + srv);
  console.log("==============================================");
  console.log(" 메뉴 → 친구와 같이 하기 → 서버 주소 넣기 → 방 만들기 → 링크 복사 → 친구에게 보내기");
  console.log(" 끄려면 Ctrl+C 를 한 번 누르세요.\n");
} catch (e) { console.error(e.message); stop(); }
