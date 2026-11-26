// Shared building blocks so that the same thing always looks the same (11.3).
import { icon } from './icons.js';
import { esc } from './util.js';
import { tx, langSwitch } from './lang.js';
import { D } from './data.js';

// header panel of the main screens (12.2)
export function head({ title, sub, body = '', brand = true }) {
  return `<header class="head"><div class="wrap page head-in">
    ${brand ? `<div class="bar56"><span class="logo">B</span><span class="brand grow">DGT Trainer</span>${langSwitch()}</div>` : ''}
    ${title ? `<div class="stack g4"><h1 class="t28">${esc(title)}</h1>${sub ? `<p class="t14 muted">${sub}</p>` : ''}</div>` : ''}
    ${body}
  </div></header>`;
}

// top bar of nested screens (6.2)
export function top({ title, sub = '', back = 'back', href = null, action = 'back', right = null }) {
  const btn = `<button class="ibtn" type="button" data-act="${action}" ${href ? `data-href="${esc(href)}"` : ''} aria-label="${back === 'close' ? 'Закрыть' : 'Назад'}">${icon(back === 'close' ? 'close' : 'back')}</button>`;
  return `<header class="top"><div class="top-in page">${btn}
    <div class="ttl"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
    ${right ?? langSwitch()}</div></header>`;
}

export const badgeLetter = (i) => 'ABCD'[i];

// one answer option (6.6 / 6.8)
export function option({ i, text, img, ar, state = '', letter = false, disabled = false, num = true }) {
  const mark = state === 'ok' ? icon('check') : state === 'bad' ? icon('x') : (letter ? badgeLetter(i) : i + 1);
  if (img) {
    return `<button class="opt img ${state}" type="button" data-opt="${i}" ${disabled ? 'disabled' : ''} aria-label="Вариант ${i + 1}">
      <img src="${esc(img)}" alt="" style="aspect-ratio:${ar || 1}"><span class="badge">${mark}</span></button>`;
  }
  return `<button class="opt ${state}" type="button" data-opt="${i}" ${disabled ? 'disabled' : ''}>
    <span class="badge">${num ? mark : ''}</span><span class="txt">${tx(text)}</span></button>`;
}

export function chapterTile(ch) {
  return `<span class="tile ${ch.color}">${icon(ch.icon)}</span>`;
}

export function progressRow({ pct, status, cls = '' }) {
  return `<span class="row g12" style="margin-top:8px"><span class="bar thin grow"><i style="width:${Math.round(pct * 100)}%"></i></span>
    <span class="status ${cls}">${status}</span></span>`;
}

export function signImg(card, size = 112) {
  const ar = card.ar || 1;
  const w = ar >= 1 ? size : Math.round(size * ar), h = ar >= 1 ? Math.round(size / ar) : size;
  return `<img class="sign-img" src="${esc(card.img)}" alt="${esc(card.code || '')}" width="${w}" height="${h}" style="width:${w}px;height:${h}px">`;
}

export function cardTopic(card) {
  if (card.k === 'sg') {
    const g = D.core.signGroups.find((x) => x.id === card.g);
    return g ? g.t : ['Signs', 'Знаки'];
  }
  const st = D.stage.get(card.st);
  return st ? [st.s, st.s] : ['', ''];
}

export function levelDots(lv, max = 7) {
  return `<span class="lvl" aria-label="Уровень знания ${lv} из ${max}">${Array.from({ length: max }, (_, k) => `<i class="${k < lv ? 'on' : ''}"></i>`).join('')}</span>`;
}

// keep content clear of a bottom sheet (6.6: the panel never covers the answers)
export function fitSheet(root) {
  const sheet = root.querySelector('.sheet');
  const wraps = root.querySelectorAll('.wrap.page');
  const body = wraps[wraps.length - 1];
  if (!sheet || !body) return;
  body.style.paddingBottom = `${sheet.offsetHeight + 24}px`;
  const marks = [...root.querySelectorAll('.opt.ok, .opt.bad')];
  if (marks.length) {
    const r = marks.reduce((a, el) => { const b = el.getBoundingClientRect(); return b.bottom > a.bottom ? b : a; }, { bottom: -1 });
    const limit = window.innerHeight - sheet.offsetHeight - 12;
    if (r.bottom > limit) window.scrollBy({ top: r.bottom - limit, behavior: 'smooth' });
  }
}

export const nothing = (text) => `<div class="empty t14">${text}</div>`;

// app-wide click delegation for simple navigation buttons
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act="back"]');
  if (!a) return;
  e.preventDefault();
  const href = a.dataset.href;
  if (href) { location.hash = href; return; }
  if (history.length > 1) history.back(); else location.hash = 'today';
});
