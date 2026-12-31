// Reports, the Zikr guide, the assistant and settings.
import { tr, digits, formatDate, dateText, textDate, addDays, ramadanStart, maghrib, placeById, places, L10n } from '../core.js';
import { firstYear, yearCount, appVersion, aiBackendUrl } from '../config.js';
import { buildReport } from '../data/report.js';
import { zikrLibrary } from '../gen/library.js';
import { DESIGNS, designById, renderCanvas, CARD } from './painter.js';
import { imageBlob, pdfBlob, share, download } from './export.js';
import { esc, icon, btn, toast, openLayer, $ } from './dom.js';
import { LAYOUTS, layoutId, modeSwitch } from './today.js';
import { periodFor, pager, todayFor } from './progress.js';

// --- Report ------------------------------------------------------------------

const reportData = (ctx) => buildReport(ctx.repo, periodFor(ctx, ctx.ui.reportKind, ctx.ui.reportOffset), todayFor(ctx));
const designId = (ctx) => designById(ctx.store.local('cardDesign', 'emerald')).id;
const shownName = (ctx) => (ctx.store.local('cardShowsName', true) ? ctx.userName : '');

export function reportPage(ctx) {
  const period = periodFor(ctx, ctx.ui.reportKind, ctx.ui.reportOffset);
  return `<div class="page"><h1 class="title">${esc(tr('Report and share'))}</h1>${modeSwitch(ctx.model)}
    <div class="columns report"><section class="card preview"><canvas id="preview" aria-label="${esc(tr('Report and share'))}" role="img"></canvas></section>
    <section class="card">${pager(ctx, 'reportKind', 'reportShift', ctx.ui.reportKind, period)}
      <label class="switch"><span>${esc(tr('Show my name'))}</span><input type="checkbox" data-c="cardShowsName"${ctx.store.local('cardShowsName', true) ? ' checked' : ''}><i></i></label>
      <span class="label">${esc(tr('Design'))}</span>
      <div class="designs">${DESIGNS.map((d) => btn('design', `<canvas data-thumb="${d.id}"></canvas><span>${esc(tr(d.name))}</span>`, { v: d.id, cls: d.id === designId(ctx) ? 'on' : '' })).join('')}</div>
      <div class="row wrap">${btn('export', `${icon('share')} ${esc(tr('Share'))}`, { v: 'share', cls: 'btn primary' })}
        ${btn('export', `${icon('download')} ${esc(tr('Picture'))}`, { v: 'png', cls: 'btn ghost' })}
        ${btn('export', `${icon('download')} PDF`, { v: 'pdf', cls: 'btn ghost' })}</div></section></div></div>`;
}

/** Draws the preview and the design thumbnails after the page is on screen. */
export async function paintReport(ctx) {
  const report = reportData(ctx);
  const fonts = ['400 40px "Hind Siliguri"', '700 40px "Hind Siliguri"', '40px Amiri'];
  await Promise.all(fonts.map((f) => document.fonts.load(f, 'অআ سبحان Ab'))).catch(() => {});
  const draw = (target, design, width) => {
    if (!target?.isConnected) return;
    const made = renderCanvas(CARD, report, design, { userName: shownName(ctx) }, width);
    target.width = made.width;
    target.height = made.height;
    target.getContext('2d').drawImage(made, 0, 0);
  };
  draw($('#preview'), designById(designId(ctx)), 720);
  for (const d of DESIGNS) {
    await new Promise((r) => setTimeout(r));
    draw($(`[data-thumb="${d.id}"]`), d, 180);
  }
}

export async function exportReport(ctx, how) {
  if (ctx.ui.exporting) return;
  ctx.ui.exporting = true;
  try {
    const report = reportData(ctx);
    const design = designById(designId(ctx));
    const name = `amol-safar-${report.period.kind}-${report.period.days[0].key}`;
    const pdf = how === 'pdf';
    const blob = await (pdf ? pdfBlob : imageBlob)(report, design, shownName(ctx));
    const file = `${name}.${pdf ? 'pdf' : 'png'}`;
    if (how === 'share') {
      if (await share(blob, file) === 'saved') toast(tr('Saved'), file);
    } else {
      download(blob, file);
      toast(tr('Saved'), file);
    }
  } catch (e) {
    console.error(e);
    toast(tr('Something went wrong. Please try again.'), '', true);
  } finally {
    ctx.ui.exporting = false;
  }
}

// --- Zikr guide --------------------------------------------------------------

const local = (z, field) => (L10n.bangla && z.bn ? z.bn[field] : null);

export function libraryList(ctx) {
  const q = ctx.ui.libraryQuery.trim().toLowerCase();
  const found = zikrLibrary.filter((z) => !q || [z.name, z.meaning, z.transliteration, z.bn?.name, z.bn?.meaning, ...z.aliases].some((t) => t?.toLowerCase().includes(q)));
  if (!found.length) return `<p class="empty">${esc(tr('Nothing matches that search.'))}</p>`;
  return found.map((z) => `<button type="button" class="card guide" data-a="about" data-v="${esc(z.name)}"><span><b>${esc(local(z, 'name') ?? z.name)}</b>
    <small>${esc(local(z, 'meaning') ?? z.meaning)}</small></span><span class="arabic" dir="rtl" lang="ar">${esc(z.arabic)}</span></button>`).join('');
}

export function libraryPage(ctx) {
  return `<div class="page"><h1 class="title">${esc(tr('Zikr guide'))}</h1>
    <label class="search">${icon('search')}<input id="lq" data-i="libraryQuery" type="search" autocomplete="off" placeholder="${esc(tr('Search name or meaning'))}" value="${esc(ctx.ui.libraryQuery)}"></label>
    <div id="guide" class="guides">${libraryList(ctx)}</div></div>`;
}

export function openAbout(ctx, z) {
  openLayer(() => {
    const listed = ctx.model.find(z.name);
    const section = (label, text) => (text ? `<h3>${esc(tr(label))}</h3><p>${esc(text)}</p>` : '');
    return `<div class="row between"><h2>${esc(local(z, 'name') ?? z.name)}</h2>${btn('close', icon('close'), { cls: 'round', aria: tr('Close') })}</div>
      <p class="arabic big" dir="rtl" lang="ar">${esc(z.arabic)}</p>
      ${section('Pronunciation', local(z, 'pronunciation') ?? z.transliteration)}
      ${section('Meaning (plain-language)', local(z, 'meaning') ?? z.meaning)}
      ${section('What is narrated (summary)', local(z, 'virtue') ?? z.virtue)}
      ${section('References', z.references.join(' · '))}
      ${ctx.model.locked ? '' : listed ? `<p class="hint">${esc(tr('Already on {day}.', { day: ctx.model.dayLabel }))}</p>`
        : btn('addFromGuide', `${icon('plus')} ${esc(tr('Add to selected day'))}`, { v: z.name, cls: 'btn primary wide' })}`;
  });
}

// --- Assistant ---------------------------------------------------------------

const SUGGESTIONS = ['What does Subhanallahi wa bihamdihi mean?', 'Suggest a simple morning Zikr routine',
  'What Zikr can I read before sleeping?', 'How can I stay consistent after Ramadan?'];

export class Chat {
  constructor(store, onChange) {
    this.store = store;
    this.onChange = onChange;
    this.generation = 0;
    this.sending = false;
    this.error = null;
  }
  get configured() { return !!aiBackendUrl; }
  get messages() {
    try {
      const list = JSON.parse(this.store.local('chat', '') || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }
  #keep(list) { this.store.setLocal('chat', JSON.stringify(list.slice(-60))); }
  get unanswered() { return !this.sending && this.messages.at(-1)?.role === 'user'; }

  async send(text) {
    const content = text.trim().slice(0, 1000);
    if (!content || this.sending || !this.configured) return;
    const list = this.messages;
    if (this.unanswered) list.pop();
    this.#keep([...list, { role: 'user', content }]);
    await this.request();
  }

  async request() {
    const generation = this.generation;
    this.sending = true;
    this.error = null;
    this.onChange();
    let reply = null, error = null;
    try {
      let history = this.messages.slice(-12);
      while (history.length && history[0].role !== 'user') history = history.slice(1);
      const response = await fetch(`${aiBackendUrl.replace(/\/+$/, '')}/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }), signal: AbortSignal.timeout(45000),
      });
      if (response.status === 429) error = 'Too many questions just now. Wait a minute and try again.';
      else if (!response.ok) error = 'The assistant is unavailable. Please try again later.';
      else reply = String((await response.json()).reply ?? '').trim() || null;
      if (!reply) error ??= 'The assistant is unavailable. Please try again later.';
    } catch (e) {
      error = e.name === 'TimeoutError' ? 'The answer took too long. Please try again.' : 'No connection. Check your internet and try again.';
    }
    if (generation !== this.generation) return;
    if (reply) this.#keep([...this.messages, { role: 'assistant', content: reply }]);
    this.sending = false;
    this.error = error;
    this.onChange();
  }

  clear() {
    this.generation++;
    this.sending = false;
    this.error = null;
    this.store.setLocal('chat', '');
    this.onChange();
  }
}

export function assistantPage(ctx) {
  const { chat } = ctx;
  if (!chat.configured) {
    return `<div class="page narrow"><h1 class="title">${esc(tr('Assistant'))}</h1><div class="card empty">${icon('chat', 'xl')}
      <p>${esc(tr('The assistant is not available in this version yet. The Zikr guide works offline, with meanings and sources.'))}</p>
      ${btn('go', `${icon('book')} ${esc(tr('Open Zikr guide'))}`, { v: 'library', cls: 'btn primary' })}</div></div>`;
  }
  const messages = chat.messages;
  return `<div class="page narrow chat"><div class="row between"><h1 class="title">${esc(tr('Assistant'))}</h1>
      ${messages.length ? btn('clearChat', icon('trash'), { cls: 'round', aria: tr('Clear chat') }) : ''}</div>
    <p class="hint">${esc(tr('AI can be wrong. Check references, and ask a qualified scholar for rulings. Questions are sent online to be answered.'))}</p>
    <div class="messages" aria-live="polite">${messages.length ? messages.map((m, i) => `<div class="msg ${m.role === 'user' ? 'me' : 'bot'}"><p>${esc(m.content)}</p>
      ${m.role === 'user' ? '' : btn('copyAnswer', icon('copy'), { v: i, cls: 'round small', aria: tr('Copy answer') })}</div>`).join('')
      : `<p class="empty">${esc(tr('Ask about Zikr and daily practice.'))}</p><div class="quick">${SUGGESTIONS.map((s) => btn('ask', esc(tr(s)), { v: s, cls: 'chip' })).join('')}</div>`}
      ${chat.sending ? `<div class="msg bot"><p class="typing">${esc(tr('Thinking'))}…</p></div>` : ''}
      ${chat.error || chat.unanswered ? `<p class="error">${esc(tr(chat.error ?? 'This question was not answered.'))} ${btn('retry', esc(tr('Retry')), { cls: 'link' })}</p>` : ''}</div>
    <form class="ask" data-f="ask"><input id="question" name="q" data-i="draft" maxlength="1000" autocomplete="off" aria-label="${esc(tr('Your question'))}" placeholder="${esc(tr('Your question'))}" value="${esc(ctx.ui.draft)}">
      <button class="btn primary" type="submit" aria-label="${esc(tr('Send'))}"${chat.sending ? ' disabled' : ''}>${icon('send')}</button></form></div>`;
}

// --- Settings ----------------------------------------------------------------

const toggle = (label, key, value) => `<label class="switch"><span>${esc(tr(label))}</span><input type="checkbox" data-c="${key}"${value ? ' checked' : ''}><i></i></label>`;
const select = (label, key, options, value) => `<label class="field"><span>${esc(tr(label))}</span><select data-s="${key}">${options.map(([v, text]) =>
  `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
const card = (title, body) => `<section class="card"><h2>${esc(tr(title))}</h2>${body}</section>`;

function syncText(ctx) {
  const { account } = ctx;
  if (account.syncing) return tr('Syncing…');
  if (account.failed) return tr('Could not sync. It will be tried again.');
  if (account.engine.hasUnsynced) return tr('Changes waiting to upload');
  const last = account.engine.lastSync;
  if (!last) return tr('Not synced yet');
  const when = new Date(last);
  return tr('Synced {time}', { time: `${formatDate('d MMM', when)} ${formatDate('h:mm a', when)}` });
}

export function settingsPage(ctx) {
  const { model, store, account } = ctx;
  const user = account.user;
  const starts = ramadanStart(store, model.year);
  const place = placeById(store.local('place', 'dhaka'));
  const theme = store.local('themeMode', 'system');
  const language = L10n.bangla ? 'bn' : 'en';
  const accountCard = card('Account', `<div class="who">${user?.photo ? `<img src="${esc(user.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="avatar">${esc((ctx.userName || user?.email || '?')[0].toUpperCase())}</span>`}
      <div><b>${esc(ctx.userName)}</b><small>${esc(user?.email ?? '')}</small></div></div>
    <p class="hint">${icon('cloud')} ${esc(syncText(ctx))}</p>
    <div class="row wrap">${btn('sync', `${icon('repeat')} ${esc(tr('Sync now'))}`, { cls: 'btn ghost', disabled: account.syncing })}
      ${btn('signOut', `${icon('logout')} ${esc(tr('Sign out'))}`, { cls: 'btn ghost' })}
      ${btn('deleteAccount', `${icon('trash')} ${esc(tr('Delete account'))}`, { cls: 'btn ghost danger' })}</div>`);
  const calendar = card('Calendar', `${toggle('Ramadan mode', 'ramadan', !model.isDaily)}<p class="hint">${esc(tr('Off: a daily list for the whole year'))}</p>
    ${select('Ramadan year', 'year', Array.from({ length: yearCount }, (_, i) => [firstYear + i, digits(firstYear + i)]), model.year)}
    <label class="field"><span>${esc(tr('First day of Ramadan'))}</span><input type="date" data-s="ramadanStart" value="${dateText(starts)}"></label>
    ${select('Maghrib place', 'place', places.map((p) => [p[0], tr(p[1])]), place[0])}
    <p class="hint">${esc(tr('{place}: Maghrib today {time}. A Ramadan day starts then.', { place: tr(place[1]), time: formatDate('h:mm a', maghrib(store, model.today)) }))}</p>`);
  const look = card('Appearance', `${select('Language', 'language', [['en', 'English'], ['bn', 'বাংলা']], language)}
    ${select('Appearance', 'themeMode', [['system', tr('System')], ['light', tr('Light')], ['dark', tr('Dark')]], theme)}
    <span class="label">${esc(tr('Home page design'))}</span><div class="layouts">${LAYOUTS.map(([id, name]) =>
      btn('layout', `<i class="mini ${id}"><u></u><u></u><u></u><u></u></i><span>${esc(tr(name))}</span>`, { v: id, cls: id === layoutId(store) ? 'on' : '' })).join('')}</div>
    ${btn('go', `${icon('share')} ${esc(tr('Report and share'))}`, { v: 'report', cls: 'btn ghost wide' })}`);
  const counting = card('Counting', `${'vibrate' in navigator ? toggle('Haptic feedback', 'haptics', store.local('haptics', true)) : ''}
    ${toggle('Ask before reset', 'confirmReset', store.local('confirmReset', true))}${toggle('Show Arabic on the counter', 'showArabic', ctx.showArabic)}
    ${select('Milestone alert', 'milestone', [['off', tr('Off')], ['tasbih33', tr('Every 33 (three tasbih)')], ['all33', tr('Every 33 (all Zikr)')], ['all100', tr('Every 100 (all Zikr)')]], store.local('milestone', 'tasbih33'))}`);
  const reminders = card('Notifications', `<p class="hint">${esc(tr('A web page cannot remind you while it is closed. Add the times to your phone calendar instead.'))}</p>
    ${[['morning', 'Morning reminder', '06:00'], ['evening', 'Evening reminder', '18:00']].map(([slot, label, at]) =>
      `<div class="field"><span>${esc(tr(label))}</span><input type="time" data-s="rem_${slot}" value="${esc(store.local(`rem_${slot}`, at))}">${btn('calendarFile', `${icon('bell')} ${esc(tr('Add to calendar'))}`, { v: slot, cls: 'btn ghost' })}</div>`).join('')}`);
  const data = card('Data', `<div class="row wrap">${btn('resetYear', `${icon('reset')} ${esc(tr('Reset Ramadan year counts'))}`, { cls: 'btn ghost danger' })}
    ${store.local('safetySnapshot', '') ? btn('undoReset', `${icon('undo')} ${esc(tr('Undo last reset'))}`, { cls: 'btn ghost' }) : ''}</div>`);
  const about = card('About', `${ctx.installable ? btn('install', `${icon('download')} ${esc(tr('Install on this device'))}`, { cls: 'btn primary wide' }) : ''}
    <p>${esc(tr('A daily Zikr tracker for Ramadan and the whole year. Your data is saved on this device and in your account. Targets are personal goals, not religious requirements.'))}</p>
    <small>${esc(tr('Version {v}', { v: appVersion }))}</small>`);
  return `<div class="page"><h1 class="title">${esc(tr('Settings'))}</h1><div class="settings">${accountCard}${look}${calendar}${counting}${reminders}${data}${about}</div></div>`;
}

/** A calendar file with a daily repeating reminder. */
export function calendarFile(ctx, slot) {
  const [h, m] = ctx.store.local(`rem_${slot}`, slot === 'morning' ? '06:00' : '18:00').split(':');
  const d = ctx.model.today;
  const stamp = `${dateText(d).replaceAll('-', '')}T${h}${m}00`;
  const title = tr(slot === 'morning' ? 'Morning Zikr' : 'Evening Zikr');
  const url = location.href.split('#')[0];
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Amol Safar//Web//EN', 'BEGIN:VEVENT', `UID:${slot}@amol-safar`,
    `DTSTAMP:${stamp}`, `DTSTART:${stamp}`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY', `SUMMARY:${title}`, `DESCRIPTION:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${title}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  download(new Blob([text], { type: 'text/calendar' }), `amol-safar-${slot}.ics`);
}
