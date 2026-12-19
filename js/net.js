// Opslag van spellen: Firebase Realtime Database, of lokaal (testmodus, één apparaat).
import { firebaseConfig } from './firebase-config.js';

const FB_VERSION = '10.12.2';
const hasConfig = firebaseConfig && firebaseConfig.databaseURL;

function setPath(obj, parts, val) {
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {};
    o = o[parts[i]];
  }
  if (val === null) delete o[parts.at(-1)];
  else o[parts.at(-1)] = val;
}
function getPath(obj, parts) {
  return parts.reduce((o, p) => (o == null ? undefined : o[p]), obj);
}

class LocalBackend {
  constructor() { this.mode = 'local'; this.subs = new Map(); window.addEventListener('storage', e => this._onStorage(e)); }
  _k(code) { return 'vk_local_game_' + code; }
  _read(code) { return JSON.parse(localStorage.getItem(this._k(code)) || 'null'); }
  _write(code, g) { localStorage.setItem(this._k(code), JSON.stringify(g)); this._emit(code); }
  _emit(code) { for (const cb of this.subs.get(code) || []) cb(this._read(code)); }
  _onStorage(e) { if (e.key?.startsWith('vk_local_game_')) this._emit(e.key.slice(14)); }
  async init() {}
  async get(code) { return this._read(code); }
  async create(code, game) { this._write(code, game); }
  async update(code, updates) {
    const g = this._read(code) || {};
    for (const [p, v] of Object.entries(updates)) setPath(g, p.split('/'), v);
    this._write(code, g);
  }
  async transaction(code, path, fn) {
    const g = this._read(code) || {};
    const parts = path.split('/');
    const res = fn(getPath(g, parts) ?? null);
    if (res === undefined) return { committed: false, value: getPath(g, parts) };
    setPath(g, parts, res);
    this._write(code, g);
    return { committed: true, value: res };
  }
  subscribe(code, cb) {
    if (!this.subs.has(code)) this.subs.set(code, new Set());
    this.subs.get(code).add(cb);
    setTimeout(() => cb(this._read(code)), 0);
    return () => this.subs.get(code).delete(cb);
  }
}

class FirebaseBackend {
  constructor() { this.mode = 'online'; }
  async init() {
    const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
    const app = await import(`${base}/firebase-app.js`);
    this.f = await import(`${base}/firebase-database.js`);
    this.db = this.f.getDatabase(app.initializeApp(firebaseConfig));
  }
  _ref(code, path = '') { return this.f.ref(this.db, `games/${code}${path ? '/' + path : ''}`); }
  async get(code) { return (await this.f.get(this._ref(code))).val(); }
  async create(code, game) { await this.f.set(this._ref(code), game); }
  async update(code, updates) { await this.f.update(this._ref(code), updates); }
  async transaction(code, path, fn) {
    const r = await this.f.runTransaction(this._ref(code, path), cur => fn(cur ?? null));
    return { committed: r.committed, value: r.snapshot.val() };
  }
  subscribe(code, cb) { return this.f.onValue(this._ref(code), snap => cb(snap.val())); }
  onConnection(cb) { this.f.onValue(this.f.ref(this.db, '.info/connected'), s => cb(!!s.val())); }
}

export const backend = hasConfig ? new FirebaseBackend() : new LocalBackend();
