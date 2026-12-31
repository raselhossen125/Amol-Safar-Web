// What is open and what a tap does; a port of the app's AmolController.
import { tr, dateOnly, addDays, dateText, daysBetween, dateRef, ramadanRef, ramadanDate, ramadanStart, currentRamadanYear, formatDate } from './core.js';
import { summarize } from './data/repo.js';

export class Model {
  constructor(repo, clock = () => new Date()) {
    this.repo = repo;
    this.store = repo.store;
    this.clock = clock;
    this.onChange = () => {};
    this.onListEdited = () => {};
    this.history = new Map();
    this.reload();
  }

  get today() { return dateOnly(this.clock()); }
  get ramadanToday() { return ramadanDate(this.store, this.clock()); }
  todayFor(ref) { return ref.isDaily ? this.today : this.ramadanToday; }
  get isDaily() { return this.store.get('mode') !== 'ramadan'; }
  get firstDate() { return this.repo.firstDay(this.today); }
  get openDays() { return this.repo.openRamadanDays(this.year, this.ramadanToday); }
  get ref() { return this.isDaily ? dateRef(this.date) : ramadanRef(this.year, this.day); }
  get summary() { return summarize(this.items); }
  get progress() { const s = this.summary; return s.target ? Math.min(1, s.done / s.target) : 0; }
  get dayLabel() { return this.isDaily ? formatDate('d MMM', this.date) : tr('Day {day}', { day: this.day }); }

  get isCurrentDay() {
    if (this.locked) return false;
    if (this.isDaily) return dateText(this.date) === dateText(this.today);
    return daysBetween(ramadanStart(this.store, this.year), this.ramadanToday) === this.day - 1;
  }

  /** Starts again from what is stored. Writes nothing. */
  reload() {
    this.year = this.store.get('selectedYear') ?? currentRamadanYear(this.store, this.ramadanToday);
    this.date = this.today;
    this.day = 1;
    this.followToday = true;
    this.followDay = true;
    this.history.clear();
    this.load();
  }

  /** Picks a mode and remembers the first day, once the account's data is in. */
  settle() {
    if (!this.store.has('mode')) this.store.set('mode', this.repo.hasRamadanCounts() ? 'ramadan' : 'daily');
    if (!this.store.has('firstDay')) this.store.set('firstDay', dateText(this.firstDate));
    this.reload();
  }

  load() {
    this.shown = dateText(this.today) + dateText(this.ramadanToday);
    this.locked = false;
    if (!this.isDaily) {
      const open = this.openDays;
      this.locked = !open.length;
      if (!open.length) this.day = 1;
      else if (this.followDay || !open.includes(this.day)) {
        const now = daysBetween(ramadanStart(this.store, this.year), this.ramadanToday) + 1;
        this.day = open.includes(now) ? now : open.at(-1);
      }
    }
    this.items = this.locked ? [] : this.repo.view(this.ref);
    this.onChange();
  }

  /** Moves on to a new day after midnight, or after Maghrib in Ramadan. */
  tick() {
    if (this.shown === dateText(this.today) + dateText(this.ramadanToday)) return false;
    if (this.followToday) this.date = this.today;
    this.load();
    return true;
  }

  setMode(daily) {
    if (daily === this.isDaily) return;
    this.store.set('mode', daily ? 'daily' : 'ramadan');
    this.date = this.today;
    this.followToday = this.followDay = true;
    this.load();
  }

  selectDate(date) {
    let d = dateOnly(date);
    if (d > this.today) d = this.today;
    if (d < this.firstDate) d = this.firstDate;
    this.date = d;
    this.followToday = dateText(d) === dateText(this.today);
    this.load();
  }

  selectDay(day) {
    this.day = day;
    this.followDay = day === daysBetween(ramadanStart(this.store, this.year), this.ramadanToday) + 1;
    this.load();
  }

  setYear(year) {
    this.store.set('selectedYear', year);
    this.year = year;
    this.followDay = true;
    this.load();
  }

  setRamadanStart(date) {
    this.store.set(`ramadanStart_${this.year}`, dateText(date));
    this.followDay = true;
    this.load();
    this.onListEdited();
  }

  // --- Counting ---------------------------------------------------------------

  find(title) { return this.items.find((e) => e.title === title); }
  #key(title) { return `${this.ref.key}|${title}`; }
  canUndo(title) { return !!this.history.get(this.#key(title))?.length; }
  #remember(e) {
    const stack = this.history.get(this.#key(e.title)) ?? [];
    stack.push(e.currentCount);
    if (stack.length > 100) stack.shift();
    this.history.set(this.#key(e.title), stack);
  }
  #buzz(pattern) { if (this.store.local('haptics', true)) navigator.vibrate?.(pattern); }
  #save() {
    this.repo.save(this.ref, this.items);
    this.onChange(true);
  }

  /** Adds one. Returns a message when a milestone is reached. */
  increment(title) {
    // Another tab may have changed the day since it was read.
    this.items = this.repo.view(this.ref);
    const e = this.find(title);
    if (!e) return null;
    this.#remember(e);
    e.currentCount++;
    const reached = e.currentCount >= e.target && !e.isCompleted;
    if (reached) e.isCompleted = true;
    this.#buzz(reached ? [60, 40, 60] : 12);
    this.#save();
    const mode = this.store.local('milestone', 'tasbih33');
    const step = mode === 'tasbih33'
      ? (['Subhanallah', 'Alhamdulillah', 'Allahu Akbar'].includes(title) ? 33 : 0)
      : { off: 0, all33: 33, all100: 100 }[mode] ?? 0;
    if (step && e.currentCount % step === 0) {
      this.#buzz(200);
      return tr('{name}: {n} completed', { name: title, n: e.currentCount });
    }
    return null;
  }

  undo(title) {
    const e = this.find(title);
    if (!e || !this.canUndo(title)) return;
    e.currentCount = this.history.get(this.#key(title)).pop();
    e.isCompleted = e.currentCount >= e.target;
    this.#save();
  }

  resetCount(title) {
    const e = this.find(title);
    if (!e || !e.currentCount) return;
    this.#remember(e);
    e.currentCount = 0;
    e.isCompleted = false;
    this.#save();
  }

  // --- The list ---------------------------------------------------------------

  #edited() {
    this.load();
    this.onListEdited();
  }

  add(title, target, arabic = '') {
    if (this.locked) return false;
    const ok = this.repo.add(this.ref, title, target, arabic);
    if (ok) this.#edited();
    return ok;
  }

  edit(title, newTitle, target, arabic) {
    if (!this.repo.edit(this.ref, title, newTitle, target, arabic)) return false;
    const name = newTitle.trim();
    if (name !== title) {
      this.history.delete(this.#key(title));
      const favorites = this.favorites;
      if (favorites.includes(title) && !favorites.includes(name)) this.toggleFavorite(name);
    }
    this.#edited();
    return true;
  }

  remove(title) {
    const ok = this.repo.remove(this.ref, title);
    if (ok) this.#edited();
    return ok;
  }

  get favorites() {
    const list = this.store.get('favorites');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  }
  toggleFavorite(title) {
    const list = this.favorites;
    this.store.set('favorites', list.includes(title) ? list.filter((t) => t !== title) : [...list, title]);
    this.onChange(true);
  }

  get previousDay() { return this.locked ? null : this.repo.previousDay(this.ref); }
  get shouldAskCopy() {
    return this.isCurrentDay && this.repo.peek(this.ref) === null &&
      !this.store.has(`askedCopy_${this.ref.key}`) && !!this.previousDay;
  }
  copyFrom(from) {
    this.repo.copy(from, this.ref);
    this.#edited();
  }

  /** The last dates offered by the day strip, ending at or near the open one. */
  stripDates() {
    const around = addDays(this.date, 15);
    const end = around > this.today ? this.today : around;
    const first = this.firstDate;
    return Array.from({ length: 30 }, (_, i) => addDays(end, i - 29)).filter((d) => d >= first);
  }
}
