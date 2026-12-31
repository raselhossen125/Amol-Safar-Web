// All reading and writing of Zikr data. Every day holds its own list.
import { dateRef, ramadanRef, parseDateKey, parseRef, dateText, textDate, dateOnly, addDays, ramadanStart } from '../core.js';
import { daysPerYear } from '../config.js';

export const PRAYERS = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
export const STATUSES = [['onTime', 'On time'], ['jamaat', 'Jamaat'], ['qaza', 'Qaza']];

const item = (e) => ({
  title: String(e.title ?? ''),
  target: Number.isInteger(e.target) ? e.target : 100,
  currentCount: Number.isInteger(e.currentCount) ? e.currentCount : 0,
  isCompleted: !!e.isCompleted,
  arabic: String(e.arabic ?? ''),
});
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const percentOf = (done, target) =>
  target <= 0 ? 0 : Math.max(0, Math.min(100, Math.trunc((done * 100) / target)));

export function summarize(items) {
  let count = 0, done = 0, target = 0, completed = 0;
  for (const e of items) {
    count += e.currentCount;
    done += Math.max(0, Math.min(e.currentCount, Math.max(0, e.target)));
    target += e.target;
    if (e.isCompleted) completed++;
  }
  return { count, done, target, completed, items: items.length };
}

export class Repo {
  constructor(store) { this.store = store; }

  peek(ref) {
    const list = this.store.day(ref.key);
    return Array.isArray(list) ? list.map(item) : null;
  }
  view(ref) { return this.peek(ref) ?? []; }
  save(ref, items) { this.store.setDay(ref.key, items); }

  add(ref, title, target, arabic = '') {
    const name = title.trim();
    const items = this.view(ref);
    if (!name || !(target > 0) || items.some((e) => same(e.title, name))) return false;
    items.push(item({ title: name, target, arabic: arabic.trim() }));
    this.save(ref, items);
    return true;
  }

  edit(ref, title, newTitle, target, arabic) {
    const name = newTitle.trim();
    const items = this.view(ref);
    const at = items.findIndex((e) => e.title === title);
    if (at < 0 || !name || !(target > 0)) return false;
    if (items.some((e, i) => i !== at && same(e.title, name))) return false;
    const count = items[at].currentCount;
    items[at] = { title: name, target, currentCount: count, isCompleted: count >= target, arabic: arabic.trim() };
    this.save(ref, items);
    return true;
  }

  /** It must have been reset first, so a count is never lost by deleting. */
  remove(ref, title) {
    const items = this.view(ref);
    const at = items.findIndex((e) => e.title === title);
    if (at < 0 || items[at].currentCount > 0) return false;
    items.splice(at, 1);
    this.save(ref, items);
    return true;
  }

  copy(from, to) {
    const items = this.view(to);
    for (const e of this.view(from)) {
      if (items.some((i) => same(i.title, e.title))) continue;
      items.push(item({ title: e.title, target: e.target, arabic: e.arabic }));
    }
    this.save(to, items);
  }

  previousDay(ref) {
    if (!ref.isDaily) {
      for (let d = ref.day - 1; d >= 1; d--) {
        const other = ramadanRef(ref.year, d);
        if (this.view(other).length) return other;
      }
      return null;
    }
    const keys = this.store.dayKeys().filter((k) => parseDateKey(k) && k < ref.key && this.store.day(k)?.length);
    return keys.length ? parseRef(keys[keys.length - 1]) : null;
  }

  activeDates() {
    const set = new Set();
    for (const key of this.store.dayKeys()) {
      const date = parseDateKey(key);
      if (date && summarize(this.view(dateRef(date))).count > 0) set.add(dateText(date));
    }
    return set;
  }

  /** `active` is a set of yyyy-mm-dd texts. */
  static streaks(active, today) {
    const step = (text, by) => dateText(addDays(textDate(text), by));
    let best = 0;
    for (const start of active) {
      if (active.has(step(start, -1))) continue;
      let length = 1;
      while (active.has(step(start, length))) length++;
      best = Math.max(best, length);
    }
    let day = dateText(today);
    if (!active.has(day)) day = step(day, -1);
    let current = 0;
    for (; active.has(day); day = step(day, -1)) current++;
    return { best, current };
  }

  hasRamadanCounts() {
    return this.store.dayKeys().some((k) => !parseDateKey(k) && this.store.day(k)?.some((e) => e.currentCount > 0));
  }

  // --- Prayers ---------------------------------------------------------------

  prayerDay(ref) {
    const raw = this.store.get(`prayer_${ref.key}`) ?? {};
    const prayers = {};
    for (const [p] of PRAYERS) if (STATUSES.some(([s]) => s === raw[p])) prayers[p] = raw[p];
    return { prayers, tarawih: raw.tarawih === true };
  }

  setPrayerDay(ref, day) {
    const map = { ...day.prayers, ...(day.tarawih ? { tarawih: true } : {}) };
    this.store.set(`prayer_${ref.key}`, Object.keys(map).length ? map : null);
  }

  // --- Which days can be opened ---------------------------------------------

  firstDay(today) {
    let first = textDate(this.store.get('firstDay')) ?? dateOnly(today);
    const consider = (d) => { if (d && d < first) first = d; };
    for (const key of this.store.dayKeys()) {
      const date = parseDateKey(key);
      if (date && date < first && summarize(this.view(dateRef(date))).count > 0) first = date;
    }
    for (const key of this.store.prefKeys()) if (key.startsWith('prayer_')) consider(parseDateKey(key.slice(7)));
    const now = dateOnly(today);
    return first > now ? now : first;
  }

  /** `today` is the Ramadan date, which may already be tomorrow's. */
  openRamadanDays(year, today) {
    const start = ramadanStart(this.store, year);
    const first = this.firstDay(today);
    const days = [];
    for (let d = 1; d <= daysPerYear; d++) {
      const ref = ramadanRef(year, d);
      const date = addDays(start, d - 1);
      const prayer = this.prayerDay(ref);
      if (this.peek(ref)?.some((e) => e.currentCount > 0) || Object.keys(prayer.prayers).length || prayer.tarawih ||
          (date >= first && date <= today)) days.push(d);
    }
    return days;
  }

  // --- Yearly reset ----------------------------------------------------------

  yearHasCounts(year) {
    for (let d = 1; d <= daysPerYear; d++) if (this.peek(ramadanRef(year, d))?.some((e) => e.currentCount > 0)) return true;
    return false;
  }

  resetYear(year) {
    const snapshot = {};
    for (let d = 1; d <= daysPerYear; d++) {
      const ref = ramadanRef(year, d);
      const items = this.peek(ref);
      if (!items) continue;
      snapshot[ref.key] = items;
      this.save(ref, items.map((e) => ({ ...e, currentCount: 0, isCompleted: false })));
    }
    this.store.setLocal('safetySnapshot', JSON.stringify(snapshot));
  }

  undoReset() {
    const text = this.store.local('safetySnapshot', '');
    if (!text) return false;
    for (const [key, items] of Object.entries(JSON.parse(text))) this.store.setDay(key, items.map(item));
    this.store.setLocal('safetySnapshot', '');
    return true;
  }
}
