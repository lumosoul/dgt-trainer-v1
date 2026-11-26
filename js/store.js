// Progress: saved locally after every answer (10.1), merged — never replaced — on transfer (10.5).
import { nowMin, dayKey } from './util.js';

const KEY = 'dgt.progress.v2';
const listeners = new Set();

export const DEFAULT_SETTINGS = {
  lang: 'enru',      // en | enru | ru (8.2)
  exam: null,        // 'YYYY-MM-DD' or null (5.1)
  min: 20,           // minutes per day
  intro: true,       // introduce new cards (Р2)
  auto: true,        // auto-advance after a correct answer
  round: 20,         // free training round size
  real: false,       // «Как на настоящем экзамене» (Р5)
  realAsked: false,  // the 7-days-before offer was shown
  sound: true,       // sound + vibration
  onboarded: false,
  gist: null,        // {token, id} automatic sync (10.4)
  backupAt: 0,       // last file/QR backup, minutes
};

function fresh() {
  return { v: 2, id: Math.random().toString(36).slice(2, 10), set: { ...DEFAULT_SETTINGS, t: 0 },
    c: {}, q: {}, runs: [], conf: {}, days: {}, read: {}, st: {}, created: nowMin() };
}

export let S = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.v === 2) {
        s.set = { ...DEFAULT_SETTINGS, ...s.set };
        for (const k of ['c', 'q', 'conf', 'days', 'read', 'st']) s[k] ||= {};
        s.runs ||= [];
        return s;
      }
    }
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return fresh();
}

let saveTimer = null;
export function save(immediate = false) {
  clearTimeout(saveTimer);
  const write = () => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* quota or private mode */ }
    listeners.forEach((f) => f());
  };
  if (immediate) write(); else saveTimer = setTimeout(write, 250);
}
window.addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
export const onSave = (f) => (listeners.add(f), () => listeners.delete(f));

export function setSetting(k, v) {
  S.set[k] = v;
  S.set.t = nowMin();
  save();
}

// card state: [level, due, last, n, wrong, t] (minutes)
export const cardState = (id) => S.c[id];
export function putCard(id, st) { st[5] = nowMin(); S.c[id] = st; save(); }
// question state: [result 1/0, due, n, wrong, t]
export const qState = (id) => S.q[id];
export function putQ(id, st) { st[4] = nowMin(); S.q[id] = st; save(); }

export function logActivity(cards = 0, seconds = 0) {
  const k = dayKey();
  const d = S.days[k] || [0, 0, 0];
  d[0] += cards; d[1] += Math.round(seconds);
  S.days[k] = d;
  save();
}

export function countNew() {
  const k = dayKey();
  const d = S.days[k] || [0, 0, 0];
  d[2] = (d[2] || 0) + 1;
  S.days[k] = d;
}

export function addRun(run) {
  S.runs = S.runs.filter((r) => r.id !== run.id);
  S.runs.push(run);
  if (S.runs.length > 200) S.runs = S.runs.slice(-200);
  save();
}

export function confuse(a, b) {
  if (!a || !b || a === b) return;
  const k = [a, b].sort().join('|');
  S.conf[k] = (S.conf[k] || 0) + 1;
  save();
}

export function setRead(key, pct, pos) {
  const r = S.read[key] || [0, 0, 0];
  S.read[key] = [Math.max(r[0], Math.round(pct)), Math.round(pos), nowMin()];
  save();
}

// ---------------------------------------------------------- merge (10.5) --
export function merge(other) {
  if (!other || other.v !== 2) throw new Error('Это не файл прогресса DGT Trainer');
  const pick = (a, b, ti) => (!a ? b : !b ? a : (b[ti] || 0) > (a[ti] || 0) ? b : a);
  let changed = 0;
  for (const [id, st] of Object.entries(other.c || {})) {
    if (!Array.isArray(st) || st.length < 6) continue;
    const r = pick(S.c[id], st, 5);
    if (r !== S.c[id]) { S.c[id] = st.slice(0, 6); changed++; }
  }
  for (const [id, st] of Object.entries(other.q || {})) {
    if (!Array.isArray(st) || st.length < 5) continue;
    const r = pick(S.q[id], st, 4);
    if (r !== S.q[id]) { S.q[id] = st.slice(0, 5); changed++; }
  }
  const runs = new Map(S.runs.map((r) => [r.id, r]));
  for (const r of other.runs || []) if (r && r.id && !runs.has(r.id)) { runs.set(r.id, r); changed++; }
  S.runs = [...runs.values()].sort((a, b) => a.at - b.at).slice(-200);
  for (const [k, n] of Object.entries(other.conf || {})) S.conf[k] = Math.max(S.conf[k] || 0, +n || 0);
  for (const [k, d] of Object.entries(other.days || {})) {
    const a = S.days[k] || [0, 0, 0];
    S.days[k] = [Math.max(a[0], d[0] || 0), Math.max(a[1], d[1] || 0), Math.max(a[2] || 0, d[2] || 0)];
  }
  for (const [k, r] of Object.entries(other.read || {})) {
    if (!S.read[k] || (r[2] || 0) > (S.read[k][2] || 0)) S.read[k] = r;
  }
  for (const [k, r] of Object.entries(other.st || {})) {
    const a = S.st[k];
    if (!a || (r.t || 0) > (a.t || 0)) S.st[k] = r;
  }
  if ((other.set?.t || 0) > (S.set.t || 0)) {
    const keep = { gist: S.set.gist, onboarded: S.set.onboarded || other.set.onboarded };
    S.set = { ...DEFAULT_SETTINGS, ...other.set, ...keep };
  }
  S.created = Math.min(S.created || nowMin(), other.created || nowMin());
  save(true);
  return changed;
}

export function exportState() {
  const { gist, ...set } = S.set;   // never export the sync token
  return { ...S, set };
}

export function resetAll() {
  const keep = { onboarded: true };
  S = fresh();
  Object.assign(S.set, keep);
  save(true);
}
