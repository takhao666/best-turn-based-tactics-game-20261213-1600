// ASHEN BANNER — data: terrain, unit classes, abilities and the three campaign maps.
'use strict';
const AB = window.AB = {};
AB.W = 1280; AB.H = 720; AB.COLS = 11; AB.ROWS = 8; AB.TILE = 62;
AB.BX = 26; AB.BY = 128; // board origin (px)
AB.PANEL_X = 728;

// Terrain: move cost (99 = impassable), cover subtracts from attacker's hit chance,
// defence adds armour, heal restores HP at the start of the unit's turn.
AB.TERRAIN = {
  '.': { name: 'Ember Plain', cost: 1, cover: 0,  def: 0, heal: 0, desc: 'Open ground. No cover.' },
  'R': { name: 'Old Road',    cost: 1, cover: 0,  def: 0, heal: 0, desc: 'Fast going, fully exposed.' },
  'F': { name: 'Cinderwood',  cost: 2, cover: 20, def: 0, heal: 0, desc: 'Forest cover: attackers -20 hit. Move cost 2.' },
  'H': { name: 'High Crag',   cost: 2, cover: 0,  def: 1, heal: 0, desc: 'Hill: +10 hit, +1 range for ranged, +1 armour. Cost 2.' },
  '~': { name: 'Ash River',   cost: 99, cover: 0, def: 0, heal: 0, desc: 'Impassable. Cross at a bridge.' },
  'B': { name: 'Stone Bridge', cost: 1, cover: 0, def: 0, heal: 0, desc: 'The only way across the river.' },
  'T': { name: 'Banner Fort', cost: 1, cover: 15, def: 2, heal: 3, desc: 'Fort: -15 to be hit, +2 armour, heals 3/turn.' },
  'U': { name: 'Broken Ruin', cost: 2, cover: 15, def: 1, heal: 0, desc: 'Ruin cover: -15 to be hit, +1 armour. Cost 2.' },
  'X': { name: 'Ember Vent',  cost: 1, cover: 0,  def: 0, heal: 0, desc: 'Hazard: standing here burns for 4 at turn start. Shove foes in!' },
};

// Player classes. range = [min,max] Manhattan. ability: targeting kind + cooldown.
AB.CLASSES = {
  warden: { name: 'Warden', title: 'Shield of the Banner', hp: 34, move: 4, atk: 9,  hit: 88, armour: 4, spd: 5, range: [1, 1], color: '#e8b64c', dark: '#8a6420',
    ability: { id: 'shove', name: 'Shield Shove', cd: 2, kind: 'enemy', desc: 'Push an adjacent foe 1 tile (into vents/walls for +5 dmg).' },
    ability2: { id: 'guard', name: 'Oathguard', cd: 3, kind: 'ally', desc: 'Guard an ally: you take their hits and counter.' } },
  lancer: { name: 'Lancer', title: 'Ashen Spear', hp: 27, move: 5, atk: 11, hit: 86, armour: 2, spd: 8, range: [1, 2], color: '#7fd4c1', dark: '#2e7a6a',
    ability: { id: 'pierce', name: 'Piercing Thrust', cd: 3, kind: 'enemy', desc: 'Strike through: foe and the unit behind take full damage.' },
    ability2: { id: 'charge', name: 'Ember Charge', cd: 0, kind: 'passive', desc: 'Passive: +3 damage after moving 3+ tiles.' } },
  archer: { name: 'Archer', title: 'Longbow of Coals', hp: 22, move: 5, atk: 10, hit: 90, armour: 1, spd: 9, range: [2, 3], color: '#a8d86e', dark: '#527a2c',
    ability: { id: 'mark', name: 'Coal Mark', cd: 2, kind: 'enemy', desc: 'Mark a foe (range 4): allies +20 hit, +3 dmg vs it.' },
    ability2: { id: 'volley', name: 'Deadeye', cd: 0, kind: 'passive', desc: 'Passive: +15 crit from a hill.' } },
  mage: { name: 'Pyre-mage', title: 'Keeper of Embers', hp: 20, move: 4, atk: 12, hit: 84, armour: 0, spd: 6, range: [1, 2], color: '#ff8a5c', dark: '#a63d1c',
    ability: { id: 'burst', name: 'Ember Burst', cd: 3, kind: 'tile', desc: 'AoE: 8 fire damage in a plus, sets foes Burning.' },
    ability2: { id: 'kindle', name: 'Kindle', cd: 0, kind: 'passive', desc: 'Passive: hits set foes Burning (3/turn).' } },
  mender: { name: 'Mender', title: 'Sister of Ashes', hp: 23, move: 5, atk: 7, hit: 88, armour: 1, spd: 7, range: [1, 2], color: '#f2e3c9', dark: '#9a7f52',
    ability: { id: 'heal', name: 'Mending Light', cd: 1, kind: 'ally', desc: 'Heal an ally 12 HP and cleanse Burning.' },
    ability2: { id: 'aegis', name: 'Aegis', cd: 3, kind: 'ally', desc: 'Give an ally +3 armour and +15 avoid for 2 rounds.' } },
};
AB.SQUAD = [
  { cls: 'warden', name: 'Bram' }, { cls: 'lancer', name: 'Sera' }, { cls: 'archer', name: 'Ivo' },
  { cls: 'mage', name: 'Pyra' }, { cls: 'mender', name: 'Noor' },
];

// Enemy classes — silhouettes differ: hooded raider, crossbow, hulking brute, hexer, boss.
AB.FOES = {
  raider:   { name: 'Cinder Raider', hp: 16, move: 5, atk: 8,  hit: 84, armour: 1, spd: 8, range: [1, 1], color: '#c65b4e', dark: '#6e2a22' },
  crossbow: { name: 'Bolt Hound',    hp: 14, move: 4, atk: 9, hit: 86, armour: 0, spd: 6, range: [2, 3], color: '#9a6ec9', dark: '#4e3575' },
  brute:    { name: 'Slag Brute',    hp: 32, move: 3, atk: 11, hit: 78, armour: 3, spd: 3, range: [1, 1], color: '#8d8d99', dark: '#44444e' },
  hexer:    { name: 'Hex Scribe',    hp: 15, move: 4, atk: 10, hit: 85, armour: 0, spd: 7, range: [1, 2], color: '#4ec9b8', dark: '#1f6a5f' },
  boss:     { name: 'Varghul, Ashen Tyrant', hp: 50, move: 4, atk: 13, hit: 88, armour: 4, spd: 6, range: [1, 2], color: '#ffcf5c', dark: '#7a1f1f' },
};

// Three maps that end. Rows are 11 chars. spawns: player start tiles; foes: [class,x,y].
AB.MAPS = [
  { name: 'I · The Ember Ford', objective: 'rout', goal: 'Rout the raiders holding the ford.',
    palette: { sky: ['#2b1a2e', '#7a3b2e', '#e08a4c'], ground: '#5d4a33' },
    rows: [
      '..FF...H...',
      '.F..R....F.',
      '...RR..FF..',
      '~~BRRR..U..',
      '~~B..R...H.',
      '.F.RR..FF..',
      '..F..X...F.',
      '....R..H...'],
    spawns: [[1, 3], [0, 2], [0, 5], [1, 6], [0, 4]],
    foes: [['raider', 8, 2], ['raider', 9, 4], ['crossbow', 10, 1], ['crossbow', 9, 6], ['brute', 8, 5], ['raider', 7, 3], ['hexer', 10, 5]] },
  { name: 'II · Hold the Banner Fort', objective: 'hold', holdRounds: 4, goal: 'Hold the fort for 4 rounds — or rout them all.',
    palette: { sky: ['#101c33', '#33507a', '#c97b4a'], ground: '#4a4a3d' },
    rows: [
      '.FF...H..F.',
      '..F..U....F',
      '....RRR....',
      '.H.RTTT.R..',
      '...RTXT.RF.',
      '.F.RTTT.R..',
      '....RRR..H.',
      '..F.....FF.'],
    spawns: [[5, 3], [4, 4], [6, 3], [5, 5], [4, 5]],
    foes: [['raider', 0, 1], ['raider', 10, 1], ['crossbow', 1, 6], ['crossbow', 10, 6], ['brute', 5, 0], ['brute', 5, 7], ['hexer', 9, 3], ['raider', 0, 4], ['raider', 10, 4]] },
  { name: 'III · Throne of Cinders', objective: 'boss', goal: 'Defeat Varghul, the Ashen Tyrant.',
    palette: { sky: ['#1a0d14', '#5e1f2a', '#ff7a3c'], ground: '#4d3330' },
    rows: [
      'H..F...F..H',
      '..U..X..U..',
      '.F.RRRRR.F.',
      '~~BRRTTRR..',
      '~~BRRTTRRX.',
      '.F.RRRRR.F.',
      '..U..X..U..',
      'H..F...F..H'],
    spawns: [[1, 3], [0, 2], [0, 5], [1, 6], [0, 4]],
    foes: [['boss', 9, 3], ['brute', 8, 4], ['hexer', 9, 1], ['hexer', 9, 6], ['crossbow', 10, 2], ['crossbow', 10, 5], ['raider', 7, 2], ['raider', 7, 5]] },
];
AB.UPGRADES = [
  { id: 'hp', name: '+6 Max HP', desc: 'Tougher on every map.' },
  { id: 'atk', name: '+2 Attack', desc: 'Every hit lands harder.' },
  { id: 'move', name: '+1 Move', desc: 'Outflank and reach cover.' },
  { id: 'armour', name: '+1 Armour', desc: 'Shrug off a point per hit.' },
];
