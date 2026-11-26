// Learning engine: memory levels (4.8), daily session (4.7), readiness (4.10), plan & forecast (5).
import { D } from './data.js';
import { S, cardState, putCard, qState, putQ, confuse, countNew } from './store.js';
import { nowMin, DAY, shuffle, rng, hashStr, dayKey, parseDay } from './util.js';

export const LEVELS = ['Новая', 'Знакомлюсь', 'Учу', 'Знаю', 'Хорошо знаю', 'Уверенно', 'Навсегда'];
export const KNOW = 3;                                  // «Знаю»
const IVL = [0, 10, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];
const IVL_MAX = 80 * DAY;
const COST = { review: 6, fresh: 14, q: 25 };           // seconds per item, used for planning

export const level = (id) => cardState(id)?.[0] || 0;
export const isKnown = (id, t = nowMin()) => { const s = cardState(id); return !!s && s[0] >= KNOW && s[1] > t; };

// ---------------------------------------------------------------- grading --
export function gradeCard(id, correct, ms, chosen) {
  const c = D.card.get(id);
  const t = nowMin();
  const prev = cardState(id);
  if (!prev) countNew();
  const st = (prev || [0, 0, 0, 0, 0, 0]).slice();
  const lv = st[0];
  const slow = ms > (c?.k === 'sg' ? 6000 : 10000);
  if (correct) {
    const early = lv >= 2 && st[1] > t + 60;              // not due yet: no promotion (4.8.1)
    if (!early) {
      if (slow && lv >= 2) st[1] = t + IVL[lv];            // slow: stays, comes back on schedule
      else {
        const nl = Math.min(6, lv + 1);
        st[1] = t + (nl === 6 && lv === 6 ? IVL_MAX : IVL[nl]);
        st[0] = nl;
      }
    }
  } else {
    st[0] = Math.max(1, Math.min(lv, 2));
    st[1] = t + DAY;
    st[4] = (st[4] || 0) + 1;
    if (chosen && chosen !== id) confuse(id, chosen);
  }
  st[2] = t;
  st[3] = (st[3] || 0) + 1;
  putCard(id, st);
  return st;
}

// a bank question; a mistake pulls the linked cards back into training (4.8.2)
export function gradeQuestion(qid, correct) {
  const t = nowMin();
  const st = (qState(qid) || [0, 0, 0, 0, 0]).slice();
  const steps = [DAY, 3 * DAY, 7 * DAY];
  if (correct) { st[0] = 1; st[1] = 0; } else {
    st[0] = 0;
    const k = Math.min((st[3] || 0), steps.length - 1);
    st[1] = t + steps[k];
    st[3] = (st[3] || 0) + 1;
    const q = D.q.get(qid);
    for (const cid of q?.c || []) {
      const cs = cardState(cid);
      if (cs && cs[0] >= 2) { const n = cs.slice(); n[0] = Math.min(n[0], 2); n[1] = t; putCard(cid, n); }
    }
  }
  st[2] = (st[2] || 0) + 1;
  putQ(qid, st);
}

// ------------------------------------------------------------ distractors --
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// options for a card: [{text:[en,ru], img?, ok, id?}] shuffled; mode 'name' | 'sign' for sign cards
export function cardOptions(card, mode = 'name', seed = Date.now()) {
  const rand = rng(seed ^ hashStr(card.id));
  if (card.k !== 'sg') {
    const opts = [{ text: card.a, ok: true }, ...card.d.map((d) => ({ text: d, ok: false }))];
    return shuffle(opts, rand);
  }
  const pool = signPool(card, rand);
  const opts = [card, ...pool].map((c) => ({ id: c.id, text: c.n, img: c.img, ar: c.ar, ok: c.id === card.id }));
  return shuffle(opts, rand);
}

function signPool(card, rand) {
  const taken = new Set([norm(card.n[0])]);
  const out = [];
  const add = (c) => {
    if (!c || c.id === card.id || out.length >= 3) return;
    const n = norm(c.n[0]);
    if (taken.has(n)) return;                 // a sign with the same name would be a second right answer
    taken.add(n); out.push(c);
  };
  // confusions first (4.8.1)
  const conf = Object.entries(S.conf).filter(([k]) => k.split('|').includes(card.id)).sort((a, b) => b[1] - a[1]);
  for (const [k] of conf) add(D.card.get(k.split('|').find((x) => x !== card.id)));
  const same = shuffle(D.cards.filter((c) => c.k === 'sg' && c.g === card.g), rand);
  same.forEach(add);
  if (out.length < 3) shuffle(D.cards.filter((c) => c.k === 'sg' && c.code[0] === card.code[0]), rand).forEach(add);
  if (out.length < 3) shuffle(D.cards.filter((c) => c.k === 'sg'), rand).forEach(add);
  return out;
}

// -------------------------------------------------------------- stages ----
export function stageProgress(n) {
  const s = D.stage.get(n);
  const total = s.cards.length;
  let learned = 0, started = 0;
  for (const id of s.cards) { const l = level(id); if (l >= KNOW) learned++; if (cardState(id)) started++; }
  const ctl = S.st[n];
  const passed = !!ctl?.pass;
  return { total, learned, started, passed, done: total > 0 && learned === total && passed, pct: total ? learned / total : 0 };
}

export function currentStage() {
  for (const s of D.core.stages) {
    if (!s.cards.length) continue;
    const p = stageProgress(s.n);
    if (!p.done) return s.n;
  }
  return null; // all done: final exam preparation
}

// ---------------------------------------------------------- daily plan (5) --
export function totalCards() { return D.cards.length; }
export function startedCount() { let n = 0; for (const c of D.cards) if (cardState(c.id)) n++; return n; }

export function newToday() { return (S.days[dayKey()] || [])[2] || 0; }

export function plan() {
  const minutes = S.set.min || 20;
  const capacity = Math.max(5, Math.round((minutes * 60 * 0.55) / COST.fresh));   // new cards per day
  const remaining = totalCards() - startedCount();
  const today = new Date();
  let quota = capacity, need = null, readyDate = null, daysLeft = null;
  if (S.set.exam) {
    const exam = parseDay(S.set.exam);
    daysLeft = Math.round((exam - parseDay(dayKey(today))) / 86400000);
    const learnDays = Math.max(1, daysLeft - 7);
    const required = Math.ceil(remaining / learnDays);
    quota = Math.max(Math.min(capacity, Math.max(required, 10)), required > capacity ? capacity : 0);
    if (required > capacity) need = Math.ceil((required * COST.fresh) / 0.55 / 60 / 5) * 5;
  }
  const learnDays = remaining ? Math.ceil(remaining / quota) : 0;
  readyDate = new Date(today.getTime() + (learnDays + (remaining ? 7 : 0)) * 86400000);
  return { minutes, capacity, quota, remaining, need, readyDate, daysLeft };
}

// --------------------------------------------------------- session (4.7) --
// items: {t:'card', id, intro?} | {t:'q', id}
export function buildSession({ minutes = S.set.min, stage = null, cards = null, newCap = null } = {}) {
  const t = nowMin();
  const budget = minutes * 60;
  let used = 0;
  const due = [], errors = [], fresh = [], bank = [];

  const scope = cards ? new Set(cards) : stage ? new Set(D.stage.get(stage).cards) : null;
  const inScope = (id) => !scope || scope.has(id);

  // 1. overdue reviews, most overdue first
  const dueList = Object.entries(S.c).filter(([id, st]) => D.card.has(id) && inScope(id) && st[0] >= 1 && st[1] <= t)
    .sort((a, b) => a[1][1] - b[1][1]).map(([id]) => id);
  for (const id of dueList) { if (used + COST.review > budget * 0.75) break; due.push(id); used += COST.review; }

  // 2. bank questions answered wrong and due again
  if (!cards && D.questions) {
    const errs = Object.entries(S.q).filter(([id, st]) => st[0] === 0 && st[1] <= t && D.q.has(id)).map(([id]) => id);
    for (const id of errs.slice(0, 5)) { if (used + COST.q > budget) break; errors.push(id); used += COST.q; }
  }

  // 3. new cards of the current stage (only if reviews are not piling up)
  const backlog = dueList.length > due.length + 40;
  if (!backlog) {
    const p = plan();
    let cap = newCap ?? Math.max(0, p.quota - newToday());
    if (cards || stage) cap = newCap ?? 40;
    const order = cards ? cards : stage ? D.stage.get(stage).cards : stageOrderCards();
    for (const id of order) {
      if (fresh.length >= cap || used + COST.fresh > budget) break;
      if (!cardState(id) && D.card.has(id)) { fresh.push(id); used += COST.fresh; }
    }
  }

  // 4. a few bank questions to consolidate recently learned cards
  if (!cards && D.questions && used < budget) {
    const recent = new Set(Object.entries(S.c).filter(([, st]) => st[0] >= 2 && t - st[2] < 3 * DAY).map(([id]) => id));
    const cand = [];
    for (const id of recent) for (const qid of D.cardQs.get(id) || []) {
      const qs = qState(qid);
      if (qs && qs[0] === 1) continue;
      const q = D.q.get(qid);
      if (q && q.c.every((c) => level(c) >= 2) && !cand.includes(qid) && !errors.includes(qid)) cand.push(qid);
    }
    for (const id of shuffle(cand).slice(0, 4)) { if (used + COST.q > budget) break; bank.push(id); used += COST.q; }
  }
  return { due, errors, fresh, bank, seconds: used, items: interleave(due, fresh, errors, bank) };
}

function stageOrderCards() {
  const cur = currentStage();
  const out = [];
  for (const s of D.core.stages) if (cur == null || s.n >= cur) out.push(...s.cards);
  for (const s of D.core.stages) if (cur != null && s.n < cur) out.push(...s.cards);
  return out;
}

// new cards in batches of 5–7: introduction, then the question 2–4 items later (4.6)
export function interleave(due, fresh, errors = [], bank = []) {
  const items = [];
  const intro = S.set.intro;
  const reviews = due.slice();
  const pending = [];
  let i = 0;
  const pushReview = () => { if (reviews.length) items.push({ t: 'card', id: reviews.shift() }); };
  while (i < fresh.length) {
    const batch = fresh.slice(i, i + 6);
    i += 6;
    for (const id of batch) {
      if (intro) items.push({ t: 'card', id, intro: true });
      pending.push(id);
      if (intro && pending.length >= 3) items.push({ t: 'card', id: pending.shift() });
      else if (!intro) items.push({ t: 'card', id: pending.shift() });
      pushReview();
    }
    while (pending.length) { pushReview(); items.push({ t: 'card', id: pending.shift() }); }
  }
  while (reviews.length) pushReview();
  // spread bank questions: errors early, consolidation at the end
  const out = [];
  const errs = errors.slice();
  items.forEach((it, k) => { out.push(it); if (errs.length && k % 8 === 7) out.push({ t: 'q', id: errs.shift() }); });
  for (const e of errs) out.push({ t: 'q', id: e });
  for (const b of bank) out.push({ t: 'q', id: b });
  return out;
}

// ------------------------------------------------------- readiness (4.10) --
export function readiness() {
  const t = nowMin();
  const total = D.cards.length || 1;
  let known = 0;
  for (const c of D.cards) if (isKnown(c.id, t)) known++;
  const nq = D.core.chapters.reduce((a, c) => a + (c.q || 0), 0) || 1;
  let solved = 0;
  for (const st of Object.values(S.q)) if (st[0] === 1) solved++;
  const mocks = S.runs.filter((r) => r.kind === 'mock' && r.done).slice(-5);
  const examScore = (r) => { const e = r.total - r.score; return e <= 1 ? 100 : Math.max(0, 100 - (e - 1) * 20); };
  const exam = Math.round(mocks.reduce((a, r) => a + examScore(r), 0) / 5);
  const knowledge = Math.floor((known / total) * 100);
  const bank = Math.floor((solved / nq) * 100);
  const overall = Math.min(knowledge, bank, exam);
  return { knowledge, bank, exam, overall, known, total, solved, nq, ready: knowledge === 100 && bank === 100 && exam === 100 };
}

export function streak() {
  let n = 0;
  const d = new Date();
  if (!S.days[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (S.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
