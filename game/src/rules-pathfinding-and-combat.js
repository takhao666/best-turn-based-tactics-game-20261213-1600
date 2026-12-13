// ASHEN BANNER — rules: seeded RNG, BFS movement with terrain costs, attack
// ranges, damage forecast (hit / damage / crit / counter / terrain reasons),
// and combat resolution. Pure logic over the state object; no drawing here.
'use strict';
AB.makeRng = function makeSeededRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};
AB.key = (x, y) => x + ',' + y;
AB.inBoard = (x, y) => x >= 0 && y >= 0 && x < AB.COLS && y < AB.ROWS;
AB.manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
AB.terrainAt = (st, x, y) => AB.TERRAIN[st.map.rows[y][x]];
AB.unitAt = (st, x, y) => st.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
AB.rangeOf = function effectiveRange(st, u) {
  const r = u.range.slice();
  if (r[1] >= 2 && st.map.rows[u.y][u.x] === 'H') r[1] += 1; // hill extends ranged reach
  return r;
};

// Dijkstra over terrain costs. Allies can be passed through, foes block.
// Returns Map key -> {x,y,cost,prev} for every tile the unit can END on.
AB.computeMoveRange = function computeMoveRange(st, unit) {
  const dist = new Map(), open = [{ x: unit.x, y: unit.y, cost: 0, prev: null }];
  dist.set(AB.key(unit.x, unit.y), open[0]);
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const cur = open.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!AB.inBoard(nx, ny)) continue;
      const t = AB.terrainAt(st, nx, ny);
      if (t.cost >= 99) continue;
      const occ = AB.unitAt(st, nx, ny);
      if (occ && occ.side !== unit.side) continue; // foes block the path
      const nc = cur.cost + t.cost;
      if (nc > unit.move) continue;
      const k = AB.key(nx, ny), old = dist.get(k);
      if (!old || nc < old.cost) { const node = { x: nx, y: ny, cost: nc, prev: cur }; dist.set(k, node); open.push(node); }
    }
  }
  for (const [k, n] of [...dist]) { const occ = AB.unitAt(st, n.x, n.y); if (occ && occ !== unit) dist.delete(k); }
  return dist;
};
AB.pathTo = function reconstructPath(node) {
  const path = []; let n = node;
  while (n) { path.unshift({ x: n.x, y: n.y }); n = n.prev; }
  return path;
};
// Tiles a unit could attack from its current position (red outline overlay).
AB.computeAttackTiles = function computeAttackTiles(st, unit, from) {
  const r = AB.rangeOf(st, unit), tiles = [], fx = from ? from.x : unit.x, fy = from ? from.y : unit.y;
  for (let y = 0; y < AB.ROWS; y++) for (let x = 0; x < AB.COLS; x++) {
    const d = Math.abs(x - fx) + Math.abs(y - fy);
    if (d >= r[0] && d <= r[1]) tiles.push({ x, y });
  }
  return tiles;
};
AB.canAttack = function canAttackFrom(st, unit, target, from) {
  const r = AB.rangeOf(st, unit);
  const d = Math.abs(target.x - (from ? from.x : unit.x)) + Math.abs(target.y - (from ? from.y : unit.y));
  return d >= r[0] && d <= r[1];
};

// The forecast the player confirms: every modifier is named so a miss is explained.
AB.forecastAttack = function forecastAttack(st, att, def, opts) {
  opts = opts || {};
  const reasons = [];
  let hit = att.hit, dmg = att.atk;
  const dTerr = AB.terrainAt(st, def.x, def.y), aTerr = AB.terrainAt(st, att.x, att.y);
  if (st.map.rows[att.y][att.x] === 'H') { hit += 10; reasons.push('High crag +10 hit'); }
  if (dTerr.cover) { hit -= dTerr.cover; reasons.push(dTerr.name + ' cover -' + dTerr.cover + ' hit'); }
  if (def.marked > 0 && att.side === 'player') { hit += 20; dmg += 3; reasons.push('Coal Mark +20 hit, +3 dmg'); }
  if (att.cls === 'lancer' && (opts.movedTiles || 0) >= 3) { dmg += 3; reasons.push('Ember Charge +3 dmg'); }
  if (def.aegis > 0) { hit -= 15; reasons.push('Aegis -15 hit'); }
  let armour = def.armour + dTerr.def + (def.aegis > 0 ? 3 : 0);
  if (dTerr.def) reasons.push(dTerr.name + ' +' + dTerr.def + ' armour');
  dmg = Math.max(1, dmg - armour);
  let crit = 10;
  if (att.cls === 'archer' && st.map.rows[att.y][att.x] === 'H') { crit += 15; reasons.push('Deadeye +15 crit'); }
  hit = Math.max(5, Math.min(100, hit));
  // Counterattack: defender alive afterwards and attacker inside defender range.
  let counter = null;
  if (AB.canAttack(st, def, att) && dmg < def.hp) {
    let ch = def.hit, cd = def.atk;
    if (aTerr.cover) ch -= aTerr.cover;
    if (att.marked > 0 && def.side === 'player') { ch += 20; cd += 3; }
    cd = Math.max(1, cd - (att.armour + aTerr.def + (att.aegis > 0 ? 3 : 0)));
    counter = { hit: Math.max(5, Math.min(100, ch)), dmg: cd };
  }
  return { hit, dmg, crit, critDmg: Math.round(dmg * 1.5), counter, reasons,
           lethal: dmg >= def.hp, defHpAfter: Math.max(0, def.hp - dmg) };
};

// Resolve one attack. Returns an event list the UI animates and logs.
AB.resolveAttack = function resolveAttack(st, att, def, opts) {
  opts = opts || {};
  const f = AB.forecastAttack(st, att, def, opts), events = [];
  const roll = Math.floor(st.rng() * 100) + 1;
  if (roll > f.hit) {
    const why = f.reasons.find(r => r.includes('cover')) || (f.hit < att.hit ? 'cover and luck' : 'a clean dodge');
    events.push({ type: 'miss', att, def, text: 'MISS — ' + why.replace(/ -\d+ hit/, ''), roll, hit: f.hit });
  } else {
    const crit = st.rng() * 100 < f.crit;
    const dmg = crit ? f.critDmg : f.dmg;
    def.hp = Math.max(0, def.hp - dmg);
    events.push({ type: crit ? 'crit' : 'hit', att, def, dmg, text: (crit ? 'CRIT ' : '') + '-' + dmg });
    if (att.cls === 'mage' && def.hp > 0) { def.burning = Math.max(def.burning, 2); events.push({ type: 'burn', def, text: 'BURNING' }); }
    if (def.hp <= 0) events.push({ type: 'death', def, text: def.name + ' falls' });
  }
  if (f.counter && def.hp > 0 && att.hp > 0) {
    const croll = Math.floor(st.rng() * 100) + 1;
    if (croll <= f.counter.hit) {
      att.hp = Math.max(0, att.hp - f.counter.dmg);
      events.push({ type: 'counter', att: def, def: att, dmg: f.counter.dmg, text: 'COUNTER -' + f.counter.dmg });
      if (att.hp <= 0) events.push({ type: 'death', def: att, text: att.name + ' falls' });
    } else events.push({ type: 'miss', att: def, def: att, text: 'COUNTER MISS', roll: croll, hit: f.counter.hit });
  }
  return events;
};

// Start-of-turn upkeep: burning, ember vents, fort healing, status decay.
AB.applyTurnUpkeep = function applyTurnUpkeep(st, unit) {
  const events = [];
  if (unit.burning > 0) { unit.hp = Math.max(0, unit.hp - 3); unit.burning--; events.push({ type: 'burn', def: unit, dmg: 3, text: 'BURN -3' }); }
  if (st.map.rows[unit.y][unit.x] === 'X' && unit.hp > 0) { unit.hp = Math.max(0, unit.hp - 4); events.push({ type: 'burn', def: unit, dmg: 4, text: 'EMBER VENT -4' }); }
  const t = AB.terrainAt(st, unit.x, unit.y);
  if (t.heal && unit.hp > 0 && unit.hp < unit.maxHp) { const h = Math.min(t.heal, unit.maxHp - unit.hp); unit.hp += h; events.push({ type: 'heal', def: unit, dmg: h, text: 'FORT +' + h }); }
  if (unit.hp <= 0) events.push({ type: 'death', def: unit, text: unit.name + ' falls' });
  if (unit.marked > 0) unit.marked--;
  if (unit.aegis > 0) unit.aegis--;
  if (unit.cd > 0) unit.cd--;
  if (unit.cd2 > 0) unit.cd2--;
  return events;
};

AB.makeUnit = function makeUnit(def, cls, name, side, x, y, bonus) {
  bonus = bonus || {};
  return { cls, name, side, x, y, px: x, py: y, hp: def.hp + (bonus.hp || 0), maxHp: def.hp + (bonus.hp || 0),
    move: def.move + (bonus.move || 0), atk: def.atk + (bonus.atk || 0), hit: def.hit,
    armour: def.armour + (bonus.armour || 0), spd: def.spd, range: def.range.slice(),
    color: def.color, dark: def.dark, title: def.title || def.name,
    ability: def.ability || null, ability2: def.ability2 || null,
    cd: 0, cd2: 0, burning: 0, marked: 0, aegis: 0, guarding: null, xp: bonus.xp || 0, level: bonus.level || 1, movedTiles: 0 };
};
// Initiative queue: speed desc, players win ties, stable by name.
AB.buildTurnOrder = function buildTurnOrder(units) {
  return units.filter(u => u.hp > 0).sort((a, b) =>
    b.spd - a.spd || (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'player' ? -1 : 1));
};
AB.checkObjective = function checkObjective(st) {
  const players = st.units.filter(u => u.side === 'player' && u.hp > 0);
  const foes = st.units.filter(u => u.side === 'enemy' && u.hp > 0);
  if (!players.length) return 'defeat';
  if (st.map.objective === 'boss' && !foes.some(u => u.cls === 'boss')) return 'victory';
  if (!foes.length) return 'victory';
  if (st.map.objective === 'hold' && st.round > st.map.holdRounds) return 'victory';
  return null;
};
