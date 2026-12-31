// The figures of a day, a week or a month, from stored data only.
import { dateRef, ramadanRef, addDays } from '../core.js';
import { summarize, percentOf } from './repo.js';

export function makePeriod(kind, anchor) {
  let days;
  if (anchor.isDaily) {
    const d = anchor.date;
    if (kind === 'day') days = [anchor];
    else if (kind === 'week') {
      // Daily weeks run Saturday to Friday.
      const back = (d.getDay() + 1) % 7;
      days = Array.from({ length: 7 }, (_, i) => dateRef(addDays(d, i - back)));
    } else {
      const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      days = Array.from({ length: n }, (_, i) => dateRef(new Date(d.getFullYear(), d.getMonth(), i + 1)));
    }
  } else {
    const from = kind === 'day' ? anchor.day : kind === 'week' ? Math.floor((anchor.day - 1) / 7) * 7 + 1 : 1;
    const to = kind === 'day' ? anchor.day : kind === 'week' ? Math.min(30, from + 6) : 30;
    days = Array.from({ length: to - from + 1 }, (_, i) => ramadanRef(anchor.year, from + i));
  }
  return { kind, anchor, days };
}

export function shiftPeriod(period, by) {
  const { kind, anchor: a, days } = period;
  if (!a.isDaily) {
    if (kind === 'month') return makePeriod(kind, ramadanRef(a.year + by, 1));
    const from = days[0].day + (kind === 'week' ? 7 : 1) * by;
    return makePeriod(kind, ramadanRef(a.year, Math.max(1, Math.min(30, from))));
  }
  const d = a.date;
  const next = kind === 'month'
    ? new Date(d.getFullYear(), d.getMonth() + by, 1)
    : addDays(d, (kind === 'week' ? 7 : 1) * by);
  return makePeriod(kind, dateRef(next));
}

export function buildReport(repo, period, today) {
  const { anchor } = period;
  const first = repo.firstDay(today);
  const open = anchor.isDaily ? [] : repo.openRamadanDays(anchor.year, today);
  const amols = new Map();
  const days = period.days.map((ref) => {
    const isOpen = ref.isDaily ? ref.date >= first && ref.date <= today : open.includes(ref.day);
    const items = isOpen ? repo.view(ref) : [];
    for (const e of items) {
      const a = amols.get(e.title) ?? { title: e.title, arabic: '', count: 0, done: 0, target: 0, days: 0 };
      amols.set(e.title, a);
      if (e.arabic) a.arabic = e.arabic;
      a.count += e.currentCount;
      a.done += Math.max(0, Math.min(e.currentCount, Math.max(0, e.target)));
      a.target += e.target;
      a.days++;
    }
    const summary = summarize(items);
    const prayers = isOpen ? repo.prayerDay(ref) : { prayers: {}, tarawih: false };
    const percent = items.length && summary.target > 0 ? percentOf(summary.done, summary.target) : null;
    return { ref, open: isOpen, items, summary, prayers, percent };
  });
  const sum = (f) => days.reduce((s, d) => s + f(d), 0);
  const openDays = days.filter((d) => d.open);
  const total = sum((d) => d.summary.count);
  const list = [...amols.values()].map((a) => ({ ...a, percent: percentOf(a.done, a.target) }));
  list.sort((a, b) => b.count - a.count);
  const marked = sum((d) => Object.keys(d.prayers.prayers).length);
  return {
    period, days, amols: list, openDays,
    totalCount: total,
    totalTarget: sum((d) => d.summary.target),
    percent: percentOf(sum((d) => d.summary.done), sum((d) => d.summary.target)),
    activeDays: days.filter((d) => d.summary.count > 0).length,
    fullDays: days.filter((d) => d.percent === 100).length,
    averageCount: openDays.length ? Math.round(total / openDays.length) : 0,
    prayerCount: (s) => sum((d) => Object.values(d.prayers.prayers).filter((v) => v === s).length),
    prayersMarked: marked,
    tarawih: days.filter((d) => d.prayers.tarawih).length,
  };
}
