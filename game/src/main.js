// ASHEN BANNER — main: game state, turn flow, input (mouse + keyboard), the
// side panel (unit card, damage forecast, actions, battle log), campaign
// progression with XP/upgrades, and deterministic ?shot= staging for screenshots.
'use strict';
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'), SEED = parseInt(params.get('seed') || '7', 10);
let buttons = [], shake = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const G = { phase: 'title', difficulty: 1, mapIdx: 0, roster: {}, log: [], floats: [], particles: [],
  help: false, speed: 1, campaignDone: false };
AB.SQUAD.forEach(s => G.roster[s.name] = { hp: 0, atk: 0, move: 0, armour: 0, xp: 0, level: 1 });

function logLine(text, color) { G.log.push({ text, color: color || '#e8dcc4' }); if (G.log.length > 40) G.log.shift(); }
function addFloat(x, y, text, color, big) { G.floats.push({ x, y, text, color, big: !!big, t0: performance.now() + (SHOT ? 1750 : 0) }); }
function burstParticles(x, y, color, n) { for (let i = 0; i < (n || 16); i++) G.particles.push({
  x, y, vx: (Math.random() - 0.5) * 3.4, vy: -Math.random() * 3 - 0.6, life: 1, color }); }

function startMap(idx) {
  const map = AB.MAPS[idx];
  const units = [];
  AB.SQUAD.forEach((s, i) => units.push(AB.makeUnit(AB.CLASSES[s.cls], s.cls, s.name, 'player',
    map.spawns[i][0], map.spawns[i][1], G.roster[s.name])));
  const hpMul = [0.85, 1, 1.18][G.difficulty], atkAdd = [0, 0, 1][G.difficulty];
  map.foes.forEach(([cls, x, y], i) => { const u = AB.makeUnit(AB.FOES[cls], cls,
    cls === 'boss' ? 'Varghul' : AB.FOES[cls].name.split(' ')[1] + ' ' + (i + 1), 'enemy', x, y);
    u.maxHp = u.hp = Math.round(u.hp * hpMul); u.atk += atkAdd; units.push(u); });
  Object.assign(G, { phase: 'battle', mapIdx: idx, map, units, round: 1, busy: false,
    mode: 'move', sel: null, forecast: null, hover: null, cursor: { x: 1, y: 3 }, inspect: null, undo: null });
  G.order = AB.buildTurnOrder(units); G.turnIdx = 0;
  logLine('— ' + map.name + ' —', '#ffd98a'); logLine(map.goal, '#cfe3ff');
  startTurn();
}
function currentUnit() { return G.order && G.order[G.turnIdx]; }

async function playEvents(events) {
  for (const e of events) {
    const c = AB.tileCenter(e.def.x, e.def.y);
    if (e.type === 'hit' || e.type === 'crit') { addFloat(c.x, c.y - 34, e.text, e.type === 'crit' ? '#ffe14c' : '#ff9a7a', e.type === 'crit');
      burstParticles(c.x, c.y - 8, '#ffb27a', e.type === 'crit' ? 26 : 15); shake = e.type === 'crit' ? 7 : 4;
      AB.audio.playSfx(e.type); logLine(e.att.name + ' hits ' + e.def.name + ' for ' + e.dmg + (e.type === 'crit' ? ' (CRIT!)' : ''), '#ffb27a'); }
    else if (e.type === 'miss') { addFloat(c.x, c.y - 34, e.text, '#cfe3ff', true); AB.audio.playSfx('miss');
      logLine(e.att.name + ' misses ' + e.def.name + ' (rolled ' + e.roll + ' vs ' + e.hit + '%) — ' + e.text.replace('MISS — ', ''), '#9fc3e8'); }
    else if (e.type === 'counter') { addFloat(c.x, c.y - 34, e.text, '#ffd98a', true); AB.audio.playSfx('hit');
      logLine(e.att.name + ' counters ' + e.def.name + ' for ' + e.dmg, '#ffd98a'); }
    else if (e.type === 'heal') { addFloat(c.x, c.y - 34, e.text, '#9fe8a8', true); burstParticles(c.x, c.y - 10, '#9fe8a8', 14); AB.audio.playSfx('heal'); }
    else if (e.type === 'burn') { addFloat(c.x, c.y - 34, e.text, '#ff8a3c', e.dmg > 0); if (e.dmg) logLine(e.def.name + ' burns for ' + e.dmg, '#ff8a3c'); }
    else if (e.type === 'death') { addFloat(c.x, c.y - 40, e.text, '#ff6a5c', true); burstParticles(c.x, c.y - 8, '#c93b2e', 24);
      AB.audio.playSfx('death'); logLine(e.text + '!', '#ff6a5c');
      if (e.def.side === 'enemy' && e.att) gainXp(e.att, 30); }
    await sleep(340 / G.speed);
  }
}
function gainXp(unit, amount) { if (!unit || unit.side !== 'player') return;
  const r = G.roster[unit.name]; r.xp += amount;
  if (r.xp >= 60) { r.xp -= 60; r.level++; r.pendingUpgrade = true; logLine(unit.name + ' reached level ' + r.level + '!', '#ffe14c'); } }

async function animatePath(unit, path) {
  for (let i = 1; i < path.length; i++) { unit.x = path[i].x; unit.y = path[i].y; AB.audio.playSfx('move'); await sleep(150 / G.speed); }
  unit.movedTiles = path.length - 1;
}
function redirectGuard(target, attacker) { // Oathguard: warden steps in for a guarded ally
  const w = G.units.find(u => u.hp > 0 && u.cls === 'warden' && u.guarding === target);
  if (w && target !== w && AB.manhattan(w, target) <= 1 && AB.manhattan(w, attacker) <= 2) {
    logLine('Bram guards ' + target.name + ' and takes the blow!', '#ffd98a'); return w; }
  return target;
}

async function startTurn() {
  if (G.phase !== 'battle') return;
  let u = currentUnit();
  while (u && u.hp <= 0) { G.turnIdx++; u = currentUnit(); }
  if (!u) { G.round++; G.order = AB.buildTurnOrder(G.units); G.turnIdx = 0;
    if (checkEnd()) return; logLine('— Round ' + G.round + ' —', '#ffd98a'); return startTurn(); }
  G.sel = u; G.mode = 'move'; G.forecast = null; G.undo = null; u.movedTiles = 0;
  G.cursor = { x: u.x, y: u.y }; G.inspect = u;
  const up = AB.applyTurnUpkeep(G, u);
  if (up.length) { G.busy = true; await playEvents(up); G.busy = false; }
  if (checkEnd()) return;
  if (u.hp <= 0) return endTurn();
  if (u.side === 'enemy') { G.busy = true; await enemyAct(u); G.busy = false; if (!checkEnd()) endTurn(); }
  else { G.moveRange = AB.computeMoveRange(G, u); AB.audio.playSfx('select'); }
}
function endTurn() { G.turnIdx++; startTurn(); }
function checkEnd() {
  const r = AB.checkObjective(G); if (!r) return false;
  if (r === 'defeat') { G.phase = 'defeat'; AB.audio.playSfx('defeat'); return true; }
  AB.audio.playSfx('victory');
  G.units.filter(u => u.side === 'player' && u.hp > 0).forEach(u => gainXp(u, 20));
  if (G.mapIdx >= AB.MAPS.length - 1) { G.phase = 'victory'; G.campaignDone = true; }
  else { G.phase = 'upgrade'; G.upgradeQueue = AB.SQUAD.map(s => s.name).filter(n => G.roster[n].pendingUpgrade); }
  return true;
}
async function enemyAct(foe) {
  await sleep(320 / G.speed);
  const plan = AB.enemyPlanTurn(G, foe);
  if (plan.path.length > 1) await animatePath(foe, plan.path);
  if (plan.kind === 'attack' && plan.target && plan.target.hp > 0) {
    const target = redirectGuard(plan.target, foe);
    logLine(foe.name + ' attacks ' + target.name + '!', '#ff9a7a');
    await playEvents(AB.resolveAttack(G, foe, target, { movedTiles: foe.movedTiles }));
  } else if (plan.kind === 'breath' && plan.caught) {
    foe.cd = 3; logLine('Varghul breathes ember over the company!', '#ff8a3c'); AB.audio.playSfx('fire');
    for (const p of plan.caught) { if (p.hp <= 0) continue; p.hp = Math.max(0, p.hp - 9); p.burning = Math.max(p.burning, 2);
      const c = AB.tileCenter(p.x, p.y); addFloat(c.x, c.y - 34, 'EMBER -9', '#ff8a3c', true); burstParticles(c.x, c.y - 8, '#ff8a3c', 20); }
    await sleep(500 / G.speed);
  } else logLine(foe.name + ' advances…', '#b8a888');
  await sleep(220 / G.speed);
}

// ---- player actions ----
async function playerMoveTo(node) {
  const u = G.sel; G.undo = { x: u.x, y: u.y }; G.busy = true;
  await animatePath(u, AB.pathTo(node)); G.busy = false; G.mode = 'menu';
}
async function confirmAttack() {
  const { att, def } = G.forecast; G.forecast = null; G.busy = true;
  const target = redirectGuard(def, att);
  logLine(att.name + ' attacks ' + target.name + '!', '#ffd98a');
  await playEvents(AB.resolveAttack(G, att, target, { movedTiles: att.movedTiles }));
  G.busy = false; if (!checkEnd()) endTurn();
}
async function useAbility(which, tx, ty) {
  const u = G.sel, ab = which === 1 ? u.ability : u.ability2, target = AB.unitAt(G, tx, ty);
  G.busy = true; G.mode = 'menu';
  if (ab.id === 'shove' && target) { u.cd = ab.cd;
    const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y), nx = target.x + dx, ny = target.y + dy;
    const blocked = !AB.inBoard(nx, ny) || AB.terrainAt(G, nx, ny).cost >= 99 || AB.unitAt(G, nx, ny);
    if (blocked) { target.hp = Math.max(0, target.hp - 5); logLine(u.name + ' slams ' + target.name + ' into the obstacle (+5)!', '#ffd98a');
      await playEvents([{ type: 'hit', att: u, def: target, dmg: 5, text: 'SLAM -5' }]); }
    else { target.x = nx; target.y = ny; logLine(u.name + ' shoves ' + target.name + (G.map.rows[ny][nx] === 'X' ? ' into the ember vent!' : ' back!'), '#ffd98a');
      AB.audio.playSfx('hit'); await sleep(300); }
    if (target.hp <= 0) await playEvents([{ type: 'death', def: target, att: u, text: target.name + ' falls' }]);
  } else if (ab.id === 'guard' && target) { u.cd2 = ab.cd; u.guarding = target;
    logLine(u.name + ' oathguards ' + target.name + '.', '#ffd98a'); AB.audio.playSfx('heal');
    const c = AB.tileCenter(target.x, target.y); addFloat(c.x, c.y - 34, 'GUARDED', '#ffd98a', true); await sleep(350);
  } else if (ab.id === 'pierce' && target) { u.cd = ab.cd;
    const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
    const behind = AB.unitAt(G, target.x + dx, target.y + dy);
    await playEvents(AB.resolveAttack(G, u, target, { movedTiles: u.movedTiles }));
    if (behind && behind.side === 'enemy' && behind.hp > 0) { behind.hp = Math.max(0, behind.hp - 8);
      logLine('The thrust pierces through to ' + behind.name + '!', '#7fd4c1');
      await playEvents([{ type: 'hit', att: u, def: behind, dmg: 8, text: 'PIERCE -8' }]);
      if (behind.hp <= 0) await playEvents([{ type: 'death', def: behind, att: u, text: behind.name + ' falls' }]); }
  } else if (ab.id === 'mark' && target) { u.cd = ab.cd; target.marked = 2;
    logLine(u.name + ' marks ' + target.name + ' — focus fire! (+20 hit, +3 dmg)', '#ffe14c'); AB.audio.playSfx('select');
    const c = AB.tileCenter(target.x, target.y); addFloat(c.x, c.y - 38, 'MARKED', '#ffe14c', true); await sleep(380);
  } else if (ab.id === 'burst') { u.cd = ab.cd; AB.audio.playSfx('fire'); shake = 6;
    logLine(u.name + ' unleashes an Ember Burst!', '#ff8a3c');
    for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const v = AB.unitAt(G, tx + ox, ty + oy), c = AB.tileCenter(tx + ox, ty + oy);
      burstParticles(c.x, c.y - 6, '#ff8a3c', 18);
      if (v && v.side === 'enemy') { v.hp = Math.max(0, v.hp - 8); v.burning = Math.max(v.burning, 2);
        addFloat(c.x, c.y - 34, 'BURST -8', '#ff8a3c', true);
        if (v.hp <= 0) await playEvents([{ type: 'death', def: v, att: u, text: v.name + ' falls' }]); } }
    await sleep(520);
  } else if (ab.id === 'heal' && target) { u.cd = ab.cd;
    const h = Math.min(12, target.maxHp - target.hp); target.hp += h; target.burning = 0;
    logLine(u.name + ' mends ' + target.name + ' (+' + h + ', cleansed).', '#9fe8a8');
    await playEvents([{ type: 'heal', def: target, dmg: h, text: '+' + h + ' HP' }]);
  } else if (ab.id === 'aegis' && target) { u.cd2 = ab.cd; target.aegis = 2;
    logLine(u.name + ' wraps ' + target.name + ' in Aegis (+3 armour, +15 avoid).', '#cfe3ff'); AB.audio.playSfx('heal');
    const c = AB.tileCenter(target.x, target.y); addFloat(c.x, c.y - 34, 'AEGIS', '#cfe3ff', true); await sleep(380);
  }
  G.busy = false; if (!checkEnd()) endTurn();
}
function abilityTargets(u, ab) {
  const out = [];
  for (let y = 0; y < AB.ROWS; y++) for (let x = 0; x < AB.COLS; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y), v = AB.unitAt(G, x, y);
    if (ab.id === 'shove' && v && v.side === 'enemy' && d === 1) out.push({ x, y });
    else if (ab.id === 'guard' && v && v.side === 'player' && v !== u && d <= 2) out.push({ x, y });
    else if (ab.id === 'pierce' && v && v.side === 'enemy' && d >= 1 && d <= 2) out.push({ x, y });
    else if (ab.id === 'mark' && v && v.side === 'enemy' && d <= 4) out.push({ x, y });
    else if (ab.id === 'burst' && d <= 3 && AB.terrainAt(G, x, y).cost < 99) out.push({ x, y });
    else if ((ab.id === 'heal' || ab.id === 'aegis') && v && v.side === 'player' && d <= 3) out.push({ x, y });
  }
  return out;
}

// ---- input ----
function tileFromEvent(e) { const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * AB.W / r.width, my = (e.clientY - r.top) * AB.H / r.height;
  return { mx, my, tx: Math.floor((mx - AB.BX) / AB.TILE), ty: Math.floor((my - AB.BY) / AB.TILE) }; }
cv.addEventListener('mousemove', e => { const { tx, ty } = tileFromEvent(e);
  G.hover = AB.inBoard(tx, ty) ? { x: tx, y: ty } : null; if (G.hover) G.cursor = G.hover; });
cv.addEventListener('click', e => { AB.audio.ensureAudio(); const { mx, my, tx, ty } = tileFromEvent(e);
  for (const b of buttons) if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h && !b.disabled) { b.cb(); return; }
  if (AB.inBoard(tx, ty)) clickTile(tx, ty); });
function clickTile(tx, ty) {
  if (G.phase !== 'battle' || G.busy || G.help) return;
  const u = G.sel; if (!u || u.side !== 'player') { const v = AB.unitAt(G, tx, ty); if (v) G.inspect = v; return; }
  const v = AB.unitAt(G, tx, ty);
  if (G.mode === 'move') {
    const node = G.moveRange && G.moveRange.get(AB.key(tx, ty));
    if (node && (tx !== u.x || ty !== u.y)) return playerMoveTo(node);
    if (tx === u.x && ty === u.y) { G.mode = 'menu'; return; }
    if (v) G.inspect = v;
  } else if (G.mode === 'target-attack') {
    if (v && v.side === 'enemy' && AB.canAttack(G, u, v)) { G.forecast = { att: u, def: v, f: AB.forecastAttack(G, u, v, { movedTiles: u.movedTiles }) }; G.mode = 'forecast'; }
    else if (v) G.inspect = v;
  } else if (G.mode === 'target-ability' || G.mode === 'target-ability2') {
    const which = G.mode === 'target-ability' ? 1 : 2, ab = which === 1 ? u.ability : u.ability2;
    if (abilityTargets(u, ab).some(t => t.x === tx && t.y === ty)) useAbility(which, tx, ty);
    else if (v) G.inspect = v;
  } else if (v) G.inspect = v;
}
window.addEventListener('keydown', e => {
  AB.audio.ensureAudio();
  const k = e.key.toLowerCase();
  if (k === 'h') G.help = !G.help;
  else if (k === 'm') AB.audio.muted = !AB.audio.muted;
  else if (k === 'escape') { if (G.help) G.help = false;
    else if (G.mode === 'forecast') { G.forecast = null; G.mode = 'target-attack'; }
    else if (G.mode.startsWith('target')) G.mode = 'menu'; }
  else if (k === 'tab') { e.preventDefault();
    const alive = G.units ? G.units.filter(u => u.hp > 0) : [];
    const i = alive.indexOf(G.inspect); G.inspect = alive[(i + 1) % alive.length] || null;
    if (G.inspect) G.cursor = { x: G.inspect.x, y: G.inspect.y }; }
  else if (k.startsWith('arrow')) { e.preventDefault();
    G.cursor.x = Math.max(0, Math.min(AB.COLS - 1, G.cursor.x + (k === 'arrowright' ? 1 : k === 'arrowleft' ? -1 : 0)));
    G.cursor.y = Math.max(0, Math.min(AB.ROWS - 1, G.cursor.y + (k === 'arrowdown' ? 1 : k === 'arrowup' ? -1 : 0)));
    G.hover = { ...G.cursor }; }
  else if (k === 'enter') clickTile(G.cursor.x, G.cursor.y);
  else if (k === ' ' && G.phase === 'battle' && !G.busy && G.sel && G.sel.side === 'player' && G.mode !== 'forecast') { e.preventDefault(); endTurn(); }
});
function fitCanvas() { const s = Math.min(innerWidth / AB.W, innerHeight / AB.H);
  cv.style.width = AB.W * s + 'px'; cv.style.height = AB.H * s + 'px'; }
window.addEventListener('resize', fitCanvas); fitCanvas();

// ---- drawing helpers ----
function panel(x, y, w, h, fill) { ctx.fillStyle = fill || 'rgba(26,18,14,0.88)';
  ctx.strokeStyle = 'rgba(255,217,138,0.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke(); }
function text(str, x, y, size, color, align, bold) { ctx.fillStyle = color || '#f2e3c9';
  ctx.font = (bold ? 'bold ' : '') + size + 'px Georgia, serif'; ctx.textAlign = align || 'left'; ctx.fillText(str, x, y); }
function addButton(x, y, w, h, label, cb, opts) { opts = opts || {};
  buttons.push({ x, y, w, h, cb, disabled: opts.disabled });
  ctx.fillStyle = opts.disabled ? 'rgba(80,70,60,0.7)' : opts.primary ? '#a63d1c' : 'rgba(74,52,34,0.95)';
  ctx.strokeStyle = opts.primary ? '#ffb27a' : 'rgba(255,217,138,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + (opts.size || 16) * 0.36, opts.size || 16,
    opts.disabled ? '#9a8a76' : '#ffe9c4', 'center', true); }

function drawTurnOrderQueue(t) {
  text('TURN ORDER', AB.BX, 96, 15, '#ffd98a', 'left', true);
  text('Round ' + G.round + (G.map.objective === 'hold' ? ' / hold ' + G.map.holdRounds : ''), AB.BX + 118, 96, 15, '#cfe3ff');
  const order = G.order.filter(u => u.hp > 0);
  order.forEach((u, i) => { const x = AB.BX + 218 + i * 40, y = 62, cur = u === currentUnit();
    ctx.fillStyle = cur ? '#a63d1c' : u.side === 'player' ? 'rgba(74,52,34,0.92)' : 'rgba(60,26,26,0.92)';
    ctx.strokeStyle = cur ? '#ffe14c' : u.side === 'player' ? '#ffd98a' : '#ff8a7a'; ctx.lineWidth = cur ? 3 : 1.5;
    ctx.beginPath(); ctx.roundRect(x, y, 36, 44, 7); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, 36, 44, 7); ctx.clip();
    AB.drawUnitFigure(ctx, u, x + 18, y + 26, 0.52, t, cur); ctx.restore();
    text(u.name.slice(0, 5), x + 18, y + 56, 9.5, cur ? '#ffe14c' : '#e8dcc4', 'center', cur);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 3, y + 39, 30, 4);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#7fd46e' : '#ff6a5c'; ctx.fillRect(x + 3, y + 39, 30 * u.hp / u.maxHp, 4); });
}
function drawBoard(t) {
  // board frame
  ctx.fillStyle = 'rgba(20,12,10,0.65)'; ctx.beginPath();
  ctx.roundRect(AB.BX - 8, AB.BY - 8, AB.COLS * AB.TILE + 16, AB.ROWS * AB.TILE + 16, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < AB.ROWS; y++) for (let x = 0; x < AB.COLS; x++)
    AB.drawTerrainTile(ctx, G.map.rows[y][x], x, y, t);
  const u = G.sel, myTurn = u && u.side === 'player' && !G.busy;
  // move overlay (translucent — board stays visible)
  if (myTurn && (G.mode === 'move' || G.mode === 'forecast') && G.moveRange) {
    for (const n of G.moveRange.values()) { if (n.x === u.x && n.y === u.y) continue;
      ctx.fillStyle = 'rgba(80,160,255,0.30)'; ctx.fillRect(AB.BX + n.x * AB.TILE + 2, AB.BY + n.y * AB.TILE + 2, AB.TILE - 4, AB.TILE - 4);
      ctx.strokeStyle = 'rgba(140,200,255,0.75)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(AB.BX + n.x * AB.TILE + 2.5, AB.BY + n.y * AB.TILE + 2.5, AB.TILE - 5, AB.TILE - 5); }
    if (G.hover && G.mode === 'move') { const node = G.moveRange.get(AB.key(G.hover.x, G.hover.y));
      if (node) { const path = AB.pathTo(node); ctx.strokeStyle = '#ffe14c'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
        ctx.beginPath(); path.forEach((p, i) => { const c = AB.tileCenter(p.x, p.y); i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y); }); ctx.stroke();
        text('cost ' + node.cost + ' / ' + u.move, AB.BX + G.hover.x * AB.TILE + AB.TILE / 2, AB.BY + G.hover.y * AB.TILE - 4, 14, '#ffe14c', 'center', true); } }
  }
  // attack range: red outline tiles only, never a filled blanket
  if (myTurn && (G.mode === 'target-attack' || G.mode === 'forecast' || G.mode === 'menu')) {
    for (const tile of AB.computeAttackTiles(G, u)) {
      ctx.strokeStyle = 'rgba(255,80,60,0.95)'; ctx.lineWidth = 3;
      ctx.strokeRect(AB.BX + tile.x * AB.TILE + 3.5, AB.BY + tile.y * AB.TILE + 3.5, AB.TILE - 7, AB.TILE - 7);
      ctx.fillStyle = 'rgba(255,60,40,0.10)'; ctx.fillRect(AB.BX + tile.x * AB.TILE + 3, AB.BY + tile.y * AB.TILE + 3, AB.TILE - 6, AB.TILE - 6); }
  }
  if (myTurn && G.mode.startsWith('target-ability')) {
    const ab = G.mode === 'target-ability' ? u.ability : u.ability2;
    for (const tile of abilityTargets(u, ab)) {
      ctx.strokeStyle = '#ffe14c'; ctx.lineWidth = 3;
      ctx.strokeRect(AB.BX + tile.x * AB.TILE + 3.5, AB.BY + tile.y * AB.TILE + 3.5, AB.TILE - 7, AB.TILE - 7);
      ctx.fillStyle = 'rgba(255,225,76,0.14)'; ctx.fillRect(AB.BX + tile.x * AB.TILE + 3, AB.BY + tile.y * AB.TILE + 3, AB.TILE - 6, AB.TILE - 6); }
    if (ab.id === 'burst' && G.hover) for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!AB.inBoard(G.hover.x + ox, G.hover.y + oy)) continue;
      ctx.fillStyle = 'rgba(255,110,40,0.38)';
      ctx.fillRect(AB.BX + (G.hover.x + ox) * AB.TILE + 2, AB.BY + (G.hover.y + oy) * AB.TILE + 2, AB.TILE - 4, AB.TILE - 4); }
  }
  // cursor + hover
  if (G.cursor) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(AB.BX + G.cursor.x * AB.TILE + 1.5, AB.BY + G.cursor.y * AB.TILE + 1.5, AB.TILE - 3, AB.TILE - 3); }
  // units
  const sorted = G.units.filter(v => v.hp > 0).sort((a, b) => a.y - b.y);
  for (const v of sorted) {
    v.px += (v.x - v.px) * 0.22; v.py += (v.y - v.py) * 0.22;
    const c = { x: AB.BX + v.px * AB.TILE + AB.TILE / 2, y: AB.BY + v.py * AB.TILE + AB.TILE / 2 };
    if (v === currentUnit()) { const r = 26 + Math.sin(t * 0.008) * 3;
      ctx.strokeStyle = '#ffe14c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 7); ctx.stroke(); }
    AB.drawUnitFigure(ctx, v, c.x, c.y - 2, 0.92, t, v === currentUnit());
    // name + HP bar
    ctx.fillStyle = 'rgba(10,6,4,0.72)'; ctx.beginPath(); ctx.roundRect(c.x - 27, c.y + 24, 54, 15, 4); ctx.fill();
    text(v.name, c.x, c.y + 35.5, 11, v.side === 'player' ? '#ffe9c4' : '#ffb0a4', 'center', true);
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(c.x - 25, c.y - 40, 50, 7);
    ctx.fillStyle = v.hp / v.maxHp > 0.35 ? '#7fd46e' : '#ff6a5c'; ctx.fillRect(c.x - 24, c.y - 39, 48 * v.hp / v.maxHp, 5);
    text(v.hp + '', c.x, c.y - 43, 12, '#fff', 'center', true);
  }
  // floats + particles
  const now = performance.now();
  G.floats = G.floats.filter(f => now - f.t0 < 1500);
  for (const f of G.floats) { const a = 1 - (now - f.t0) / 1500;
    ctx.globalAlpha = Math.min(1, a * 1.6);
    ctx.font = 'bold ' + (f.big ? 21 : 16) + 'px Georgia'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,6,4,0.9)';
    const yy = f.y - (now - f.t0) * 0.022; ctx.strokeText(f.text, f.x, yy);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, yy); ctx.globalAlpha = 1; }
  G.particles = G.particles.filter(p => p.life > 0);
  for (const p of G.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life -= 0.03;
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 4, 4); ctx.globalAlpha = 1; }
}
function drawUnitCard(u, x, y, w) {
  if (!u) return;
  text(u.name + ' · ' + (AB.CLASSES[u.cls] ? AB.CLASSES[u.cls].name : AB.FOES[u.cls].name) +
    (u.side === 'player' ? '  Lv' + G.roster[u.name].level : ''), x, y, 20, u.side === 'player' ? '#ffe9c4' : '#ffb0a4', 'left', true);
  text(u.title, x, y + 20, 13.5, '#c9b896');
  const stats = 'HP ' + u.hp + '/' + u.maxHp + '   Move ' + u.move + '   Atk ' + u.atk + '   Hit ' + u.hit +
    '%   Armour ' + u.armour + '   Range ' + u.range[0] + '-' + u.range[1] + '   Speed ' + u.spd;
  text(stats, x, y + 42, 14.5, '#f2e3c9', 'left', true);
  const terr = AB.terrainAt(G, u.x, u.y);
  text('Standing: ' + terr.name + ' — ' + terr.desc, x, y + 62, 13, '#a8c8e8');
  const status = [u.burning ? 'Burning ' + u.burning : '', u.marked ? 'MARKED' : '', u.aegis ? 'Aegis' : '',
    u.guarding ? 'Guarding ' + u.guarding.name : ''].filter(Boolean).join(' · ');
  if (status) text(status, x, y + 80, 13.5, '#ffe14c', 'left', true);
}
function drawForecastPanel(x, y, w) {
  const { att, def, f } = G.forecast;
  panel(x, y, w, 196, 'rgba(52,22,16,0.94)');
  text('⚔ DAMAGE FORECAST', x + 16, y + 30, 20, '#ffe14c', 'left', true);
  text(att.name + '  →  ' + def.name, x + 16, y + 56, 17, '#ffe9c4', 'left', true);
  text(f.hit + '%', x + 16, y + 102, 40, f.hit >= 75 ? '#7fd46e' : f.hit >= 50 ? '#ffd98a' : '#ff8a7a', 'left', true);
  text('HIT', x + 16, y + 122, 13, '#c9b896', 'left', true);
  text(f.dmg + ' dmg', x + 130, y + 102, 34, '#ffb27a', 'left', true);
  text('crit ' + f.crit + '% → ' + f.critDmg, x + 130, y + 122, 13.5, '#c9b896');
  text(def.name + ' HP ' + def.hp + ' → ' + f.defHpAfter + (f.lethal ? '  ☠ LETHAL' : ''), x + 300, y + 102, 17,
    f.lethal ? '#ff6a5c' : '#f2e3c9', 'left', true);
  text(f.counter ? 'Counter: ' + f.counter.hit + '% for ' + f.counter.dmg + ' dmg' : 'No counterattack',
    x + 300, y + 122, 14.5, f.counter ? '#ffd98a' : '#9fe8a8', 'left', true);
  f.reasons.slice(0, 3).forEach((r, i) => text('• ' + r, x + 16, y + 146 + i * 17, 13.5, '#a8c8e8'));
  addButton(x + w - 216, y + 140, 96, 42, '✕ Cancel', () => { G.forecast = null; G.mode = 'target-attack'; }, { size: 15 });
  addButton(x + w - 112, y + 140, 96, 42, '⚔ STRIKE', confirmAttack, { primary: true, size: 16 });
}
function drawSidePanel(t) {
  const x = AB.PANEL_X, w = AB.W - x - 22;
  panel(x, 116, w, 584);
  text(G.map.name, x + 16, 144, 19, '#ffd98a', 'left', true);
  text(G.map.goal, x + 16, 164, 13.5, '#cfe3ff');
  const foes = G.units.filter(u => u.side === 'enemy' && u.hp > 0).length;
  text('Foes left: ' + foes + '    ' + (AB.audio.muted ? '🔇 M' : '🔊 M') + '   Speed ×' + G.speed, x + 16, 184, 13.5, '#c9b896');
  let y = 206;
  if (G.mode === 'forecast' && G.forecast) { drawForecastPanel(x + 10, y, w - 20); y += 208; }
  else {
    const shown = G.mode.startsWith('target-ability') ? G.sel : (G.hover && AB.unitAt(G, G.hover.x, G.hover.y)) || G.inspect || G.sel;
    drawUnitCard(shown, x + 16, y + 18, w - 32); y += 104;
    if (G.hover) { const terr = AB.terrainAt(G, G.hover.x, G.hover.y);
      text('Tile: ' + terr.name + ' — ' + terr.desc, x + 16, y, 13, '#a8c8e8'); y += 20; }
  }
  // action area
  const u = G.sel, myTurn = u && u.side === 'player' && !G.busy && G.phase === 'battle';
  if (myTurn && G.mode === 'move') {
    text(u.name + ': click a blue tile to move (path + cost shown),', x + 16, y + 16, 15, '#cfe3ff', 'left', true);
    text('or click ' + u.name + ' to stay and act. Red = attack range.', x + 16, y + 36, 14, '#cfe3ff');
    addButton(x + 16, y + 48, 150, 40, 'Stay & Act', () => G.mode = 'menu');
    addButton(x + 176, y + 48, 150, 40, 'Wait (Space)', () => endTurn());
    y += 100;
  } else if (myTurn && (G.mode === 'menu' || G.mode.startsWith('target'))) {
    text(G.mode === 'target-attack' ? 'Choose a foe in the red range…' :
         G.mode.startsWith('target-ability') ? 'Choose a highlighted target…' :
         u.name + ' — choose an action:', x + 16, y + 16, 15.5, '#ffe9c4', 'left', true);
    const anyFoe = G.units.some(v => v.side === 'enemy' && v.hp > 0 && AB.canAttack(G, u, v));
    addButton(x + 16, y + 28, 158, 44, '⚔ Attack', () => G.mode = 'target-attack', { primary: anyFoe, disabled: !anyFoe });
    addButton(x + 184, y + 28, 158, 44, 'Wait', () => endTurn());
    const ab1 = u.ability, ab2 = u.ability2;
    addButton(x + 16, y + 80, 326, 40, '★ ' + ab1.name + (u.cd > 0 ? ' (cd ' + u.cd + ')' : ''),
      () => G.mode = 'target-ability', { disabled: u.cd > 0 || !abilityTargets(u, ab1).length, size: 15 });
    text(ab1.desc, x + 16, y + 136, 12.5, '#c9b896');
    if (ab2.kind !== 'passive') {
      addButton(x + 16, y + 146, 326, 40, '✦ ' + ab2.name + (u.cd2 > 0 ? ' (cd ' + u.cd2 + ')' : ''),
        () => G.mode = 'target-ability2', { disabled: u.cd2 > 0 || !abilityTargets(u, ab2).length, size: 15 });
      text(ab2.desc, x + 16, y + 202, 12.5, '#c9b896'); y += 66;
    } else text('✦ ' + ab2.name + ': ' + ab2.desc, x + 16, y + 160, 12.5, '#9fe8a8');
    if (G.undo) addButton(x + 352, y + 28, 120, 44, '↩ Undo move', () => {
      u.x = G.undo.x; u.y = G.undo.y; u.px = u.x; u.py = u.y; G.undo = null; G.mode = 'move';
      G.moveRange = AB.computeMoveRange(G, u); }, { size: 14 });
    y += 176;
  } else if (G.phase === 'battle') {
    text(G.mode === 'forecast' ? 'Confirm the strike, or cancel to pick another foe.' :
      u && u.side === 'enemy' ? u.name + ' is acting…' : '…', x + 16, y + 18, 15, '#cfe3ff', 'left', true); y += 44;
  }
  // battle log
  const logY = 700 - 8 - 6 * 19;
  panel(x + 10, logY - 26, w - 20, 6 * 19 + 34, 'rgba(16,10,8,0.85)');
  text('BATTLE LOG', x + 22, logY - 6, 13, '#ffd98a', 'left', true);
  G.log.slice(-6).forEach((l, i) => text(l.text.slice(0, 52), x + 22, logY + 14 + i * 19, 13.5, l.color));
}
function drawTitle(t) {
  AB.drawBackdrop(ctx, AB.MAPS[0], t);
  text('⚑', AB.W / 2, 150, 54, '#c93b2e', 'center', true);
  text('ASHEN BANNER', AB.W / 2, 228, 84, '#ffe9c4', 'center', true);
  text('Hold the ember-lit passes. Five heroes, three maps, one banner.', AB.W / 2, 268, 21, '#ffd98a', 'center');
  text('Grid tactics: terrain cover, damage forecasts, marks, shoves into ember vents,', AB.W / 2, 306, 17, '#e8dcc4', 'center');
  text('a boss who breathes fire — and every miss tells you why.', AB.W / 2, 330, 17, '#e8dcc4', 'center');
  // hero line-up
  AB.SQUAD.forEach((s, i) => { const fake = AB.makeUnit(AB.CLASSES[s.cls], s.cls, s.name, 'player', i, 0);
    AB.drawUnitFigure(ctx, fake, AB.W / 2 - 220 + i * 110, 420, 1.25, t, false);
    text(s.name, AB.W / 2 - 220 + i * 110, 472, 16, '#ffe9c4', 'center', true);
    text(AB.CLASSES[s.cls].name, AB.W / 2 - 220 + i * 110, 492, 13, '#c9b896', 'center'); });
  ['Story', 'Banner', 'Ashen'].forEach((label, i) =>
    addButton(AB.W / 2 - 240 + i * 165, 528, 150, 44, (G.difficulty === i ? '● ' : '') + label,
      () => G.difficulty = i, { primary: G.difficulty === i }));
  addButton(AB.W / 2 - 140, 592, 280, 56, '⚔  BEGIN THE CAMPAIGN', () => { G.rng = AB.makeRng(SEED); startMap(0); }, { primary: true, size: 19 });
  text('Mouse + keyboard · H help · M mute · Tab inspect · Arrows + Enter cursor', AB.W / 2, 688, 14, '#c9b896', 'center');
}
function drawUpgrade(t) {
  drawBoard(t); drawTurnOrderQueue(t);
  ctx.fillStyle = 'rgba(12,7,6,0.72)'; ctx.fillRect(0, 0, AB.W, AB.H);
  panel(240, 92, 800, 536, 'rgba(30,20,15,0.97)');
  text('⚑ VICTORY — ' + G.map.name, AB.W / 2, 140, 34, '#ffe14c', 'center', true);
  text('Campaign:  ' + AB.MAPS.map((m, i) => (i <= G.mapIdx ? '✓ ' : '· ') + m.name.split('·')[1].trim()).join('   →   '),
    AB.W / 2, 170, 16, '#cfe3ff', 'center');
  text('The company rests: +50% HP. Choose upgrades for levelled heroes.', AB.W / 2, 196, 15.5, '#e8dcc4', 'center');
  AB.SQUAD.forEach((s, i) => { const x = 282 + i * 148, r = G.roster[s.name];
    const fake = AB.makeUnit(AB.CLASSES[s.cls], s.cls, s.name, 'player', i, 0, r);
    AB.drawUnitFigure(ctx, fake, x + 60, 262, 1.05, t, false);
    text(s.name + ' Lv' + r.level, x + 60, 312, 16, '#ffe9c4', 'center', true);
    text(AB.CLASSES[s.cls].name, x + 60, 330, 12.5, '#c9b896', 'center');
    text('XP ' + r.xp + '/60', x + 60, 348, 12.5, '#a8c8e8', 'center');
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 10, 356, 100, 6);
    ctx.fillStyle = '#ffe14c'; ctx.fillRect(x + 10, 356, 100 * r.xp / 60, 6); });
  const next = G.upgradeQueue && G.upgradeQueue[0];
  if (next) { text(next + ' levelled up — pick one:', AB.W / 2, 402, 19, '#ffe14c', 'center', true);
    AB.UPGRADES.forEach((up, i) => addButton(282 + i * 186, 422, 172, 64, up.name, () => {
      G.roster[next][up.id]++; G.roster[next].pendingUpgrade = false; G.upgradeQueue.shift(); AB.audio.playSfx('heal'); }, { size: 16 })); }
  else addButton(AB.W / 2 - 170, 422, 340, 58, '▶  MARCH TO ' + AB.MAPS[G.mapIdx + 1].name.toUpperCase(),
    () => startMap(G.mapIdx + 1), { primary: true, size: 17 });
  text('Combos to remember: Mark → focus fire · Shove → ember vent · Guard → counter · Burst → Burning', AB.W / 2, 548, 14.5, '#c9b896', 'center');
}
function drawEndScreen(t, won) {
  AB.drawBackdrop(ctx, G.map || AB.MAPS[2], t);
  text(won ? '⚑ THE BANNER STILL FLIES' : 'THE BANNER FALLS', AB.W / 2, 250, 58, won ? '#ffe14c' : '#ff6a5c', 'center', true);
  text(won ? 'Varghul is ash. The passes are held, and the company marches home by ember-light.'
           : 'The passes are lost — this time. Re-form the company and try a new plan.',
    AB.W / 2, 300, 19, '#e8dcc4', 'center');
  AB.SQUAD.forEach((s, i) => { const fake = AB.makeUnit(AB.CLASSES[s.cls], s.cls, s.name, 'player', i, 0, G.roster[s.name]);
    AB.drawUnitFigure(ctx, fake, AB.W / 2 - 220 + i * 110, 410, 1.2, t, false);
    text(s.name + ' Lv' + G.roster[s.name].level, AB.W / 2 - 220 + i * 110, 462, 15, '#ffe9c4', 'center', true); });
  addButton(AB.W / 2 - 150, 520, 300, 56, '↻  NEW CAMPAIGN', () => location.search = '', { primary: true, size: 18 });
}
function drawHelp() {
  ctx.fillStyle = 'rgba(10,6,5,0.82)'; ctx.fillRect(0, 0, AB.W, AB.H);
  panel(300, 90, 680, 540, 'rgba(30,20,15,0.98)');
  text('HOW TO PLAY — ASHEN BANNER', AB.W / 2, 140, 28, '#ffd98a', 'center', true);
  const lines = [
    'Units act in TURN ORDER (top). On your turn: move (blue tiles, terrain costs),',
    'then Attack / Ability / Wait. Red outlines = attack range from where you stand.',
    'Before striking you get a DAMAGE FORECAST: hit %, damage, crit, counterattack,',
    'and every terrain modifier by name — so a miss always explains itself.',
    '',
    'TERRAIN  Cinderwood -20 to be hit · High Crag +10 hit/+1 range · Fort heals',
    '         Ruin cover · River impassable (bridges!) · Ember Vent burns 4/turn.',
    'COMBOS   Ivo Marks (+20 hit/+3 dmg) → everyone focuses · Bram Shoves foes',
    '         into vents · Bram Oathguards Noor/Pyra · Pyra Bursts + Burning ·',
    '         Sera charges 3+ tiles for +3 · Noor heals, cleanses, Aegis.',
    '',
    'Keys: click select/move/target · Tab inspect · Arrows+Enter cursor ·',
    'Esc cancel · Space wait · H help · M mute.  Undo move is in the action menu.',
    'Win all 3 maps: rout the ford, hold the fort 4 rounds, slay Varghul.'];
  lines.forEach((l, i) => text(l, 340, 182 + i * 27, 16.5, '#f2e3c9'));
  addButton(AB.W / 2 - 90, 556, 180, 44, 'Close (H)', () => G.help = false, { primary: true });
}
function drawHeader(t) {
  text('⚑ ASHEN BANNER', AB.BX, 44, 34, '#ffe9c4', 'left', true);
  text('turn-based tactics · 3-map campaign', AB.BX + 2, 66, 14, '#ffd98a');
  addButton(AB.W - 330, 18, 92, 36, 'Speed ×' + G.speed, () => G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 3 : 1, { size: 14 });
  addButton(AB.W - 228, 18, 92, 36, AB.audio.muted ? '🔇 Muted' : '🔊 Sound', () => AB.audio.muted = !AB.audio.muted, { size: 14 });
  addButton(AB.W - 126, 18, 92, 36, '? Help (H)', () => G.help = true, { size: 14 });
}
function render(t) {
  buttons = [];
  ctx.save();
  if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.82; if (shake < 0.4) shake = 0; }
  if (G.phase === 'title') drawTitle(t);
  else if (G.phase === 'victory') drawEndScreen(t, true);
  else if (G.phase === 'defeat') drawEndScreen(t, false);
  else { AB.drawBackdrop(ctx, G.map, t); drawHeader(t); drawTurnOrderQueue(t);
    if (G.phase === 'upgrade') drawUpgrade(t); else { drawBoard(t); drawSidePanel(t); } }
  if (G.help) drawHelp();
  ctx.restore();
  requestAnimationFrame(render);
}

// ---- deterministic screenshot staging (real states via the game's own rules) ----
function stageShot(name) {
  G.rng = AB.makeRng(SEED); G.difficulty = 1;
  const place = (unit, x, y) => { unit.x = x; unit.y = y; unit.px = x; unit.py = y; };
  const byName = n => G.units.find(u => u.name === n);
  if (name === 'battle') {
    startMap(0);
    place(byName('Bram'), 4, 3); place(byName('Sera'), 5, 4); place(byName('Ivo'), 4, 6);
    place(byName('Pyra'), 3, 5); place(byName('Noor'), 3, 4); place(byName('Ivo'), 5, 6);
    const raider = G.units.find(u => u.cls === 'raider'); place(raider, 7, 5); raider.hp = 13;
    const brute = G.units.find(u => u.cls === 'brute'); place(brute, 8, 4);
    byName('Sera').hp = 19; G.round = 3;
    G.order = AB.buildTurnOrder(G.units);
    G.turnIdx = G.order.indexOf(byName('Ivo')); G.sel = byName('Ivo'); G.inspect = G.sel;
    G.moveRange = AB.computeMoveRange(G, G.sel);
    G.forecast = { att: G.sel, def: raider, f: AB.forecastAttack(G, G.sel, raider, {}) };
    G.mode = 'forecast'; G.hover = { x: raider.x, y: raider.y }; G.cursor = { x: raider.x, y: raider.y };
    logLine('Sera charges the brute for 11!', '#ffb27a');
    logLine('Bolt Hound misses Bram — Cinderwood cover!', '#9fc3e8');
    logLine('Ivo lines up a shot through the cinderwood…', '#ffd98a');
  } else if (name === 'ability') {
    startMap(1);
    place(byName('Bram'), 5, 3); place(byName('Sera'), 4, 3); place(byName('Ivo'), 6, 5);
    place(byName('Pyra'), 5, 5); place(byName('Noor'), 4, 5);
    const foes = G.units.filter(u => u.side === 'enemy');
    place(foes[0], 6, 3); place(foes[1], 7, 4); place(foes[4], 5, 2); foes[4].hp = 24;
    byName('Bram').hp = 26; G.round = 2;
    G.order = AB.buildTurnOrder(G.units);
    G.turnIdx = G.order.indexOf(byName('Pyra')); G.sel = byName('Pyra'); G.inspect = G.sel;
    G.moveRange = AB.computeMoveRange(G, G.sel); G.mode = 'target-ability';
    G.hover = { x: 6, y: 3 }; G.cursor = { x: 6, y: 3 };
    const c = AB.tileCenter(7, 4); addFloat(c.x, c.y - 36, 'MISS — Cinderwood cover', '#cfe3ff', true);
    const c2 = AB.tileCenter(5, 2); addFloat(c2.x, c2.y - 36, 'MARKED', '#ffe14c', true);
    foes[4].marked = 2; burstParticles(AB.tileCenter(6, 3).x, AB.tileCenter(6, 3).y - 8, '#ff8a3c', 22);
    logLine('Ivo marks the Slag Brute — focus fire!', '#ffe14c');
    logLine('Raider misses Sera — Banner Fort cover!', '#9fc3e8');
    logLine('Pyra gathers embers for a burst…', '#ff8a3c');
  } else if (name === 'boss') {
    startMap(2);
    G.roster.Bram.level = 3; G.roster.Sera.level = 3; G.roster.Ivo.level = 2;
    place(byName('Bram'), 7, 3); place(byName('Sera'), 5, 5); place(byName('Ivo'), 4, 3);
    place(byName('Pyra'), 4, 5); place(byName('Noor'), 5, 4);
    const boss = byName('Varghul'); place(boss, 8, 3); place(G.units.find(u => u.cls === 'brute'), 8, 5); boss.hp = 41; boss.marked = 2; boss.burning = 1;
    byName('Bram').hp = 24; G.round = 4;
    G.order = AB.buildTurnOrder(G.units);
    G.turnIdx = G.order.indexOf(byName('Bram')); G.sel = byName('Bram'); G.inspect = boss;
    G.moveRange = AB.computeMoveRange(G, G.sel);
    G.forecast = { att: byName('Bram'), def: boss, f: AB.forecastAttack(G, byName('Bram'), boss, {}) };
    G.mode = 'forecast'; G.hover = { x: boss.x, y: boss.y }; G.cursor = { x: boss.x, y: boss.y };
    logLine('Varghul breathes ember over the company!', '#ff8a3c');
    logLine('Noor mends Bram (+12, cleansed).', '#9fe8a8');
    logLine('The Tyrant is marked and burning — finish him!', '#ffe14c');
  } else if (name === 'victory') {
    G.roster.Bram.level = 3; G.roster.Bram.xp = 25; G.roster.Sera.level = 2; G.roster.Sera.xp = 40;
    G.roster.Ivo.level = 2; G.roster.Ivo.xp = 10; G.roster.Pyra.level = 3; G.roster.Pyra.xp = 45;
    G.roster.Noor.level = 2; G.roster.Noor.xp = 30; G.roster.Pyra.pendingUpgrade = true;
    startMap(1); G.phase = 'upgrade'; G.upgradeQueue = ['Pyra'];
    logLine('The fort holds! Raiders break and run.', '#ffe14c');
  }
  G.busy = false;
}
G.rng = AB.makeRng(SEED);
if (SHOT) stageShot(SHOT);
requestAnimationFrame(render);
window.__AB = { G, AB, startMap, stageShot };
