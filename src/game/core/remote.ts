// 멀티플레이: 다른 사람(원격 플레이어)의 모습 상태. 사슬 밖 모듈(다른 게임 모듈을 import 하지 않음).
// 내 몸은 전역 P 를 그대로 쓰고, 남은 이 가벼운 객체로만 둠(위치·방향·동작·헬멧 색·이름).
// 네트워크가 받은 값은 remoteSet 으로 넣고, 그리는 쪽(draw.ts)이 remoteStep 으로 부드럽게 따라가게 함.

export const MAX_PLAYERS = 4;
export const HELMET_NAME = ["파랑", "빨강", "초록", "노랑"];
export const HELMET_TAG = ["#8fd0ff", "#ff8a7a", "#8ee05a", "#ffe27a"];   // 이름표 글자색 (헬멧 색과 맞춤)
export const NAME_MAX = 8;

export interface RemotePlayer {
  id: string;
  name: string;
  col: number;          // 헬멧 색 번호 0~3
  x: number; y: number; // 지금 그리는 자리(px, 월드 좌표 · 발밑이 아니라 P.x/P.y 와 같은 기준)
  tx: number; ty: number;   // 마지막으로 받은 자리
  facing: number;       // 1 오른쪽 · -1 왼쪽
  anim: string;         // 동작 이름 (PLAYER_ANIM 키)
  i: number;            // 동작 안 칸 번호
  pack: boolean;        // 백팩 로켓 착장
  thrust: boolean;      // 로켓 분사 중
  seen: number;         // 마지막으로 소식을 받은 시각(ms)
  vx: number; vy: number;   // 최근 받은 자리 변화로 어림한 속도(px/초) — 소식이 늦을 때 앞질러 그림
}

export const REMOTE = new Map<string, RemotePlayer>();

// 이름 정리: 제어 문자 제거 · 앞뒤 공백 제거 · 최대 NAME_MAX 글자 · 비면 "손님"
export function cleanNick(s: unknown): string {
  const t = String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim();
  return Array.from(t).slice(0, NAME_MAX).join("") || "손님";
}
export const cleanHelmet = (n: unknown): number => { const v = Math.floor(Number(n)); return v >= 0 && v < HELMET_NAME.length ? v : 0; };

// 받은 상태를 넣음(처음이면 그 자리에 바로 나타남). 4명(나 포함) 넘게는 받지 않음.
export function remoteSet(id: string, st: Partial<RemotePlayer>, now = Date.now()): RemotePlayer | null {
  let r = REMOTE.get(id);
  if (!r) {
    if (REMOTE.size >= MAX_PLAYERS - 1) return null;
    r = { id, name: "손님", col: 0, x: Number(st.x) || 0, y: Number(st.y) || 0, tx: Number(st.x) || 0, ty: Number(st.y) || 0, facing: 1, anim: "idle", i: 0, pack: false, thrust: false, seen: now, vx: 0, vy: 0 };
    REMOTE.set(id, r);
  }
  if (st.name !== undefined) r.name = cleanNick(st.name);
  if (st.col !== undefined) r.col = cleanHelmet(st.col);
  const dtS = (now - r.seen) / 1000;
  if (st.x !== undefined && Number.isFinite(st.x)) { if (dtS > 0.02 && dtS < 0.5) r.vx = r.vx * 0.5 + ((st.x - r.tx) / dtS) * 0.5; else if (dtS >= 0.5) r.vx = 0; r.tx = st.x; }
  if (st.y !== undefined && Number.isFinite(st.y)) { if (dtS > 0.02 && dtS < 0.5) r.vy = r.vy * 0.5 + ((st.y - r.ty) / dtS) * 0.5; else if (dtS >= 0.5) r.vy = 0; r.ty = st.y; }
  if (st.facing !== undefined) r.facing = st.facing < 0 ? -1 : 1;
  if (typeof st.anim === "string") r.anim = st.anim;
  if (st.i !== undefined && Number.isFinite(st.i)) r.i = st.i | 0;
  if (st.pack !== undefined) r.pack = !!st.pack;
  if (st.thrust !== undefined) r.thrust = !!st.thrust;
  r.seen = now;
  return r;
}
export const remoteDrop = (id: string) => { REMOTE.delete(id); };
export const remoteClear = () => { REMOTE.clear(); };

// 받은 자리로 부드럽게 다가감. 너무 멀면(텔레포트·처음 들어옴) 바로 붙음.
export function remoteStep(dt: number, now = Date.now()) {
  const d = Math.max(0, Math.min(dt, 0.1)), k = 1 - Math.exp(-d * 10);
  for (const r of REMOTE.values()) {
    if (Math.abs(r.tx - r.x) + Math.abs(r.ty - r.y) > 600) { r.x = r.tx; r.y = r.ty; continue; }
    // 다음 소식이 늦으면 마지막 속도로 0.2초까지 앞질러 감(끊겨 보이지 않게). 그 뒤엔 멈춤
    const age = Math.max(0, (now - r.seen) / 1000), ahead = age < 0.25 ? age : 0;
    r.x += (r.tx + r.vx * ahead - r.x) * k; r.y += (r.ty + r.vy * ahead - r.y) * k;
  }
}
