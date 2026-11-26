// Test runner (6.8), result (6.9) and review. Exam mode: timer, answers at the end; training: answer at once.
import { D, loadQuestions } from '../data.js';
import { S, addRun, qState, logActivity } from '../store.js';
import { gradeQuestion } from '../srs.js';
import { icon } from '../icons.js';
import { esc, pl, plural, shuffle, fmtTime, nowMin, openModal, closeModal, vibrate } from '../util.js';
import { tx, applyLang } from '../lang.js';
import { top, option, fitSheet } from '../ui.js';
import { whyQuestion } from '../why.js';
import { go } from '../main.js';

let RUN = null;
const ACTIVE = 'dgt.activeRun';
let tick = null;

function title(src) {
  if (src === 'mock') return 'Пробный экзамен';
  if (src === 'errors') return 'Ошибки';
  if (src.startsWith('stage:')) return 'Контрольная';
  if (src.startsWith('topic:')) return 'По теме';
  const t = D.test.get(src);
  return t ? (t.g === 'dgt' ? `Экзамен DGT ${t.n}` : `Тест дня ${t.n}`) : 'Тест';
}

function subOf(src) {
  if (src.startsWith('stage:')) return `Этап ${src.split(':')[1]}`;
  if (src.startsWith('topic:')) { const c = D.chapter.get(src.split(':')[1]); return c ? c.t[1] : ''; }
  return '';
}

function pickQuestions(src) {
  const all = D.questions;
  const solvedAt = (id) => qState(id);
  if (src === 'mock') {
    const by = new Map();
    for (const q of all) { if (!by.has(q.ch)) by.set(q.ch, []); by.get(q.ch).push(q.id); }
    const total = all.length, out = [];
    const shares = [...by.entries()].map(([ch, ids]) => ({ ch, ids: shuffle(ids), n: (30 * ids.length) / total }));
    shares.forEach((s) => { s.k = Math.floor(s.n); });
    let left = 30 - shares.reduce((a, s) => a + s.k, 0);
    shares.sort((a, b) => (b.n - b.k) - (a.n - a.k)).forEach((s) => { if (left > 0) { s.k++; left--; } });
    shares.forEach((s) => out.push(...s.ids.slice(0, s.k)));
    return shuffle(out);
  }
  if (src === 'errors') return Object.entries(S.q).filter(([id, s]) => s[0] === 0 && D.q.has(id)).sort((a, b) => a[1][1] - b[1][1]).map(([id]) => id);
  if (src.startsWith('stage:')) {
    const st = D.stage.get(+src.split(':')[1]);
    const ids = st ? st.q.filter((id) => D.q.has(id)) : [];
    const unsolved = shuffle(ids.filter((id) => solvedAt(id)?.[0] !== 1));
    const solved = shuffle(ids.filter((id) => solvedAt(id)?.[0] === 1));
    return [...unsolved, ...solved].slice(0, 15);
  }
  if (src.startsWith('topic:')) {
    const [, slug, mode] = src.split(':');
    const ids = all.filter((q) => q.ch === slug).map((q) => q.id);
    if (mode === 'all') return ids;
    if (mode === 'err') return ids.filter((id) => solvedAt(id)?.[0] === 0);
    const wrong = ids.filter((id) => solvedAt(id)?.[0] === 0);
    const fresh = shuffle(ids.filter((id) => !solvedAt(id)));
    const old = ids.filter((id) => solvedAt(id)?.[0] === 1).sort((a, b) => (solvedAt(a)[4] || 0) - (solvedAt(b)[4] || 0));
    return [...wrong, ...fresh, ...old].slice(0, 30);
  }
  const t = D.test.get(src);
  return t ? t.q.filter((id) => D.q.has(id)) : [];
}

function kindOf(src) {
  if (src === 'mock') return 'mock';
  if (src.startsWith('stage:')) return 'stage';
  if (src.startsWith('topic:')) return 'topic';
  if (src === 'errors') return 'errors';
  return 'test';
}

function newRun(src, mode) {
  const qs = pickQuestions(src);
  const order = {};
  for (const id of qs) order[id] = shuffle(D.q.get(id).o.map((_, i) => i));
  return { id: Date.now().toString(36), src, mode, kind: kindOf(src), title: title(src), sub: subOf(src), qs, order, ans: {}, i: 0,
    start: Date.now(), limit: mode === 'exam' ? qs.length * 60 : 0, done: false };
}

const persist = () => { try { localStorage.setItem(ACTIVE, JSON.stringify(RUN)); } catch { /* ignore */ } };
const real = () => RUN && RUN.mode === 'exam' && S.set.real;

function timerLeft() { return Math.max(0, RUN.limit - (Date.now() - RUN.start) / 1000); }

function qBody(q, idx, view = null) {
  const order = RUN.order[q.id];
  const chosen = RUN.ans[q.id];
  const answered = chosen != null;
  const reveal = view === 'review' || (RUN.mode === 'train' && answered);
  const opts = order.map((oi, i) => {
    let state = '';
    if (reveal) state = oi === q.a ? 'ok' : i === chosen ? 'bad' : 'dim';
    else if (answered && i === chosen) state = 'sel';
    return option({ i, text: q.o[oi], letter: true, state, disabled: reveal });
  }).join('');
  const ch = D.chapter.get(q.ch);
  return `${q.img ? `<img class="q-img" src="${esc(q.img)}" alt="" style="--ar:${q.ar || 1.33}">` : ''}
    <div class="stack g8"><div class="row between g8"><span class="tag"><span>${tx(ch ? ch.t : ['', ''], 'inl')}</span></span><span class="t12 dim none num">№ ${esc(q.id.replace(/^r/, 'R'))}</span></div>
    <span class="q-text">${tx(q.q)}</span></div>
    <div class="opts">${opts}</div>`;
}

function headerRow() {
  const n = RUN.qs.length, answered = Object.keys(RUN.ans).length;
  return `<div class="wrap page" style="padding-top:4px"><div class="row g12" style="height:40px">
    ${RUN.mode === 'exam' ? `<span class="pill num" id="timer" style="background:var(--panel); color:var(--acc); height:40px; padding:0 14px; font-size:16px; font-weight:800">${icon('timer')}${fmtTime(timerLeft())}</span>` : ''}
    <div class="bar grow"><i style="width:${n ? (answered / n) * 100 : 0}%"></i></div>
    <button class="pill num" type="button" data-grid style="background:var(--panel); height:40px; padding:0 14px; font-size:16px; font-weight:800">${icon('grid')}${RUN.i + 1} / ${n}</button></div></div>`;
}

function runView() {
  const q = D.q.get(RUN.qs[RUN.i]);
  const last = RUN.i === RUN.qs.length - 1;
  const answered = RUN.ans[q.id] != null;
  const train = RUN.mode === 'train';
  const wrong = train && answered && RUN.order[q.id][RUN.ans[q.id]] !== q.a;
  const nextLabel = last ? (train ? 'Итоги' : 'Завершить') : 'Далее';
  const bottom = wrong
    ? `<div class="sheet err" role="alert"><div class="row g12"><span class="dot" style="background:var(--err); color:#fff">${icon('x')}</span><span class="t20 err-t grow">Неверно</span></div>
        <div class="stack" style="gap:2px"><span class="t12" style="color:var(--err-sub)">Правильно</span><span class="t16 b800">${tx(q.o[q.a])}</span></div>
        <div class="row g12"><button class="btn danger none" type="button" data-why>Почему так?</button><button class="btn primary grow" type="button" data-next>${nextLabel}${icon('arrow')}</button></div></div>`
    : `<div class="bottom-bar">
        <div class="row g12"><button class="btn soft sq" type="button" data-prev ${RUN.i === 0 ? 'disabled' : ''} aria-label="Предыдущий вопрос">${icon('back')}</button>
        <button class="btn primary grow" type="button" data-next ${train && !answered ? 'disabled' : ''}>${nextLabel}${icon('arrow')}</button></div></div>`;
  return `${top({ title: RUN.title, sub: [RUN.sub, RUN.mode === 'exam' ? 'Результат в конце' : 'Тренировка'].filter(Boolean).join(' · '), back: 'close', action: 'quit', right: real() ? '' : null })}
    ${headerRow()}
    <div class="wrap page stack g16" style="padding-top:12px; padding-bottom:${wrong ? 200 : 104}px">${qBody(q, RUN.i)}</div>${bottom}`;
}

function finish() {
  if (!RUN || RUN.done) return;
  clearInterval(tick);
  let score = 0;
  const wrong = [];
  for (const id of RUN.qs) {
    const q = D.q.get(id);
    const ch = RUN.ans[id];
    const ok = ch != null && RUN.order[id][ch] === q.a;
    if (ok) score++; else wrong.push(id);
    if (RUN.mode === 'exam' && ch != null) gradeQuestion(id, ok);
  }
  RUN.done = true;
  RUN.score = score;
  RUN.total = RUN.qs.length;
  RUN.dur = Math.round((Date.now() - RUN.start) / 1000);
  const rec = { id: RUN.id, src: RUN.src, kind: RUN.kind, mode: RUN.mode, title: RUN.title, qs: RUN.qs, order: RUN.order, ans: RUN.ans,
    score, total: RUN.total, dur: RUN.dur, at: nowMin(), done: true };
  addRun(rec);
  if (RUN.kind === 'stage') {
    const n = RUN.src.split(':')[1];
    const prev = S.st[n];
    const errs = RUN.total - score;
    S.st[n] = { pass: !!prev?.pass || errs <= 1, best: prev?.best && +prev.best.split('/')[0] >= score ? prev.best : `${score}/${RUN.total}`, t: nowMin() };
  }
  logActivity(0, 0);
  try { localStorage.removeItem(ACTIVE); } catch { /* ignore */ }
  const id = RUN.id;
  RUN = null;
  go(`result/${id}`, true);
}

function grid(view = 'run', run = RUN) {
  const cells = run.qs.map((id, i) => {
    const q = D.q.get(id);
    const ch = run.ans[id];
    let cls = ch != null ? 'ans' : '';
    if (view === 'review' || (run.mode === 'train' && ch != null)) cls = ch != null && run.order[id][ch] === q.a ? 'ok' : 'bad';
    if (view === 'run' && i === run.i) cls += ' cur';
    return `<button type="button" class="${cls}" data-jump="${i}">${i + 1}</button>`;
  }).join('');
  const left = run.qs.filter((id) => run.ans[id] == null).length;
  const m = openModal(`<div class="stack g16"><h2 class="t22">Вопросы</h2><div class="qgrid">${cells}</div>
    ${view === 'run' && run.mode === 'exam' ? `<p class="t14 muted">${left ? `Без ответа: ${left}` : 'На все вопросы есть ответ'}</p>
      <button class="btn primary wide" type="button" data-finish>Завершить экзамен</button>` : ''}</div>`, { label: 'Вопросы' });
  return m;
}

export async function screen(src, mode) {
  await loadQuestions();
  if (!RUN || RUN.src !== src || RUN.mode !== mode || RUN.done) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(ACTIVE) || 'null'); } catch { /* ignore */ }
    RUN = saved && saved.src === src && saved.mode === mode && !saved.done && (Date.now() - saved.start) < 6 * 3600e3 ? saved : newRun(src, mode);
  }
  if (!RUN.qs.length) {
    RUN = null;
    return { title: 'Тест', html: `${top({ title: title(src), back: 'close', href: 'tests' })}<div class="wrap page"><div class="empty t16">Здесь пока нет вопросов</div></div>` };
  }
  persist();
  return {
    title: RUN.title, exam: RUN.mode === 'exam', html: runView(),
    mount(root) {
      if (real()) document.documentElement.dataset.lang = 'en';
      const rerender = () => { root.innerHTML = runView(); fitSheet(root); };
      fitSheet(root);
      if (RUN.mode === 'exam') {
        tick = setInterval(() => {
          if (!RUN) return clearInterval(tick);
          const t = document.getElementById('timer');
          const left = timerLeft();
          if (t) t.lastChild.textContent = fmtTime(left);
          if (left <= 0) finish();
        }, 1000);
      }
      root.addEventListener('click', (e) => {
        if (!RUN) return;
        const q = D.q.get(RUN.qs[RUN.i]);
        const o = e.target.closest('[data-opt]');
        if (o && !o.disabled) {
          const i = +o.dataset.opt;
          if (RUN.mode === 'train') {
            if (RUN.ans[q.id] != null) return;
            RUN.ans[q.id] = i;
            const ok = RUN.order[q.id][i] === q.a;
            gradeQuestion(q.id, ok);
            logActivity(1, 20);
            if (S.set.sound) vibrate(ok ? 12 : [30, 40, 30]);
          } else RUN.ans[q.id] = i;
          persist(); rerender(); return;
        }
        if (e.target.closest('[data-next]')) {
          if (RUN.i < RUN.qs.length - 1) { RUN.i++; persist(); rerender(); window.scrollTo(0, 0); }
          else if (RUN.mode === 'exam' && RUN.qs.some((id) => RUN.ans[id] == null)) grid('run').addEventListener('click', gridClick);
          else finish();
          return;
        }
        if (e.target.closest('[data-prev]')) { if (RUN.i > 0) { RUN.i--; persist(); rerender(); window.scrollTo(0, 0); } return; }
        if (e.target.closest('[data-why]')) { whyQuestion(q.id); return; }
        if (e.target.closest('[data-grid]')) { grid('run').addEventListener('click', gridClick); return; }
        if (e.target.closest('[data-act="quit"]')) {
          const answered = Object.keys(RUN.ans).length;
          if (!answered || RUN.mode === 'train') { if (RUN.mode === 'train' && answered) finish(); else { RUN = null; try { localStorage.removeItem(ACTIVE); } catch { /* ignore */ } go('tests'); } return; }
          const m = openModal(`<div class="stack g16"><h2 class="t22">Выйти из экзамена?</h2><p class="t16 muted">Ответы сохранены. Можно вернуться и продолжить или завершить сейчас.</p>
            <div class="row g12"><button class="btn soft grow" type="button" data-leave>Выйти</button><button class="btn primary grow" type="button" data-finish style="margin-bottom:4px">Завершить</button></div></div>`);
          m.addEventListener('click', (ev) => {
            if (ev.target.closest('[data-leave]')) { closeModal(); clearInterval(tick); go('tests'); }
            if (ev.target.closest('[data-finish]')) { closeModal(); finish(); }
          });
        }
      });
      function gridClick(ev) {
        const j = ev.target.closest('[data-jump]');
        if (j) { RUN.i = +j.dataset.jump; closeModal(); persist(); rerender(); window.scrollTo(0, 0); }
        if (ev.target.closest('[data-finish]')) { closeModal(); finish(); }
      }
      this.key = (e) => {
        if (!RUN) return;
        if (/^[1-3]$/.test(e.key)) root.querySelector(`[data-opt="${+e.key - 1}"]`)?.click();
        if (/^[abcABC]$/.test(e.key)) root.querySelector(`[data-opt="${'abc'.indexOf(e.key.toLowerCase())}"]`)?.click();
        if (e.key === 'Enter' || e.key === 'ArrowRight') root.querySelector('[data-next]')?.click();
        if (e.key === 'ArrowLeft') root.querySelector('[data-prev]')?.click();
      };
      document.addEventListener('keydown', this.key);
    },
    unmount() { clearInterval(tick); document.removeEventListener('keydown', this.key); applyLang(); },
  };
}

// --------------------------------------------------------------- result --
const runById = (id) => S.runs.find((r) => r.id === id);

export async function resultScreen(id) {
  await loadQuestions();
  const r = runById(id);
  if (!r) { location.replace('#tests'); return null; }
  const errs = r.total - r.score;
  const limit = r.kind === 'stage' ? 1 : 3;
  const graded = r.kind === 'mock' || r.kind === 'test' || r.kind === 'stage';
  const pass = errs <= limit;
  const firstWrong = r.qs.findIndex((qid) => { const q = D.q.get(qid); return r.ans[qid] == null || r.order[qid][r.ans[qid]] !== q?.a; });
  const rows = r.qs.map((qid, i) => {
    const q = D.q.get(qid);
    const ok = r.ans[qid] != null && r.order[qid][r.ans[qid]] === q?.a;
    return `<a class="item" href="#review/${r.id}/${i}" style="padding:12px 16px"><span class="opt ${ok ? 'ok' : 'bad'}" style="all:unset; flex:none">
      <span class="badge" style="width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:${ok ? 'var(--ok)' : 'var(--err)'};color:#fff">${icon(ok ? 'check' : 'x')}</span></span>
      <span class="grow t14 b700" style="overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical">${i + 1}. ${tx(q ? q.q : ['', ''], 'inl')}</span><span class="chev">${icon('chev')}</span></a>`;
  }).join('');
  const html = `${top({ title: r.title, sub: r.mode === 'exam' ? 'Экзамен' : 'Тренировка', back: 'close', href: r.kind === 'stage' ? `stage/${r.src.split(':')[1]}` : 'tests' })}
  <div class="wrap page stack g24" style="padding-top:8px">
    <div class="hero" style="gap:20px">
      ${graded ? `<span class="t28 ${pass ? 'acc' : 'err-t'}">${pass ? (r.kind === 'stage' ? 'Контрольная сдана' : 'Сдан') : (r.kind === 'stage' ? 'Не сдана' : 'Не сдан')}</span>` : '<span class="t14 b800 acc">Результат</span>'}
      <div class="row g24" style="flex-wrap:wrap">
        <div class="stack"><span class="t28 num">${r.score} / ${r.total}</span><span class="t14 muted">верно</span></div>
        <div class="stack"><span class="t28 num">${errs}</span><span class="t14 muted">${plural(errs, ['ошибка', 'ошибки', 'ошибок'])}${graded ? ` · можно ${limit}` : ''}</span></div>
        <div class="stack"><span class="t28 num">${fmtTime(r.dur)}</span><span class="t14 muted">время</span></div>
      </div>
      <div class="btns">${errs ? `<a class="btn soft" href="#review/${r.id}/${firstWrong}">Разобрать ошибки</a>` : ''}
        <a class="btn primary" href="#exam/${r.src}/${r.mode}" data-again>Пройти ещё раз</a></div>
    </div>
    <section class="stack g12"><h2 class="t22">Вопросы</h2><div class="list">${rows}</div></section>
  </div>`;
  return { title: 'Результат', html };
}

export async function reviewScreen(id, idx) {
  await loadQuestions();
  const r = runById(id);
  if (!r) { location.replace('#tests'); return null; }
  idx = Math.max(0, Math.min(+idx, r.qs.length - 1));
  const q = D.q.get(r.qs[idx]);
  const saved = RUN;
  RUN = { ...r, i: idx };
  const body = qBody(q, idx, 'review');
  RUN = saved;
  const unanswered = r.ans[q.id] == null;
  const html = `${top({ title: `Разбор · ${idx + 1} из ${r.qs.length}`, sub: r.title, href: `result/${r.id}` })}
    <div class="wrap page stack g16" style="padding-top:8px; padding-bottom:104px">${unanswered ? '<span class="tag" style="color:var(--err-txt)"><span>Без ответа</span></span>' : ''}${body}
      <button class="btn danger" type="button" data-why style="align-self:flex-start">Почему так?</button></div>
    <div class="bottom-bar"><div class="row g12">
      <a class="btn soft sq" href="#review/${r.id}/${Math.max(0, idx - 1)}" aria-label="Предыдущий" ${idx === 0 ? 'style="opacity:.45;pointer-events:none"' : ''}>${icon('back')}</a>
      <button class="btn soft none" type="button" data-grid>${icon('grid')}</button>
      ${idx < r.qs.length - 1 ? `<a class="btn primary grow" href="#review/${r.id}/${idx + 1}" style="margin-bottom:4px">Далее${icon('arrow')}</a>` : `<a class="btn primary grow" href="#result/${r.id}" style="margin-bottom:4px">К итогам</a>`}
    </div></div>`;
  return {
    title: 'Разбор', html,
    mount(root) {
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-why]')) whyQuestion(q.id);
        if (e.target.closest('[data-grid]')) {
          grid('review', r).addEventListener('click', (ev) => { const j = ev.target.closest('[data-jump]'); if (j) { closeModal(); location.hash = `review/${r.id}/${j.dataset.jump}`; } });
        }
      });
    },
  };
}
