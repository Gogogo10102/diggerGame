// @ts-nocheck — 새 파일이지만 캔버스 그리기 도우미라 우선 nocheck
import "../systems/combat.ts";   // 실행 순서 보장: 바로 앞 모듈을 먼저 실행 (docs/decisions.md 참고)
import { HH, SURF, T } from "../core/config.ts";
import { P } from "../core/player.ts";
import { S } from "../core/state.ts";
import { ATTR_COL, ATTR_NAME, beams, corpses, eshots, fxs, gunNow, mons, pshots, zones } from "../systems/combat.ts";
import { ctx, txt } from "./util.ts";
import { MON_IMG, FX_IMG } from "../art/sprites.ts";
import { ITEM_ICON } from "../art/itemIcons.ts";
import { STAT } from "../core/stats.ts";
// 무기 그림 속 총구 방향(라디안, 0 = 오른쪽 · 음수 = 위로). 새 그림을 넣으면 여기도 맞출 것
const GUN_BASE = { gun0: -0.3, gun1: 0.05, gun2: -0.85, gun3: -0.85, gun6: 0, gun7: 0.78, gun8: -0.78 };

// =====================================================================
//  몬스터 · 탄 · 위험 표시 그리기 (2026-12-02). 모양은 임시(도형) — 디자인은 나중에 PNG 로 갈아끼움
// =====================================================================
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; };
function drawZone(z, camX, camY) {
  const x = z.x - camX, y = z.y - camY, tele = z.delay > 0, pulse = 0.5 + 0.5 * Math.sin(S.animT * 14);
  ctx.save();
  if (z.k === "fire") {
    const fi = FX_IMG.fire, left = z.dur - z.t;
    ctx.globalAlpha = Math.max(0, Math.min(1, left / 0.5));                    // 끝나기 0.5초 전부터 사그라듦
    if (fi && fi.width > 1) {                                                  // 불꽃 그림을 장판 너비만큼 나란히 (프레임을 서로 엇갈리게 돌림)
      const n = Math.max(2, Math.ceil(z.r * 2 / 30)), base = y + z.r * 0.4;
      ctx.fillStyle = rgba("#ff8a1f", 0.16 + 0.06 * pulse); ctx.beginPath(); ctx.ellipse(x, base - 6, z.r, z.r * 0.45, 0, 0, 6.283); ctx.fill();
      ctx.imageSmoothingEnabled = false;
      for (let i = 0; i < n; i++) { const px = x - z.r + (i + 0.5) * (z.r * 2 / n), f = (Math.floor(S.animT * 9) + i * 3) % 4; ctx.drawImage(fi, f * 32, 0, 32, 32, Math.round(px - 24), Math.round(base - 46), 48, 48); }
    } else { ctx.fillStyle = rgba("#ff8a1f", 0.35 + 0.15 * pulse); ctx.beginPath(); ctx.arc(x, y, z.r, 0, 6.283); ctx.fill(); }
    ctx.restore(); return;
  }
  const fill = tele ? rgba(z.col, 0.16 + 0.1 * pulse) : rgba(z.col, 0.55), line = tele ? rgba(z.col, 0.85) : rgba("#ffffff", 0.9);
  ctx.fillStyle = fill; ctx.strokeStyle = line; ctx.lineWidth = 2;
  if (z.k === "c") { ctx.beginPath(); ctx.arc(x, y, z.r, 0, 6.283); ctx.fill(); ctx.stroke(); }
  else if (z.k === "r" || z.k === "w") { ctx.fillRect(x - z.w / 2, y - z.h / 2, z.w, z.h); ctx.strokeRect(x - z.w / 2, y - z.h / 2, z.w, z.h); }
  else if (z.k === "b") {
    ctx.lineCap = "round"; ctx.strokeStyle = tele ? rgba("#ff4a3a", 0.55) : rgba("#ffe0d0", 0.95); ctx.lineWidth = tele ? 3 : z.w;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(z.ang) * z.len, y + Math.sin(z.ang) * z.len); ctx.stroke();
    if (!tele) { ctx.strokeStyle = rgba("#ff4a3a", 0.8); ctx.lineWidth = z.w * 0.5; ctx.stroke(); }
  }
  ctx.restore();
}
function drawMon(m, camX, camY) {
  if (m.hidden && m.def.ai === "worm") {                              // 땅속: 흙더미만
    ctx.fillStyle = "#6e4a30"; ctx.fillRect(Math.round(m.x - camX - 14), Math.round(m.y + m.h / 2 - camY - 6), 28, 6); return;
  }
  if (m.hidden) return;
  const d = m.def, [c0, c1, c2] = d.col, x = Math.round(m.x - camX), y = Math.round(m.y - camY), w = m.w, h = m.h, f = m.face || 1;
  const hurt = m.flash > 0, body = hurt ? "#ffffff" : m.slowT > 0 ? "#9fd8ff" : c0;
  ctx.save();
  if (m.def.ai === "bloat" && m.st === "tele") { const k = 1 + 0.5 * (m.pulse || 0); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y); }
  if (m.shield) ctx.globalAlpha = 0.85;
  const rect = (rx, ry, rw, rh, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x + rx), Math.round(y + ry), rw, rh); };
  switch (d.shape) {
    case "fly": {                                                      // 박쥐·거미: 몸 + 퍼덕이는 날개/다리
      const fl = Math.sin(S.animT * 18 + m.t * 3) * h * 0.4;
      rect(-w / 2, -h / 2 + 6, w, h - 8, body); rect(-w / 2, -h / 2 + 6, w, 4, hurt ? "#fff" : c2 === "#ff6b6b" ? c0 : c1);
      rect(-w / 2 - 10, -h / 2 + fl, 12, h * 0.5, c1); rect(w / 2 - 2, -h / 2 + fl, 12, h * 0.5, c1);
      rect(f * 6 - 4, -h / 2 + 10, 4, 4, c2); rect(f * 6 + 4, -h / 2 + 10, 4, 4, c2); break;
    }
    case "eye": {
      ctx.fillStyle = hurt ? "#fff" : c1; ctx.beginPath(); ctx.arc(x, y, w / 2, 0, 6.283); ctx.fill();
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(x, y, w / 2 - 4, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + f * 3, y - 2, w * 0.2, 0, 6.283); ctx.fill();
      ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(x + f * 5, y - 1, w * 0.1, 0, 6.283); ctx.fill(); break;
    }
    case "tall": {
      rect(-w / 2, -h / 2, w, h, body); rect(-w / 2, -h / 2, w, 6, hurt ? "#fff" : c1); rect(-w / 2, h / 2 - 8, w, 8, c1);
      rect(-w / 2 - 8, -h / 2 + 14, 10, h * 0.45, c1); rect(w / 2 - 2, -h / 2 + 14, 10, h * 0.45, c1);
      rect(f * w * 0.15 - 5, -h / 2 + 12, 6, 6, c2); rect(f * w * 0.15 + 7, -h / 2 + 12, 6, 6, c2); break;
    }
    case "long": {
      rect(-w / 2, -h / 2 + 4, w, h - 4, body); rect(-w / 2, h / 2 - 7, w, 7, c1); rect(f * w / 2 - (f > 0 ? 14 : 0), -h / 2, 14, 14, body);
      rect(f * w / 2 - (f > 0 ? 9 : -5), -h / 2 + 4, 4, 4, c2);
      for (let k = 0; k < 3; k++) rect(-w / 2 + 6 + k * (w / 3.2), -h / 2 + 4, 6, 6, c1); break;
    }
    default: {                                                         // blob
      const img = MON_IMG[m.type === "slimelet" || m.type === "kingslime" ? "slime" : m.type];
      if (img && img.width > 1) {                                      // PixelLab 그림 (몸통 폭 약 22px → 칸 폭에 맞춰 0.5배 단위로 키움)
        const FS = img.height, nf = Math.max(1, Math.round(img.width / FS)), fi = Math.floor((S.animT + m.t * 0.37) * 7) % nf;   // 가로로 이어진 프레임(정사각형 칸)
        const k = Math.max(1, Math.round(w / 22 * 2) / 2);
        ctx.imageSmoothingEnabled = false;
        if (hurt && "filter" in ctx) ctx.filter = "brightness(3)"; else if (m.slowT > 0 && "filter" in ctx) ctx.filter = "hue-rotate(150deg)";
        ctx.drawImage(img, fi * FS, 0, FS, FS, Math.round(x - 18 * k), Math.round(y + h / 2 - 30 * k), Math.round(FS * k), Math.round(FS * k));   // 몸 바닥(칸 y 30)을 판정 상자 바닥에 맞춤
        break;
      }
      const sq = 1 + 0.08 * Math.sin(S.animT * 6 + m.t * 4);
      ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(x, y + h * 0.1, w / 2 * sq, h / 2 * (2 - sq) * 0.95, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = hurt ? "#fff" : c1; ctx.fillRect(x - w / 2 + 4, y + h / 2 - 8, w - 8, 6);
      rect(f * w * 0.15 - 8, -h * 0.2, 6, 6, c2); rect(f * w * 0.15 + 4, -h * 0.2, 6, 6, c2); rect(f * w * 0.15 - 6, -h * 0.2 + 1, 2, 4, "#14151f"); rect(f * w * 0.15 + 6, -h * 0.2 + 1, 2, 4, "#14151f");
      if (m.shield) { ctx.strokeStyle = "#e0ffff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y + h * 0.1, w / 2 + 2, h / 2 + 2, 0, 0, 6.283); ctx.stroke(); }
    }
  }
  ctx.restore();
  // 약점 표시 + 체력 막대 (다쳤거나 보스일 때)
  const top = y - h / 2 - 14;
  if (d.weak && !d.boss) { ctx.fillStyle = "#14151f"; ctx.fillRect(x - 8, top - 14, 16, 12); txt(ATTR_NAME[d.weak][0], x, top - 15, ATTR_COL[d.weak], 12, "center"); }
  if (m.hp < m.max && !d.boss) {
    const bw = Math.max(30, w), k = Math.max(0, m.hp / m.max);
    ctx.fillStyle = "#14151f"; ctx.fillRect(x - bw / 2 - 1, top - 1, bw + 2, 7); ctx.fillStyle = k > 0.5 ? "#7cff6b" : k > 0.25 ? "#ffd34d" : "#ff5a4a"; ctx.fillRect(x - bw / 2, top, Math.round(bw * k), 5);
  }
}
export function drawCombat(camX, camY, vw, vh) {
  if (S.state === "title") return;
  for (const z of zones) if (z.x > camX - 800 && z.x < camX + vw + 800) drawZone(z, camX, camY);
  for (const m of mons) if (m.x > camX - 200 && m.x < camX + vw + 200 && m.y > camY - 200 && m.y < camY + vh + 200) drawMon(m, camX, camY);
  const dimg = MON_IMG.slime_die;                                      // 죽는 그림: 퍼지며 방울이 튀고 점점 흐려짐 (4프레임 0.64초 + 흐려짐)
  if (dimg && dimg.width > 1) for (const c of corpses) {
    const FS = dimg.height, fi = Math.min(3, Math.floor(c.t / 0.14)), k = Math.max(1, Math.round(c.w / 22 * 2) / 2);
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = Math.max(0, Math.min(1, (0.7 - c.t) / 0.2));
    ctx.drawImage(dimg, fi * FS, 0, FS, FS, Math.round(c.x - camX - 18 * k), Math.round(c.y - camY + c.h / 2 - 30 * k), Math.round(FS * k), Math.round(FS * k)); ctx.restore();
  }
  for (const f of fxs) {                                              // 총구 불꽃 · 맞음 · 폭발: 프레임 그림 재생
    const img = FX_IMG[f.k]; if (!img || img.width <= 1) continue;
    const FS = img.height, n = Math.max(1, Math.round(img.width / FS)), fi = Math.min(n - 1, Math.floor(f.t / f.dur * n)), sz = FS * f.sc;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(Math.round(f.x - camX), Math.round(f.y - camY)); if (f.a) ctx.rotate(f.a);
    ctx.drawImage(img, fi * FS, 0, FS, FS, Math.round(-sz / 2), Math.round(-sz / 2), Math.round(sz), Math.round(sz)); ctx.restore();
  }
  for (const s of eshots) {
    const x = s.x - camX, y = s.y - camY;
    ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#ffffffcc"; ctx.beginPath(); ctx.arc(x - 2, y - 2, s.r * 0.4, 0, 6.283); ctx.fill();
  }
  for (const s of pshots) {
    const x = s.x - camX, y = s.y - camY;
    ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.283); ctx.fill();
    if (s.kind === "b") { ctx.strokeStyle = rgba("#ffffff", 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.vx * 0.03, y - s.vy * 0.03); ctx.stroke(); }
  }
  for (const b of beams) {
    ctx.save(); ctx.strokeStyle = b.col; ctx.lineWidth = b.w * (b.t / 0.18 + 0.4); ctx.lineCap = "round"; ctx.shadowColor = b.col; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.moveTo(b.x0 - camX, b.y0 - camY);
    if (b.zig) { const n = 5; for (let i = 1; i < n; i++) { const k = i / n; ctx.lineTo(b.x0 + (b.x1 - b.x0) * k - camX + (Math.random() - 0.5) * 14, b.y0 + (b.y1 - b.y0) * k - camY + (Math.random() - 0.5) * 14); } }
    ctx.lineTo(b.x1 - camX, b.y1 - camY); ctx.stroke(); ctx.restore();
  }
  // 내 무기: 몸 옆에 작은 총 (조준 방향)
  const g = gunNow();
  if (g && P.dead <= 0 && Math.floor(P.y / T) >= SURF && !P.mech) {
    const a = S.fireBlink > 0 || S.aimA !== undefined ? (S.aimA || 0) : 0, x = P.x - camX, y = P.y - camY - 2, gid = STAT.gunId;
    const art = GUN_BASE[gid] !== undefined && ITEM_ICON[gid];
    if (art) {                                                         // PixelLab 무기 그림: 총구 방향(그림 속 각도 GUN_BASE)을 조준 방향에 맞춰 돌림
      const base = GUN_BASE[gid], left = Math.cos(a) < 0;
      ctx.save(); ctx.translate(x + Math.cos(a) * 11, y + Math.sin(a) * 11); ctx.imageSmoothingEnabled = false;
      ctx.rotate(left ? a - (Math.PI - base) : a - base); if (left) ctx.scale(-1, 1);
      ctx.drawImage(art, -art.width / 2, -art.height / 2); ctx.restore();
      if (S.fireBlink > 0) { ctx.fillStyle = "#ffe066"; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 28, y + Math.sin(a) * 28, 6, 0, 6.283); ctx.fill(); }
      return;
    }
    ctx.save(); ctx.translate(x, y);
    const flip = Math.cos(a) < 0; ctx.rotate(flip ? a - Math.PI : a); if (flip) ctx.scale(-1, 1); ctx.scale(1, 1);
    ctx.fillStyle = "#14151f"; ctx.fillRect(4, -4, 22, 8); ctx.fillStyle = g.col; ctx.fillRect(6, -3, 18, 5); ctx.fillStyle = "#6b7080"; ctx.fillRect(4, 2, 6, 6);
    if (S.fireBlink > 0) { ctx.fillStyle = "#ffe066"; ctx.beginPath(); ctx.arc(30, 0, 7, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }
}
// 화면 위: 화약 조각 · 보스 체력
export function drawCombatHUD(vw, vh) {
  if (S.state !== "play") return;
  const pw = P.powder || 0;
  if (pw > 0 || (P.bp && Object.keys(P.bp).length)) {
    const s = "화약 " + pw, pimg = FX_IMG.powder, hasI = pimg && pimg.width > 1;
    ctx.fillStyle = "rgba(20,21,31,0.75)"; ctx.fillRect(Math.round(vw / 2 - 48), 6, 96, 24);
    if (hasI) { ctx.imageSmoothingEnabled = true; ctx.drawImage(pimg, Math.round(vw / 2 - 44), 7, 22, 22); }
    txt(s, Math.round(vw / 2 + (hasI ? 12 : 0)), 12, "#ffd34d", 12, "center");
  }
  const bb = S.bossBar;
  if (bb && bb.m.hp > 0) {
    const w = Math.min(360, vw - 40), x = Math.round(vw / 2 - w / 2), y = 32, k = Math.max(0, bb.m.hp / bb.m.max);
    ctx.fillStyle = "#14151f"; ctx.fillRect(x - 3, y - 3, w + 6, 22);
    ctx.fillStyle = "#3a1a24"; ctx.fillRect(x, y, w, 16); ctx.fillStyle = "#d94a5a"; ctx.fillRect(x, y, Math.round(w * k), 16);
    txt(bb.m.def.name, Math.round(vw / 2), y + 1, "#ffffff", 12, "center");
  }
  if (S.slowT > 0) txt("느려짐", Math.round(vw / 2), 58, "#9fd8ff", 12, "center");
}
