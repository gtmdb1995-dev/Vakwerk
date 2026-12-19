// Eenvoudige computerspeler voor oefenpotjes: kiest steeds de zet die nu de meeste punten oplevert.
import { ZONES, SHAPES, variants, checkPlacement, scoreSheet, zoneCell, key, revealed, leftoverIndex } from './game.js';

const clone = o => JSON.parse(JSON.stringify(o));

function bestPlacement(filled, shape, color) {
  let best = null, bestScore = -1;
  const base = scoreSheet(filled).total;
  for (const z of ZONES) {
    if (color !== 'regenboog' && z.color !== color) continue;
    const R = z.map.length, C = z.map[0].length;
    for (const v of variants(SHAPES[shape])) {
      const cells = v.split(';').map(s => s.split(',').map(Number));
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const cs = cells.map(([a, b]) => [a + r, b + c]);
        if (checkPlacement(z, filled, cs, color, shape)) continue;
        const f = clone(filled); f[z.id] = f[z.id] || {};
        cs.forEach(([a, b]) => (f[z.id][key(a, b)] = 1));
        // punten nu + kleine voorkeur voor bonussen en voor verspreiden, plus wat toeval
        const bonus = cs.filter(([a, b]) => zoneCell(z, a, b).bonus).length;
        const sc = (scoreSheet(f).total - base) * 10 + bonus * 6 + Math.random() * 6;
        if (sc > bestScore) { bestScore = sc; best = { z: z.id, cs, gain: scoreSheet(f).total - base }; }
      }
    }
  }
  return best;
}

export function botPick(game, t, taken) {
  const cards = revealed(game.seed, t);
  const filled = game.sheets?.p2?.filled || {};
  let best = null, bestVal = -1;
  cards.forEach((card, i) => {
    if (taken.includes(i)) return;
    const p = bestPlacement(filled, card.shape, card.color);
    const val = (p ? p.gain * 10 + 5 : 0) + (card.coin ? 4 : 0) + Math.random() * 3;
    if (val > bestVal) { bestVal = val; best = i; }
  });
  return best;
}

// Speelt de hele plaatsbeurt en geeft het nieuwe blad en een logregel terug.
export function botPlace(game, t) {
  const sheet = clone({ coins: game.sheets?.p2?.coins ?? 1, filled: game.sheets?.p2?.filled || {} });
  const card = revealed(game.seed, t)[game.turns[t].picks.p2];
  const queue = [{ shape: card.shape, color: card.color, card: true }];
  const log = [];
  const lo = leftoverIndex(game, t);
  let boughtLeftover = false;
  for (let guard = 0; guard < 20 && queue.length; guard++) {
    const it = queue.shift();
    const p = bestPlacement(sheet.filled, it.shape, it.color);
    if (!p) {
      if (it.card && sheet.coins >= 1) {
        const w = bestPlacement(sheet.filled, it.shape, 'regenboog');
        if (w) { sheet.coins -= 1; queue.unshift({ ...it, color: 'regenboog' }); log.push('maakte regenboog'); continue; }
      }
      if (it.card) { sheet.coins += 2; log.push('gooide de kaart weg (+2🪙)'); }
      continue;
    }
    sheet.filled[p.z] = sheet.filled[p.z] || {};
    const zone = ZONES.find(z => z.id === p.z);
    for (const [r, c] of p.cs) {
      sheet.filled[p.z][key(r, c)] = 1;
      const b = zoneCell(zone, r, c).bonus;
      if (b === 'munt') sheet.coins += 1;
      else if (b === 'regenboog') queue.unshift({ shape: 'I1', color: 'regenboog' });
      else if (b) queue.unshift({ shape: 'I2', color: b });
    }
    log.push(`${it.card ? 'kaart' : 'extra'} in ${zone.name}`);
    if (!queue.length && !boughtLeftover && lo !== null && sheet.coins >= 4) {
      const lc = revealed(game.seed, t)[lo];
      if (bestPlacement(sheet.filled, lc.shape, lc.color)) {
        sheet.coins -= 3; boughtLeftover = true; queue.push({ shape: lc.shape, color: lc.color });
        log.push('kocht de restkaart');
      }
    }
  }
  return { sheet, log: log.join(', ') || 'deed niets' };
}
