// 빠진 import 찾기: 테스트 빌드는 모든 모듈을 한 파일로 이어 붙여서, 다른 모듈의 이름을 import 없이 써도 테스트는 통과함.
// 그런데 실제 배포판(Vite)은 모듈마다 따로라 "X is not defined" 로 게임이 멈춤(2026-11-29 atPad 사고).
// → @ts-nocheck 를 무시하고 TypeScript 로 검사해서 '이름을 못 찾음'(TS2304·TS2552) 만 골라 알려 줌. 하나라도 있으면 실패.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let ts = null;
for (const p of ["typescript", process.env.TS_PATH].filter(Boolean)) { try { ts = require(p); break; } catch (e) { /* 다음 후보 */ } }
if (!ts) { console.warn("경고: typescript 를 못 찾아 빠진 import 검사를 건너뜀 (npm install)"); process.exit(0); }

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfgPath = path.join(root, "tsconfig.json");
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(cfgPath, ts.sys.readFile).config, ts.sys, root);
const host = ts.createCompilerHost(cfg.options);
const read = host.readFile;
// @ts-nocheck 가 있으면 모든 오류가 숨으니, 검사할 때만 그 줄을 지움
host.readFile = (f) => { const t = read(f); return t && f.startsWith(path.join(root, "src")) ? t.replace(/^\/\/ @ts-nocheck/m, "// (검사 중)") : t; };
const prog = ts.createProgram(cfg.fileNames, { ...cfg.options, noEmit: true }, host);
const bad = ts.getPreEmitDiagnostics(prog).filter((d) => (d.code === 2304 || d.code === 2552) && d.file && d.file.fileName.includes("/src/"));
for (const d of bad) {
  const { line } = d.file.getLineAndCharacterOfPosition(d.start);
  console.log("FAIL 빠진 import: " + path.relative(root, d.file.fileName) + ":" + (line + 1) + " " + ts.flattenDiagnosticMessageText(d.messageText, " "));
}
if (bad.length) { console.log("→ 그 이름을 내보내는 모듈에서 import 하세요 (테스트 빌드에선 안 보이지만 배포판은 멈춤)"); process.exit(1); }
console.log("빠진 import 없음");
