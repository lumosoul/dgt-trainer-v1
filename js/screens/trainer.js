// «Тренажёр»: the 20-stage route and free training by topic (6.5), the stage screen (4.5.2).
import { D, loadQuestions } from '../data.js';
import { S, cardState } from '../store.js';
import { stageProgress, currentStage, level, LEVELS, KNOW } from '../srs.js';
import { icon } from '../icons.js';
import { esc, pl, plural, nowMin } from '../util.js';
import { tx } from '../lang.js';
import { head, top, signImg } from '../ui.js';
import { startCards } from './run.js';

let tab = 'route';
const chosen = new Set();
let roundSize = null;

function stageRow(s, cur) {
  const p = stageProgress(s.n);
  const isCur = s.n === cur;
  const status = p.done ? `<span class="status acc">${icon('check')}Пройден</span>`
    : isCur ? '<span class="status acc">Текущий</span>'
      : p.started ? `<span class="status">${Math.round(p.pct * 100)}%</span>` : '<span class="status dim">Не начат</span>';
  return `<a class="item" href="#stage/${s.n}" style="align-items:flex-start">
    <span class="stage"><span class="n ${p.done ? 'done' : isCur ? 'cur' : ''}">${s.n}</span></span>
    <span class="grow stack"><span class="t16 b800">${esc(s.t)}</span>
      <span class="t14 muted">${p.learned} из ${pl(p.total, ['карточки', 'карточек', 'карточек'])}</span>
      <span class="row g12" style="margin-top:8px"><span class="bar thin grow"><i style="width:${Math.round(p.pct * 100)}%"></i></span>${status}</span></span></a>`;
}

function routeTab() {
  const cur = currentStage();
  const stages = D.core.stages.filter((s) => s.cards.length);
  const allDone = cur == null;
  return `<div class="list">${stages.map((s) => stageRow(s, cur)).join('')}
    <a class="item" href="#exam/mock/exam" style="align-items:flex-start">
      <span class="stage"><span class="n ${allDone ? 'cur' : ''}">${icon('target')}</span></span>
      <span class="grow stack"><span class="t16 b800">Экзаменационная подготовка</span>
      <span class="t14 muted">${allDone ? 'Пробные экзамены, зачистка банка, слабые карточки' : 'Откроется после 20 этапов, но можно начать уже сейчас'}</span></span></a></div>`;
}

function topicStats(ids) {
  const t = nowMin();
  let learned = 0, due = 0;
  for (const id of ids) { const st = cardState(id); if (!st) continue; if (st[0] >= KNOW) learned++; if (st[1] <= t) due++; }
  return { learned, due };
}

function topicsTab() {
  return D.core.sections.map((sec) => `<section class="stack g8">
    <div class="section-h"><h2 class="t18">${esc(sec.t)}</h2><button class="link" type="button" data-all="${sec.id}">${sec.topics.every((t) => chosen.has(t.id)) ? 'Снять все' : 'Выбрать все'}</button></div>
    <div class="list">${sec.topics.map((t) => {
      const st = topicStats(t.cards);
      return `<button class="item" type="button" role="checkbox" aria-checked="${chosen.has(t.id)}" data-topic="${t.id}">
        <span class="check">${icon('check')}</span><span class="grow stack"><span class="t16 b800">${tx(t.t)}</span>
        <span class="t14 muted">выучено ${st.learned} из ${t.cards.length}${st.due ? ` · к повторению ${st.due}` : ''}</span></span></button>`;
    }).join('')}</div></section>`).join('');
}

function dock() {
  const ids = selectedCards();
  const size = roundSize ?? S.set.round;
  return `<div class="dock"><div class="page stack g12">
    <div class="row between g12"><span class="t14 b700 muted">Вопросов в раунде</span>
    <div class="opts-inline none" role="group" aria-label="Вопросов в раунде">${[10, 20, 40].map((n) => `<button type="button" data-size="${n}" aria-pressed="${size === n}">${n}</button>`).join('')}</div></div>
    <button class="btn primary wide" type="button" data-go ${ids.length ? '' : 'disabled'}>${ids.length ? `Начать · ${ids.length} ${plural(ids.length, ['карточка', 'карточки', 'карточек'])}` : 'Выберите темы'}</button></div></div>`;
}

function selectedCards() {
  const out = new Set();
  for (const sec of D.core.sections) for (const t of sec.topics) if (chosen.has(t.id)) t.cards.forEach((c) => out.add(c));
  return [...out];
}

function html() {
  const n = D.cards.length;
  const tabs = `<div class="tabs" role="tablist">
    <button role="tab" type="button" data-tab="route" aria-selected="${tab === 'route'}">Маршрут</button>
    <button role="tab" type="button" data-tab="topics" aria-selected="${tab === 'topics'}">По темам</button></div>`;
  return `${head({ title: 'Тренажёр', sub: `20 этапов · ${pl(n, ['карточка', 'карточки', 'карточек'])}`, body: tabs })}
    <div class="wrap page stack g24" style="padding-top:24px; ${tab === 'topics' ? 'padding-bottom:176px' : ''}">${tab === 'route' ? routeTab() : topicsTab()}</div>
    ${tab === 'topics' ? dock() : ''}`;
}

export function screen(t) {
  if (t === 'topics' || t === 'route') tab = t;
  return {
    nav: 'trainer', title: 'Тренажёр', html: html(),
    mount(root) {
      if (tab === 'route') requestAnimationFrame(() => {
        const cur = root.querySelector('.stage .n.cur');
        if (cur) { const y = cur.getBoundingClientRect().top + window.scrollY - 200; if (y > 0) window.scrollTo(0, y); }
      });
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b) { tab = b.dataset.tab; history.replaceState(null, '', '#trainer/' + tab); root.innerHTML = html(); return; }
        const tp = e.target.closest('[data-topic]');
        if (tp) { const id = tp.dataset.topic; chosen.has(id) ? chosen.delete(id) : chosen.add(id); root.innerHTML = html(); return; }
        const all = e.target.closest('[data-all]');
        if (all) {
          const sec = D.core.sections.find((s) => s.id === all.dataset.all);
          const every = sec.topics.every((t) => chosen.has(t.id));
          sec.topics.forEach((t) => (every ? chosen.delete(t.id) : chosen.add(t.id)));
          root.innerHTML = html(); return;
        }
        const sz = e.target.closest('[data-size]');
        if (sz) { roundSize = +sz.dataset.size; root.innerHTML = html(); return; }
        if (e.target.closest('[data-go]')) {
          const ids = selectedCards();
          const names = D.core.sections.flatMap((s) => s.topics).filter((t) => chosen.has(t.id));
          startCards(ids, { title: names.length === 1 ? names[0].t[1] : 'Тренировка по темам', size: roundSize ?? S.set.round, kind: 'topics' });
        }
      });
    },
  };
}

// ------------------------------------------------------------ stage (4.5.2) --
function cardLine(c) {
  const lv = level(c.id);
  return `<div class="item" style="padding:12px 16px">${c.k === 'sg' ? signImg(c, 40) : ''}
    <span class="grow stack"><span class="t14 b700">${tx(c.k === 'sg' ? c.n : c.q)}</span>${c.k === 'sg' ? '' : `<span class="t14 acc">${tx(c.a)}</span>`}</span>
    <span class="t12 ${lv >= KNOW ? 'acc' : 'dim'} none">${LEVELS[lv]}</span></div>`;
}

export async function stageScreen(n) {
  n = +n;
  const s = D.stage.get(n);
  if (!s) { location.replace('#trainer'); return null; }
  await loadQuestions();
  const p = stageProgress(n);
  const ctl = S.st[n];
  const chapters = s.ch.map((c) => D.chapter.get(c)).filter(Boolean);
  const signStage = [3, 4, 6, 10].includes(n);
  const brief = signStage
    ? `<a class="link" href="#book/signs">Справочник знаков${icon('chev')}</a>`
    : chapters.map((c) => `${c.sum ? `<a class="link" href="#read/summary/${c.id}">Конспект: ${esc(c.t[1])}${icon('chev')}</a>` : ''}
        ${c.audio ? `<a class="link" href="#read/theory/${c.id}">${icon('headphones')}&nbsp;Аудиоурок${icon('chev')}</a>` : ''}
        <a class="link" href="#read/theory/${c.id}">Глава учебника${icon('chev')}</a>`).join('');
  const nq = s.q.length;
  const steps = [
    ['Кратко о теме', '1–3 минуты: выжимка, аудио. Можно пропустить.', `<div class="row" style="flex-wrap:wrap; column-gap:16px">${brief}</div>`, false],
    ['Изучение', `Выучено ${p.learned} из ${pl(p.total, ['карточки', 'карточек', 'карточек'])}`, `<div class="bar thin"><i style="width:${Math.round(p.pct * 100)}%"></i></div>`, p.learned === p.total],
    ['Контрольная', nq ? `${Math.min(15, nq)} вопросов экзамена по этапу, не больше 1 ошибки${ctl ? ` · лучший результат ${ctl.best}` : ''}` : 'Вопросы экзамена по этапу появятся после подготовки карт',
      nq ? `<a class="btn ghost" href="#exam/stage:${n}/train" style="align-self:flex-start">Пройти контрольную</a>` : '', !!ctl?.pass],
    ['Итог', p.done ? 'Этап пройден' : 'Этап засчитывается, когда карточки выучены до «Знаю» и контрольная сдана', '', p.done],
  ];
  const cards = s.cards.map((id) => D.card.get(id)).filter(Boolean);
  const html = `${top({ title: `Этап ${n}`, sub: s.s, href: 'trainer/route' })}
    <div class="wrap page stack g24" style="padding-top:8px">
      <div class="stack g4"><h1 class="t28">${esc(s.t)}</h1><p class="t14 muted">${chapters.length ? chapters.map((c) => esc(c.t[1])).join(' · ') : 'Справочник знаков'}</p></div>
      <div class="hero"><div class="stack" style="gap:2px"><span class="t14 b800 acc">${p.done ? 'Этап пройден' : 'Изучение этапа'}</span>
        <span class="t28 num">${p.learned} / ${p.total}</span><span class="t14 muted">${plural(p.total, ['карточка выучена', 'карточки выучены', 'карточек выучено'])} до уровня «Знаю»</span></div>
        <button class="btn primary wide" type="button" data-learn>${p.started ? 'Продолжить' : 'Начать этап'}${icon('arrow')}</button></div>
      <section class="stack g12"><h2 class="t22">Шаги этапа</h2><div class="list">${steps.map(([t, d, extra, ok], i) => `
        <div class="item" style="align-items:flex-start"><span class="stage"><span class="n ${ok ? 'done' : ''}">${ok ? icon('check') : i + 1}</span></span>
        <span class="grow stack g8"><span class="stack"><span class="t16 b800">${t}</span><span class="t14 muted">${d}</span></span>${extra}</span></div>`).join('')}</div></section>
      <section class="stack g12"><div class="section-h"><h2 class="t22">Карточки этапа</h2><span class="t14 muted">${cards.length}</span></div>
        <div class="list" id="stage-cards">${cards.slice(0, 12).map(cardLine).join('')}</div>
        ${cards.length > 12 ? `<button class="btn soft wide" type="button" data-more>Показать все ${cards.length}</button>` : ''}</section>
    </div>`;
  return {
    title: `Этап ${n}`, html,
    mount(root) {
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-learn]')) startCards(s.cards, { title: `Этап ${n}`, sub: s.t, size: 20, kind: 'stage', stage: n });
        if (e.target.closest('[data-more]')) { root.querySelector('#stage-cards').innerHTML = cards.map(cardLine).join(''); e.target.closest('[data-more]').remove(); }
      });
    },
  };
}
