// «Сегодня» — the home screen (6.4).
import { D } from '../data.js';
import { S, setSetting } from '../store.js';
import { readiness, plan, buildSession, currentStage, stageProgress, streak } from '../srs.js';
import { icon, STICKER50 } from '../icons.js';
import { esc, pl, plural, fmtDate, dayKey, parseDay, openModal, closeModal } from '../util.js';
import { head } from '../ui.js';
import { startSession } from './run.js';

function readinessBlock() {
  const r = readiness();
  const p = plan();
  const full = Math.floor(r.overall / 10), part = (r.overall % 10) * 10;
  const segs = Array.from({ length: 10 }, (_, k) => k < full ? '<i style="background:var(--acc)"></i>'
    : k === full && part ? `<i style="background:linear-gradient(90deg,var(--acc) ${part}%,rgba(255,255,255,.16) ${part}%)"></i>` : '<i></i>').join('');
  let right;
  if (p.need) right = `<span class="acc">Нужно ${p.need} мин в день</span>`;
  else if (r.ready) right = '<span class="acc">Готовы к экзамену</span>';
  else right = `<span>Прогноз: ${fmtDate(p.readyDate)}</span>`;
  const days = p.daysLeft;
  const chip = S.set.exam && days != null
    ? (days >= 0 ? `<span class="pill" style="margin-bottom:12px">${icon('calendar')}До экзамена ${pl(days, ['день', 'дня', 'дней'])}</span>`
      : `<span class="pill" style="margin-bottom:12px">${icon('calendar')}Дата экзамена прошла</span>`)
    : `<a class="pill" href="#settings" style="margin-bottom:12px">${icon('calendar')}Дата экзамена</a>`;
  return `
    <div class="row between" style="align-items:flex-end; gap:0 12px; flex-wrap:wrap">
      <div class="stack g4" style="gap:2px"><span class="t14 muted b700">Готовность к экзамену</span>
        <span class="t44">${r.overall}<span style="font-size:28px;color:var(--acc)">%</span></span></div>
      ${chip}
    </div>
    <div class="stack g8">
      <div class="seg" aria-label="Готовность ${r.overall}%">${segs}</div>
      <div class="row between t12 muted" style="gap:4px 12px; flex-wrap:wrap"><span style="white-space:nowrap">Знания ${r.knowledge} · Банк ${r.bank} · Экзамены ${r.exam}</span><span style="white-space:nowrap">${right}</span></div>
    </div>`;
}

export const dailyMinutes = () => Math.max(S.set.min || 20, plan().need || 0);

function sessionCard() {
  const spent = (S.days[dayKey()] || [0, 0])[1];
  const goal = dailyMinutes() * 60;
  const sess = buildSession({ minutes: dailyMinutes() });
  const minutes = Math.max(1, Math.min(dailyMinutes(), Math.round(sess.seconds / 60)));
  const doneToday = spent >= goal * 0.9;
  const parts = [];
  if (sess.due.length) parts.push(pl(sess.due.length, ['повторение', 'повторения', 'повторений']));
  if (sess.fresh.length) parts.push(`${sess.fresh.length} ${plural(sess.fresh.length, ['новая', 'новых', 'новых'])}`);
  const errs = sess.errors.length;
  if (errs) parts.push(pl(errs, ['ошибка', 'ошибки', 'ошибок']));
  if (sess.bank.length) parts.push(pl(sess.bank.length, ['вопрос', 'вопроса', 'вопросов']));
  if (doneToday) {
    return `<div class="hero">${STICKER50}
      <div class="stack" style="gap:2px"><span class="t14 b800 acc">Сегодня выполнено ✓</span><span class="t28">${Math.round(spent / 60)} мин</span></div>
      <p class="t14 muted" style="max-width:240px">План на сегодня выполнен. Можно закрепить ещё немного.</p>
      <button class="btn primary wide" type="button" data-start="5">Ещё 5 минут${icon('arrow')}</button></div>`;
  }
  if (!sess.items.length) {
    return `<div class="hero">${STICKER50}
      <div class="stack" style="gap:2px"><span class="t14 b800 acc">Занятие на сегодня</span><span class="t28">Всё повторено</span></div>
      <p class="t14 muted" style="max-width:240px">Новых повторений пока нет. Можно пройти пробный экзамен.</p>
      <a class="btn primary wide" href="#exam/mock/exam">Пробный экзамен${icon('arrow')}</a></div>`;
  }
  return `<div class="hero">${STICKER50}
    <div class="stack" style="gap:2px"><span class="t14 b800 acc">Занятие на сегодня</span><span class="t28">${pl(minutes, ['минута', 'минуты', 'минут'])}</span></div>
    <div class="row g8" style="flex-wrap:wrap">${parts.map((p) => `<span class="chip">${p}</span>`).join('')}</div>
    <button class="btn primary wide" type="button" data-start="">Начать занятие${icon('arrow')}</button></div>`;
}

function routeBlock() {
  const cur = currentStage();
  const stages = D.core.stages.filter((s) => s.cards.length);
  if (cur == null) {
    return `<section class="stack g12"><div class="section-h"><h2 class="t22">Маршрут</h2><a class="link" href="#trainer">Все 20 этапов</a></div>
      <a class="item" href="#exam/mock/exam"><span class="tile amber">${icon('target')}</span><span class="grow stack"><span class="t16 b800">Экзаменационная подготовка</span>
      <span class="t14 muted">Все этапы пройдены. Пробные экзамены и зачистка банка.</span></span><span class="chev">${icon('chev')}</span></a></section>`;
  }
  const idx = stages.findIndex((s) => s.n === cur);
  const prev = stages[idx - 1], next = stages[idx + 1], st = stages[idx];
  const p = stageProgress(cur);
  const circ = 2 * Math.PI * 38, dash = Math.max(0.02, p.pct) * circ;
  return `<section class="stack" style="gap:4px">
    <div class="section-h"><h2 class="t22">Маршрут</h2><a class="link" href="#trainer">Этап ${cur} из 20</a></div>
    <a class="route" href="#stage/${cur}" aria-label="Этап ${cur}: ${esc(st.t)}">
      <svg class="road" viewBox="0 0 390 236" preserveAspectRatio="none" aria-hidden="true">
        <path d="M100 36 C100 96 290 56 290 116 C290 176 100 136 100 196" fill="none" stroke="var(--track)" stroke-width="30" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
        <path d="M100 36 C100 96 290 56 290 116 C290 176 100 136 100 196" fill="none" stroke="var(--dash)" stroke-width="2.5" stroke-dasharray="10 12" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      </svg>
      <span class="node done" style="left:calc(25.64% - 28px); top:8px">${icon('check')}</span>
      <span class="lbl" style="left:calc(25.64% + 44px); top:17px"><span class="t12 muted">${prev ? `Этап ${prev.n} · ${stageProgress(prev.n).done ? 'пройден' : 'начат'}` : 'Старт'}</span><span class="t16 b800">${esc(prev ? prev.s : 'Начало пути')}</span></span>
      <span class="cur" style="left:calc(74.36% - 42px); top:74px">
        <svg class="ring" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="42" cy="42" r="38" fill="none" stroke="var(--acc)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 42 42)"/></svg>
        <span class="core">${icon('bolt')}</span></span>
      <span class="lbl r" style="right:calc(25.64% + 58px); top:85px"><span class="t12 b800 acc">Этап ${cur} · сейчас</span><span class="t20">${esc(st.s)}</span><span class="t14 muted">${p.learned} из ${p.total} ${plural(p.total, ['карточки', 'карточек', 'карточек'])}</span></span>
      ${next ? `<span class="node lock" style="left:calc(25.64% - 28px); top:168px">${icon('lock')}</span>
      <span class="lbl" style="left:calc(25.64% + 44px); top:177px"><span class="t12 dim">Этап ${next.n}</span><span class="t16 b800 dim">${esc(next.s)}</span></span>` : ''}
    </a></section>`;
}

function quickBlock() {
  const errs = Object.values(S.q).filter((s) => s[0] === 0).length;
  return `<div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px">
    <a class="item" href="#exam/mock/exam" style="flex-direction:column; align-items:flex-start; gap:12px">
      <span class="tile" style="background:var(--acc); color:var(--on-acc)">${icon('timer')}</span><span class="stack"><span class="t16 b800">Пробный экзамен</span><span class="t14 muted">30 вопросов · 30 мин</span></span></a>
    <a class="item" href="${errs ? '#exam/errors/train' : '#tests'}" style="flex-direction:column; align-items:flex-start; gap:12px">
      <span class="tile gray">${icon('repeat')}</span><span class="stack"><span class="t16 b800">Ошибки${errs ? ` (${errs})` : ''}</span><span class="t14 muted">${errs ? 'Разобрать и закрепить' : 'Ошибок пока нет'}</span></span></a>
  </div>`;
}

function streakBlock() {
  const n = streak();
  const cells = [];
  const d = new Date();
  const start = new Date(d); start.setDate(start.getDate() - 27);
  for (let k = 0; k < 28; k++) {
    const x = new Date(start); x.setDate(start.getDate() + k);
    const key = dayKey(x);
    cells.push(`<i class="${S.days[key] ? 'on' : ''}${key === dayKey(d) ? ' today' : ''}" title="${key}"></i>`);
  }
  return `<section class="box stack g16"><div class="row between"><span class="row g8"><span class="acc" style="width:20px;height:20px;display:inline-block">${icon('flame')}</span>
    <span class="t16 b800">${n ? pl(n, ['день', 'дня', 'дней']) + ' подряд' : 'Серия дней'}</span></span><span class="t12 dim">4 недели</span></div>
    <div class="cal" aria-label="Дни занятий за 4 недели">${cells.join('')}</div></section>`;
}

function realOffer() {
  if (!S.set.exam || S.set.real || S.set.realAsked) return '';
  const days = Math.round((parseDay(S.set.exam) - parseDay(dayKey())) / 86400000);
  if (days > 7 || days < 0) return '';
  return `<div class="box stack g12"><span class="t16 b800">До экзамена ${pl(days, ['день', 'дня', 'дней'])}</span>
    <span class="t14 muted">На настоящем экзамене перевода нет. Включить режим «Как на настоящем экзамене» для пробных экзаменов?</span>
    <div class="row g8"><button class="btn soft grow" type="button" data-real="0">Не сейчас</button><button class="btn primary grow" type="button" data-real="1" style="margin-bottom:4px">Включить</button></div></div>`;
}

function html() {
  return `${head({ body: readinessBlock() })}
  <div class="wrap page stack g24" style="padding-top:24px">
    ${realOffer()}
    ${sessionCard()}
    ${routeBlock()}
    ${quickBlock()}
    ${streakBlock()}
  </div>`;
}

export function screen() {
  return {
    nav: 'today', title: 'Сегодня', html: html(),
    mount(root) {
      root.addEventListener('click', (e) => {
        const s = e.target.closest('[data-start]');
        if (s) { startSession(s.dataset.start ? { minutes: +s.dataset.start, sub: 'Ещё немного' } : { minutes: dailyMinutes() }); return; }
        const r = e.target.closest('[data-real]');
        if (r) { setSetting('realAsked', true); if (r.dataset.real === '1') setSetting('real', true); root.innerHTML = html(); }
      });
    },
    onData() { const v = document.getElementById('view'); if (v && location.hash.replace('#', '') in { '': 1, today: 1 }) v.innerHTML = html(); },
  };
}
