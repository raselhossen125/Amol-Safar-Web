// The home screen: the day, its prayers and its Zikr list, the counter and the form.
import { tr, digits, formatDate, dateText, parseCount, addDays, ramadanStart, placeById, maghrib, L10n } from '../core.js';
import { PRAYERS, STATUSES, Repo, percentOf } from '../data/repo.js';
import { zikrLibrary } from '../gen/library.js';
import { esc, icon, btn, openLayer, closeLayer, confirmDialog, toast, $ } from './dom.js';

export const LAYOUTS = [
  ['classic', 'Classic'], ['compact', 'Compact list'], ['grid', 'Grid'], ['rings', 'Rings'], ['tiles', 'Colour tiles'],
  ['focus', 'Big buttons'], ['timeline', 'Timeline'], ['beads', 'Tasbih beads'], ['minimal', 'Minimal'], ['fill', 'Filling cards'],
];
export const HEADERS = { classic: 'arch', compact: 'bar', grid: 'card', rings: 'card', tiles: 'arch', focus: 'card', timeline: 'bar', beads: 'arch', minimal: 'bar', fill: 'card' };

const ratio = (e) => (e.target ? Math.min(1, e.currentCount / e.target) : 0);

export function ring(progress, size, inner, cls = '') {
  const r = 44, c = 2 * Math.PI * r;
  return `<span class="ring ${cls}" style="--s:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="${r}"/>
    <circle class="bar" cx="50" cy="50" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - progress)}"/></svg><span class="mid">${inner}</span></span>`;
}

const counts = (e) => `${digits(e.currentCount)}<small> / ${digits(e.target)}</small>`;
const arabicLine = (ctx, e) => (ctx.showArabic && e.arabic ? `<span class="arabic" dir="rtl" lang="ar">${esc(e.arabic)}</span>` : '');
const open = (e, cls, body) => `<button type="button" class="${cls}${e.isCompleted ? ' done' : ''}" data-a="open" data-v="${esc(e.title)}">${body}</button>`;
const plus = (e) => `<button type="button" class="plus" data-a="count" data-v="${esc(e.title)}" aria-label="${esc(tr('Count once'))}">${icon(e.isCompleted ? 'check' : 'plus')}</button>`;
const bar = (p) => `<span class="meter"><i style="width:${p * 100}%"></i></span>`;

// Ten ways to show the same list. Every one opens the counter and counts.
const ITEMS = {
  classic: (ctx, e) => `<div class="item card">${open(e, 'main', `${ring(ratio(e), 54, e.isCompleted ? icon('check') : `${digits(Math.round(ratio(e) * 100))}%`)}
    <span class="text"><b>${esc(e.title)}</b>${arabicLine(ctx, e)}<span class="num">${counts(e)}</span></span>`)}${plus(e)}</div>`,
  compact: (ctx, e) => `<div class="item line">${open(e, 'main', `<span class="text"><b>${esc(e.title)}</b></span><span class="num">${counts(e)}</span>${bar(ratio(e))}`)}${plus(e)}</div>`,
  grid: (ctx, e) => `<div class="item cell card">${open(e, 'main', `<b>${esc(e.title)}</b>${arabicLine(ctx, e)}<span class="big">${digits(e.currentCount)}</span><small>/ ${digits(e.target)}</small>${bar(ratio(e))}`)}${plus(e)}</div>`,
  rings: (ctx, e) => `<div class="item round">${open(e, 'main', `${ring(ratio(e), 112, `<b>${digits(e.currentCount)}</b><small>/ ${digits(e.target)}</small>`)}<span class="name">${esc(e.title)}</span>`)}${plus(e)}</div>`,
  tiles: (ctx, e, i) => `<div class="item tile t${i % 6}">${open(e, 'main', `<b>${esc(e.title)}</b>${arabicLine(ctx, e)}<span class="big">${digits(e.currentCount)}</span><small>/ ${digits(e.target)}</small>${bar(ratio(e))}`)}${plus(e)}</div>`,
  focus: (ctx, e) => `<div class="item focus card">${open(e, 'main', `<b>${esc(e.title)}</b>${arabicLine(ctx, e)}<span class="num">${counts(e)}</span>${bar(ratio(e))}`)}
    <button type="button" class="tap" data-a="count" data-v="${esc(e.title)}">${icon('plus')} ${esc(tr('Count once'))}</button></div>`,
  timeline: (ctx, e) => `<div class="item step${e.isCompleted ? ' done' : ''}"><span class="dot">${e.isCompleted ? icon('check') : ''}</span><div class="card">${open(e, 'main', `<span class="text"><b>${esc(e.title)}</b>${arabicLine(ctx, e)}<span class="num">${counts(e)}</span></span>`)}${plus(e)}</div></div>`,
  beads: (ctx, e) => {
    const n = 20, on = Math.floor(ratio(e) * n);
    return `<div class="item card beadrow">${open(e, 'main', `<span class="text"><b>${esc(e.title)}</b>${arabicLine(ctx, e)}<span class="beads">${Array.from({ length: n }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span><span class="num">${counts(e)}</span></span>`)}${plus(e)}</div>`;
  },
  minimal: (ctx, e) => `<div class="item bare">${open(e, 'main', `<span class="text"><b>${esc(e.title)}</b>${arabicLine(ctx, e)}</span><span class="num">${counts(e)}</span>`)}${plus(e)}</div>`,
  fill: (ctx, e) => `<div class="item card filling" style="--p:${ratio(e) * 100}%">${open(e, 'main', `<span class="text"><b>${esc(e.title)}</b>${arabicLine(ctx, e)}<span class="num">${counts(e)}</span></span><span class="pc">${digits(Math.round(ratio(e) * 100))}%</span>`)}${plus(e)}</div>`,
};

export const layoutId = (store) => {
  const id = store.local('homeLayout', 'classic');
  return ITEMS[id] ? id : 'classic';
};

export function modeSwitch(model) {
  return `<div class="seg mode" role="group">${btn('mode', `${icon('sun')} ${esc(tr('Daily'))}`, { v: 'daily', cls: model.isDaily ? 'on' : '' })}
    ${btn('mode', `${icon('moon')} ${esc(tr('Ramadan'))}`, { v: 'ramadan', cls: model.isDaily ? '' : 'on' })}</div>`;
}

export function dayStrip(model) {
  if (!model.isDaily) {
    const openDays = new Set(model.openDays);
    return `<div class="strip" data-strip>${Array.from({ length: 30 }, (_, i) => i + 1).map((d) => `<button type="button" class="pill${d === model.day ? ' on' : ''}" data-a="day" data-v="${d}"${openDays.has(d) ? '' : ' disabled'}>
      <small>${esc(tr('Day'))}</small><b>${digits(d)}</b></button>`).join('')}</div>`;
  }
  const selected = dateText(model.date);
  return `<div class="strip" data-strip>${btn('pickDate', icon('calendar'), { cls: 'pill square', aria: tr('Pick a date') })}
    ${model.stripDates().map((d) => `<button type="button" class="pill${dateText(d) === selected ? ' on' : ''}" data-a="date" data-v="${dateText(d)}">
      <small>${esc(formatDate('EEE', d))}</small><b>${digits(d.getDate())}</b></button>`).join('')}</div>`;
}

export function dayTitle(model) {
  if (model.isDaily) return formatDate('EEEE, d MMMM yyyy', model.date);
  const date = addDays(ramadanStart(model.store, model.year), model.day - 1);
  return `${tr('Ramadan {year}', { year: model.year })} · ${tr('Day {day}', { day: model.day })} · ${formatDate('d MMM', date)}`;
}

function header(ctx, layout) {
  const { model } = ctx;
  const s = model.summary;
  const percent = percentOf(s.done, s.target);
  const streak = Repo.streaks(ctx.repo.activeDates(), model.today).current;
  const line = !s.items ? tr('Add the Zikr you want to do and set a target.')
    : s.completed === s.items ? tr('Every goal is done, Alhamdulillah') : tr('Goals left: {n}', { n: s.items - s.completed });
  const name = ctx.userName.split(' ')[0];
  const maghribLine = model.isDaily ? '' : (() => {
    const place = placeById(model.store.local('place', 'dhaka'));
    return `<span class="chip">${icon('sunset')} ${esc(tr(place[1]))} · ${esc(tr('Maghrib'))} ${esc(formatDate('h:mm a', maghrib(model.store, model.today)))}</span>`;
  })();
  return `<header class="hero ${HEADERS[layout]}">
    <div class="hello"><div><small>${esc(tr('Assalamu alaikum'))}${name ? `, ${esc(name)}` : ''}</small><h1>${esc(dayTitle(model))}</h1></div>
      ${ring(model.progress, 86, `<b>${digits(percent)}%</b>`, 'gold')}</div>
    <p>${esc(line)}</p>
    <div class="chips"><span class="chip">${icon('check')} ${esc(tr('{done} of {total} goals', { done: s.completed, total: s.items }))}</span>
      <span class="chip">${icon('repeat')} ${esc(tr('Total count'))}: ${digits(s.count)}</span>
      ${streak > 1 ? `<span class="chip">${icon('star')} ${esc(tr('{n}-day streak. Keep it going.', { n: streak }))}</span>` : ''}${maghribLine}</div>
  </header>`;
}

function prayerCard(ctx) {
  const { model, repo } = ctx;
  if (model.locked) return '';
  const day = repo.prayerDay(model.ref);
  const done = Object.keys(day.prayers).length;
  return `<section class="card prayers-mini"><div class="row between"><b>${esc(tr('Prayers'))} · ${esc(tr('{done} of {total} done', { done, total: 5 }))}</b>
    ${btn('go', `${esc(tr('Prayer tracker'))} ${icon('right')}`, { v: 'prayers', cls: 'link' })}</div>
    <div class="five">${PRAYERS.map(([id, label]) => btn('cyclePrayer', `<i>${day.prayers[id] ? icon('check') : ''}</i><span>${esc(tr(label))}</span>
      <small>${day.prayers[id] ? esc(tr(STATUSES.find((s) => s[0] === day.prayers[id])[1])) : '—'}</small>`, { v: id, cls: day.prayers[id] ? `on ${day.prayers[id]}` : '' })).join('')}</div></section>`;
}

export function todayList(ctx) {
  const { model, ui } = ctx;
  const layout = layoutId(ctx.store);
  const query = ui.query.trim().toLowerCase();
  const favorites = new Set(model.favorites);
  const list = model.items.filter((e) =>
    (ui.filter === 'all' || (ui.filter === 'remaining' && !e.isCompleted) || (ui.filter === 'done' && e.isCompleted) ||
      (ui.filter === 'favorites' && favorites.has(e.title))) &&
    (!query || e.title.toLowerCase().includes(query) || e.arabic.includes(query)));
  if (!list.length) {
    const text = query ? tr('No Zikr matches your search.') : ui.filter === 'favorites' ? tr('No favorites here. Open a Zikr and tap the star to add it.')
      : ui.filter === 'done' ? tr('Nothing completed yet for this day.') : tr('MashaAllah, everything is complete.');
    return `<p class="empty">${esc(text)}</p>`;
  }
  return `<div class="list ${layout}">${list.map((e, i) => ITEMS[layout]({ showArabic: ctx.showArabic }, e, i)).join('')}</div>`;
}

export function todayPage(ctx) {
  const { model, ui } = ctx;
  const layout = layoutId(ctx.store);
  let body;
  if (model.locked) {
    const starts = ramadanStart(ctx.store, model.year);
    body = `<div class="card empty">${icon('moon', 'xl')}<h2>${esc(tr(starts > model.ramadanToday ? 'Ramadan {year} has not started yet' : 'No open day in Ramadan {year}', { year: model.year }))}</h2>
      <p>${esc(tr('First day: {date} (estimated). Change it to match the moon sighting.', { date: formatDate('d MMMM yyyy', starts) }))}</p>
      <div class="row center">${btn('startDate', esc(tr('Change first date')), { cls: 'btn primary' })}${btn('mode', esc(tr('Go to Daily')), { v: 'daily', cls: 'btn ghost' })}</div></div>`;
  } else if (!model.items.length) {
    const previous = model.previousDay;
    body = `<div class="card empty">${icon('repeat', 'xl')}<h2>${esc(tr('No Zikr added for this day yet'))}</h2>
      <p>${esc(tr(previous ? 'Would you like to add the Zikr of an earlier day?' : 'Add the Zikr you want to do and set a target.'))}</p>
      <div class="row center">${btn('add', `${icon('plus')} ${esc(tr('Add new Zikr'))}`, { cls: 'btn primary' })}
      ${previous ? btn('copyPrevious', `${icon('copy')} ${esc(tr('Add Previous Day\'s Amol'))}`, { cls: 'btn ghost' }) : ''}</div></div>`;
  } else {
    const filters = [['all', 'All'], ['remaining', 'Remaining'], ['done', 'Completed'], ['favorites', 'Favorites']];
    const favorites = model.items.filter((e) => model.favorites.includes(e.title));
    body = `${favorites.length ? `<div class="quick">${favorites.map((e) => btn('count', `${icon('star')} ${esc(e.title)} <b>${digits(e.currentCount)}</b>`, { v: e.title, cls: 'chip' })).join('')}</div>` : ''}
      <div class="tools"><div class="seg filters">${filters.map(([id, label]) => btn('filter', esc(tr(label)), { v: id, cls: ui.filter === id ? 'on' : '' })).join('')}</div>
      <label class="search">${icon('search')}<input id="q" data-i="query" type="search" autocomplete="off" placeholder="${esc(tr('Search Zikr'))}" value="${esc(ui.query)}"></label></div>
      <div id="list">${todayList(ctx)}</div>`;
  }
  return `<div class="today">${header(ctx, layout)}${modeSwitch(model)}${dayStrip(model)}
    <div class="columns"><aside>${prayerCard(ctx)}<div class="shortcuts">${btn('go', `${icon('book')}<span>${esc(tr('Zikr guide'))}</span>`, { v: 'library', cls: 'card' })}
      ${btn('go', `${icon('share')}<span>${esc(tr('Report and share'))}</span>`, { v: 'report', cls: 'card' })}</div></aside>
    <section class="main">${body}${model.locked ? '' : btn('add', `${icon('plus')} <span>${esc(tr('Add Zikr'))}</span>`, { cls: 'fab' })}</section></div></div>`;
}

// --- The counter -------------------------------------------------------------

export const libraryEntry = (title) => zikrLibrary.find((z) =>
  [z.name, ...z.aliases].some((n) => n.toLowerCase() === title.trim().toLowerCase()));

export function openCounter(ctx, title) {
  const { model } = ctx;
  if (!model.find(title)) return;
  ctx.ui.counter = title;
  openLayer(() => {
    const t = ctx.ui.counter;
    const e = model.find(t);
    if (!e) return null;
    const left = e.target - e.currentCount;
    const favorite = model.favorites.includes(t);
    return `<div class="counter">
      <div class="row between">${btn('favorite', icon('star'), { v: t, cls: `round${favorite ? ' on' : ''}`, aria: tr(favorite ? 'Remove from favorites' : 'Add to favorites') })}
        <small>${esc(dayTitle(model))}</small>${btn('close', icon('close'), { cls: 'round', aria: tr('Close') })}</div>
      <h2>${esc(t)}</h2>${ctx.showArabic && e.arabic ? `<p class="arabic big" dir="rtl" lang="ar">${esc(e.arabic)}</p>` : ''}
      <button type="button" class="dial${e.isCompleted ? ' done' : ''}" data-a="count" data-v="${esc(t)}" aria-label="${esc(tr('Count. {count} of {target}', { count: e.currentCount, target: e.target }))}">
        ${ring(ratio(e), 240, `<b>${digits(e.currentCount)}</b><small>/ ${digits(e.target)}</small><em>${esc(tr('TAP TO COUNT'))}</em>`, 'gold')}</button>
      <p class="status">${esc(left > 0 ? tr('{n} remaining', { n: left }) : tr('Target reached, alhamdulillah'))}</p>
      <div class="row center wrap">${btn('undo', `${icon('undo')} ${esc(tr('Undo'))}`, { v: t, cls: 'btn ghost', disabled: !model.canUndo(t) })}
        ${btn('reset', `${icon('reset')} ${esc(tr('Reset'))}`, { v: t, cls: 'btn ghost', disabled: !e.currentCount })}
        ${btn('edit', `${icon('edit')} ${esc(tr('Edit'))}`, { v: t, cls: 'btn ghost' })}
        ${libraryEntry(t) ? btn('about', `${icon('info')} ${esc(tr('Meaning and source'))}`, { v: t, cls: 'btn ghost' }) : ''}
        ${btn('delete', `${icon('trash')} ${esc(tr('Delete'))}`, { v: t, cls: 'btn ghost danger', disabled: e.currentCount > 0 })}</div>
      ${e.currentCount > 0 ? `<p class="hint">${esc(tr('Reset the count to delete this Zikr.'))}</p>` : ''}</div>`;
  }, { onClose: () => { ctx.ui.counter = null; } });
}

export async function resetCount(ctx, title) {
  if (ctx.store.local('confirmReset', true) &&
      !await confirmDialog(tr('Reset count?'), tr('The count for "{name}" returns to zero. You can undo it.', { name: title }), tr('Reset'))) return;
  ctx.model.resetCount(title);
}

export async function deleteZikr(ctx, title) {
  if (!await confirmDialog(tr('Delete Zikr?'), tr('Remove "{name}" from this day only? Other days are not changed.', { name: title }), tr('Delete'), { danger: true })) return;
  // The counter closes itself once its Zikr is gone.
  ctx.model.remove(title);
}

// --- Add and edit ------------------------------------------------------------

const ENGLISH = /^[\x20-\x7E‘’“”]+$/;

export function openForm(ctx, title = null) {
  const { model } = ctx;
  const old = title === null ? null : model.find(title);
  if (model.locked || (title !== null && !old)) return;
  const listed = new Set(model.items.map((e) => e.title.toLowerCase()));
  const picks = old ? [] : zikrLibrary.filter((z) => !listed.has(z.name.toLowerCase()));
  const layer = openLayer(() => `<form class="form" novalidate>
    <div class="row between"><h2>${esc(tr(old ? 'Edit Zikr' : 'Add Zikr'))}</h2>${btn('close', icon('close'), { cls: 'round', aria: tr('Close') })}</div>
    <small>${esc(tr('Only for {day}', { day: model.dayLabel }))}</small>
    ${picks.length ? `<span class="label">${esc(tr('Quick pick'))}</span><div class="quick">${picks.map((z) => `<button type="button" class="chip" data-pick="${esc(z.name)}">${esc(z.name)}</button>`).join('')}</div>` : ''}
    <label>${esc(tr('Name in English (required)'))}<input name="name" maxlength="80" autocomplete="off" value="${esc(old?.title ?? '')}"></label>
    <label>${esc(tr('Arabic text (optional)'))}<textarea name="arabic" rows="2" maxlength="500" dir="rtl" lang="ar">${esc(old?.arabic ?? '')}</textarea></label>
    <label>${esc(tr('Daily target'))}<input name="target" inputmode="numeric" maxlength="7" value="${old?.target ?? 100}"></label>
    <div class="quick">${[33, 100, 200, 500, 1000].map((n) => `<button type="button" class="chip" data-target="${n}">${digits(n)}</button>`).join('')}</div>
    <p class="error" role="alert"></p>
    <button class="btn primary wide" type="submit">${esc(tr(old ? 'Save' : 'Add'))}</button></form>`);
  layer.static = true;
  const form = $('form', layer.el);
  form.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-pick]')?.dataset.pick;
    if (pick) {
      const z = zikrLibrary.find((x) => x.name === pick);
      form.elements.name.value = z.name;
      form.elements.arabic.value = z.arabic;
      form.elements.target.value = z.target;
    }
    const target = e.target.closest('[data-target]')?.dataset.target;
    if (target) form.elements.target.value = target;
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    const target = parseCount(form.elements.target.value);
    const arabic = form.elements.arabic.value.trim();
    const problem = !name ? 'A name is required.' : !ENGLISH.test(name) || !/[A-Za-z]/.test(name) ? 'Write the name in English.'
      : !target ? 'Enter a target above zero.'
      : model.items.some((i) => i.title !== title && i.title.toLowerCase() === name.toLowerCase()) ? 'This Zikr is already on this list.' : null;
    if (problem) {
      $('.error', form).textContent = tr(problem);
      return;
    }
    if (old) {
      // The counter behind the form is redrawn by the edit, so it needs the new name first.
      const counting = ctx.ui.counter === title;
      if (counting) ctx.ui.counter = name;
      if (!model.edit(title, name, target, arabic)) {
        if (counting) ctx.ui.counter = title;
        return;
      }
    } else if (!model.add(name, target, arabic)) return;
    closeLayer(layer);
    ctx.refresh();
    if (!old) toast(tr('Zikr added'), name);
  });
}

export async function askCopy(ctx, force = false) {
  const { model } = ctx;
  const from = model.previousDay;
  if (!from || (!force && !model.shouldAskCopy)) return;
  const to = model.ref.key;
  if (!force) ctx.store.set(`askedCopy_${to}`, true);
  const day = from.isDaily ? formatDate('d MMM', from.date) : tr('Day {day}', { day: from.day });
  if (!force) {
    const yes = await confirmDialog(tr('Keep the earlier Zikr for this day?'),
      tr('{n} Zikr from {day} will be added with their targets. Counts start at zero.', { n: ctx.repo.view(from).length, day }), tr('Yes'), { cancel: 'No' });
    if (!yes || model.ref.key !== to) return;
  }
  model.copyFrom(from);
}
