// All drawing: stone halls, lantern light, fog of war, the parchment atlas
// panel that inks itself in as you explore, and every screen around the run.

import { TILE, isSolid, findPath } from './maze.js';
import { formatTime } from './world.js';
import { tileHash } from './rng.js';
import { rankForScore } from './levels.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PLAY_W = 940;
export const PANEL_X = PLAY_W;

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'Verdana, Geneva, sans-serif';

let darkCanvas = null;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, { font = `16px ${SANS}`, color = '#f3e9d2', align = 'left', spacing = 0 } = {}) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  try { ctx.letterSpacing = `${spacing}px`; } catch { /* older canvas */ }
  ctx.fillText(value, x, y);
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }
}

// ---- the halls -------------------------------------------------------------

function drawFloorTile(ctx, sx, sy, tx, ty, warm) {
  const h = tileHash(tx, ty);
  const base = warm ? [94, 112, 100] : [70, 90, 86];
  const lift = Math.floor(h * 14);
  ctx.fillStyle = `rgb(${base[0] + lift},${base[1] + lift},${base[2] + lift})`;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.strokeStyle = 'rgba(10,18,20,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
  ctx.strokeStyle = 'rgba(190,220,205,0.07)';
  ctx.beginPath();
  ctx.moveTo(sx + 2, sy + TILE - 2);
  ctx.lineTo(sx + 2, sy + 2);
  ctx.lineTo(sx + TILE - 2, sy + 2);
  ctx.stroke();
  // speckles, a crack, the odd carved glyph and moss in the corners
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  for (let i = 0; i < 4; i++) {
    const px = sx + 6 + tileHash(tx, ty, i + 11) * (TILE - 12);
    const py = sy + 6 + tileHash(tx, ty, i + 31) * (TILE - 12);
    ctx.fillRect(px, py, 2, 2);
  }
  if (h > 0.72) {
    ctx.strokeStyle = 'rgba(8,14,16,0.5)';
    ctx.beginPath();
    let px = sx + 8 + h * 20;
    let py = sy + 6;
    ctx.moveTo(px, py);
    for (let i = 0; i < 3; i++) { px += (tileHash(tx, ty, i + 51) - 0.3) * 16; py += 12; ctx.lineTo(px, py); }
    ctx.stroke();
  }
  if (h < 0.10) {
    ctx.strokeStyle = 'rgba(255,205,120,0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx + TILE / 2, sy + TILE / 2, 9, 0, Math.PI * 2);
    ctx.moveTo(sx + TILE / 2 - 6, sy + TILE / 2 + 6);
    ctx.lineTo(sx + TILE / 2 + 6, sy + TILE / 2 - 6);
    ctx.stroke();
  }
  if (tileHash(tx, ty, 77) > 0.78) {
    ctx.fillStyle = 'rgba(74,140,92,0.35)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(sx + 5 + tileHash(tx, ty, i + 81) * 14, sy + TILE - 5 - tileHash(tx, ty, i + 91) * 10, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWallTile(ctx, sx, sy, tx, ty, level) {
  const h = tileHash(tx, ty, 5);
  const lift = Math.floor(h * 12);
  // front face
  ctx.fillStyle = `rgb(${26 + lift},${44 + lift},${52 + lift})`;
  ctx.fillRect(sx, sy, TILE, TILE);
  // raised top plate with a bevel, so walls read as built stone
  const inset = 5;
  const grad = ctx.createLinearGradient(sx, sy, sx, sy + TILE);
  grad.addColorStop(0, `rgb(${54 + lift},${82 + lift},${88 + lift})`);
  grad.addColorStop(1, `rgb(${34 + lift},${58 + lift},${66 + lift})`);
  ctx.fillStyle = grad;
  roundRect(ctx, sx + inset, sy + inset - 3, TILE - inset * 2, TILE - inset * 2, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,210,0.30)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sx + inset + 3, sy + inset + 1);
  ctx.lineTo(sx + TILE - inset - 3, sy + inset + 1);
  ctx.stroke();
  // brick seams on the plate
  ctx.strokeStyle = 'rgba(10,20,24,0.42)';
  ctx.lineWidth = 1;
  const seamY = sy + TILE / 2 + (h - 0.5) * 8;
  ctx.beginPath();
  ctx.moveTo(sx + inset + 2, seamY);
  ctx.lineTo(sx + TILE - inset - 2, seamY);
  const seamX = sx + TILE * (0.3 + h * 0.4);
  ctx.moveTo(seamX, sy + inset);
  ctx.lineTo(seamX, seamY);
  ctx.moveTo(seamX + 14, seamY);
  ctx.lineTo(seamX + 14, sy + TILE - inset - 3);
  ctx.stroke();
  if (tileHash(tx, ty, 17) > 0.8) {
    ctx.fillStyle = 'rgba(84,150,96,0.4)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(sx + 8 + tileHash(tx, ty, i + 21) * (TILE - 16), sy + 8 + tileHash(tx, ty, i + 41) * 14, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // warm rim where the wall meets a lit corridor
  if (!isSolid(level.map, tx, ty + 1)) {
    ctx.fillStyle = 'rgba(255,190,110,0.20)';
    ctx.fillRect(sx + 2, sy + TILE - 4, TILE - 4, 3);
  }
}

function drawGate(ctx, level, camX, camY, clock) {
  const x = level.gate.x - camX;
  const y = level.gate.y - camY;
  const open = level.gateOpen;
  const pulse = 0.75 + Math.sin(clock * 3.2) * 0.25;
  // stone arch
  ctx.fillStyle = '#1d3038';
  roundRect(ctx, x - 30, y - 44, 60, 74, 26);
  ctx.fill();
  ctx.strokeStyle = open ? `rgba(77,255,195,${0.75 * pulse})` : 'rgba(150,180,170,0.5)';
  ctx.lineWidth = 3;
  roundRect(ctx, x - 30, y - 44, 60, 74, 26);
  ctx.stroke();
  // swirling waygate light
  const grad = ctx.createRadialGradient(x, y - 8, 2, x, y - 8, 34);
  if (open) {
    grad.addColorStop(0, 'rgba(220,255,240,0.98)');
    grad.addColorStop(0.45, 'rgba(77,255,195,0.85)');
    grad.addColorStop(1, 'rgba(10,90,70,0.25)');
  } else {
    grad.addColorStop(0, 'rgba(120,170,160,0.55)');
    grad.addColorStop(1, 'rgba(16,44,44,0.35)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y - 8, 21, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = open ? 'rgba(255,255,255,0.75)' : 'rgba(190,220,205,0.4)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = clock * (open ? 2.4 : 0.7) + i * 2.1;
    ctx.beginPath();
    ctx.ellipse(x, y - 8, 8 + i * 6, 13 + i * 9, a * 0.24, a, a + 3.6);
    ctx.stroke();
  }
  if (!open) {
    // seal chains and the rune count still missing
    ctx.strokeStyle = 'rgba(220,190,130,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 26, y - 34); ctx.lineTo(x + 26, y + 18);
    ctx.moveTo(x + 26, y - 34); ctx.lineTo(x - 26, y + 18);
    ctx.stroke();
    ctx.fillStyle = '#2a2118';
    roundRect(ctx, x - 11, y - 16, 22, 20, 4);
    ctx.fill();
    ctx.strokeStyle = '#ffcf7d';
    ctx.lineWidth = 2;
    roundRect(ctx, x - 11, y - 16, 22, 20, 4);
    ctx.stroke();
    text(ctx, String(level.keys.length - level.keysHeld), x, y - 6, { font: `bold 15px ${SERIF}`, color: '#ffcf7d', align: 'center' });
  }
  text(ctx, open ? 'WAYGATE OPEN' : 'WAYGATE', x, y + 44, {
    font: `bold 12px ${SANS}`, color: open ? '#7dffd4' : '#a9c8bc', align: 'center', spacing: 2,
  });
}

function drawKey(ctx, key, camX, camY, clock) {
  const x = key.x - camX;
  const y = key.y - camY + Math.sin(clock * 3 + key.phase) * 4;
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 30);
  glow.addColorStop(0, 'rgba(255,190,85,0.55)');
  glow.addColorStop(1, 'rgba(255,190,85,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(clock * 2 + key.phase) * 0.22);
  ctx.strokeStyle = '#ffbe55';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(-6, -6, 8, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(15, 15);
  ctx.moveTo(10, 10); ctx.lineTo(17, 6);
  ctx.moveTo(14, 14); ctx.lineTo(20, 11);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(-6, -6, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPickup(ctx, item, camX, camY, clock, kind) {
  const x = item.x - camX;
  const y = item.y - camY + Math.sin(clock * 2.6 + item.phase) * 3;
  if (kind === 'oil') {
    ctx.fillStyle = 'rgba(255,220,140,0.25)';
    ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a22';
    roundRect(ctx, x - 7, y - 4, 14, 16, 4); ctx.fill();
    ctx.fillStyle = '#ffcf7d';
    ctx.beginPath(); ctx.ellipse(x, y - 9, 4.5, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.ellipse(x, y - 7, 2, 4, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#5a3d1c';
    roundRect(ctx, x - 11, y - 6, 22, 15, 3); ctx.fill();
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 7, y + 8);
      ctx.lineTo(x + i * 7 + 3, y - 12);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(x + i * 7 + 3, y - 13, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawWarden(ctx, warden, camX, camY, clock) {
  const x = warden.x - camX;
  const y = warden.y - camY + Math.sin(warden.phase) * 4;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + 22, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(x - 6, y - 10, 3, x, y, 26);
  body.addColorStop(0, '#4a5a63');
  body.addColorStop(0.6, '#27363f');
  body.addColorStop(1, '#141f27');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,200,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // horns
  ctx.strokeStyle = '#c8b28a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 15, y - 13); ctx.quadraticCurveTo(x - 27, y - 26, x - 21, y - 36);
  ctx.moveTo(x + 15, y - 13); ctx.quadraticCurveTo(x + 27, y - 26, x + 21, y - 36);
  ctx.stroke();
  // cracked stone seams
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 8); ctx.lineTo(x - 6, y + 14); ctx.lineTo(x + 2, y + 10);
  ctx.moveTo(x + 8, y - 16); ctx.lineTo(x + 13, y - 6);
  ctx.stroke();
  // the eye: amber at rest, coral when it has your scent
  const eyeColor = warden.alert > 0.4 ? '#ff6a55' : '#ffb84d';
  const glow = ctx.createRadialGradient(x, y - 2, 1, x, y - 2, 22);
  glow.addColorStop(0, warden.alert > 0.4 ? 'rgba(255,106,85,0.65)' : 'rgba(255,184,77,0.5)');
  glow.addColorStop(1, 'rgba(255,106,85,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y - 2, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = eyeColor;
  ctx.beginPath(); ctx.ellipse(x, y - 2, 8.5, 6 + Math.sin(clock * 4 + warden.phase) * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a0f0a';
  ctx.beginPath(); ctx.ellipse(x, y - 2, 2.6, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  if (warden.alert > 0.4) {
    text(ctx, '!', x, y - 42, { font: `bold 22px ${SERIF}`, color: '#ff8a75', align: 'center' });
  }
}

function drawPlayer(ctx, player, camX, camY, clock) {
  const x = player.x - camX;
  const bob = player.moving > 24 ? Math.abs(Math.sin(clock * 11)) * 3 : Math.sin(clock * 2.4) * 1.2;
  const y = player.y - camY - bob;
  const blink = player.invulnerable > 0 && Math.floor(clock * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(x, player.y - camY + 19, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  // cloak
  const cloak = ctx.createLinearGradient(x, y - 24, x, y + 20);
  cloak.addColorStop(0, '#2e7d74');
  cloak.addColorStop(1, '#17453f');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x, y - 26);
  ctx.quadraticCurveTo(x + 17, y - 12, x + 14, y + 18);
  ctx.quadraticCurveTo(x, y + 23, x - 14, y + 18);
  ctx.quadraticCurveTo(x - 17, y - 12, x, y - 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,240,220,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // hood and face
  ctx.fillStyle = '#1d5a52';
  ctx.beginPath(); ctx.arc(x, y - 17, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(x + player.facing * 2, y - 15, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26313a';
  ctx.beginPath(); ctx.arc(x + player.facing * 5, y - 16, 1.7, 0, Math.PI * 2); ctx.fill();
  // amber scarf, streaming behind
  ctx.strokeStyle = '#e8a33d';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - player.facing * 6, y - 8);
  ctx.quadraticCurveTo(
    x - player.facing * (18 + Math.sin(clock * 6) * 3), y - 4 + Math.sin(clock * 7) * 3,
    x - player.facing * 24, y + 4 + Math.sin(clock * 8) * 4,
  );
  ctx.stroke();
  // satchel with the atlas
  ctx.fillStyle = '#7a4f22';
  roundRect(ctx, x - 15, y + 2, 13, 12, 3);
  ctx.fill();
  ctx.fillStyle = '#f3e2b8';
  ctx.fillRect(x - 13, y, 9, 5);
  // lantern arm, swinging with the walk
  const swing = player.moving > 24 ? Math.sin(clock * 11) * 5 : Math.sin(clock * 2.4) * 2;
  const lx = x + player.facing * 19;
  const ly = y + 4 + swing * 0.4;
  ctx.strokeStyle = '#f2c99a';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(x + player.facing * 8, y - 4);
  ctx.lineTo(lx, ly - 8);
  ctx.stroke();
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26);
  flame.addColorStop(0, 'rgba(255,236,180,0.95)');
  flame.addColorStop(0.4, 'rgba(255,180,80,0.55)');
  flame.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = flame;
  ctx.beginPath(); ctx.arc(lx, ly, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2a16';
  ctx.lineWidth = 2;
  roundRect(ctx, lx - 6, ly - 9, 12, 16, 3);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.ellipse(lx, ly, 3.4, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---- fog and lantern light ---------------------------------------------------

function punchLight(dctx, x, y, radius, strength) {
  const grad = dctx.createRadialGradient(x, y, radius * 0.12, x, y, radius);
  grad.addColorStop(0, `rgba(0,0,0,${strength})`);
  grad.addColorStop(0.62, `rgba(0,0,0,${strength * 0.72})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  dctx.fillStyle = grad;
  dctx.beginPath();
  dctx.arc(x, y, radius, 0, Math.PI * 2);
  dctx.fill();
}

function drawFog(ctx, run, level, camX, camY, clock, revealAll) {
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = PLAY_W;
    darkCanvas.height = VIEW_H;
  }
  const dctx = darkCanvas.getContext('2d');
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, PLAY_W, VIEW_H);
  dctx.fillStyle = revealAll ? 'rgba(5,12,20,0.10)' : 'rgba(4,10,18,0.50)';
  dctx.fillRect(0, 0, PLAY_W, VIEW_H);
  dctx.globalCompositeOperation = 'destination-out';
  const { player } = level;
  const lightR = (player.lightBoost > 0 ? 330 : 272) + Math.sin(clock * 7.3) * 7;
  punchLight(dctx, player.x - camX, player.y - camY, lightR, 0.96);
  punchLight(dctx, level.gate.x - camX, level.gate.y - camY, level.gateOpen ? 210 : 120, 0.85);
  for (const key of level.keys) if (!key.taken) punchLight(dctx, key.x - camX, key.y - camY, 84, 0.7);
  for (const oil of level.oils) if (!oil.taken) punchLight(dctx, oil.x - camX, oil.y - camY, 66, 0.6);
  for (const warden of level.wardens) punchLight(dctx, warden.x - camX, warden.y - camY, 62, 0.55);
  ctx.drawImage(darkCanvas, 0, 0);

  if (!revealAll) {
    // Unexplored stone stays near-black: the atlas only knows where you walked.
    const minTx = Math.max(0, Math.floor(camX / TILE));
    const maxTx = Math.min(level.map.width - 1, Math.ceil((camX + PLAY_W) / TILE));
    const minTy = Math.max(0, Math.floor(camY / TILE));
    const maxTy = Math.min(level.map.height - 1, Math.ceil((camY + VIEW_H) / TILE));
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (level.explored[ty * level.map.width + tx]) continue;
        const sx = tx * TILE - camX;
        const sy = ty * TILE - camY;
        const d = Math.hypot(tx * TILE + 24 - player.x, ty * TILE + 24 - player.y);
        const alpha = d < 190 ? 0.30 : 0.84;
        ctx.fillStyle = `rgba(2,6,12,${alpha})`;
        ctx.fillRect(sx, sy, TILE, TILE);
      }
    }
  }
  // warm tint inside the lantern's reach
  const warm = ctx.createRadialGradient(player.x - camX, player.y - camY, 10, player.x - camX, player.y - camY, lightR);
  warm.addColorStop(0, 'rgba(255,190,100,0.16)');
  warm.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, PLAY_W, VIEW_H);
}

// ---- the parchment atlas panel ----------------------------------------------

function drawCompass(ctx, x, y, r, clock) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(122,84,40,0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.sin(clock * 0.4) * 0.03;
    const long = i % 2 === 0;
    ctx.fillStyle = long ? '#8a5a22' : 'rgba(138,90,34,0.55)';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
    ctx.lineTo(Math.cos(a + 0.16) * r * 0.3, Math.sin(a + 0.16) * r * 0.3);
    ctx.lineTo(Math.cos(a - 0.16) * r * 0.3, Math.sin(a - 0.16) * r * 0.3);
    ctx.closePath();
    ctx.fill();
  }
  text(ctx, 'N', 0, -r - 9, { font: `bold 13px ${SERIF}`, color: '#6d4517', align: 'center' });
  ctx.restore();
}

function drawMinimap(ctx, level, box, clock) {
  const { map, explored } = level;
  const cell = Math.min(box.w / map.width, box.h / map.height);
  const ox = box.x + (box.w - cell * map.width) / 2;
  const oy = box.y + (box.h - cell * map.height) / 2;
  ctx.fillStyle = 'rgba(120,84,40,0.16)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  // faint survey grid on the uncharted parchment
  ctx.strokeStyle = 'rgba(122,84,40,0.13)';
  ctx.lineWidth = 1;
  for (let gx = box.x; gx <= box.x + box.w; gx += 18) {
    ctx.beginPath(); ctx.moveTo(gx, box.y); ctx.lineTo(gx, box.y + box.h); ctx.stroke();
  }
  for (let gy = box.y; gy <= box.y + box.h; gy += 18) {
    ctx.beginPath(); ctx.moveTo(box.x, gy); ctx.lineTo(box.x + box.w, gy); ctx.stroke();
  }
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      if (!explored[ty * map.width + tx]) continue;
      const px = ox + tx * cell;
      const py = oy + ty * cell;
      if (map.tiles[ty * map.width + tx] === 1) {
        ctx.fillStyle = '#5d4326';
        ctx.fillRect(px, py, Math.ceil(cell), Math.ceil(cell));
      } else {
        ctx.fillStyle = '#e9d9ae';
        ctx.fillRect(px, py, Math.ceil(cell), Math.ceil(cell));
        ctx.fillStyle = 'rgba(46,125,116,0.35)';
        ctx.fillRect(px, py + cell - 1.4, Math.ceil(cell), 1.4);
      }
    }
  }
  const dot = (wx, wy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (wx / TILE) * cell, oy + (wy / TILE) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const seen = (item) => explored[item.ty * map.width + item.tx];
  for (const key of level.keys) if (!key.taken && seen(key)) dot(key.x, key.y, '#d98a1f', 3.4);
  if (seen(level.gate) || level.gateOpen) {
    const gx = ox + (level.gate.x / TILE) * cell;
    const gy = oy + (level.gate.y / TILE) * cell;
    ctx.strokeStyle = '#0d8a5f';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(gx, gy, 5.5 + Math.sin(clock * 4) * 1.4, 0, Math.PI * 2); ctx.stroke();
    dot(level.gate.x, level.gate.y, '#12b981', 3);
  }
  for (const warden of level.wardens) {
    if (explored[Math.floor(warden.y / TILE) * map.width + Math.floor(warden.x / TILE)]) {
      dot(warden.x, warden.y, '#e0523d', 3.2);
    }
  }
  const pulse = 3.6 + Math.sin(clock * 5) * 0.9;
  ctx.strokeStyle = 'rgba(217,138,31,0.8)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(ox + (level.player.x / TILE) * cell, oy + (level.player.y / TILE) * cell, pulse + 2.6, 0, Math.PI * 2);
  ctx.stroke();
  dot(level.player.x, level.player.y, '#b96a12', pulse);
  ctx.strokeStyle = 'rgba(109,69,23,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
}

function drawPanel(ctx, run, level, clock) {
  const grad = ctx.createLinearGradient(PANEL_X, 0, VIEW_W, VIEW_H);
  grad.addColorStop(0, '#f0dfba');
  grad.addColorStop(0.55, '#e6d0a2');
  grad.addColorStop(1, '#d9bd85');
  ctx.fillStyle = grad;
  ctx.fillRect(PANEL_X, 0, VIEW_W - PANEL_X, VIEW_H);
  // parchment stains and deckled edge
  for (let i = 0; i < 26; i++) {
    const sx = PANEL_X + tileHash(i, 3) * (VIEW_W - PANEL_X);
    const sy = tileHash(i, 9) * VIEW_H;
    ctx.fillStyle = `rgba(150,105,50,${0.04 + tileHash(i, 5) * 0.06})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 18 + tileHash(i, 7) * 42, 10 + tileHash(i, 13) * 26, tileHash(i, 15) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#3a2a16';
  ctx.fillRect(PANEL_X, 0, 5, VIEW_H);
  ctx.fillStyle = 'rgba(255,214,140,0.5)';
  ctx.fillRect(PANEL_X + 5, 0, 2, VIEW_H);
  ctx.strokeStyle = 'rgba(109,69,23,0.7)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(PANEL_X + 14, 14, VIEW_W - PANEL_X - 28, VIEW_H - 28);
  ctx.strokeStyle = 'rgba(109,69,23,0.35)';
  ctx.strokeRect(PANEL_X + 19, 19, VIEW_W - PANEL_X - 38, VIEW_H - 38);

  const cx = PANEL_X + (VIEW_W - PANEL_X) / 2;
  text(ctx, 'ATLAS OF EMBERS', cx, 46, { font: `bold 23px ${SERIF}`, color: '#4a2f12', align: 'center', spacing: 2 });
  text(ctx, level.def.name.toUpperCase(), cx, 72, { font: `bold 12.5px ${SANS}`, color: '#7a5220', align: 'center', spacing: 1.5 });
  drawCompass(ctx, VIEW_W - 58, 118, 21, clock);

  drawMinimap(ctx, level, { x: PANEL_X + 28, y: 92, w: 252, h: 252 }, clock);
  const chartedPct = Math.round(level.charted * 100);
  text(ctx, `CHARTED ${chartedPct}%`, PANEL_X + 28, 362, { font: `bold 13px ${SANS}`, color: '#5d3d16', spacing: 1 });
  ctx.fillStyle = 'rgba(109,69,23,0.3)';
  roundRect(ctx, PANEL_X + 28, 372, 284, 9, 4); ctx.fill();
  ctx.fillStyle = '#2e7d74';
  if (level.charted > 0.01) { roundRect(ctx, PANEL_X + 28, 372, 284 * level.charted, 9, 4); ctx.fill(); }

  // the counted run: time, steps, keys, hearts, flares
  const stat = (label, value, x, y, color = '#4a2f12') => {
    text(ctx, label, x, y, { font: `bold 11px ${SANS}`, color: '#8a652e', spacing: 1.6 });
    text(ctx, value, x, y + 24, { font: `bold 27px ${SERIF}`, color });
  };
  stat('TIME', formatTime(level.time), PANEL_X + 30, 408);
  stat('STEPS', String(level.steps), PANEL_X + 150, 408);
  stat('PAR', formatTime(level.def.parSeconds), PANEL_X + 248, 408, '#7a5220');

  text(ctx, 'EMBER-RUNES', PANEL_X + 30, 478, { font: `bold 11px ${SANS}`, color: '#8a652e', spacing: 1.6 });
  for (let i = 0; i < level.keys.length; i++) {
    const kx = PANEL_X + 42 + i * 30;
    const held = i < level.keysHeld;
    ctx.save();
    ctx.translate(kx, 504);
    ctx.rotate(-0.5);
    ctx.strokeStyle = held ? '#d98a1f' : 'rgba(122,84,40,0.4)';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(-4, -4, 6.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1, 1); ctx.lineTo(12, 12); ctx.moveTo(8, 8); ctx.lineTo(14, 5); ctx.stroke();
    ctx.restore();
  }
  text(ctx, `${level.keysHeld} / ${level.keys.length}`, PANEL_X + 42 + level.keys.length * 30 + 6, 504, {
    font: `bold 17px ${SERIF}`, color: '#4a2f12',
  });

  text(ctx, 'HEARTS', PANEL_X + 218, 478, { font: `bold 11px ${SANS}`, color: '#8a652e', spacing: 1.6 });
  for (let i = 0; i < 3; i++) {
    const hx = PANEL_X + 230 + i * 28;
    ctx.fillStyle = i < level.player.hearts ? '#c93b2e' : 'rgba(122,84,40,0.3)';
    ctx.beginPath();
    ctx.moveTo(hx, 514);
    ctx.bezierCurveTo(hx - 13, 500, hx - 7, 488, hx, 496);
    ctx.bezierCurveTo(hx + 7, 488, hx + 13, 500, hx, 514);
    ctx.fill();
  }

  text(ctx, 'FLARES · SPACE', PANEL_X + 30, 542, { font: `bold 11px ${SANS}`, color: '#8a652e', spacing: 1.4 });
  text(ctx, `✦ × ${level.flares}`, PANEL_X + 30, 566, { font: `bold 20px ${SERIF}`, color: '#4a2f12' });
  text(ctx, 'STAMINA · SHIFT', PANEL_X + 176, 542, { font: `bold 11px ${SANS}`, color: '#8a652e', spacing: 1.4 });
  ctx.fillStyle = 'rgba(109,69,23,0.3)';
  roundRect(ctx, PANEL_X + 176, 556, 116, 10, 5); ctx.fill();
  ctx.fillStyle = level.player.stamina > 0.25 ? '#d98a1f' : '#c93b2e';
  if (level.player.stamina > 0.02) { roundRect(ctx, PANEL_X + 176, 556, 116 * level.player.stamina, 10, 5); ctx.fill(); }

  const objective = level.gateOpen
    ? 'The waygate is open — reach the emerald light.'
    : `Find ${level.keys.length - level.keysHeld} more ember-rune${level.keys.length - level.keysHeld > 1 ? 's' : ''} to unseal the waygate.`;
  text(ctx, objective, cx, 604, { font: `italic 13.5px ${SERIF}`, color: '#5d3d16', align: 'center' });
  text(ctx, 'WASD / arrows move · Shift sprint · Space flare', cx, 640, { font: `11.5px ${SANS}`, color: '#7a5220', align: 'center' });
  text(ctx, 'Click: flare there · P pause · R restart · M mute', cx, 660, { font: `11.5px ${SANS}`, color: '#7a5220', align: 'center' });
  text(ctx, `SCORE ${run.score}`, cx, 690, { font: `bold 14px ${SANS}`, color: '#4a2f12', align: 'center', spacing: 2 });
}

// ---- screens -----------------------------------------------------------------

export function drawButton(ctx, button, clock) {
  const { x, y, w, h, label, hover } = button;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x + 3, y + 5, w, h, 12); ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (hover) { grad.addColorStop(0, '#a86a1e'); grad.addColorStop(1, '#7c4a10'); }
  else { grad.addColorStop(0, '#8a5a22'); grad.addColorStop(1, '#5f3c12'); }
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = hover ? '#ffe1a0' : '#d9a44d';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    font: `bold 19px ${SERIF}`, color: '#fff3d6', align: 'center', spacing: 1,
  });
  void clock;
}

function drawTitle(ctx, run, level, clock, buttons) {
  // golden route inked across the revealed chart
  const path = findPath(level.map, level.start.tx, level.start.ty, level.gate.tx, level.gate.ty) || [];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PLAY_W, VIEW_H);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,205,110,0.95)';
  ctx.lineWidth = 5;
  ctx.setLineDash([3, 11]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((step, i) => {
    const px = (step.tx + 0.5) * TILE - level.camX;
    const py = (step.ty + 0.5) * TILE - level.camY;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const shade = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  shade.addColorStop(0, 'rgba(4,12,20,0.58)');
  shade.addColorStop(0.42, 'rgba(4,12,20,0.14)');
  shade.addColorStop(1, 'rgba(4,12,20,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, PLAY_W, VIEW_H);

  text(ctx, 'ATLAS', PLAY_W / 2, 118, { font: `bold 92px ${SERIF}`, color: '#f7e7c3', align: 'center', spacing: 14 });
  text(ctx, 'OF EMBERS', PLAY_W / 2, 196, { font: `bold 54px ${SERIF}`, color: '#ffbe55', align: 'center', spacing: 16 });
  ctx.strokeStyle = 'rgba(255,190,85,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PLAY_W / 2 - 210, 238); ctx.lineTo(PLAY_W / 2 - 24, 238);
  ctx.moveTo(PLAY_W / 2 + 24, 238); ctx.lineTo(PLAY_W / 2 + 210, 238);
  ctx.stroke();
  ctx.save();
  ctx.translate(PLAY_W / 2, 238);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffbe55';
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();
  text(ctx, 'Chart the labyrinth no map has ever held.', PLAY_W / 2, 276, {
    font: `italic 23px ${SERIF}`, color: '#e8f2e4', align: 'center',
  });
  text(ctx, 'Gather the ember-runes · dodge the wardens · ink every hall', PLAY_W / 2, 308, {
    font: `15px ${SANS}`, color: '#bcd8cc', align: 'center', spacing: 0.6,
  });
  for (const button of buttons) drawButton(ctx, button, clock);
  text(ctx, 'WASD / arrows · Shift sprint · Space survey flare · click to flare', PLAY_W / 2, 664, {
    font: `14px ${SANS}`, color: '#cfe4d8', align: 'center',
  });
  void run;
}

function drawOverlayCard(ctx, title, lines, buttons, clock, accent = '#ffbe55') {
  ctx.fillStyle = 'rgba(3,9,16,0.62)';
  ctx.fillRect(0, 0, PLAY_W, VIEW_H);
  const cardW = 560;
  const cardH = 140 + lines.length * 40 + (buttons.length ? buttons.length * 74 + 18 : 30);
  const x = (PLAY_W - cardW) / 2;
  const y = (VIEW_H - cardH) / 2;
  const grad = ctx.createLinearGradient(x, y, x, y + cardH);
  grad.addColorStop(0, '#f2e2bc');
  grad.addColorStop(1, '#dec48f');
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, x + 6, y + 10, cardW, cardH, 18); ctx.fill();
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, cardW, cardH, 18); ctx.fill();
  ctx.strokeStyle = '#8a652e';
  ctx.lineWidth = 2.4;
  roundRect(ctx, x, y, cardW, cardH, 18); ctx.stroke();
  ctx.strokeStyle = 'rgba(138,101,46,0.45)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, x + 9, y + 9, cardW - 18, cardH - 18, 13); ctx.stroke();
  text(ctx, title, PLAY_W / 2, y + 52, { font: `bold 40px ${SERIF}`, color: '#4a2f12', align: 'center', spacing: 2 });
  ctx.fillStyle = accent;
  ctx.fillRect(PLAY_W / 2 - 70, y + 80, 140, 3);
  lines.forEach((line, i) => {
    const [label, value] = line;
    if (value === undefined) {
      text(ctx, label, PLAY_W / 2, y + 118 + i * 40, { font: `italic 19px ${SERIF}`, color: '#5d3d16', align: 'center' });
    } else {
      text(ctx, label, x + 92, y + 118 + i * 40, { font: `bold 13px ${SANS}`, color: '#8a652e', spacing: 1.6 });
      text(ctx, value, x + cardW - 92, y + 118 + i * 40, { font: `bold 24px ${SERIF}`, color: '#4a2f12', align: 'right' });
    }
  });
  for (const button of buttons) drawButton(ctx, button, clock);
  return { x, y, w: cardW, h: cardH };
}

// ---- one frame -----------------------------------------------------------------

export function renderGame(ctx, run, ui) {
  const level = run.level;
  const clock = run.clock;
  ctx.fillStyle = '#07131d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!level) return;
  const shakeX = level.shake > 0 ? (Math.random() - 0.5) * 14 * level.shake : 0;
  const shakeY = level.shake > 0 ? (Math.random() - 0.5) * 14 * level.shake : 0;
  const camX = Math.round(level.camX + shakeX);
  const camY = Math.round(level.camY + shakeY);
  const revealAll = run.phase === 'title';

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PLAY_W, VIEW_H);
  ctx.clip();
  const minTx = Math.max(0, Math.floor(camX / TILE));
  const maxTx = Math.min(level.map.width - 1, Math.ceil((camX + PLAY_W) / TILE));
  const minTy = Math.max(0, Math.floor(camY / TILE));
  const maxTy = Math.min(level.map.height - 1, Math.ceil((camY + VIEW_H) / TILE));
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isSolid(level.map, tx, ty)) drawFloorTile(ctx, tx * TILE - camX, ty * TILE - camY, tx, ty, true);
    }
  }
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isSolid(level.map, tx, ty)) drawWallTile(ctx, tx * TILE - camX, ty * TILE - camY, tx, ty, level);
    }
  }
  // drifting dust in the lantern light
  ctx.fillStyle = 'rgba(255,230,180,0.5)';
  for (let i = 0; i < 42; i++) {
    const px = ((tileHash(i, 61) * 1400 + clock * (6 + i % 5)) % (PLAY_W + 40)) - 20;
    const py = (tileHash(i, 67) * VIEW_H + Math.sin(clock * 0.7 + i) * 14 + VIEW_H) % VIEW_H;
    ctx.globalAlpha = 0.12 + tileHash(i, 71) * 0.3;
    ctx.beginPath(); ctx.arc(px, py, 1.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawGate(ctx, level, camX, camY, clock);
  for (const key of level.keys) if (!key.taken) drawKey(ctx, key, camX, camY, clock);
  for (const oil of level.oils) if (!oil.taken) drawPickup(ctx, oil, camX, camY, clock, 'oil');
  for (const pack of level.flarePacks) if (!pack.taken) drawPickup(ctx, pack, camX, camY, clock, 'flare');
  for (const warden of level.wardens) drawWarden(ctx, warden, camX, camY, clock);
  drawPlayer(ctx, level.player, camX, camY, clock);

  for (const p of level.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x - camX, p.y - camY, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawFog(ctx, run, level, camX, camY, clock, revealAll);

  for (const f of level.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.7);
    text(ctx, f.text, f.x - camX, f.y - camY, { font: `bold 16px ${SANS}`, color: f.color, align: 'center', spacing: 1 });
  }
  ctx.globalAlpha = 1;

  if (level.flash > 0) {
    ctx.fillStyle = `rgba(220,60,40,${level.flash * 0.22})`;
    ctx.fillRect(0, 0, PLAY_W, VIEW_H);
  }
  // vignette
  const vig = ctx.createRadialGradient(PLAY_W / 2, VIEW_H / 2, VIEW_H * 0.42, PLAY_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, PLAY_W, VIEW_H);

  if (run.message && clock < run.messageUntil && run.phase === 'playing') {
    ctx.fillStyle = 'rgba(6,18,26,0.78)';
    roundRect(ctx, PLAY_W / 2 - 300, 26, 600, 46, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(77,255,195,0.65)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, PLAY_W / 2 - 300, 26, 600, 46, 12); ctx.stroke();
    text(ctx, run.message, PLAY_W / 2, 50, { font: `italic 19px ${SERIF}`, color: '#d8ffef', align: 'center' });
  }
  ctx.restore();

  drawPanel(ctx, run, level, clock);

  if (run.phase === 'title') {
    drawTitle(ctx, run, level, clock, ui.buttons);
  } else if (run.phase === 'paused') {
    drawOverlayCard(ctx, 'PAUSED', [
      ['The lantern waits. The wardens do not.'],
      ['TIME', formatTime(level.time)],
      ['STEPS', String(level.steps)],
      ['CHARTED', `${Math.round(level.charted * 100)}%`],
    ], ui.buttons, clock);
  } else if (run.phase === 'cleared') {
    drawOverlayCard(ctx, 'CHART COMPLETE', [
      [level.def.briefing],
      ['TIME', formatTime(level.time)],
      ['STEPS', String(level.steps)],
      ['CHARTED', `${Math.round(level.charted * 100)}%`],
      ['SCORE', String(run.score)],
    ], ui.buttons, clock, '#2e7d74');
  } else if (run.phase === 'victory') {
    const avgCharted = Math.round((run.totals.chartedSum / 3) * 100);
    drawOverlayCard(ctx, 'ATLAS COMPLETE', [
      [`Rank: ${rankForScore(run.score)}`],
      ['TOTAL TIME', formatTime(run.totals.time)],
      ['TOTAL STEPS', String(run.totals.steps)],
      ['EMBER-RUNES', String(run.totals.keys)],
      ['AVG CHARTED', `${avgCharted}%`],
      ['FINAL SCORE', String(run.score)],
    ], ui.buttons, clock, '#12b981');
  } else if (run.phase === 'gameover') {
    drawOverlayCard(ctx, 'THE INK RUNS DRY', [
      ['The wardens keep this chart. For now.'],
      ['REACHED', level.def.name.replace('Chart ', '')],
      ['TIME', formatTime(level.time)],
      ['CHARTED', `${Math.round(level.charted * 100)}%`],
    ], ui.buttons, clock, '#c93b2e');
  }
}
