// @ts-nocheck — 원래 한 파일이던 코드를 옮겨 온 상태. 타입을 붙이면서 이 줄을 하나씩 지워 나가세요.
import "../save/transfer.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { S } from "../core/state.ts";
import { sfx } from "../core/sound.ts";
import { createAccount, loginAccount } from "../save/account.ts";
import { importAccount } from "../save/transfer.ts";
import { keys, touch } from "../systems/input.ts";
import { SaveStore } from "./inventory.ts";

// ---- 오버레이 UI (DOM) ----
export const ov = document.createElement("div");
ov.id = "ov";
document.body.appendChild(ov);
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (tag === "h2" && text !== undefined) {                       // 창 제목: 주황 그러데이션 글씨는 안쪽 span 에 (style.css 의 h2 .tt)
    const t = document.createElement("span"); t.className = "tt"; t.textContent = text; e.appendChild(t);
  } else if (text !== undefined) e.textContent = text;
  return e;
}
export function mkBtn(text, fn, cls) {
  const b = el("button", "btn" + (cls ? " " + cls : ""), text);
  b.addEventListener("click", (ev) => { sfx("click"); return fn(ev); });
  return b;
}
let ovCloseTimer = null;                                            // 닫히는 애니메이션이 끝나면 숨김
export function showOv(root) {
  S.ovRoot = root;                                                    // 지금 보이는 창 (자동 채굴기 창이 1초마다 숫자를 고칠 때 아직 열려 있는지 봄)
  if (ovCloseTimer) { clearTimeout(ovCloseTimer); ovCloseTimer = null; }
  const wasClosing = ov.classList.contains("closing");
  ov.classList.remove("closing");
  if (wasClosing) ov.classList.remove("on");                          // 닫히던 중에 다시 열면 처음부터 톡
  while (ov.firstChild) ov.removeChild(ov.firstChild);
  const opening = !ov.classList.contains("on");                       // 처음 열 때만 톡 튀어나오게 (안에서 탭을 바꿀 땐 그대로)
  const rc = " " + String(root.className || "") + " ";
  // 큰 인벤토리·창고(.inv)는 넓은 판 (style.css 의 .pnl.inv)
  const p = el("div", "pnl" + (rc.indexOf("wide") >= 0 ? " wide" : "") + (rc.indexOf(" inv ") >= 0 ? " inv" : "") + (opening ? " pop" : ""));
  p.appendChild(root);
  ov.appendChild(p);
  ov.classList.add("on");
}
// 닫기: 0.14초 동안 살짝 가라앉으며 사라진 뒤 숨김 (그동안 클릭은 뒤 게임으로 지나감)
export function hideOv() {
  S.ovRoot = null;
  if (!ov.classList.contains("on") || ov.classList.contains("closing")) return;
  if (typeof setTimeout !== "function") { ov.classList.remove("on"); return; }
  ov.classList.add("closing");
  ovCloseTimer = setTimeout(() => { ov.classList.remove("on"); ov.classList.remove("closing"); ovCloseTimer = null; }, 140);
}
export function keysReset() {
  for (const k in keys) keys[k] = false;
  S.stick = null; touch.l = touch.r = touch.u = touch.d = false;
}
export function fmtTime(sec) {
  const m = Math.floor((sec || 0) / 60), h = Math.floor(m / 60);
  return h > 0 ? h + "시간 " + (m % 60) + "분" : m + "분";
}
export function fmtDate(ts) {
  const d = new Date(ts), p = (n) => String(n).padStart(2, "0");
  return (d.getMonth() + 1) + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
}

export async function openAccountScreen(note) {
  S.state = "account"; S.acct = null; keysReset();
  const list = await SaveStore.list();
  if (S.state !== "account") return;
  const root = el("div");
  root.appendChild(el("h2", null, "계정 선택"));
  if (!S.storageOK) root.appendChild(el("p", "warn", "이 브라우저는 저장소를 쓸 수 없어 진행이 저장되지 않을 수 있어요."));
  if (note) root.appendChild(el("p", "msg", note));
  if (list.length === 0) root.appendChild(el("p", "dim", "아직 계정이 없어요. 이름을 정해 새 계정을 만들어 보세요."));
  for (const a of list) {
    const row = el("div", "row");
    const info = el("div", "info");
    info.appendChild(el("div", "nm", a.name));
    info.appendChild(el("div", "dim", "최대 " + (Math.floor(a.maxDepth || 0) + 1) + "m · " + fmtTime(a.playTime) + " · " + fmtDate(a.updated || 0)));
    row.appendChild(info);
    row.appendChild(mkBtn("시작", () => loginAccount(a.id), "pri"));
    let armed = false, timer = 0;
    const del = mkBtn("삭제", async () => {                // 두 번 눌러야 삭제
      if (!armed) {
        armed = true; del.textContent = "정말?";
        timer = setTimeout(() => { armed = false; del.textContent = "삭제"; }, 3000);
        return;
      }
      clearTimeout(timer);
      await SaveStore.remove(a.id);
      openAccountScreen("'" + a.name + "' 계정을 삭제했어요");
    }, "del");
    row.appendChild(del);
    root.appendChild(row);
  }

  // 새 계정
  const nameInp = document.createElement("input");
  nameInp.type = "text"; nameInp.maxLength = 12; nameInp.placeholder = "새 계정 이름 (최대 12자)";
  const errEl = el("p", "warn", "");
  const doCreate = async () => { const err = await createAccount(nameInp.value); if (err) errEl.textContent = err; };
  nameInp.addEventListener("keydown", (e) => { if (e.key === "Enter") doCreate(); });
  root.appendChild(nameInp);
  root.appendChild(errEl);
  const bs = el("div", "btns");
  bs.appendChild(mkBtn("계정 만들기", doCreate, "pri"));

  // 저장 코드로 가져오기
  const impBox = el("div");
  bs.appendChild(mkBtn("저장 코드로 불러오기", () => {
    while (impBox.firstChild) impBox.removeChild(impBox.firstChild);
    const ta = document.createElement("textarea");
    ta.placeholder = "내보낸 저장 코드를 붙여넣으세요";
    const impErr = el("p", "warn", "");
    impBox.appendChild(ta);
    impBox.appendChild(impErr);
    impBox.appendChild(mkBtn("가져오기", async () => {
      try {
        const d = await importAccount(ta.value);
        openAccountScreen("'" + d.name + "' 계정을 가져왔어요");
      } catch (e) { impErr.textContent = e.message || "가져오기에 실패했어요"; }
    }, "pri"));
  }, "info"));
  root.appendChild(bs);
  root.appendChild(impBox);
  root.appendChild(el("p", "dim", "저장 위치: 이 기기의 브라우저. 계정 이름만으로 접근하며 비밀번호는 없어요."));
  showOv(root);
  if (list.length === 0) nameInp.focus();
}

