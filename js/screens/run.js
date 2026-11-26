// A training session: introductions, card questions, bank questions, summary (4.6, 4.7, 6.6).
import { D, loadQuestions } from '../data.js';
import { S, cardState, logActivity } from '../store.js';
import { buildSession, interleave, gradeCard, gradeQuestion, cardOptions, level, LEVELS, KNOW } from '../srs.js';
import { icon } from '../icons.js';
import { esc, pl, plural, nowMin, DAY, shuffle, vibrate } from '../util.js';
import { tx } from '../lang.js';
import { top, option, signImg, cardTopic, levelDots, fitSheet } from '../ui.js';
import { whyCard, whyQuestion } from '../why.js';
import { go } from '../main.js';

let SES = null;

export async function startSession(opts = {}) {
  await loadQuestions();
  const plan = buildSession(opts);
  SES = newSession(plan.items, { title: opts.title || 'Занятие', sub: `${opts.sub || 'Сегодня'} · ${pl(Math.max(1, Math.round(plan.seconds / 60)), ['минута', 'минуты', 'минут'])}`, kind: 'daily', opts });
  go('run');
}

// free training on chosen cards (6.5 «По темам») or a stage step
export async function startCards(ids, { title = 'Тренировка', sub = '', size = 20, kind = 'topics', stage = null } = {}) {
  await loadQuestions();
  const t = nowMin();
  const dueFirst = ids.filter((id) => cardState(id) && cardState(id)[1] <= t);
  const weak = ids.filter((id) => cardState(id) && level(id) < KNOW && !dueFirst.includes(id));
  const fresh = ids.filter((id) => !cardState(id));
  const rest = shuffle(ids.filter((id) => cardState(id) && !dueFirst.includes(id) && !weak.includes(id)));
  const pickRev = [...dueFirst, ...weak, ...rest].slice(0, size);
  const nFresh = Math.max(0, Math.min(fresh.length, size - Math.min(pickRev.length, Math.ceil(size / 2))));
  const reviews = pickRev.slice(0, size - nFresh);
  const items = interleave(reviews, fresh.slice(0, nFresh));
  SES = newSession(items, { title, sub: sub || pl(items.filter((x) => !x.intro).length, ['вопрос', 'вопроса', 'вопросов']), kind, stage, ids, size });
  go('run');
}

function newSession(items, meta) {
  return { items, i: 0, ...meta, t0: Date.now(), itemT: Date.now(), answered: null, stats: { ok: 0, bad: 0, fresh: new Set(), up: new Set(), seen: new Set(), start: new Map() } };
}

const counted = (x) => !x.intro && !x.again;
const total = () => SES.items.filter(counted).length;
const doneCount = () => SES.items.slice(0, SES.i).filter(counted).length;

function progress() {
  const n = total(), d = Math.min(doneCount(), n);
  return `<div class="wrap page" style="padding-top:4px"><div class="row g12" style="height:20px">
    <div class="bar grow"><i style="width:${n ? (d / n) * 100 : 0}%"></i></div><span class="t14 b800 muted num">${d} / ${n}</span></div></div>`;
}

function shell(body, bottom = '') {
  return `${top({ title: SES.title, sub: SES.sub, back: 'close', action: 'quit' })}${progress()}
    <div class="wrap page stack g16" style="padding-top:16px; padding-bottom:${bottom ? 120 : 24}px">${body}</div>
    ${bottom ? `<div class="bottom-bar">${bottom}</div>` : ''}`;
}

// ----------------------------------------------------------- item views --
function introView(card) {
  const isSign = card.k === 'sg';
  const body = isSign
    ? `<div class="plate stack g12 center" style="align-items:center">
        <div class="row between g8" style="align-self:stretch"><span class="tag" style="background:rgba(17,19,23,.35)">${icon('warn')}<span>${esc(cardTopic(card)[1])}</span></span>
        <span class="tag none" style="background:var(--acc); color:var(--on-acc)">${icon('spark')}<span>Новое</span></span></div>
        ${signImg(card, 128)}
        <div class="stack g4"><span class="q-text">${tx(card.n)}</span>${/^(MK|OF)-/.test(card.code) ? '' : `<span class="t12 dim">${esc(card.code)}</span>`}</div></div>
       ${card.ds[0] ? `<div class="box t16 b600">${tx(card.ds)}</div>` : ''}`
    : `<div class="plate stack g12">
        <div class="row between g8"><span class="tag" style="background:rgba(17,19,23,.35)">${icon('book')}<span>${esc(cardTopic(card)[1])}</span></span><span class="tag none" style="background:var(--acc); color:var(--on-acc)">${icon('spark')}<span>Новое</span></span></div>
        ${card.sign && D.card.get(card.sign) ? signImg(D.card.get(card.sign), 96) : ''}
        <span class="q-text">${tx(card.q)}</span></div>
       <div class="box stack g8" style="box-shadow: inset 0 0 0 2px var(--acc); background: var(--sel-bg)"><span class="t12 acc">Ответ</span>
        <span class="t20">${tx(card.a)}</span>${card.x ? `<span class="t14 muted">${tx(card.x)}</span>` : ''}</div>`;
  return shell(body, `<button class="btn primary wide" type="button" data-next>Понятно${icon('arrow')}</button>`);
}

function askView(card, it) {
  const isSign = card.k === 'sg';
  if (!it.opts) {
    it.mode = isSign && level(card.id) >= 2 && Math.random() < 0.4 ? 'sign' : 'name';
    it.opts = cardOptions(card, it.mode, Date.now());
  }
  const lv = level(card.id);
  const topic = cardTopic(card);
  let q;
  if (isSign && it.mode === 'sign') q = `<span class="t14 muted">Find the sign · Найдите знак</span><span class="q-text">${tx(card.n)}</span>`;
  else if (isSign) q = `${signImg(card, 112)}<span class="q-text center">${tx(['What does this sign mean?', 'Что означает этот знак?'])}</span>`;
  else q = `${card.sign && D.card.get(card.sign) ? signImg(D.card.get(card.sign), 96) : ''}<span class="q-text">${tx(card.q)}</span>`;
  const st = it.result;
  const opts = it.opts.map((o, i) => option({
    i, text: it.mode === 'sign' ? null : o.text, img: it.mode === 'sign' ? o.img : null, ar: o.ar,
    state: !st ? '' : o.ok ? 'ok' : i === st.chosen ? 'bad' : 'dim', disabled: !!st,
  })).join('');
  const body = `<div class="plate stack g12 ${isSign && it.mode !== 'sign' ? 'center' : ''}" style="${isSign && it.mode !== 'sign' ? 'align-items:center' : ''}">
      <div class="row between g8" style="align-self:stretch"><span class="tag" style="background:rgba(17,19,23,.35); min-width:0">${icon(isSign ? 'warn' : 'book')}<span>${esc(topic[1])}</span></span>${levelDots(lv)}</div>
      ${q}</div>
    <div class="opts ${it.mode === 'sign' ? 'grid' : ''}">${opts}</div>`;
  const bottom = st ? '' : `<button class="btn ghost wide" type="button" data-idk>Не знаю</button>`;
  return shell(body, bottom) + (st && !st.ok ? sheetFor(card, it) : st && !S.set.auto ? okSheet() : '');
}

function sheetFor(card, it) {
  const right = it.opts.find((o) => o.ok);
  const code = card.k === 'sg' && !/^(MK|OF)-/.test(card.code) ? card.code : '';
  const expl = card.k === 'sg' ? card.ds : card.x;
  return `<div class="sheet err" role="alert">
    <div class="row g12"><span class="dot" style="background:var(--err); color:#fff">${icon('x')}</span><span class="t20 err-t grow">${it.result.idk ? 'Запомните' : 'Неверно'}</span>${code ? `<span class="code">${esc(code)}</span>` : ''}</div>
    <div class="stack" style="gap:2px"><span class="t12" style="color:var(--err-sub)">Правильно</span><span class="t16 b800">${tx(right.text)}</span>${expl && expl[0] ? `<span class="t14 mt8" style="color:var(--err-sub)">${tx(expl)}</span>` : ''}</div>
    <div class="row g12"><button class="btn danger none" type="button" data-why>Почему так?</button><button class="btn primary grow" type="button" data-next>Далее${icon('arrow')}</button></div></div>`;
}
const okSheet = () => `<div class="sheet ok"><div class="row g12"><span class="dot" style="background:var(--ok); color:#fff">${icon('check')}</span><span class="t20 grow" style="color:var(--ok)">Верно</span></div>
  <button class="btn primary wide" type="button" data-next>Далее${icon('arrow')}</button></div>`;

function qView(q, it) {
  if (!it.order) it.order = shuffle(q.o.map((_, i) => i));
  const st = it.result;
  const ch = D.chapter.get(q.ch);
  const opts = it.order.map((oi, i) => option({ i, text: q.o[oi], letter: true,
    state: !st ? '' : oi === q.a ? 'ok' : i === st.chosen ? 'bad' : 'dim', disabled: !!st })).join('');
  const body = `${q.img ? `<img class="q-img" src="${esc(q.img)}" alt="" style="--ar:${q.ar || 1.33}">` : ''}
    <div class="stack g8"><div class="row between g8"><span class="tag"><span>${esc(ch ? ch.t[1] : 'Вопрос экзамена')}</span></span><span class="t12 dim none">№ ${esc(q.id.replace(/^r/, 'R'))}</span></div>
    <span class="q-text">${tx(q.q)}</span></div><div class="opts">${opts}</div>`;
  let sheet = '';
  if (st && !st.ok) {
    sheet = `<div class="sheet err" role="alert"><div class="row g12"><span class="dot" style="background:var(--err); color:#fff">${icon('x')}</span><span class="t20 err-t grow">Неверно</span></div>
      <div class="stack" style="gap:2px"><span class="t12" style="color:var(--err-sub)">Правильно</span><span class="t16 b800">${tx(q.o[q.a])}</span></div>
      <div class="row g12"><button class="btn danger none" type="button" data-why>Почему так?</button><button class="btn primary grow" type="button" data-next>Далее${icon('arrow')}</button></div></div>`;
  } else if (st && !S.set.auto) sheet = okSheet();
  return shell(body, st ? '' : `<button class="btn ghost wide" type="button" data-idk>Не знаю</button>`) + sheet;
}

// ------------------------------------------------------------- summary --
function summaryView() {
  const s = SES.stats;
  const n = s.ok + s.bad;
  const t = nowMin();
  const buckets = { 'Завтра': 0, 'Через 2–7 дней': 0, 'Позже': 0 };
  for (const id of s.seen) {
    const st = cardState(id);
    if (!st) continue;
    const d = st[1] - t;
    if (d <= DAY * 1.5) buckets['Завтра']++; else if (d <= DAY * 7.5) buckets['Через 2–7 дней']++; else buckets['Позже']++;
  }
  const mins = Math.max(1, Math.round((Date.now() - SES.t0) / 60000));
  const again = SES.kind !== 'daily' ? `<button class="btn soft" type="button" data-again>Ещё раунд</button>` : '';
  return `${top({ title: 'Итоги занятия', sub: pl(mins, ['минута', 'минуты', 'минут']), back: 'close', action: 'done', right: '' })}
  <div class="wrap page stack g24" style="padding-top:16px">
    <div class="hero" style="gap:20px"><span class="t14 b800 acc">Занятие завершено</span>
      <div class="row g24" style="flex-wrap:wrap">
        <div class="stack"><span class="t28 num">${s.ok} / ${n}</span><span class="t14 muted">верных ответов</span></div>
        <div class="stack"><span class="t28 num">${s.fresh.size}</span><span class="t14 muted">${plural(s.fresh.size, ['новая карточка', 'новые карточки', 'новых карточек'])}</span></div>
        <div class="stack"><span class="t28 num">${s.up.size}</span><span class="t14 muted">${plural(s.up.size, ['уровень вырос', 'уровня выросли', 'уровней выросло'])}</span></div>
      </div></div>
    <section class="stack g12"><h2 class="t22">Повторение</h2><div class="box stack g12">
      ${Object.entries(buckets).map(([k, v]) => `<div class="row between"><span class="t16 b700">${k}</span><span class="t16 b800 num">${pl(v, ['карточка', 'карточки', 'карточек'])}</span></div>`).join('')}
    </div><p class="t14 muted">Приложение само вернёт эти карточки в нужный день. Ошибки придут раньше.</p></section>
    <div class="btns">${again}<button class="btn primary" type="button" data-done>Готово</button></div>
  </div>`;
}

// --------------------------------------------------------------- render --
function render(root) {
  if (SES.i >= SES.items.length) { root.innerHTML = summaryView(); logActivity(0, 0); return; }
  const it = SES.items[SES.i];
  if (it.t === 'q') {
    const q = D.q.get(it.id);
    if (!q) { SES.i++; return render(root); }
    root.innerHTML = qView(q, it);
  } else {
    const card = D.card.get(it.id);
    if (!card) { SES.i++; return render(root); }
    if (!SES.stats.start.has(card.id)) SES.stats.start.set(card.id, level(card.id));
    root.innerHTML = it.intro ? introView(card) : askView(card, it);
  }
  fitSheet(root);
  SES.itemT = Date.now();
}

function answer(root, chosen, idk = false) {
  const it = SES.items[SES.i];
  if (!it || it.result || it.intro) return;
  const ms = Date.now() - SES.itemT;
  let ok;
  if (it.t === 'q') {
    const q = D.q.get(it.id);
    ok = !idk && it.order[chosen] === q.a;
    gradeQuestion(q.id, ok);
  } else {
    const card = D.card.get(it.id);
    const opt = idk ? null : it.opts[chosen];
    ok = !!opt?.ok;
    const before = level(card.id);
    if (!cardState(card.id)) SES.stats.fresh.add(card.id);
    gradeCard(card.id, ok, ms, opt?.id);
    SES.stats.seen.add(card.id);
    if (level(card.id) > (SES.stats.start.get(card.id) ?? before)) SES.stats.up.add(card.id);
    if (!ok) {   // comes back in this session 3–5 items later (4.8.1)
      const at = Math.min(SES.items.length, SES.i + 3 + Math.floor(Math.random() * 3));
      SES.items.splice(at, 0, { t: 'card', id: card.id, again: true });
    }
  }
  it.result = { ok, chosen: idk ? -1 : chosen, idk };
  ok ? SES.stats.ok++ : SES.stats.bad++;
  logActivity(1, Math.min(ms, 60000) / 1000);
  if (S.set.sound) vibrate(ok ? 12 : [30, 40, 30]);
  render(root);
  if (ok && S.set.auto) setTimeout(() => { if (SES && SES.items[SES.i] === it) { SES.i++; render(root); window.scrollTo(0, 0); } }, 600);
}

export function screen() {
  if (!SES) { go('today', true); return null; }
  return {
    title: SES.title, html: '',
    mount(root) {
      render(root);
      root.addEventListener('click', (e) => {
        const o = e.target.closest('[data-opt]');
        if (o && !o.disabled) { answer(root, +o.dataset.opt); return; }
        if (e.target.closest('[data-idk]')) { answer(root, -1, true); return; }
        if (e.target.closest('[data-next]')) {
          const it = SES.items[SES.i];
          if (it?.intro) logActivity(0, (Date.now() - SES.itemT) / 1000);
          SES.i++; render(root); window.scrollTo(0, 0); return;
        }
        if (e.target.closest('[data-why]')) {
          const it = SES.items[SES.i];
          if (it.t === 'q') whyQuestion(it.id); else whyCard(D.card.get(it.id));
          return;
        }
        if (e.target.closest('[data-again]')) {
          const { ids, title, size, kind, stage } = SES;
          startCards(ids, { title, size, kind, stage }); return;
        }
        if (e.target.closest('[data-done], [data-act="quit"], [data-act="done"]')) {
          const back = SES.kind === 'stage' ? `stage/${SES.stage}` : SES.kind === 'topics' ? 'trainer/topics' : 'today';
          SES = null; go(back);
        }
      });
      this.key = (e) => {
        if (e.target.closest('input, textarea')) return;
        const it = SES?.items[SES.i];
        if (!it) return;
        if (/^[1-4]$/.test(e.key) && !it.result && !it.intro) { const o = root.querySelector(`[data-opt="${+e.key - 1}"]`); if (o) answer(root, +e.key - 1); }
        if (e.key === 'Enter') root.querySelector('[data-next]')?.click();
      };
      document.addEventListener('keydown', this.key);
    },
    unmount() { document.removeEventListener('keydown', this.key); },
  };
}
