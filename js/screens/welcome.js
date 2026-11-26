// First launch (6.3): what it is · your plan · install to the home screen.
import { S, setSetting } from '../store.js';
import { icon } from '../icons.js';
import { esc, dayKey } from '../util.js';
import { go } from '../main.js';

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function dots(i, n) {
  return `<div class="row g8" style="justify-content:center">${Array.from({ length: n }, (_, k) =>
    `<i style="width:${k === i ? 24 : 8}px; height:8px; border-radius:999px; background:${k === i ? 'var(--acc)' : 'var(--line)'}"></i>`).join('')}</div>`;
}

function step1() {
  return `<div class="stack g24" style="align-items:center; text-align:center; padding-top:12vh">
    <span class="logo" style="width:72px; height:72px; font-size:34px">B</span>
    <div class="stack g12"><h1 class="t28">DGT Trainer</h1>
    <p class="t16 muted" style="max-width:340px">Подготовка к теоретическому экзамену DGT — категория B, на английском — с переводом на русский. Работает без интернета.</p></div>
    <div class="stack g12" style="align-self:stretch; text-align:left">
      ${[['bolt', 'Тренажёр', 'Короткие вопросы по одному факту — от нуля до готовности'], ['tests', 'Экзамены', '2 201 вопрос банка, 35 экзаменов DGT, пробный экзамен'], ['book', 'Учебник', '18 глав, конспект, аудио и все знаки Испании']]
        .map(([ic, t, d]) => `<div class="item"><span class="tile gray">${icon(ic)}</span><span class="grow stack"><span class="t16 b800">${t}</span><span class="t14 muted">${d}</span></span></div>`).join('')}
    </div>
    <button class="btn primary wide" type="button" data-next>Начать${icon('arrow')}</button></div>`;
}

function step2() {
  return `<div class="stack g24" style="padding-top:8vh">
    <div class="stack g8"><h1 class="t28">Ваш план</h1><p class="t16 muted">Приложение само рассчитает, сколько учить в день, и покажет прогноз готовности.</p></div>
    <label class="field"><span class="t16 b800">Когда экзамен?</span>
      <input class="input" type="date" id="w-date" value="${esc(S.set.exam || '')}" min="${dayKey()}"></label>
    <button class="btn soft" type="button" data-nodate style="align-self:flex-start">Пока не знаю</button>
    <div class="field"><span class="t16 b800">Сколько минут в день готовы заниматься?</span>
      <div class="opts-inline even" role="group">${[10, 20, 30, 45].map((m) => `<button type="button" data-min="${m}" aria-pressed="${S.set.min === m}">${m} мин</button>`).join('')}</div></div>
    <button class="btn primary wide" type="button" data-next>Дальше${icon('arrow')}</button></div>`;
}

function stepsList(items) {
  return items.map((t, k) => `<div class="item"><span class="stage"><span class="n">${k + 1}</span></span><span class="grow t16 b700">${t}</span></div>`).join('');
}

function step3() {
  const steps = isIOS()
    ? ['Откройте эту страницу в Safari', 'Нажмите «Поделиться» внизу экрана', 'Выберите «На экран „Домой“» и «Добавить»']
    : ['Откройте меню браузера (⋮)', 'Выберите «Установить приложение» или «Добавить на главный экран»', 'Подтвердите установку'];
  return `<div class="stack g24" style="padding-top:8vh">
    <div class="stack g8"><h1 class="t28">Установите на экран «Домой»</h1><p class="t16 muted">Так приложение открывается одним касанием и работает без интернета.</p></div>
    <div class="list">${stepsList(steps)}</div>
    <button class="btn primary wide" type="button" data-done>Готово${icon('arrow')}</button></div>`;
}

export function screen(n = '1') {
  const steps = standalone() ? 2 : 3;
  const i = Math.min(+n || 1, steps);
  const body = i === 1 ? step1() : i === 2 ? step2() : step3();
  const finish = () => { setSetting('onboarded', true); go('today', true); };
  return {
    title: 'Добро пожаловать',
    html: `<div class="wrap page stack g24" style="padding-top:max(16px, env(safe-area-inset-top)); min-height:100vh">${dots(i - 1, steps)}${body}</div>`,
    mount(root) {
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-next]')) { if (i >= steps) finish(); else go(`welcome/${i + 1}`); }
        if (e.target.closest('[data-done]')) finish();
        if (e.target.closest('[data-nodate]')) { setSetting('exam', null); const d = root.querySelector('#w-date'); if (d) d.value = ''; }
        const m = e.target.closest('[data-min]');
        if (m) { setSetting('min', +m.dataset.min); root.querySelectorAll('[data-min]').forEach((b) => b.setAttribute('aria-pressed', String(b === m))); }
      });
      root.addEventListener('change', (e) => { if (e.target.id === 'w-date') setSetting('exam', e.target.value || null); });
    },
  };
}
