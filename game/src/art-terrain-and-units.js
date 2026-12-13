// ASHEN BANNER — art: painted ember-pass backdrop, textured terrain tiles and
// distinct unit silhouettes (shield-warden, spear-lancer, hooded archer,
// flame-mage, robed mender; raider, crossbow, brute, hexer, horned boss).
// Everything is drawn with canvas paths — no image assets.
'use strict';
AB.tileHash = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return ((h ^ (h >> 16)) >>> 0) / 4294967296; };
AB.tileCenter = (x, y) => ({ x: AB.BX + x * AB.TILE + AB.TILE / 2, y: AB.BY + y * AB.TILE + AB.TILE / 2 });

AB.drawBackdrop = function drawEmberPassBackdrop(ctx, map, t) {
  const g = ctx.createLinearGradient(0, 0, 0, AB.H);
  g.addColorStop(0, map.palette.sky[0]); g.addColorStop(0.55, map.palette.sky[1]); g.addColorStop(1, map.palette.sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, AB.W, AB.H);
  // layered mountain silhouettes behind the board
  for (const [base, col, amp] of [[150, 'rgba(20,12,18,0.55)', 90], [190, 'rgba(28,16,20,0.75)', 60]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, base);
    for (let x = 0; x <= AB.W; x += 64) ctx.lineTo(x, base - amp * (0.35 + AB.tileHash(x / 64, base) * 0.9));
    ctx.lineTo(AB.W, AB.H); ctx.lineTo(0, AB.H); ctx.closePath(); ctx.fill();
  }
  // drifting embers
  ctx.fillStyle = 'rgba(255,170,80,0.8)';
  for (let i = 0; i < 42; i++) {
    const ex = (AB.tileHash(i, 7) * AB.W + t * (6 + i % 5) * 0.02) % AB.W;
    const ey = AB.H - ((AB.tileHash(i, 13) * AB.H + t * (0.02 + (i % 4) * 0.008)) % AB.H);
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.002 + i));
    ctx.fillRect(ex, ey, 2.4, 2.4);
  }
  ctx.globalAlpha = 1;
};

const TILE_BASE = { '.': '#6b5636', 'R': '#8a7350', 'F': '#3f5a34', 'H': '#7d7468', '~': '#2e5a72', 'B': '#7a6248', 'T': '#6e6258', 'U': '#5d5648', 'X': '#4a2c22' };
AB.drawTerrainTile = function drawPaintedTerrainTile(ctx, ch, x, y, t) {
  const px = AB.BX + x * AB.TILE, py = AB.BY + y * AB.TILE, S = AB.TILE, h = AB.tileHash(x, y);
  ctx.fillStyle = TILE_BASE[ch]; ctx.fillRect(px, py, S, S);
  ctx.fillStyle = h > 0.5 ? 'rgba(255,230,180,0.07)' : 'rgba(0,0,0,0.10)';
  ctx.fillRect(px, py, S, S);
  // speckle texture
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 5; i++) ctx.fillRect(px + AB.tileHash(x * 9 + i, y) * (S - 4), py + AB.tileHash(x, y * 9 + i) * (S - 4), 3, 2);
  const cx = px + S / 2, cy = py + S / 2;
  if (ch === 'F') { // cinder pines
    for (const [ox, oy, s] of [[-14, 6, 1], [12, 10, 0.8], [0, -8, 1.15]]) {
      ctx.fillStyle = '#243d22'; ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - 24 * s); ctx.lineTo(cx + ox - 11 * s, cy + oy + 8 * s); ctx.lineTo(cx + ox + 11 * s, cy + oy + 8 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a7a3a'; ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - 24 * s); ctx.lineTo(cx + ox - 6 * s, cy + oy - 2 * s); ctx.lineTo(cx + ox + 6 * s, cy + oy - 2 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff9a4c'; ctx.fillRect(cx + ox - 1.5, cy + oy - 26 * s, 3, 3);
    }
  } else if (ch === 'H') { // crag
    ctx.fillStyle = '#5d554c'; ctx.beginPath(); ctx.moveTo(px + 6, py + S - 8); ctx.lineTo(cx, py + 8); ctx.lineTo(px + S - 6, py + S - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a9184'; ctx.beginPath(); ctx.moveTo(cx, py + 8); ctx.lineTo(cx + 13, py + 30); ctx.lineTo(cx - 4, py + 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(cx - 2, py + 6, 4, 4);
  } else if (ch === '~') { // ash river
    ctx.strokeStyle = 'rgba(160,220,240,0.55)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); const yy = py + 14 + i * 18 + Math.sin(t * 0.003 + x + i) * 2;
      ctx.moveTo(px + 4, yy); ctx.quadraticCurveTo(cx, yy - 6, px + S - 4, yy); ctx.stroke(); }
  } else if (ch === 'B') { // bridge planks
    ctx.fillStyle = '#2e5a72'; ctx.fillRect(px, py, S, S);
    ctx.fillStyle = '#9a7a52'; for (let i = 0; i < 4; i++) ctx.fillRect(px + 2, py + 4 + i * 15, S - 4, 11);
    ctx.fillStyle = '#6e5232'; ctx.fillRect(px + 2, py, 6, S); ctx.fillRect(px + S - 8, py, 6, S);
  } else if (ch === 'T') { // fort with banner
    ctx.fillStyle = '#8a7f72'; ctx.fillRect(px + 7, py + 16, S - 14, S - 22);
    ctx.fillStyle = '#6e6258'; for (let i = 0; i < 4; i++) ctx.fillRect(px + 7 + i * 13, py + 8, 9, 10);
    ctx.fillStyle = '#3d342c'; ctx.fillRect(cx - 6, py + 34, 12, 20);
    ctx.strokeStyle = '#2c2118'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx, py + 16); ctx.lineTo(cx, py - 2); ctx.stroke();
    ctx.fillStyle = '#c93b2e'; ctx.beginPath(); ctx.moveTo(cx, py - 2); ctx.lineTo(cx + 17, py + 3); ctx.lineTo(cx, py + 9); ctx.closePath(); ctx.fill();
  } else if (ch === 'U') { // broken ruin columns
    ctx.fillStyle = '#9a9184'; ctx.fillRect(px + 10, py + 18, 9, 34); ctx.fillRect(px + S - 20, py + 26, 9, 26);
    ctx.fillStyle = '#b5aa98'; ctx.fillRect(px + 8, py + 13, 13, 6); ctx.fillRect(px + S - 22, py + 21, 13, 6);
    ctx.fillStyle = '#7d7468'; ctx.fillRect(px + 24, py + S - 14, 16, 7);
  } else if (ch === 'X') { // ember vent
    const pulse = 0.6 + 0.4 * Math.sin(t * 0.008 + x * 2 + y);
    const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
    rg.addColorStop(0, 'rgba(255,220,120,' + pulse + ')'); rg.addColorStop(0.5, 'rgba(255,110,40,0.75)'); rg.addColorStop(1, 'rgba(120,30,10,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2c1a12'; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(px + 8, cy); ctx.lineTo(cx - 6, cy - 5); ctx.lineTo(cx + 8, cy + 4); ctx.lineTo(px + S - 8, cy - 3); ctx.stroke();
  } else if (ch === 'R') { // road ruts
    ctx.strokeStyle = 'rgba(90,66,40,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px, cy - 10); ctx.lineTo(px + S, cy - 10); ctx.moveTo(px, cy + 10); ctx.lineTo(px + S, cy + 10); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(24,16,10,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, S - 1, S - 1);
};

// One figure per class — silhouette first, colour second, readable at thumbnail size.
AB.drawUnitFigure = function drawUnitSilhouette(ctx, u, cx, cy, scale, t, acting) {
  const s = scale * (u.cls === 'boss' ? 1.28 : u.cls === 'brute' ? 1.16 : 1);
  const bob = acting ? Math.sin(t * 0.012) * 2 : Math.sin(t * 0.004 + u.x * 2 + u.y) * 1;
  cy += bob;
  ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.beginPath(); ctx.ellipse(cx, cy + 22 * s, 17 * s, 6 * s, 0, 0, 7); ctx.fill();
  const body = (w, hgt, col) => { ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(cx - w * s, cy + 20 * s); ctx.lineTo(cx - w * 0.72 * s, cy - hgt * s);
    ctx.lineTo(cx + w * 0.72 * s, cy - hgt * s); ctx.lineTo(cx + w * s, cy + 20 * s); ctx.closePath(); ctx.fill(); };
  const head = (r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy - 20 * s, r * s, 0, 7); ctx.fill(); };
  const line = (x1, y1, x2, y2, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + x1 * s, cy + y1 * s); ctx.lineTo(cx + x2 * s, cy + y2 * s); ctx.stroke(); };
  if (u.cls === 'warden') {
    body(13, 12, u.dark); head(8, '#e8c39a');
    ctx.fillStyle = '#c9ccd4'; ctx.beginPath(); ctx.arc(cx, cy - 22 * s, 9 * s, Math.PI, 0); ctx.fill(); // helm
    ctx.fillStyle = u.color; ctx.beginPath(); // tower shield
    ctx.moveTo(cx - 20 * s, cy - 12 * s); ctx.lineTo(cx - 4 * s, cy - 12 * s); ctx.lineTo(cx - 4 * s, cy + 8 * s);
    ctx.lineTo(cx - 12 * s, cy + 20 * s); ctx.lineTo(cx - 20 * s, cy + 8 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a1f1f'; ctx.fillRect(cx - 14.5 * s, cy - 10 * s, 5 * s, 22 * s);
    line(14, -6, 22, -20, '#d8dde6', 3.5); // sword
  } else if (u.cls === 'lancer') {
    body(11, 13, u.dark); head(7.5, '#e8c39a');
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.moveTo(cx - 8 * s, cy - 24 * s); ctx.lineTo(cx, cy - 34 * s); ctx.lineTo(cx + 8 * s, cy - 24 * s); ctx.closePath(); ctx.fill();
    line(10, 18, 20, -30, '#8a6a42', 3); // long spear
    ctx.fillStyle = '#e8eef4'; ctx.beginPath(); ctx.moveTo(cx + 20 * s, cy - 38 * s); ctx.lineTo(cx + 15 * s, cy - 27 * s); ctx.lineTo(cx + 24 * s, cy - 27 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c93b2e'; ctx.beginPath(); ctx.moveTo(cx + 19 * s, cy - 26 * s); ctx.lineTo(cx + 30 * s, cy - 21 * s); ctx.lineTo(cx + 19 * s, cy - 16 * s); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'archer') {
    body(11, 12, u.dark); head(7.5, '#d9a878');
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(cx, cy - 21 * s, 10 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(cx + 6 * s, cy - 10 * s); ctx.lineTo(cx - 6 * s, cy - 10 * s); ctx.closePath(); ctx.fill(); // hood
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(cx + 15 * s, cy - 4 * s, 17 * s, -1.25, 1.25); ctx.stroke(); // bow
    line(20, -18, 20, 10, 'rgba(240,240,230,0.85)', 1.2);
  } else if (u.cls === 'mage') {
    body(12, 12, u.dark); head(7.5, '#f0c8a0');
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.moveTo(cx - 13 * s, cy - 22 * s); ctx.lineTo(cx + 2 * s, cy - 42 * s); ctx.lineTo(cx + 11 * s, cy - 22 * s); ctx.closePath(); ctx.fill(); // tall hat
    line(13, 18, 17, -24, '#6e4a2c', 3);
    const fl = 0.7 + 0.3 * Math.sin(t * 0.02);
    const rg = ctx.createRadialGradient(cx + 17 * s, cy - 28 * s, 1, cx + 17 * s, cy - 28 * s, 11 * s * fl);
    rg.addColorStop(0, 'rgba(255,230,150,0.95)'); rg.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx + 17 * s, cy - 28 * s, 11 * s * fl, 0, 7); ctx.fill();
  } else if (u.cls === 'mender') {
    body(13, 12, '#e6dcc4'); head(7.5, '#e8c39a');
    ctx.fillStyle = '#fff6e0'; ctx.beginPath(); ctx.arc(cx, cy - 21 * s, 10 * s, Math.PI, 0); ctx.lineTo(cx + 10 * s, cy - 6 * s); ctx.lineTo(cx - 10 * s, cy - 6 * s); ctx.closePath(); ctx.fill(); // veil
    line(13, 18, 15, -22, '#9a7f52', 3);
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(cx + 15 * s, cy - 26 * s, 5 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#c93b2e'; ctx.fillRect(cx - 2 * s, cy - 6 * s, 4 * s, 13 * s); ctx.fillRect(cx - 6.5 * s, cy - 1.5 * s, 13 * s, 4 * s); // cross
  } else if (u.cls === 'raider') {
    body(11, 12, u.dark); head(7.5, '#c98f66');
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(cx, cy - 21 * s, 10 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#2c2118'; ctx.fillRect(cx - 8 * s, cy - 20 * s, 16 * s, 5 * s); // mask band
    line(12, -2, 22, -14, '#d8dde6', 3.5); line(-12, 2, -20, -8, '#d8dde6', 3);
  } else if (u.cls === 'crossbow') {
    body(11, 12, u.dark); head(7.5, '#d9a878');
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.moveTo(cx - 10 * s, cy - 24 * s); ctx.lineTo(cx + 10 * s, cy - 24 * s); ctx.lineTo(cx, cy - 34 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d4630'; ctx.fillRect(cx + 2 * s, cy - 8 * s, 22 * s, 5 * s); ctx.fillRect(cx + 16 * s, cy - 16 * s, 4 * s, 20 * s); // crossbow
  } else if (u.cls === 'brute') {
    body(17, 14, u.dark); head(8.5, '#b98a68');
    ctx.fillStyle = u.color; ctx.fillRect(cx - 18 * s, cy - 16 * s, 36 * s, 9 * s); // shoulder slab
    ctx.fillStyle = '#3d3d46'; ctx.fillRect(cx - 9 * s, cy - 27 * s, 18 * s, 7 * s);
    line(18, -6, 27, -26, '#6e5232', 5); ctx.fillStyle = '#55555f'; ctx.fillRect(cx + 20 * s, cy - 36 * s, 13 * s, 13 * s); // maul
  } else if (u.cls === 'hexer') {
    body(12, 13, u.dark); head(7.5, '#d9c8a8');
    ctx.strokeStyle = u.color; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(cx, cy - 24 * s, 9 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); // horned circlet
    line(-9, -28, -15, -36, u.color, 3); line(9, -28, 15, -36, u.color, 3);
    ctx.fillStyle = '#e8e0c8'; ctx.fillRect(cx + 8 * s, cy - 10 * s, 13 * s, 16 * s); // hex book
    ctx.fillStyle = u.color; ctx.fillRect(cx + 11 * s, cy - 6 * s, 7 * s, 3 * s);
  } else if (u.cls === 'boss') {
    body(15, 15, '#3a1414'); head(9, '#e0aa80');
    ctx.fillStyle = '#2c2c34'; ctx.fillRect(cx - 19 * s, cy - 17 * s, 38 * s, 10 * s); // pauldrons
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.arc(cx, cy - 25 * s, 10 * s, Math.PI, 0); ctx.fill(); // crown helm
    line(-10, -30, -20, -44, '#e8eef4', 4); line(10, -30, 20, -44, '#e8eef4', 4); // horns
    line(16, 16, 26, -30, '#4a4a55', 4.5);
    ctx.fillStyle = '#ff7a3c'; ctx.beginPath(); ctx.moveTo(cx + 26 * s, cy - 42 * s); ctx.lineTo(cx + 19 * s, cy - 27 * s); ctx.lineTo(cx + 32 * s, cy - 27 * s); ctx.closePath(); ctx.fill(); // ember blade
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(cx - 3 * s, cy - 8 * s, 6 * s, 16 * s);
  }
  // side ring + status pips
  ctx.strokeStyle = u.side === 'player' ? '#ffd98a' : '#ff6a5c'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 22 * s, 18 * s, 6.5 * s, 0, 0, 7); ctx.stroke();
  if (u.burning > 0) { ctx.fillStyle = '#ff8a3c'; ctx.beginPath(); ctx.arc(cx - 16 * s, cy - 26 * s, 5 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe14c'; ctx.beginPath(); ctx.moveTo(cx - 16 * s, cy - 32 * s); ctx.lineTo(cx - 20 * s, cy - 23 * s); ctx.lineTo(cx - 12 * s, cy - 23 * s); ctx.closePath(); ctx.fill(); }
  if (u.marked > 0) { ctx.strokeStyle = '#ffe14c'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy - 4 * s, 21 * s, 0, 7); ctx.stroke();
    if (scale > 0.6) { ctx.fillStyle = '#ffe14c'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,6,4,0.9)'; ctx.strokeText('MARK', cx, cy - 48 * s); ctx.fillText('MARK', cx, cy - 48 * s); } }
};
