// ASHEN BANNER — enemy AI: every foe scores every (destination, target) pair it
// can reach this turn and picks the best: kills first, then expected damage on
// wounded / low-armour targets, preferring cover and hills, avoiding vents.
// The boss also breathes ember (AoE) when two heroes cluster. Returns a plan
// {path, target, kind} the UI animates; no hidden state.
'use strict';
AB.enemyPlanTurn = function enemyPlanTurn(st, foe) {
  const players = st.units.filter(u => u.side === 'player' && u.hp > 0);
  if (!players.length) return { path: [{ x: foe.x, y: foe.y }], target: null, kind: 'wait' };
  const reach = AB.computeMoveRange(st, foe);
  let best = null;
  for (const node of reach.values()) {
    const terr = AB.terrainAt(st, node.x, node.y);
    let ground = terr.cover * 0.12 + terr.def * 1.5 + (st.map.rows[node.y][node.x] === 'H' ? 2 : 0);
    if (st.map.rows[node.y][node.x] === 'X') ground -= 9; // vents hurt
    // Boss ember breath: plus-shaped AoE centred on a hero within range 3.
    if (foe.cls === 'boss' && foe.cd <= 0) {
      for (const p of players) {
        if (Math.abs(p.x - node.x) + Math.abs(p.y - node.y) > 3) continue;
        const caught = players.filter(q => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) <= 1);
        if (caught.length >= 2) {
          const score = 26 + caught.length * 9 + ground;
          if (!best || score > best.score) best = { score, node, target: p, kind: 'breath', caught };
        }
      }
    }
    for (const p of players) {
      if (!AB.canAttack(st, foe, p, node)) continue;
      const ghost = Object.assign({}, foe, { x: node.x, y: node.y });
      const f = AB.forecastAttack(st, ghost, p, { movedTiles: node.cost });
      let score = (f.hit / 100) * f.dmg * 2 + ground;
      if (f.lethal) score += 40;                                  // finish them
      score += (1 - p.hp / p.maxHp) * 10;                          // prefer wounded
      score += Math.max(0, 3 - p.armour) * 1.6;                    // prefer soft targets
      if (p.cls === 'mender' || p.cls === 'mage') score += 4;      // hunt support
      if (f.counter) score -= (f.counter.hit / 100) * f.counter.dmg * 0.9;
      if (node.cost === 0) score += 0.5;                           // hold good ground
      if (!best || score > best.score) best = { score, node, target: p, kind: 'attack' };
    }
    // No attack from here: value closing distance to the nearest hero.
    const nearest = Math.min(...players.map(p => Math.abs(p.x - node.x) + Math.abs(p.y - node.y)));
    const advance = -nearest * 1.4 + ground - node.cost * 0.05;
    if (!best || advance > best.score) best = { score: advance, node, target: null, kind: 'advance' };
  }
  return { path: AB.pathTo(best.node), target: best.target, kind: best.kind, caught: best.caught || null };
};
