// Vakwerk: spelregels, kaarten en puntentelling (zonder UI of netwerk).

export const TURNS = 16;          // 8 rondes x 2 beurten
export const CARDS_PER_TURN = 3;  // spelers + 1
export const START_COINS = 1;

export const COLORS = {
  geel: '#E8AE1C',
  paars: '#8B5CC9',
  rood: '#DB4B45',
  groen: '#3E9E62',
  blauw: '#3479D1',
  regenboog: '#888',
};

export const COLOR_NAMES = {
  geel: 'geel', paars: 'paars', rood: 'rood', groen: 'groen', blauw: 'blauw', regenboog: 'regenboog',
};

// Kaartlegenda:
//  .  gewoon vakje       #  geen vakje
//  S  startvakje (dik)   o  steen (startvakje, telt voor Paden)
//  G  poort (Park)       letters A-Z  wijk (alleen Wijken)
// Bonusvakjes staan los in `bonus`: 'munt', 'regenboog' (1 los vakje overal)
// of een kleur (gratis blokje van 2 in dat gebied).
export const RULES_VERSION = 2;
export const COIN_TRACK = 22;

export const ZONES = [
  {
    id: 'akker', name: 'Akker', color: 'geel', icon: '🌾',
    hint: 'Elke volle rij geeft de punten rechts. Begin onderaan op een dik vakje of sluit aan.',
    map: ['.......', '.......', '.......', '.......', '.......', '.......', 'S..S..S'],
    rowPoints: [14, 12, 10, 10, 8, 6, 4],
    bonus: { '0_6': 'munt', '4_2': 'munt', '2_0': 'regenboog', '1_3': 'paars', '3_5': 'groen', '5_4': 'rood' },
  },
  {
    id: 'paden', name: 'Paden', color: 'paars', icon: '🪨',
    hint: 'Verbind stenen in één groep. Alleen je grootste groep telt.',
    map: ['o..#...o', '........', '..o..o..', '#......#', '#......#', '..o..o..', '........', 'o...#..o'],
    stonePoints: [0, 0, 8, 13, 19, 26, 33, 41, 50],
    bonus: { '1_6': 'munt', '6_1': 'munt', '3_3': 'regenboog', '1_1': 'geel', '6_6': 'blauw' },
  },
  {
    id: 'wijken', name: 'Wijken', color: 'rood', icon: '🏘️', free: true,
    hint: 'Leg overal, ook los. Elke volle wijk geeft de punten die erin staan.',
    map: ['AAABBCC', 'AAABBCC', 'ADDDBCC', '#DDEEE#', 'FFDEEGG', 'FFFHEGG', 'FFHHHGG'],
    regionPoints: { A: 9, B: 7, C: 8, D: 8, E: 8, F: 9, G: 8, H: 6 },
    bonus: { '1_4': 'munt', '5_0': 'munt', '3_3': 'regenboog', '0_6': 'groen', '6_4': 'geel' },
  },
  {
    id: 'park', name: 'Park', color: 'groen', icon: '🌳',
    hint: 'Groei vanuit het midden ✦ naar de poorten ⛩. Hoe meer poorten verbonden, hoe meer punten.',
    map: ['G...G...G', '.#.....#.', '...#.#...', '..#...#..', 'G...S...G', '..#...#..', '...#.#...', '.#.....#.', 'G...G...G'],
    centre: [4, 4],
    gatePoints: [0, 6, 13, 20, 28, 36, 45, 54, 64],
    bonus: { '2_1': 'munt', '6_7': 'munt', '4_1': 'regenboog', '1_4': 'paars', '7_4': 'blauw', '4_7': 'rood' },
  },
  {
    id: 'toren', name: 'Toren', color: 'blauw', icon: '🗼',
    hint: 'Bouw omhoog vanaf de grond. Alleen de hoogste verdieping met een getal telt.',
    map: ['....', '....', '....', '....', '....', '....', '....', '....', '....', '....', '....', '....', '....', '....', '....', 'SSSS'],
    floors: { 4: 8, 7: 16, 10: 24, 13: 34, 16: 48 },
    bonus: { '10_2': 'munt', '3_1': 'munt', '6_0': 'regenboog', '13_3': 'geel', '8_1': 'rood', '1_2': 'groen' },
  },
];

// ---------- vormen ----------
const S = {
  I1: [[0, 0]],
  I2: [[0, 0], [0, 1]],
  I3: [[0, 0], [0, 1], [0, 2]],
  L3: [[0, 0], [1, 0], [1, 1]],
  I4: [[0, 0], [0, 1], [0, 2], [0, 3]],
  O4: [[0, 0], [0, 1], [1, 0], [1, 1]],
  T4: [[0, 0], [0, 1], [0, 2], [1, 1]],
  L4: [[0, 0], [1, 0], [2, 0], [2, 1]],
  S4: [[0, 1], [0, 2], [1, 0], [1, 1]],
  I5: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
  P5: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
  U5: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]],
  V5: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
  T5: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]],
  L5: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]],
  Z5: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]],
  X5: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
  W5: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
  N5: [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1]],
  Y5: [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]],
  F5: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]],
};
export const SHAPES = S;

// Elke kleur (en regenboog) heeft dezelfde 8 vormen: 6 grote en 2 kleine met een munt.
const DECK_SHAPES = ['U5', 'T5', 'Z5', 'W5', 'F5', 'V5', 'I3', 'L3'];
const COIN_SHAPES = new Set(['I3', 'L3']);

function makeCards() {
  const cards = [];
  for (const color of ['geel', 'paars', 'rood', 'groen', 'blauw', 'regenboog']) {
    for (const sh of DECK_SHAPES) cards.push({ shape: sh, color, coin: COIN_SHAPES.has(sh) });
  }
  return cards.map((c, i) => ({ ...c, id: i }));
}
export const CARDS = makeCards(); // 48 kaarten

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deckOrder(seed) {
  const r = rng(seed);
  const ids = CARDS.map(c => c.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export function revealed(seed, turn) {
  const order = deckOrder(seed);
  return order.slice(turn * CARDS_PER_TURN, turn * CARDS_PER_TURN + CARDS_PER_TURN).map(id => CARDS[id]);
}

// ---------- zones ----------
export function zoneCell(zone, r, c) {
  const ch = zone.map[r]?.[c];
  if (ch === undefined || ch === '#') return null;
  const b = zone.bonus?.[`${r}_${c}`] || null;
  const cell = { start: false, stone: false, gate: false, region: null, bonus: b, coin: b === 'munt' };
  if (zone.id === 'wijken') cell.region = ch;
  else {
    cell.start = ch === 'S' || ch === 'o';
    cell.stone = ch === 'o';
    cell.gate = ch === 'G';
  }
  return cell;
}

export const zoneById = Object.fromEntries(ZONES.map(z => [z.id, z]));
export const key = (r, c) => `${r}_${c}`;
export const unkey = k => k.split('_').map(Number);

// ---------- vorm-vergelijking ----------
function normalize(cells) {
  const minR = Math.min(...cells.map(c => c[0]));
  const minC = Math.min(...cells.map(c => c[1]));
  return cells.map(([r, c]) => [r - minR, c - minC]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
const sig = cells => normalize(cells).map(c => c.join(',')).join(';');

export function variants(shape) {
  const out = new Set();
  let cur = shape;
  for (let m = 0; m < 2; m++) {
    for (let i = 0; i < 4; i++) {
      out.add(sig(cur));
      cur = cur.map(([r, c]) => [c, -r]);
    }
    cur = cur.map(([r, c]) => [r, -c]);
  }
  return out;
}

export function matchesShape(cells, shapeName) {
  const shape = S[shapeName];
  if (cells.length !== shape.length) return false;
  return variants(shape).has(sig(cells));
}

// filled: { zoneId: { "r_c": 1 } }
export function checkPlacement(zone, filled, cells, cardColor, shapeName) {
  const zf = filled[zone.id] || {};
  if (cardColor !== 'regenboog' && cardColor !== zone.color) {
    return `Deze kaart is ${COLOR_NAMES[cardColor]}: die hoort in het ${({ geel: 'gele', paars: 'paarse', rood: 'rode', groen: 'groene', blauw: 'blauwe' })[cardColor]} gebied.`;
  }
  for (const [r, c] of cells) {
    if (!zoneCell(zone, r, c)) return 'Daar is geen vakje.';
    if (zf[key(r, c)]) return 'Dat vakje is al gevuld.';
  }
  if (!matchesShape(cells, shapeName)) return 'Dit is niet de vorm van de kaart.';
  if (!zone.free) {
    const ok = cells.some(([r, c]) =>
      zoneCell(zone, r, c).start ||
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => zf[key(r + dr, c + dc)]));
    if (!ok) return 'Begin op een dik vakje of sluit aan op wat er al staat.';
  }
  return null;
}

// ---------- puntentelling ----------
function components(zone, zf) {
  const seen = new Set();
  const comps = [];
  for (const k of Object.keys(zf)) {
    if (seen.has(k)) continue;
    const comp = [];
    const stack = [k];
    seen.add(k);
    while (stack.length) {
      const cur = stack.pop();
      comp.push(cur);
      const [r, c] = unkey(cur);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = key(r + dr, c + dc);
        if (zf[n] && !seen.has(n)) { seen.add(n); stack.push(n); }
      }
    }
    comps.push(comp);
  }
  return comps;
}

export function scoreZone(zone, filled) {
  const zf = filled[zone.id] || {};
  const R = zone.map.length, C = zone.map[0].length;
  switch (zone.id) {
    case 'akker': {
      let pts = 0;
      for (let r = 0; r < R; r++) {
        let full = true;
        for (let c = 0; c < C; c++) if (zoneCell(zone, r, c) && !zf[key(r, c)]) full = false;
        if (full) pts += zone.rowPoints[r];
      }
      return pts;
    }
    case 'paden': {
      let best = 0;
      for (const comp of components(zone, zf)) {
        const n = comp.filter(k => zoneCell(zone, ...unkey(k)).stone).length;
        best = Math.max(best, n);
      }
      return zone.stonePoints[best] ?? 0;
    }
    case 'wijken': {
      const sizes = {}, done = {};
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const reg = zone.map[r][c];
        sizes[reg] = (sizes[reg] || 0) + 1;
        if (zf[key(r, c)]) done[reg] = (done[reg] || 0) + 1;
      }
      return Object.keys(sizes).reduce((s, reg) => s + (done[reg] === sizes[reg] ? zone.regionPoints[reg] : 0), 0);
    }
    case 'park': {
      const centre = key(...zone.centre);
      if (!zf[centre]) return 0;
      const comp = components(zone, zf).find(cp => cp.includes(centre));
      const n = comp.filter(k => zoneCell(zone, ...unkey(k)).gate).length;
      return zone.gatePoints[n] ?? 0;
    }
    case 'toren': {
      let h = 0;
      for (const k of Object.keys(zf)) h = Math.max(h, R - unkey(k)[0]);
      let pts = 0;
      for (const [fh, p] of Object.entries(zone.floors)) if (h >= Number(fh)) pts = Math.max(pts, p);
      return pts;
    }
  }
  return 0;
}

export function scoreSheet(filled) {
  const zones = Object.fromEntries(ZONES.map(z => [z.id, scoreZone(z, filled)]));
  const vals = Object.values(zones);
  const lowest = Math.min(...vals);
  return { zones, lowest, total: vals.reduce((a, b) => a + b, 0) + lowest };
}

// ---------- beurtlogica ----------
export const starterOf = turn => (turn % 2 === 0 ? 'p1' : 'p2');
export const otherOf = p => (p === 'p1' ? 'p2' : 'p1');

export function currentTurn(game) {
  const turns = game.turns || {};
  for (let t = 0; t < TURNS; t++) {
    const d = turns[t]?.done || {};
    if (!(d.p1 && d.p2)) return t;
  }
  return TURNS;
}

// Wat mag speler p nu doen? 'pick' | 'wait-pick' | 'place' | 'wait-done' | 'over'
export function phaseFor(game, p) {
  const t = currentTurn(game);
  if (t >= TURNS) return 'over';
  const turn = game.turns?.[t] || {};
  const picks = turn.picks || {};
  const starter = starterOf(t);
  if (turn.done?.[p]) return 'wait-done';
  if (picks[p] !== undefined) return 'place';
  if (p === starter) return 'pick';
  return picks[starter] !== undefined ? 'pick' : 'wait-pick';
}

export function leftoverIndex(game, t) {
  const picks = game.turns?.[t]?.picks || {};
  if (picks.p1 === undefined || picks.p2 === undefined) return null;
  return [0, 1, 2].find(i => i !== picks.p1 && i !== picks.p2);
}
