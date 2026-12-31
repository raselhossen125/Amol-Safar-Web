// Streaks, the heatmap, the day/week/month summary and the prayer tracker.
import { tr, digits, formatDate, dateText, textDate, dateRef, ramadanRef, addDays, L10n } from '../core.js';
import { PRAYERS, STATUSES, Repo, percentOf, summarize } from '../data/repo.js';
import { makePeriod, shiftPeriod, buildReport } from '../data/report.js';
import { periodLabel, dayName } from './painter.js';
import { esc, icon, btn } from './dom.js';
import { modeSwitch, dayStrip, dayTitle } from './today.js';

export const todayFor = (ctx) => ctx.model.todayFor(ctx.model.ref);

/** The period around the chosen day. `offset` counts steps away from it. */
export function periodFor(ctx, kind, offset) {
  let period = makePeriod(kind, ctx.model.ref);
  for (let i = 0; i < Math.abs(offset); i++) period = shiftPeriod(period, Math.sign(offset));
  return period;
}

/** Whether a step that way still shows at least one open day. */
export function canShift(ctx, period, by) {
  const next = shiftPeriod(period, by);
  if (next.days[0].key === period.days[0].key) return false;
  return buildReport(ctx.repo, next, todayFor(ctx)).openDays.length > 0;
}

export const pager = (ctx, kindAction, shiftAction, kind, period) => `
  <div class="seg">${[['day', 'Day'], ['week', 'Week'], ['month', 'Month']].map(([id, label]) =>
    btn(kindAction, esc(tr(label)), { v: id, cls: kind === id ? 'on' : '' })).join('')}</div>
  <div class="row between pager">${btn(shiftAction, icon('left'), { v: '-1', cls: 'round', aria: tr('Previous'), disabled: !canShift(ctx, period, -1) })}
    <b>${esc(periodLabel(period))}</b>${btn(shiftAction, icon('right'), { v: '1', cls: 'round', aria: tr('Next'), disabled: !canShift(ctx, period, 1) })}</div>`;

const level = (p) => (p === null || p === 0 ? 0 : p < 34 ? 1 : p < 67 ? 2 : p < 100 ? 3 : 4);

function heatmap(ctx) {
  const { model, repo } = ctx;
  const percentAt = (ref) => {
    const s = summarize(repo.view(ref));
    return s.target ? percentOf(s.done, s.target) : null;
  };
  if (!model.isDaily) {
    const open = new Set(model.openDays);
    return `<div class="heat month">${Array.from({ length: 30 }, (_, i) => i + 1).map((d) => {
      const p = open.has(d) ? percentAt(ramadanRef(model.year, d)) : null;
      return `<button type="button" class="l${level(p)}${d === model.day ? ' on' : ''}" data-a="day" data-v="${d}"${open.has(d) ? '' : ' disabled'}
        title="${esc(tr('Day {day}', { day: d }))} · ${digits(p ?? 0)}%">${digits(d)}</button>`;
    }).join('')}</div>`;
  }
  const today = model.today;
  const first = model.firstDate;
  // Columns are weeks, Saturday at the top.
  const start = addDays(today, -((today.getDay() + 1) % 7) - 7 * 17);
  const cells = [];
  for (let i = 0; i < 18 * 7; i++) {
    const d = addDays(start, i);
    const open = d >= first && d <= today;
    const p = open ? percentAt(dateRef(d)) : null;
    cells.push(`<button type="button" class="l${level(p)}${dateText(d) === dateText(model.date) ? ' on' : ''}" data-a="date" data-v="${dateText(d)}"${open ? '' : ' disabled'}
      title="${esc(formatDate('d MMM yyyy', d))} · ${digits(p ?? 0)}%" aria-label="${esc(formatDate('d MMM yyyy', d))}"></button>`);
  }
  return `<div class="heatscroll" data-end><div class="heat year">${cells.join('')}</div></div>`;
}

const stat = (label, value) => `<div class="stat card"><b>${value}</b><span>${esc(tr(label))}</span></div>`;

function chart(report) {
  const day = report.period.kind === 'day';
  const bars = day
    ? report.days[0].items.map((e) => ({ label: e.title, p: percentOf(e.currentCount, e.target), text: `${digits(e.currentCount)}/${digits(e.target)}` }))
    : report.days.map((d, i) => ({ label: d.ref.isDaily ? (report.period.kind === 'week' ? formatDate('EEE', d.ref.date) : digits(d.ref.date.getDate())) : digits(d.ref.day),
      p: d.percent ?? 0, text: `${dayName(d.ref)} · ${digits(d.percent ?? 0)}%`, key: d.ref, open: d.open }));
  if (!report.totalCount && !report.prayersMarked) return `<p class="empty">${esc(tr('No Zikr recorded in this period.'))}</p>`;
  if (day) {
    return `<div class="hbars">${bars.map((b) => `<div><span>${esc(b.label)}</span><span class="meter"><i style="width:${b.p}%"></i></span><small>${esc(b.text)}</small></div>`).join('')}</div>`;
  }
  return `<div class="vbars n${bars.length}">${bars.map((b) => `<button type="button" title="${esc(b.text)}" aria-label="${esc(b.text)}" data-a="openDay" data-v="${b.key.isDaily ? dateText(b.key.date) : b.key.day}"${b.open ? '' : ' disabled'}>
    <span class="col"><i style="height:${b.p}%"></i></span><small>${esc(b.label)}</small></button>`).join('')}</div>`;
}

export function progressPage(ctx) {
  const { model, repo, ui } = ctx;
  const period = periodFor(ctx, ui.kind, ui.offset);
  const report = buildReport(repo, period, todayFor(ctx));
  const streak = Repo.streaks(repo.activeDates(), model.today);
  return `<div class="page"><h1 class="title">${esc(tr('Progress'))}</h1>${modeSwitch(model)}
    <div class="stats">${stat('Current streak', digits(streak.current))}${stat('Best streak', digits(streak.best))}${stat('Total count', digits(report.totalCount))}
      ${stat('Completion %', `${digits(report.percent)}%`)}${stat('Active days', digits(report.activeDays))}${stat('Full days', digits(report.fullDays))}</div>
    <div class="columns even"><section class="card">${pager(ctx, 'kind', 'shift', ui.kind, period)}${chart(report)}
      ${report.amols.length ? `<div class="table">${report.amols.map((a) => `<div><span>${esc(a.title)}</span><b>${digits(a.count)}</b><small>${digits(a.percent)}%</small></div>`).join('')}</div>` : ''}
      ${btn('go', `${icon('share')} ${esc(tr('Report and share'))}`, { v: 'report', cls: 'btn primary wide' })}</section>
    <section class="card"><h2>${esc(tr('Calendar'))}</h2>${heatmap(ctx)}
      <div class="row between"><span>${esc(dayTitle(model))}</span>${btn('go', `${esc(tr('Open this day'))} ${icon('right')}`, { v: 'today', cls: 'link' })}</div></section></div></div>`;
}

export function prayersPage(ctx) {
  const { model, repo } = ctx;
  let body = `<p class="card empty">${esc(tr('This Ramadan has no open day yet.'))}</p>`;
  if (!model.locked) {
    const day = repo.prayerDay(model.ref);
    const open = model.isDaily ? [] : model.openDays;
    const canBack = model.isDaily ? model.date > model.firstDate : open.indexOf(model.day) > 0;
    const canNext = model.isDaily ? model.date < model.today : open.indexOf(model.day) < open.length - 1;
    const refs = model.isDaily ? Array.from({ length: 30 }, (_, i) => dateRef(addDays(model.today, -i))) : open.map((d) => ramadanRef(model.year, d));
    const days = refs.map((r) => repo.prayerDay(r));
    const count = (s) => days.reduce((n, d) => n + Object.values(d.prayers).filter((v) => v === s).length, 0);
    body = `<div class="row between pager">${btn('prayerStep', icon('left'), { v: '-1', cls: 'round', aria: tr('Previous day'), disabled: !canBack })}
        <b>${esc(dayTitle(model))}</b>${btn('prayerStep', icon('right'), { v: '1', cls: 'round', aria: tr('Next day'), disabled: !canNext })}</div>
      <div class="columns even"><section class="card">${PRAYERS.map(([id, label]) => `<div class="prayer"><b>${esc(tr(label))}</b><div class="seg">
        ${STATUSES.map(([s, name]) => btn('prayer', esc(tr(name)), { v: `${id}:${s}`, cls: day.prayers[id] === s ? `on ${s}` : '' })).join('')}</div></div>`).join('')}
        ${model.isDaily ? '' : `<label class="switch"><span>${esc(tr('Tarawih'))}</span><input type="checkbox" data-c="tarawih"${day.tarawih ? ' checked' : ''}><i></i></label>`}
        <small>${esc(tr('Tap a choice again to clear it.'))}</small></section>
      <section class="card"><h2>${esc(model.isDaily ? tr('Last 30 days') : tr('Ramadan {year}', { year: model.year }))}</h2>
        <div class="stats">${STATUSES.map(([s, name]) => stat(name, digits(count(s)))).join('')}${model.isDaily ? '' : stat('Tarawih', digits(days.filter((d) => d.tarawih).length))}</div>
        <div class="dots">${[...refs].sort((a, b) => (model.isDaily ? a.date - b.date : a.day - b.day)).map((r) => {
          const n = Object.keys(repo.prayerDay(r).prayers).length;
          return `<button type="button" class="l${n ? Math.min(4, Math.max(1, n - 1)) : 0}${r.key === model.ref.key ? ' on' : ''}" data-a="${r.isDaily ? 'date' : 'day'}" data-v="${r.isDaily ? dateText(r.date) : r.day}"
            ${r.isDaily && r.date < model.firstDate ? 'disabled ' : ''}title="${esc(dayName(r))} · ${digits(n)}/${digits(5)}"></button>`;
        }).join('')}</div></section></div>`;
  }
  return `<div class="page"><h1 class="title">${esc(tr('Prayer tracker'))}</h1>${modeSwitch(model)}${model.locked ? '' : dayStrip(model)}${body}</div>`;
}
