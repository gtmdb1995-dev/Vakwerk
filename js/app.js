import {
  ZONES, zoneById, zoneCell, key, unkey, COLORS, COLOR_NAMES, SHAPES, CARDS, TURNS, START_COINS,
  revealed, checkPlacement, RULES_VERSION, COIN_TRACK, scoreSheet, scoreZone, currentTurn, phaseFor, starterOf, otherOf, leftoverIndex,
} from './game.js';
import { backend } from './net.js';
import { botPick, botPlace } from './bot.js';

const ADJ = { geel: 'gele', paars: 'paarse', rood: 'rode', groen: 'groene', blauw: 'blauwe' };

// ---------- lokale gegevens ----------
const params = new URLSearchParams(location.search);
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const idKey = 'vk_me_' + (params.get('as') || ''); // ?as=... alleen voor testen
let me = LS.get(idKey, null);
if (!me) { me = { id: crypto.randomUUID().slice(0, 12), name: '' }; LS.set(idKey, me); }
const saveMe = () => LS.set(idKey, me);

function rememberGame(code, opp) {
  const list = LS.get('vk_games', []).filter(g => g.code !== code);
  list.unshift({ code, opp: opp || '', at: Date.now() });
  LS.set('vk_games', list.slice(0, 10));
}

const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// ---------- toestand ----------
let code = (params.get('g') || '').toUpperCase() || null;
let game = null;
let role = null;          // 'p1' | 'p2' | null
let draft = null;         // lokale beurt: wordt pas bij "Klaar" verstuurd
let sel = [];             // geselecteerde vakjes [zoneId, r, c]
let view = 'me';
let hidden = false;      // punten verbergen tot het einde
let unsub = null;
let lastPhase = null;
let toastTimer = null;
let online = true;

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

const oppName = () => game?.players?.[otherOf(role)]?.name || 'je tegenstander';
const sheetOf = p => {
  const s = game?.sheets?.[p] || {};
  return { filled: s.filled || {}, coins: s.coins ?? START_COINS };
};
const clone = o => JSON.parse(JSON.stringify(o));

function freshDraft(t) {
  const s = sheetOf(role);
  const pickIdx = game.turns?.[t]?.picks?.[role];
  const card = revealed(game.seed, t)[pickIdx];
  return {
    turn: t,
    sheet: clone(s),
    queue: [{ kind: 'card', card, wild: false }],
    fresh: {},
    leftoverBought: false,
    log: [],
    history: [],
  };
}

// ---------- start ----------
async function boot() {
  try { await backend.init(); } catch (e) { console.error(e); $app.innerHTML = `<div class="page"><p class="err">Kan geen verbinding maken met de spelserver.</p></div>`; return; }
  if (backend.onConnection) backend.onConnection(c => { online = c; document.body.classList.toggle('offline', !c); });
  if (code) openGame(code); else renderHome();
}

function renderHome() {
  document.title = 'Vakwerk';
  const games = LS.get('vk_games', []);
  $app.innerHTML = `
  <div class="page home">
    <div class="logo">${logoSvg()}</div>
    <h1>Vakwerk</h1>
    <p class="sub">Kies vormen, teken ze op je blad en scoor in vijf gebieden. Voor twee spelers, waar je ook bent.</p>
    ${backend.mode === 'local' ? '<p class="note">Testmodus: spellen staan alleen op dit apparaat.</p>' : ''}
    <label class="field">Jouw naam<input id="name" maxlength="16" value="${esc(me.name)}" placeholder="bijv. Matthijs" autocomplete="nickname"></label>
    <label class="check"><input type="checkbox" id="hide" ${LS.get('vk_hide', true) ? 'checked' : ''}> Punten pas aan het einde tonen</label>
    <button class="btn primary big" id="new">Nieuw spel</button>
    <button class="btn" id="solo">🤖 Oefenen tegen de computer</button>
    <div class="join">
      <input id="joincode" maxlength="6" placeholder="Code" autocapitalize="characters">
      <button class="btn" id="join">Meedoen</button>
    </div>
    ${games.length ? `<h3>Mijn spellen</h3><ul class="games">${games.map(g => `<li><a href="?g=${esc(g.code)}">${esc(g.code)}${g.opp ? ' · tegen ' + esc(g.opp) : ''}</a></li>`).join('')}</ul>` : ''}
    <button class="link" id="rules">Spelregels</button>
  </div>`;
  const nameOk = () => {
    me.name = document.getElementById('name').value.trim(); saveMe();
    if (!me.name) { toast('Vul eerst je naam in.'); return false; }
    return true;
  };
  document.getElementById('new').onclick = async () => {
    if (!nameOk()) return;
    const hide = document.getElementById('hide').checked; LS.set('vk_hide', hide);
    const c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    await backend.create(c, {
      v: RULES_VERSION, created: Date.now(), hideScores: hide, seed: Math.floor(Math.random() * 2 ** 31),
      players: { p1: { id: me.id, name: me.name } },
      sheets: { p1: { coins: START_COINS }, p2: { coins: START_COINS } },
    });
    go(c);
  };
  document.getElementById('solo').onclick = async () => {
    if (!nameOk()) return;
    const hide = document.getElementById('hide').checked; LS.set('vk_hide', hide);
    const c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    await backend.create(c, {
      v: RULES_VERSION, created: Date.now(), hideScores: hide, solo: true, seed: Math.floor(Math.random() * 2 ** 31),
      players: { p1: { id: me.id, name: me.name }, p2: { id: 'bot', name: 'Computer' } },
      sheets: { p1: { coins: START_COINS }, p2: { coins: START_COINS } },
    });
    go(c);
  };
  document.getElementById('join').onclick = () => {
    if (!nameOk()) return;
    const c = document.getElementById('joincode').value.trim().toUpperCase();
    if (c) go(c);
  };
  document.getElementById('rules').onclick = showRules;
}

function go(c) {
  const url = new URL(location.href);
  url.searchParams.set('g', c);
  history.pushState({}, '', url);
  code = c;
  openGame(c);
}
window.addEventListener('popstate', () => {
  code = (new URLSearchParams(location.search).get('g') || '').toUpperCase() || null;
  if (unsub) { unsub(); unsub = null; }
  game = null; role = null; draft = null;
  if (code) openGame(code); else renderHome();
});

async function openGame(c) {
  $app.innerHTML = `<div class="page"><p>Spel laden…</p></div>`;
  let g = await backend.get(c);
  if (!g) { $app.innerHTML = `<div class="page"><p class="err">Spel ${esc(c)} bestaat niet.</p><a class="btn" href="./">Terug</a></div>`; return; }
  if (g.players?.p1?.id === me.id) role = 'p1';
  else if (g.players?.p2?.id === me.id) role = 'p2';
  else if (!g.players?.p2) {
    if (!me.name) {
      const n = await askName();
      if (!n) return;
    }
    const r = await backend.transaction(c, 'players/p2', cur => (cur ? undefined : { id: me.id, name: me.name }));
    role = r.value?.id === me.id ? 'p2' : null;
  }
  if (!role) { $app.innerHTML = `<div class="page"><p class="err">Dit spel is al vol.</p><a class="btn" href="./">Terug</a></div>`; return; }
  if ((g.v || 1) !== RULES_VERSION) { $app.innerHTML = `<div class="page"><p class="err">Dit spel is begonnen met een oudere versie van Vakwerk en kan niet verder. Begin een nieuw spel.</p><a class="btn" href="./">Nieuw spel</a></div>`; return; }
  unsub = backend.subscribe(c, onGame);
}

function askName() {
  return new Promise(res => {
    $app.innerHTML = `<div class="page home"><div class="logo">${logoSvg()}</div><h1>Vakwerk</h1>
      <p class="sub">Je bent uitgenodigd voor een spelletje!</p>
      <label class="field">Jouw naam<input id="name" maxlength="16" placeholder="Je naam" autocomplete="nickname"></label>
      <button class="btn primary big" id="ok">Meedoen</button></div>`;
    document.getElementById('ok').onclick = () => {
      const n = document.getElementById('name').value.trim();
      if (!n) { toast('Vul je naam in.'); return; }
      me.name = n; saveMe(); res(n);
    };
  });
}

function onGame(g) {
  if (!g) return;
  game = g;
  rememberGame(code, game.players?.[otherOf(role)]?.name);
  const t = currentTurn(game);
  const phase = phaseFor(game, role);
  if (phase === 'place' && (!draft || draft.turn !== t)) { draft = freshDraft(t); sel = []; }
  if (phase !== 'place') { draft = null; sel = []; }
  if (lastPhase && lastPhase !== phase && (phase === 'pick' || phase === 'over') && game.players.p2) notifyTurn(phase);
  lastPhase = phase;
  if (game.solo && role === 'p1') setTimeout(runBot, 0);
  document.title = (phase === 'pick' && game.players.p2 ? '● Jouw beurt · ' : '') + 'Vakwerk';
  render();
}

function notifyTurn(phase) {
  const msg = phase === 'over' ? 'Het spel is afgelopen!' : 'Jij bent aan de beurt in Vakwerk.';
  navigator.vibrate?.(120);
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.getRegistration().then(reg => {
      if (reg) reg.showNotification('Vakwerk', { body: msg, icon: 'icons/icon-192.png', tag: 'vakwerk-' + code });
      else new Notification('Vakwerk', { body: msg });
    });
  }
}


const INTRO = [
  ['🃏', 'Kies een kaart', 'Elke beurt liggen er 3 kaarten. Wie begint tikt er één aan, daarna kiest de ander. Kaarten met 🪙 geven een munt.'],
  ['👆', 'Veeg je vorm', 'Veeg met je vinger over de vakjes in het gebied met dezelfde kleur. Draaien en spiegelen mag. Past hij, dan staat hij er meteen.'],
  ['🎁', 'Bonussen en munten', 'Bedek bonusvakjes voor een munt of een extra blokje. Met munten maak je een vorm regenboog, koop je losse vakjes of de restkaart.'],
  ['🏆', 'Scoren', 'Elk gebied telt anders: lees het grijze zinnetje erboven. Je zwakste gebied telt aan het eind dubbel, dus verdeel je vormen!'],
];
function showIntro(force = false) {
  if (!force && LS.get('vk_intro_seen', false)) return;
  LS.set('vk_intro_seen', true);
  let i = 0;
  const d = document.createElement('dialog');
  d.className = 'intro';
  const draw = () => {
    const [icon, title, text] = INTRO[i];
    d.innerHTML = `<div class="intro-icon">${icon}</div><h2>${title}</h2><p>${text}</p>
      <div class="dots">${INTRO.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="intro-btns"><button class="btn ghost" data-a="skip">Overslaan</button>
      <button class="btn primary" data-a="next">${i < INTRO.length - 1 ? 'Volgende' : 'Spelen!'}</button></div>`;
    d.querySelector('[data-a=skip]').onclick = () => d.close();
    d.querySelector('[data-a=next]').onclick = () => { if (++i >= INTRO.length) d.close(); else draw(); };
  };
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d);
  draw();
  d.showModal();
}

// ---------- weergave spel ----------
const ITEM_LABEL = { card: 'kaart', leftover: 'restkaart', single: 'los vakje', bonus: 'bonusblokje' };

function render() {
  if (!game.players.p2) return renderLobby();
  const t = currentTurn(game);
  if (t >= TURNS) return renderEnd();
  const phase = phaseFor(game, role);
  const opp = otherOf(role);
  const mine = draft ? draft.sheet : sheetOf(role);
  const shown = view === 'me' ? mine : sheetOf(opp);
  const myScore = scoreSheet(mine.filled).total;
  const oppScore = scoreSheet(sheetOf(opp).filled).total;
  const round = Math.floor(t / 2) + 1;
  const lastLog = t > 0 ? game.turns?.[t - 1]?.log?.[opp] : null;
  const spec = view === 'me' ? currentItemSpec() : null;
  const showCards = phase !== 'place';
  hidden = !!game.hideScores;

  $app.innerHTML = `
  <header class="bar">
    <a href="./" class="home-btn" aria-label="Menu">${logoSvg(22)}</a>
    <div class="round">Ronde ${round}/8 <span>· beurt ${t + 1}/16</span></div>
    <div class="coins" title="Munten">🪙 ${mine.coins}</div>
    <button class="icon-btn" id="bell" aria-label="Meldingen">🔔</button>
    <button class="icon-btn newgame" id="newgame" aria-label="Nieuw spel">＋</button>
  </header>
  <div class="scores">
    <button class="score ${view === 'me' ? 'on' : ''}" data-view="me"><b>${esc(me.name || 'Jij')}</b><span>${hidden ? '?' : myScore}</span></button>
    <button class="score ${view === 'opp' ? 'on' : ''}" data-view="opp"><b>${esc(oppName())}</b><span>${hidden ? '?' : oppScore}</span></button>
  </div>
  ${lastLog ? `<div class="lastlog">${esc(oppName())}: ${esc(lastLog)}</div>` : ''}
  ${showCards ? `<section class="table">
    <div class="status">${statusText(phase, t)}</div>
    <div class="cards">${revealed(game.seed, t).map((c, i) => cardHtml(c, i, t, phase)).join('')}</div>
  </section>` : ''}
  ${view === 'opp' ? `<div class="viewing">Je bekijkt het blad van ${esc(oppName())}. <button class="link" data-view="me">Terug naar jouw blad</button></div>` : ''}
  <main class="sheet ${view === 'opp' ? 'readonly' : ''} ${spec ? 'placing' : ''}">
    ${ZONES.map(z => zoneHtml(z, shown, spec)).join('')}
    ${coinTrackHtml(shown.coins)}
    ${hidden ? '<div class="total-row">De punten worden aan het einde geteld 🤫</div>' : `<div class="total-row">Laagste gebied telt dubbel: <b>+${scoreSheet(shown.filled).lowest}</b> · Totaal <b>${scoreSheet(shown.filled).total}</b></div>`}
  </main>
  <footer class="foot"><button class="link" id="newgame2">Nieuw spel</button> · <button class="link" id="rules">Spelregels</button> · Code <b>${esc(code)}</b> <button class="link" id="share">Delen</button></footer>
  ${phase === 'place' && view === 'me' ? dockHtml(t) : ''}`;
  document.body.classList.toggle('docked', phase === 'place' && view === 'me');
  fitDock();
  bind();
  showIntro();
}

function statusText(phase, t) {
  const opp = esc(oppName());
  const first = starterOf(t) === role;
  switch (phase) {
    case 'pick': return first ? '<b>Jij kiest eerst.</b> Tik op een kaart.' : `<b>${opp} heeft gekozen.</b> Tik op een kaart.`;
    case 'wait-pick': return `${opp} kiest eerst een kaart…`;
    case 'wait-done': return `Klaar! Wachten tot ${opp} klaar is…`;
  }
  return '';
}

function placeText(t) {
  const item = draft.queue[0];
  const opp = esc(oppName());
  if (!item) {
    const lo = leftoverIndex(game, t);
    const extra = lo === null && !draft.leftoverBought && draft.sheet.coins >= 3 ? ` (De restkaart komt vrij zodra ${opp} gekozen heeft.)` : '';
    return `<b>Alles geplaatst.</b> Druk op Klaar.${extra}`;
  }
  const spec = currentItemSpec();
  const n = SHAPES[spec.shape].length;
  const where = spec.color === 'regenboog' ? 'in elk gebied' : `in het ${ADJ[spec.color]} gebied`;
  return `Teken je ${ITEM_LABEL[item.kind]} ${where}: <b>veeg of tik ${n} ${n === 1 ? 'vakje' : 'vakjes'}</b>.`;
}

function shapeSvg(shapeName, color, size = 14) {
  const cells = SHAPES[shapeName];
  const R = Math.max(...cells.map(c => c[0])) + 1, C = Math.max(...cells.map(c => c[1])) + 1;
  const fill = color === 'regenboog' ? 'url(#rb)' : COLORS[color];
  return `<svg width="${C * size}" height="${R * size}" viewBox="0 0 ${C * size} ${R * size}">
    ${cells.map(([r, c]) => `<rect x="${c * size + 1}" y="${r * size + 1}" width="${size - 2}" height="${size - 2}" rx="3" fill="${fill}"/>`).join('')}</svg>`;
}

function cardHtml(card, i, t, phase) {
  const picks = game.turns?.[t]?.picks || {};
  const opp = otherOf(role);
  let tag = '', cls = '';
  if (picks[role] === i) { tag = 'jij'; cls = 'mine'; }
  else if (picks[opp] === i) { tag = esc(oppName()); cls = 'taken'; }
  else if (leftoverIndex(game, t) === i) { tag = 'rest'; cls = 'rest'; }
  const pickable = phase === 'pick' && picks[opp] !== i;
  return `<button class="card ${cls} ${pickable ? 'pickable' : ''}" data-card="${i}" ${pickable ? '' : 'tabindex="-1"'}
     style="--c:${card.color === 'regenboog' ? '#999' : COLORS[card.color]}">
    <span class="card-shape">${shapeSvg(card.shape, card.color, 15)}</span>
    ${card.coin ? '<span class="card-coin">🪙</span>' : ''}
    ${card.color === 'regenboog' ? '<span class="card-rb">overal</span>' : ''}
    ${tag ? `<span class="card-tag">${tag}</span>` : ''}
  </button>`;
}

function dockHtml(t) {
  const item = draft.queue[0];
  const coins = draft.sheet.coins;
  const lo = leftoverIndex(game, t);
  const spec = currentItemSpec();
  const selInfo = selectionState();
  const btns = [];
  if (item) {
    if (item.kind === 'card') {
      if (!item.wild && item.card.color !== 'regenboog') btns.push(`<button class="btn" id="wild" ${coins >= 1 ? '' : 'disabled'}>🌈 Overal <small>−1🪙</small></button>`);
      btns.push(`<button class="btn" id="discard">Weggooien <small>+2🪙</small></button>`);
    } else {
      btns.push(`<button class="btn" id="skip">Overslaan</button>`);
    }
  } else {
    btns.push(`<button class="btn primary big" id="done">Klaar ✓</button>`);
  }
  if (coins >= 2) btns.push(`<button class="btn" id="singles">2 losse vakjes <small>−2🪙</small></button>`);
  if (lo !== null && !draft.leftoverBought && coins >= 3) btns.push(`<button class="btn" id="leftover">Restkaart ook <small>−3🪙</small></button>`);
  if (draft.history.length) btns.push(`<button class="btn ghost" id="undo">↶ Terug</button>`);
  const pending = draft.queue.slice(1).map(q => {
    const s = itemSpec(q);
    return `<span class="mini">${shapeSvg(s.shape, s.color, 9)}</span>`;
  }).join('');
  return `<div class="dock">
    <div class="dock-top">
      ${spec ? `<span class="dock-shape">${shapeSvg(spec.shape, spec.color, 13)}</span>` : ''}
      <div class="dock-text">${selInfo.msg ? `<span class="selmsg ${selInfo.ok ? 'ok' : 'bad'}">${selInfo.msg}</span>` : placeText(t)}</div>
      ${pending ? `<span class="pending" title="Hierna">${pending}</span>` : ''}
    </div>
    <div class="actions">${btns.join('')}</div>
  </div>`;
}

function itemSpec(item) {
  if (item.kind === 'single') return { shape: 'I1', color: 'regenboog' };
  if (item.kind === 'bonus') return { shape: 'I2', color: item.color };
  return { shape: item.card.shape, color: item.wild ? 'regenboog' : item.card.color };
}
function currentItemSpec() {
  const item = draft?.queue[0];
  return item ? itemSpec(item) : null;
}

function selectionState() {
  const spec = currentItemSpec();
  if (!spec || !sel.length) return { ok: false, msg: '' };
  const need = SHAPES[spec.shape].length;
  if (sel.length < need) return { ok: false, msg: `${sel.length} van ${need} vakjes…` };
  if (sel.length > need) return { ok: false, msg: `Te veel vakjes: kies er ${need}` };
  const zone = zoneById[sel[0][0]];
  const err = checkPlacement(zone, draft.sheet.filled, sel.map(s => [s[1], s[2]]), spec.color, spec.shape);
  return err ? { ok: false, msg: err } : { ok: true, msg: 'Past!' };
}

function rowLabel(zone, r) {
  if (zone.id === 'akker') return `${zone.rowPoints[r]}`;
  if (zone.id === 'toren') { const h = zone.map.length - r; return zone.floors[h] ? `${zone.floors[h]}` : ''; }
  return null;
}

const BONUS_ICON = c => (c === 'munt' ? '🪙' : c === 'regenboog' ? '<i class="bn rb"></i>' : `<i class="bn" style="--bc:${COLORS[c]}"></i>`);

function zoneHtml(zone, sheet, spec) {
  const zf = sheet.filled[zone.id] || {};
  const R = zone.map.length, C = zone.map[0].length;
  const pts = scoreZone(zone, sheet.filled);
  const hasLabels = rowLabel(zone, 0) !== null;
  const fresh = view === 'me' && draft ? (draft.fresh[zone.id] || {}) : {};
  const target = spec && (spec.color === 'regenboog' || spec.color === zone.color);
  let cells = '';
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const cell = zoneCell(zone, r, c);
      if (!cell) { cells += '<span class="cell void"></span>'; continue; }
      const k = key(r, c);
      const cls = ['cell'];
      if (cell.start) cls.push('start');
      if (zf[k]) cls.push('filled');
      if (fresh[k]) cls.push('fresh');
      if (view === 'me' && sel.some(s => s[0] === zone.id && s[1] === r && s[2] === c)) cls.push('sel');
      let inner = '';
      if (cell.stone) inner = '<i class="stone"></i>';
      else if (cell.gate) inner = '<i class="gate">⛩</i>';
      else if (cell.bonus) inner = `<i class="bonus">${BONUS_ICON(cell.bonus)}</i>`;
      if (zone.centre && r === zone.centre[0] && c === zone.centre[1] && !zf[k]) inner = '<i class="centre">✦</i>';
      let style = '';
      if (zone.id === 'wijken') {
        const reg = zone.map[r][c];
        const edge = (rr, cc) => zone.map[rr]?.[cc] !== reg;
        const sh = [];
        if (edge(r - 1, c)) sh.push('inset 0 3px 0 0 var(--wall)');
        if (r === R - 1 || zone.map[r + 1][c] === '#') sh.push('inset 0 -3px 0 0 var(--wall)');
        if (edge(r, c - 1)) sh.push('inset 3px 0 0 0 var(--wall)');
        if (c === C - 1 || zone.map[r][c + 1] === '#') sh.push('inset -3px 0 0 0 var(--wall)');
        if (sh.length) style = `style="box-shadow:${sh.join(',')}"`;
        const first = [...zone.map.join('')].indexOf(reg);
        if (first === r * C + c && !zf[k] && !cell.bonus) inner = `<i class="regpts">${zone.regionPoints[reg]}</i>`;
      }
      cells += `<span class="${cls.join(' ')}" data-z="${zone.id}" data-r="${r}" data-c="${c}" ${style}>${inner}</span>`;
    }
    if (hasLabels) cells += `<span class="rowlabel">${rowLabel(zone, r)}</span>`;
  }
  let foot = '';
  if (zone.id === 'paden') foot = `<div class="ptable">${zone.stonePoints.map((p, n) => (n >= 2 ? `<span><small>${n}</small>${p}</span>` : '')).join('')}</div>`;
  if (zone.id === 'park') foot = `<div class="ptable">${zone.gatePoints.map((p, n) => (n >= 1 ? `<span><small>${n}⛩</small>${p}</span>` : '')).join('')}</div>`;
  return `<section class="zone ${spec ? (target ? 'target' : 'dim') : ''}" id="zone-${zone.id}" style="--zc:${COLORS[zone.color]}">
    <div class="zone-head"><span>${zone.icon} ${zone.name}</span>${hidden ? '' : `<b>${pts}</b>`}</div>
    <p class="hint">${zone.hint}</p>
    <div class="grid" data-zone="${zone.id}" style="grid-template-columns:repeat(${C}, var(--cs))${hasLabels ? ' 2em' : ''}">${cells}</div>
    ${foot}
  </section>`;
}

function coinTrackHtml(n) {
  return `<section class="cointrack"><div class="zone-head"><span>🪙 Munten</span><b>${n}</b></div>
    <div class="coins-row">${Array.from({ length: COIN_TRACK }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>
    <p class="hint">1🪙 vorm wordt regenboog · 2🪙 twee losse vakjes · 3🪙 restkaart ook tekenen</p></section>`;
}

function bind() {
  $app.querySelectorAll('[data-view]').forEach(b => (b.onclick = () => { view = b.dataset.view; sel = []; render(); }));
  $app.querySelectorAll('.card.pickable').forEach(b => (b.onclick = () => doPick(Number(b.dataset.card))));
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('wild', () => { snap(); draft.sheet.coins -= 1; draft.queue[0].wild = true; draft.log.push('maakte regenboog'); sel = []; render(); });
  on('discard', () => { snap(); draft.sheet.coins += 2; draft.queue.shift(); draft.log.push('gooide de kaart weg (+2🪙)'); sel = []; render(); focusTarget(); });
  on('skip', () => { snap(); draft.queue.shift(); sel = []; render(); focusTarget(); });
  on('singles', () => { snap(); draft.sheet.coins -= 2; draft.queue.push({ kind: 'single' }, { kind: 'single' }); render(); if (draft.queue.length === 2) focusTarget(); });
  on('leftover', () => {
    const t = draft.turn;
    snap();
    draft.sheet.coins -= 3; draft.leftoverBought = true;
    draft.queue.push({ kind: 'leftover', card: revealed(game.seed, t)[leftoverIndex(game, t)], wild: false });
    render(); if (draft.queue.length === 1) focusTarget();
  });
  on('undo', () => {
    const prev = draft.history.pop();
    if (!prev) return;
    Object.assign(draft, JSON.parse(prev));
    sel = []; render(); focusTarget();
  });
  on('done', doDone);
  on('rules', showRules);
  on('share', shareLink);
  on('bell', askNotify);
  const toHome = () => { unsub?.(); unsub = null; game = null; draft = null; lastPhase = null; history.pushState({}, '', './'); code = null; renderHome(); };
  on('newgame', toHome);
  on('newgame2', toHome);
  if (view === 'me' && draft?.queue[0]) {
    $app.querySelectorAll('.zone.target .grid').forEach(bindPaint);
  }
}

// Vegen of tikken om vakjes te kiezen. Tijdens het vegen tekenen we alleen de klassen bij;
// bij loslaten wordt gecontroleerd en (als het past) direct geplaatst.
function bindPaint(grid) {
  const z = grid.dataset.zone;
  let painting = false, moved = false, startedOn = null;
  const cellAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el?.closest?.('.cell[data-z]')?.dataset.z === z ? el.closest('.cell') : null;
  };
  const add = el => {
    const r = +el.dataset.r, c = +el.dataset.c;
    if (draft.sheet.filled[z]?.[key(r, c)]) return;
    if (sel.some(s => s[1] === r && s[2] === c)) return;
    sel.push([z, r, c]);
    el.classList.add('sel');
    updateDockMsg();
  };
  grid.addEventListener('pointerdown', e => {
    const el = cellAt(e.clientX, e.clientY);
    if (!el) return;
    e.preventDefault();
    const r = +el.dataset.r, c = +el.dataset.c;
    if (draft.sheet.filled[z]?.[key(r, c)]) return;
    painting = true; moved = false; startedOn = el;
    const spec = currentItemSpec();
    const need = SHAPES[spec.shape].length;
    const i = sel.findIndex(s => s[1] === r && s[2] === c);
    if (sel.length && (sel[0][0] !== z || sel.length >= need)) {
      // nieuwe poging: oude selectie wissen (tik op een geselecteerd vakje haalt het weg)
      if (i >= 0 && sel[0][0] === z) { sel.splice(i, 1); el.classList.remove('sel'); updateDockMsg(); painting = false; return; }
      sel = []; $app.querySelectorAll('.cell.sel').forEach(x => x.classList.remove('sel'));
    } else if (i >= 0) { sel.splice(i, 1); el.classList.remove('sel'); updateDockMsg(); painting = false; return; }
    add(el);
    grid.setPointerCapture?.(e.pointerId);
  });
  grid.addEventListener('pointermove', e => {
    if (!painting) return;
    const el = cellAt(e.clientX, e.clientY);
    if (el && el !== startedOn) { moved = true; add(el); }
  });
  const end = () => {
    if (!painting) return;
    painting = false;
    finishSelection();
  };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', end);
}

function updateDockMsg() {
  const el = document.querySelector('.dock-text');
  if (!el) return;
  const st = selectionState();
  el.innerHTML = st.msg ? `<span class="selmsg ${st.ok ? 'ok' : 'bad'}">${st.msg}</span>` : placeText(draft.turn);
}

function finishSelection() {
  const st = selectionState();
  if (st.ok) return doPlace();
  updateDockMsg();
  if (st.msg && sel.length >= SHAPES[currentItemSpec().shape].length) navigator.vibrate?.(40);
}

// Ruimte onder het blad = hoogte van de knoppenbalk, zodat je altijd tot de onderste rij kunt scrollen.
function fitDock() {
  const dock = document.querySelector('.dock');
  $app.style.paddingBottom = dock ? `${dock.offsetHeight + 24}px` : '';
}
const dockHeight = () => document.querySelector('.dock')?.offsetHeight || 0;

function focusTarget() {
  const spec = currentItemSpec();
  if (!spec) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const z = spec.color === 'regenboog' ? null : ZONES.find(zz => zz.color === spec.color);
  if (!z) return;
  const el = document.getElementById('zone-' + z.id);
  if (!el) return;
  const header = document.querySelector('.bar')?.offsetHeight || 0;
  const r = el.getBoundingClientRect();
  const room = window.innerHeight - header - dockHeight();
  let top;
  if (r.height <= room) top = r.top + window.scrollY - header - 8;
  else if (z.id === 'toren') top = r.bottom + window.scrollY - header - room + 8; // toren: begin bij de grond
  else top = r.top + window.scrollY - header - 8;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

async function doPick(i) {
  const t = currentTurn(game);
  const card = revealed(game.seed, t)[i];
  const coins = sheetOf(role).coins + (card.coin ? 1 : 0);
  await backend.update(code, { [`turns/${t}/picks/${role}`]: i, [`sheets/${role}/coins`]: coins });
  if (card.coin) toast('+1 munt voor de munt op de kaart');
  requestAnimationFrame(focusTarget);
}

function snap() {
  const { history, ...rest } = draft;
  draft.history.push(JSON.stringify(rest));
}

function doPlace() {
  snap();
  const z = sel[0][0];
  const zone = zoneById[z];
  draft.sheet.filled[z] = draft.sheet.filled[z] || {};
  draft.fresh[z] = draft.fresh[z] || {};
  const gains = [];
  const extra = [];
  for (const [, r, c] of sel) {
    draft.sheet.filled[z][key(r, c)] = 1;
    draft.fresh[z][key(r, c)] = 1;
    const b = zoneCell(zone, r, c).bonus;
    if (b === 'munt') { draft.sheet.coins += 1; gains.push('+1 munt'); }
    else if (b === 'regenboog') { extra.push({ kind: 'single' }); gains.push('+1 los vakje'); }
    else if (b) { extra.push({ kind: 'bonus', color: b }); gains.push(`+ blokje in ${zoneByColor(b).name}`); }
  }
  const item = draft.queue.shift();
  draft.queue.unshift(...extra);
  draft.log.push(`${ITEM_LABEL[item.kind]} in ${zone.name}`);
  sel = [];
  navigator.vibrate?.(15);
  if (gains.length) toast('Bonus! ' + gains.join(', '));
  const prevZone = z;
  render();
  const next = currentItemSpec();
  if (next && next.color !== 'regenboog' && zoneByColor(next.color).id !== prevZone) focusTarget();
}
const zoneByColor = col => ZONES.find(z => z.color === col);

async function doDone() {
  const t = draft.turn;
  const sheet = { coins: draft.sheet.coins, filled: draft.sheet.filled };
  const log = draft.log.join(', ') || 'deed niets';
  window.scrollTo({ top: 0 });
  await backend.update(code, {
    [`sheets/${role}`]: sheet,
    [`turns/${t}/done/${role}`]: true,
    [`turns/${t}/log/${role}`]: log,
  });
}

function renderLobby() {
  const link = shareUrl();
  $app.innerHTML = `<div class="page home">
    <div class="logo">${logoSvg()}</div><h1>Wachten op je tegenstander</h1>
    <p class="sub">Stuur deze link. Zodra die geopend is, begint het spel.</p>
    <div class="code">${esc(code)}</div>
    <input class="linkbox" readonly value="${esc(link)}">
    <button class="btn primary big" id="share">Link delen</button>
    <a class="link" href="./">Terug</a>
  </div>`;
  document.getElementById('share').onclick = shareLink;
}

function seriesAfter(g) {
  const ids = [g.players.p1.id, g.players.p2.id];
  const s = { ...(g.series || {}) };
  ids.forEach(id => (s[id] = s[id] || 0));
  const a = scoreSheet(sheetOf('p1').filled).total, b = scoreSheet(sheetOf('p2').filled).total;
  if (a > b) s[ids[0]]++; else if (b > a) s[ids[1]]++;
  return s;
}

let endAnimated = {};
function renderEnd() {
  hidden = false;
  const opp = otherOf(role);
  const a = scoreSheet(sheetOf(role).filled), b = scoreSheet(sheetOf(opp).filled);
  const res = a.total > b.total ? '🎉 Jij wint!' : a.total < b.total ? `${esc(oppName())} wint!` : 'Gelijkspel!';
  const seenKey = 'vk_seen_end_' + code;
  const animate = !LS.get(seenKey, false) && !endAnimated[code];
  endAnimated[code] = true;
  LS.set(seenKey, true);
  const step = 0.7;
  let i = 0;
  const d = () => (animate ? `style="animation-delay:${(i++ * step).toFixed(1)}s"` : '');
  const row = z => `<tr class="${animate ? 'reveal' : ''}" ${d()}><td>${z.icon} ${z.name}</td><td>${a.zones[z.id]}</td><td>${b.zones[z.id]}</td></tr>`;
  const rows = ZONES.map(row).join('');
  const low = `<tr class="${animate ? 'reveal' : ''}" ${d()}><td>Laagste dubbel</td><td>${a.lowest}</td><td>${b.lowest}</td></tr>`;
  const tot = `<tr class="tot ${animate ? 'reveal' : ''}" ${d()}><td>Totaal</td><td>${a.total}</td><td>${b.total}</td></tr>`;
  const head = `<h1 class="${animate ? 'reveal big-reveal' : ''}" ${d()}>${res}</h1>`;
  const s = seriesAfter(game);
  const myWins = s[me.id] || 0, oppWins = s[game.players[opp].id] || 0;
  const played = (game.series ? Object.values(game.series).reduce((x, y) => x + y, 0) : 0) + 1;
  const seriesHtml = myWins + oppWins > 0 || played > 1
    ? `<div class="series ${animate ? 'reveal' : ''}" ${animate ? `style="animation-delay:${(i * step).toFixed(1)}s"` : ''}>Stand: <b>${esc(me.name)} ${myWins}</b> – <b>${oppWins} ${esc(oppName())}</b></div>` : '';
  $app.innerHTML = `<div class="page end">
    ${animate ? '<p class="sub counting">De punten worden geteld…</p>' : ''}
    ${head}
    <table class="final"><tr><th></th><th>${esc(me.name)}</th><th>${esc(oppName())}</th></tr>
      ${rows}${low}${tot}</table>
    ${seriesHtml}
    ${game.next ? `<button class="btn primary big" id="next">▶ Volgende potje spelen</button>` : `<button class="btn primary big" id="rematch">Nog een potje tegen ${esc(oppName())}</button>`}
    <div class="scores">
      <button class="score ${view === 'me' ? 'on' : ''}" data-view="me"><b>Mijn blad</b></button>
      <button class="score ${view === 'opp' ? 'on' : ''}" data-view="opp"><b>Blad ${esc(oppName())}</b></button>
    </div>
    <main class="sheet readonly">${ZONES.map(z => zoneHtml(z, view === 'me' ? sheetOf(role) : sheetOf(opp))).join('')}</main>
    <button class="btn" id="again">Ander nieuw spel</button>
  </div>`;
  if (animate) {
    const total = i * step + 0.4;
    // headline van de winnaar pas als laatste; daarna even trillen
    setTimeout(() => { document.querySelector('.counting')?.remove(); navigator.vibrate?.([60, 60, 120]); }, total * 1000);
  }
  $app.querySelectorAll('[data-view]').forEach(btn => (btn.onclick = () => { view = btn.dataset.view; renderEnd(); }));
  document.getElementById('again').onclick = () => { history.pushState({}, '', './'); code = null; unsub?.(); unsub = null; renderHome(); };
  const nx = document.getElementById('next');
  if (nx) nx.onclick = () => switchGame(game.next);
  const rm = document.getElementById('rematch');
  if (rm) rm.onclick = rematch;
}

async function rematch() {
  const old = game;
  const c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  // de ander mag nu als eerste kiezen
  await backend.create(c, {
    v: RULES_VERSION, created: Date.now(), seed: Math.floor(Math.random() * 2 ** 31), hideScores: !!old.hideScores,
    players: old.solo ? old.players : { p1: old.players.p2, p2: old.players.p1 }, solo: !!old.solo,
    sheets: { p1: { coins: START_COINS }, p2: { coins: START_COINS } },
    series: seriesAfter(old),
  });
  const r = await backend.transaction(code, 'next', cur => (cur ? undefined : c));
  switchGame(r.value || c);
}

let botBusy = false;
async function runBot() {
  if (botBusy || !game?.solo) return;
  const t = currentTurn(game);
  if (t >= TURNS) return;
  const ph = phaseFor(game, 'p2');
  const c = code;
  botBusy = true;
  try {
    if (ph === 'pick') {
      const taken = Object.values(game.turns?.[t]?.picks || {});
      const i = botPick(game, t, taken);
      const card = revealed(game.seed, t)[i];
      await backend.update(c, { [`turns/${t}/picks/p2`]: i, [`sheets/p2/coins`]: (game.sheets?.p2?.coins ?? START_COINS) + (card.coin ? 1 : 0) });
    } else if (ph === 'place' && game.turns[t].picks.p1 !== undefined) {
      // de computer wacht met plaatsen tot jij gekozen hebt, zodat hij ook de restkaart kan kopen
      const { sheet, log } = botPlace(game, t);
      await backend.update(c, { 'sheets/p2': sheet, [`turns/${t}/done/p2`]: true, [`turns/${t}/log/p2`]: log });
    }
  } finally { botBusy = false; }
  if (ph === 'pick' || ph === 'place') setTimeout(runBot, 0);
}

function switchGame(c) {
  unsub?.(); unsub = null;
  game = null; role = null; draft = null; lastPhase = null; view = 'me';
  go(c);
}

function shareUrl() {
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('g', code);
  return u.toString();
}
async function shareLink() {
  const url = shareUrl();
  const text = `Speel je Vakwerk met me? Code ${code}`;
  if (navigator.share) { try { await navigator.share({ title: 'Vakwerk', text, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(url); toast('Link gekopieerd'); } catch { prompt('Kopieer de link:', url); }
}
async function askNotify() {
  if (!('Notification' in window)) { toast('Meldingen werken hier niet. Voeg de app toe aan je beginscherm.'); return; }
  const p = await Notification.requestPermission();
  toast(p === 'granted' ? 'Je krijgt een melding als je aan de beurt bent (zolang de app open staat).' : 'Meldingen staan uit.');
}

function showRules() {
  const d = document.getElementById('rules-dlg');
  d.showModal();
}

function logoSvg(s = 64) {
  const u = s / 4;
  const sq = (x, y, c) => `<rect x="${x * u + 1}" y="${y * u + 1}" width="${u - 2}" height="${u - 2}" rx="${u / 5}" fill="${c}"/>`;
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${sq(0, 0, COLORS.geel)}${sq(1, 0, COLORS.geel)}${sq(2, 1, COLORS.paars)}${sq(3, 1, COLORS.paars)}${sq(0, 2, COLORS.groen)}${sq(1, 2, COLORS.groen)}${sq(1, 3, COLORS.groen)}${sq(3, 2, COLORS.rood)}${sq(2, 3, COLORS.blauw)}${sq(3, 3, COLORS.blauw)}</svg>`;
}

window.__vk = { get draft() { return draft; }, get game() { return game; }, intro: () => showIntro(true) }; // voor testen
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
