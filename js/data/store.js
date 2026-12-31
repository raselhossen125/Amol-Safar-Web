// The browser's own copy of the data, in localStorage. Each day and setting is
// its own entry, so a tap rewrites only a little.
const DAY = 'as:d:';
const PREF = 'as:p:';
const META = 'as:m:';

export class Store {
  constructor(storage) {
    this.s = storage;
    this.onWrite = null;
  }

  #read(key) {
    const text = this.s.getItem(key);
    if (text === null) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }

  #write(key, value) {
    if (value === undefined || value === null) this.s.removeItem(key);
    else this.s.setItem(key, JSON.stringify(value));
  }

  #keys(prefix) {
    const keys = [];
    for (let i = 0; i < this.s.length; i++) {
      const k = this.s.key(i);
      if (k.startsWith(prefix)) keys.push(k.slice(prefix.length));
    }
    return keys.sort();
  }

  // Days: lists of {title, target, currentCount, isCompleted, arabic}.
  dayKeys() { return this.#keys(DAY); }
  day(key) { return this.#read(DAY + key); }
  setDay(key, items) { this.#write(DAY + key, items); }

  // Settings and records, under the same names the phone app uses.
  prefKeys() { return this.#keys(PREF); }
  get(key) { return this.#read(PREF + key); }
  set(key, value) { this.#write(PREF + key, value); }
  has(key) { return this.s.getItem(PREF + key) !== null; }

  // Choices about this browser only; never synced, kept after signing out.
  local(key, fallback) {
    const v = this.#read('as:l:' + key);
    return typeof v === typeof fallback ? v : fallback;
  }
  setLocal(key, value) { this.#write('as:l:' + key, value); }

  // What was last synced.
  metaKeys() { return this.#keys(META); }
  meta(key) { return this.#read(META + key); }
  setMeta(key, value) { this.#write(META + key, value); }
  clearMeta() { for (const k of this.metaKeys()) this.setMeta(k, null); }
}
