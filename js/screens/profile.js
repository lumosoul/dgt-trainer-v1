// «Профиль» (6.11): summary, statistics, progress transfer (10), settings (9), about.
import { D, loadQuestions, loadFiles } from '../data.js';
import { S, setSetting, resetAll, merge } from '../store.js';
import { readiness, streak, KNOW, level } from '../srs.js';
import { icon } from '../icons.js';
import { esc, pl, plural, nf, fmtDuration, fmtDate, fmtDateShort, dayKey, parseDay, openModal, closeModal, toast, $, nowMin, sleep } from '../util.js';
import { tx, LANGS, applyLang } from '../lang.js';
import { head, top, chapterTile } from '../ui.js';
import { packState, unpackState, encoder, decoder, drawFrame, scanner, saveFile, openFile, gistConnect, gistSync } from '../transfer.js';
import { go } from '../main.js';

const totalSeconds = () => Object.values(S.days).reduce((a, d) => a + (d[1] || 0), 0);

function summary() {
  const r = readiness();
  const n = streak();
  const sessions = Object.keys(S.days).length;
  return `<div class="hero" style="gap:20px"><span class="t14 b800 acc">Готовность к экзамену</span>
    <span class="t44">${r.overall}<span style="font-size:28px;color:var(--acc)">%</span></span>
    <div style="display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px">
      <div class="stack"><span class="t20 num">${n}</span><span class="t12 muted">${plural(n, ['день', 'дня', 'дней'])} подряд</span></div>
      <div class="stack"><span class="t20 num">${sessions}</span><span class="t12 muted">${plural(sessions, ['день', 'дня', 'дней'])} занятий</span></div>
      <div class="stack"><span class="t20 num">${Math.round(totalSeconds() / 60)}</span><span class="t12 muted">минут всего</span></div>
    </div></div>`;
}

const menuItem = (href, ic, title, sub) => `<a class="item" href="#${href}"><span class="tile gray">${icon(ic)}</span>
  <span class="grow stack"><span class="t16 b800">${title}</span><span class="t14 muted">${sub}</span></span><span class="chev">${icon('chev')}</span></a>`;

export function screen() {
  const since = S.created ? fmtDate(new Date(S.created * 60000)) : '';
  const r = readiness();
  const backup = S.set.gist ? 'Автосинхронизация включена' : S.set.backupAt ? `Последняя копия ${fmtDate(new Date(S.set.backupAt * 60000))}` : 'QR-коды, файл, автосинхронизация';
  const html = `${head({ title: 'Профиль', sub: since ? `Занимаетесь с ${since}` : '' })}
    <div class="wrap page stack g24" style="padding-top:24px">
      ${summary()}
      <div class="list">
        ${menuItem('stats', 'list', 'Статистика', `Карточки ${nf(r.known)} из ${nf(r.total)} · вопросы ${nf(r.solved)} из ${nf(r.nq)}`)}
        ${menuItem('transfer', 'qr', 'Перенос прогресса', backup)}
        ${menuItem('settings', 'settings', 'Настройки', `План ${S.set.min} мин в день${S.set.exam ? ` · экзамен ${fmtDate(parseDay(S.set.exam))}` : ''}`)}
        ${menuItem('about', 'info', 'О подготовке', 'Материалы, покрытие банка, версия')}
      </div></div>`;
  return { nav: 'profile', title: 'Профиль', html };
}

// ------------------------------------------------------------------ stats --
async function statsHtml() {
  await loadQuestions();
  const rows = D.core.chapters.filter((c) => c.id !== 'spain-road-signs').map((c) => {
    const cards = D.cards.filter((x) => x.ch === c.id);
    const learned = cards.filter((x) => level(x.id) >= KNOW).length;
    const qs = D.questions.filter((q) => q.ch === c.id);
    const solved = qs.filter((q) => S.q[q.id]?.[0] === 1).length;
    return `<div class="item" style="align-items:flex-start">${chapterTile(c)}<span class="grow stack g4"><span class="t16 b800">${tx(c.t)}</span>
      <span class="t14 muted">карточки ${learned} из ${cards.length} · вопросы ${solved} из ${qs.length}</span>
      <span class="bar thin" style="margin-top:4px"><i style="width:${qs.length ? (solved / qs.length) * 100 : 0}%"></i></span></span></div>`;
  });
  const signs = D.cards.filter((x) => x.k === 'sg');
  const sLearned = signs.filter((x) => level(x.id) >= KNOW).length;
  rows.unshift(`<div class="item" style="align-items:flex-start"><span class="tile red">${icon('sign')}</span><span class="grow stack g4"><span class="t16 b800">Знаки, разметка, регулировщик</span>
    <span class="t14 muted">выучено ${sLearned} из ${signs.length}</span><span class="bar thin" style="margin-top:4px"><i style="width:${(sLearned / signs.length) * 100}%"></i></span></span></div>`);
  // answers per week, last 8 weeks
  const weeks = [];
  const today = parseDay(dayKey());
  for (let w = 7; w >= 0; w--) {
    let n = 0;
    for (let d = 0; d < 7; d++) { const x = new Date(today); x.setDate(today.getDate() - w * 7 - d); n += (S.days[dayKey(x)] || [0])[0]; }
    weeks.push(n);
  }
  const max = Math.max(1, ...weeks);
  const runs = S.runs.filter((r) => r.done).slice(-15).reverse();
  const wkLabel = (i) => { if (i === 7) return 'эта'; if (i % 2) return ''; const x = new Date(today); x.setDate(today.getDate() - (7 - i) * 7); return `${x.getDate()}.${String(x.getMonth() + 1).padStart(2, '0')}`; };
  return `<section class="stack g12"><div class="section-h"><h2 class="t22">Активность</h2><span class="t14 muted">ответов за неделю</span></div><div class="box"><div class="chart">${weeks.map((n, i) =>
    `<div><span class="t12 b800 num" style="color:var(--muted)">${n ? nf(n) : ''}</span><i class="${n ? '' : 'zero'}" style="height:${n ? (n / max) * 80 : 2}px"></i><span>${wkLabel(i)}</span></div>`).join('')}</div></div></section>
    <section class="stack g12"><h2 class="t22">История тестов</h2><div class="list">${runs.length ? runs.map((r) => {
      const errs = r.total - r.score;
      const graded = r.mode === 'exam' || r.kind === 'stage';
      const pass = errs <= (r.kind === 'stage' ? 1 : 3);
      const color = !graded ? 'var(--dim)' : pass ? 'var(--ok)' : 'var(--err)';
      return `<a class="item" href="#result/${r.id}" style="padding:12px 16px"><span style="flex:none;width:10px;height:10px;border-radius:50%;background:${color}"></span>
        <span class="grow stack"><span class="t16 b700">${esc(r.title)}</span><span class="t14 muted">${fmtDate(new Date(r.at * 60000))} · ${r.mode === 'exam' ? 'экзамен' : 'тренировка'}</span></span>
        <span class="t16 b800 num">${r.score}/${r.total}</span></a>`;
    }).join('') : '<div class="empty t14">Тестов пока не было</div>'}</div></section>
    <section class="stack g12"><h2 class="t22">По темам</h2><div class="list">${rows.join('')}</div></section>`;
}

// --------------------------------------------------------------- settings --
function switchRow(key, title, sub) {
  return `<button class="item" type="button" role="switch" aria-checked="${!!S.set[key]}" data-toggle="${key}">
    <span class="grow stack"><span class="t16 b800">${title}</span>${sub ? `<span class="t14 muted">${sub}</span>` : ''}</span><span class="switch"></span></button>`;
}

function settingsHtml() {
  return `<section class="stack g12"><h2 class="t22">План</h2>
      <div class="box stack g16">
        <label class="field"><span class="t14 b700">Дата экзамена</span>
          <span class="row g8"><input class="input" style="flex:1 1 auto; min-width:0" type="date" id="exam-date" value="${esc(S.set.exam || '')}" min="${dayKey()}">
          ${S.set.exam ? '<button class="btn soft none" type="button" data-clear-date>Не знаю</button>' : ''}</span></label>
        <div class="field"><span class="t14 b700">Минут в день</span><div class="opts-inline" role="group" aria-label="Минут в день">
          ${[10, 20, 30, 45].map((m) => `<button type="button" data-min="${m}" aria-pressed="${S.set.min === m}">${m}</button>`).join('')}</div></div>
      </div></section>
    <section class="stack g12"><h2 class="t22">Тренажёр</h2><div class="list">
      ${switchRow('intro', 'Знакомство с новыми карточками', 'Сначала показать ответ, потом спросить')}
      ${switchRow('auto', 'Автопереход после верного ответа', 'Следующая карточка через 0,6 секунды')}
      <div class="item"><span class="grow stack"><span class="t16 b800">Вопросов в раунде</span><span class="t14 muted">Для тренировки по темам</span></span>
        <div class="opts-inline none" role="group">${[10, 20, 40].map((n) => `<button type="button" data-round="${n}" aria-pressed="${S.set.round === n}">${n}</button>`).join('')}</div></div>
    </div></section>
    <section class="stack g12"><h2 class="t22">Экзамен и язык</h2><div class="list">
      ${switchRow('real', 'Как на настоящем экзамене', 'В пробных экзаменах только английский, без перевода')}
      <div class="item"><span class="grow stack"><span class="t16 b800">Язык содержания</span><span class="t14 muted">По умолчанию</span></span>
        <div class="opts-inline none" role="group">${LANGS.map(([k, t]) => `<button type="button" data-lang-set="${k}" aria-pressed="${S.set.lang === k}">${t}</button>`).join('')}</div></div>
      ${switchRow('sound', 'Звук и вибрация', 'Короткий отклик при ответе')}
    </div></section>
    <section class="stack g12"><h2 class="t22">Без интернета</h2><div class="box stack g12" id="offline"><span class="t14 muted">Проверяю…</span></div></section>
    <section class="stack g12"><h2 class="t22">Сброс</h2>
      <button class="btn danger" type="button" data-reset style="align-self:flex-start">Сбросить прогресс</button></section>`;
}

async function offlineBox(box) {
  const files = await loadFiles();
  const mb = (b) => `${Math.round(b / 1048576)} МБ`;
  let have = 0;
  try {
    const c = await caches.open('media-v1');
    const keys = await c.keys();
    have = keys.length;
  } catch { /* caches unavailable */ }
  const total = files.img.length + files.audio.length;
  const done = have >= total;
  box.innerHTML = `<div class="row g12"><span class="grow stack"><span class="t16 b800">Картинки и аудио</span>
    <span class="t14 muted">${done ? 'Всё загружено, работает без интернета' : `${mb(files.bytes.img + files.bytes.audio)} · загружено ${Math.min(have, total)} из ${total}`}</span></span></div>
    ${done ? '' : '<button class="btn primary" type="button" data-download style="align-self:flex-start">Загрузить всё</button>'}
    <div class="bar" id="dl-bar" hidden><i style="width:0%"></i></div>`;
  box.querySelector('[data-download]')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const bar = $('#dl-bar', box);
    bar.hidden = false;
    const list = [...files.img, ...files.audio];
    const c = await caches.open('media-v1');
    let n = 0, failed = 0;
    const work = list.slice();
    const worker = async () => {
      while (work.length) {
        const f = work.shift();
        try { if (!(await c.match(f))) { const r = await fetch(f); if (r.ok) await c.put(f, r); else failed++; } } catch { failed++; }
        n++; bar.firstElementChild.style.width = `${(n / list.length) * 100}%`;
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    toast(failed ? `Загружено, но ${failed} файлов не удалось. Повторите позже.` : 'Всё загружено. Приложение работает без интернета.');
    offlineBox(box);
  });
}

// --------------------------------------------------------------- transfer --
function transferHtml() {
  const g = S.set.gist;
  return `<p class="t16 muted">Прогресс двух устройств объединяется: по каждой карточке берётся самое свежее состояние. Ничего не теряется.</p>
    <section class="stack g12"><h2 class="t22">Без интернета — QR-коды</h2><div class="list">
      <button class="item" type="button" data-send><span class="tile" style="background:var(--acc);color:var(--on-acc)">${icon('qr')}</span><span class="grow stack"><span class="t16 b800">Передать прогресс</span><span class="t14 muted">Показать QR-коды на этом устройстве</span></span><span class="chev">${icon('chev')}</span></button>
      <button class="item" type="button" data-receive><span class="tile gray">${icon('camera')}</span><span class="grow stack"><span class="t16 b800">Получить прогресс</span><span class="t14 muted">Навести камеру на экран другого устройства</span></span><span class="chev">${icon('chev')}</span></button>
    </div></section>
    <section class="stack g12"><h2 class="t22">Файл</h2><div class="list">
      <button class="item" type="button" data-save><span class="tile gray">${icon('file')}</span><span class="grow stack"><span class="t16 b800">Сохранить файл</span><span class="t14 muted">AirDrop, Telegram, почта, USB</span></span><span class="chev">${icon('chev')}</span></button>
      <label class="item" style="cursor:pointer"><span class="tile gray">${icon('upload')}</span><span class="grow stack"><span class="t16 b800">Открыть файл</span><span class="t14 muted">Файл прогресса с другого устройства</span></span><span class="chev">${icon('chev')}</span>
        <input type="file" id="file-in" accept=".dgt,.json,application/gzip,application/json" hidden></label>
    </div></section>
    <section class="stack g12"><h2 class="t22">Автосинхронизация</h2><div class="box stack g12">
      ${g ? `<span class="t16 b800">Включена</span><span class="t14 muted">Прогресс выравнивается между устройствами, когда есть интернет.${g.at ? ` Последний раз: ${fmtDate(new Date(g.at * 60000))}.` : ''}</span>
        <div class="btns"><button class="btn soft" type="button" data-sync>${icon('sync')}Синхронизировать</button><button class="btn soft" type="button" data-link>${icon('qr')}Подключить устройство</button><button class="btn danger" type="button" data-unlink>Отключить</button></div>`
      : `<span class="t14 muted">Один раз введите ключ GitHub (личный токен с правом «gist»). Прогресс хранится в вашем приватном хранилище Gist, без сторонних серверов. Второе устройство подключается по QR-коду.</span>
        <input class="input" id="gh-token" type="password" placeholder="Ключ GitHub (ghp_… или github_pat_…)" autocomplete="off">
        <div class="btns" style="align-items:flex-start"><button class="btn primary" type="button" data-connect>Включить</button><button class="btn soft" type="button" data-scan-link>${icon('camera')}Подключить по QR</button></div>`}
    </div></section>`;
}

async function sendQR() {
  const { bytes, z } = await packState();
  const enc = encoder(bytes, z);
  const m = openModal(`<div class="stack g16" style="align-items:center; text-align:center"><h2 class="t22">Передача прогресса</h2>
    <div class="qr-box"><canvas id="qr"></canvas></div>
    <p class="t14 muted">На другом устройстве: Профиль → Перенос прогресса → «Получить прогресс». Держите экраны рядом, яркость повыше. Кадров: ${enc.K}.</p>
    <button class="btn soft wide" type="button" data-stop>Готово</button></div>`, { label: 'Передача прогресса', onClose: () => { stop = true; } });
  let stop = false;
  const canvas = m.querySelector('#qr');
  m.querySelector('[data-stop]').addEventListener('click', () => closeModal());
  try { await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
  while (!stop) { await drawFrame(canvas, enc.next()); await sleep(enc.K === 1 ? 400 : 125); }
}

async function receiveQR(onData = null) {
  const m = openModal(`<div class="stack g16" style="text-align:center"><h2 class="t22">${onData ? 'Подключение устройства' : 'Получение прогресса'}</h2>
    <div class="cam"><video muted playsinline></video></div>
    <div class="bar"><i id="rx" style="width:0%"></i></div><p class="t14 muted" id="rx-t">Наведите камеру на QR-коды другого устройства</p>
    <button class="btn soft wide" type="button" data-stop>Отмена</button></div>`, { label: 'Получение прогресса', onClose: () => stopCam?.() });
  m.querySelector('[data-stop]').addEventListener('click', () => closeModal());
  const dec = decoder();
  let stopCam = null, finished = false;
  try {
    stopCam = await scanner(m.querySelector('video'), async (frame) => {
      if (finished) return;
      if (onData) { finished = true; closeModal(); onData(frame); return; }
      dec.push(frame);
      m.querySelector('#rx').style.width = `${Math.round(dec.progress * 100)}%`;
      m.querySelector('#rx-t').textContent = `Принято ${Math.round(dec.progress * 100)}%`;
      if (dec.done) {
        finished = true;
        try {
          const { bytes, z } = dec.result();
          const n = merge(await unpackState(bytes, z));
          closeModal();
          toast(`Прогресс перенесён и объединён (${pl(n, ['изменение', 'изменения', 'изменений'])})`);
          go('profile');
        } catch (e) { closeModal(); toast(`Не получилось: ${e.message}`); }
      }
    });
  } catch {
    m.querySelector('#rx-t').textContent = 'Нет доступа к камере. Разрешите камеру в настройках браузера или используйте файл.';
  }
}

async function linkQR() {
  const g = S.set.gist;
  const payload = new TextEncoder().encode(JSON.stringify({ t: g.token, g: g.id }));
  const frame = new Uint8Array(payload.length + 2);
  frame[0] = 71; frame[1] = 75; frame.set(payload, 2);   // 'GK'
  const m = openModal(`<div class="stack g16" style="align-items:center; text-align:center"><h2 class="t22">Подключить устройство</h2>
    <div class="qr-box"><canvas id="qr"></canvas></div><p class="t14 muted">На втором устройстве: Профиль → Перенос прогресса → «Подключить по QR». Код содержит ваш ключ — не показывайте его посторонним.</p>
    <button class="btn soft wide" type="button" data-stop>Готово</button></div>`, { label: 'Подключить устройство' });
  m.querySelector('[data-stop]').addEventListener('click', () => closeModal());
  await drawFrame(m.querySelector('#qr'), frame);
}

// ------------------------------------------------------------------ about --
async function aboutHtml() {
  await loadQuestions();
  const qs = D.questions;
  const covered = qs.filter((q) => q.c?.length).length;
  const text = D.cards.filter((c) => c.k !== 'sg').length;
  const files = await loadFiles().catch(() => ({ v: '—' }));
  return `<section class="stack g12"><h2 class="t22">Материалы</h2><div class="box stack g8 t16 b600">
      <p>Все вопросы, учебник, конспект, знаки, картинки и аудио — материалы Practicatest (English B). Русский перевод — перевод этих же материалов. Посторонних источников нет.</p></div></section>
    <section class="stack g12"><h2 class="t22">Покрытие банка</h2><div class="box stack g12">
      ${[['Вопросов в банке', qs.length], ['Связаны с карточками', `${nf(covered)} (${Math.floor((covered / qs.length) * 100)} %)`],
        ['Карточек знаний', D.cards.length], ['из них фактов и правил', text], ['из них знаков, разметки, сигналов', D.cards.length - text], ['Экзаменов DGT', D.core.tests.filter((t) => t.g === 'dgt').length],
        ['Тестов дня', D.core.tests.filter((t) => t.g === 'day').length], ['Версия данных', files.v]].map(([k, v]) =>
        `<div class="row between g12"><span class="t16 b700">${k}</span><span class="t16 b800 num" style="text-align:right">${typeof v === 'number' ? nf(v) : v}</span></div>`).join('')}
    </div><p class="t14 muted">Тот, кто выучил все карточки, знает факты, нужные для любого вопроса банка. Готовность считается строго (раздел «Сегодня»).</p></section>
    <section class="stack g12"><h2 class="t22">Лицензии</h2><div class="box t14 muted">Шрифт Manrope — SIL Open Font License. QR: qrcode-generator (MIT, Kazuhiko Arase), jsQR (Apache 2.0, Cosmo Wolfe).</div></section>`;
}

// ------------------------------------------------------------- sub screens --
export async function subScreen(name) {
  const titles = { settings: 'Настройки', transfer: 'Перенос прогресса', stats: 'Статистика', about: 'О подготовке' };
  const body = name === 'settings' ? settingsHtml() : name === 'transfer' ? transferHtml() : name === 'stats' ? await statsHtml() : await aboutHtml();
  const render = () => `${top({ title: titles[name], href: 'profile', right: name === 'stats' ? null : '' })}<div class="wrap page stack g24" style="padding-top:8px">${name === 'settings' ? settingsHtml() : name === 'transfer' ? transferHtml() : body}</div>`;
  return {
    title: titles[name], html: render(),
    mount(root) {
      const rerender = () => { root.innerHTML = render(); if (name === 'settings') offlineBox($('#offline', root)); };
      if (name === 'settings') offlineBox($('#offline', root));
      root.addEventListener('change', async (e) => {
        if (e.target.id === 'exam-date') { setSetting('exam', e.target.value || null); setSetting('realAsked', false); rerender(); }
        if (e.target.id === 'file-in' && e.target.files[0]) {
          try { const n = await openFile(e.target.files[0]); toast(`Прогресс объединён (${pl(n, ['изменение', 'изменения', 'изменений'])})`); } catch (err) { toast(`Не получилось открыть файл: ${err.message}`); }
          e.target.value = '';
        }
      });
      root.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-toggle]');
        if (t) { setSetting(t.dataset.toggle, !S.set[t.dataset.toggle]); t.setAttribute('aria-checked', String(!!S.set[t.dataset.toggle])); return; }
        const mn = e.target.closest('[data-min]');
        if (mn) { setSetting('min', +mn.dataset.min); rerender(); return; }
        const rd = e.target.closest('[data-round]');
        if (rd) { setSetting('round', +rd.dataset.round); rerender(); return; }
        if (e.target.closest('[data-lang-set]')) { setTimeout(rerender, 0); return; }
        if (e.target.closest('[data-clear-date]')) { setSetting('exam', null); rerender(); return; }
        if (e.target.closest('[data-reset]')) {
          const m = openModal(`<div class="stack g16"><h2 class="t22">Сбросить прогресс?</h2><p class="t16 muted">Все карточки, ответы и тесты будут удалены с этого устройства. Сначала лучше сохранить копию.</p>
            <div class="stack g8"><button class="btn soft wide" type="button" data-backup>Сохранить копию файлом</button>
            <button class="btn danger wide" type="button" data-confirm>Сбросить</button></div></div>`);
          m.addEventListener('click', async (ev) => {
            if (ev.target.closest('[data-backup]')) await saveFile();
            if (ev.target.closest('[data-confirm]')) { resetAll(); applyLang(); closeModal(); toast('Прогресс сброшен'); go('today'); }
          });
          return;
        }
        if (e.target.closest('[data-send]')) { sendQR(); return; }
        if (e.target.closest('[data-receive]')) { receiveQR(); return; }
        if (e.target.closest('[data-save]')) { const r = await saveFile(); if (r !== 'cancel') toast('Файл прогресса сохранён'); return; }
        if (e.target.closest('[data-connect]')) {
          const tok = $('#gh-token', root).value.trim();
          if (!tok) { toast('Введите ключ GitHub'); return; }
          try { await gistConnect(tok); toast('Автосинхронизация включена'); rerender(); } catch (err) { toast(`Не получилось: ${err.message}`); }
          return;
        }
        if (e.target.closest('[data-sync]')) { try { const n = await gistSync(); toast(n == null ? 'Нет интернета' : 'Синхронизировано'); rerender(); } catch (err) { toast(`Не получилось: ${err.message}`); } return; }
        if (e.target.closest('[data-unlink]')) { setSetting('gist', null); rerender(); return; }
        if (e.target.closest('[data-link]')) { linkQR(); return; }
        if (e.target.closest('[data-scan-link]')) {
          receiveQR(async (frame) => {
            try {
              if (frame[0] !== 71 || frame[1] !== 75) throw new Error('это не код подключения');
              const { t, g } = JSON.parse(new TextDecoder().decode(frame.slice(2)));
              await gistConnect(t, g); toast('Устройство подключено'); rerender();
            } catch (err) { toast(`Не получилось: ${err.message}`); }
          });
        }
      });
    },
  };
}
