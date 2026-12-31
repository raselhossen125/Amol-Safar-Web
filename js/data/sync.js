// The stored data as flat records, and the sync with the account's cloud copy.
// A port of sync_records.dart and sync_engine.dart, so the phone app and the
// web app agree on every byte.
import { canonicalJson, mergeRecord } from './merge.js';

const PREFIXES = { a: 'azkar_', p: 'prayer_', r: 'ramadanStart_' };
const SETTINGS = ['language', 'selectedYear', 'favorites', 'mode', 'firstDay'];
const DEFAULTS = [['Subhanallah', 200], ['Alhamdulillah', 200], ['Allahu Akbar', 200], ['Astaghfirullah', 100],
  ['La ilaha illallah', 100], ['Subhanallahi wa bihamdihi', 100], ['La ilaha illallahu wahdahu...', 100],
  ['Surah Ikhlas', 15], ['Surah Falak', 10], ['Surah Nas', 10]];

const encodeItems = (list) => canonicalJson(list.map((e) => ({
  t: e.title, g: e.target, c: e.currentCount ?? 0, ...(e.arabic ? { a: e.arabic } : {}),
})));
const decodeItems = (list) => list.map((e) => ({
  title: String(e.t), target: e.g, currentCount: e.c ?? 0,
  isCompleted: (e.c ?? 0) >= e.g && e.c !== undefined, arabic: e.a ?? '',
}));
const DEFAULT_JSON = encodeItems(DEFAULTS.map(([title, target]) => ({ title, target, currentCount: 0 })));

export class Records {
  constructor(store) { this.store = store; }

  ids() {
    const ids = new Set();
    for (const k of this.store.dayKeys()) ids.add(`d:${k}`);
    for (const k of this.store.prefKeys()) {
      for (const [type, prefix] of Object.entries(PREFIXES)) if (k.startsWith(prefix)) ids.add(`${type}:${k.slice(prefix.length)}`);
    }
    for (const k of SETTINGS) if (this.store.has(k)) ids.add(`s:${k}`);
    return ids;
  }

  read(id) {
    const type = id[0], key = id.slice(2);
    if (type === 'd') {
      const list = this.store.day(key);
      return Array.isArray(list) ? encodeItems(list) : null;
    }
    if (type === 't') return null;
    const value = this.store.get(type === 's' ? key : PREFIXES[type] + key);
    return value === undefined ? null : canonicalJson(value);
  }

  write(id, json) {
    const type = id[0], key = id.slice(2);
    const value = json === null ? null : JSON.parse(json);
    if (type === 'd') this.store.setDay(key, value === null ? null : decodeItems(value));
    else if (type === 's') this.store.set(key, value);
    else if (type !== 't') this.store.set(PREFIXES[type] + key, value);
  }

  isUntouched(id) { return id[0] === 'd' && this.read(id) === DEFAULT_JSON; }

  /** Removes what belongs to the account. The language stays. */
  clear() {
    for (const k of this.store.dayKeys()) this.store.setDay(k, null);
    for (const k of this.store.prefKeys()) {
      if (Object.values(PREFIXES).some((p) => k.startsWith(p)) || k.startsWith('askedCopy_') ||
          (SETTINGS.includes(k) && k !== 'language')) this.store.set(k, null);
    }
    this.store.setLocal('safetySnapshot', '');
    this.store.setLocal('chat', '');
  }
}

export function bucketOf(id) {
  const type = id[0], key = id.slice(2);
  if (type === 's') return 'core';
  if (key.startsWith('date_') && key.length >= 12) return `m_${key.slice(5, 12)}`;
  return `r_${key.split('_')[0]}`;
}

export class SyncEngine {
  constructor(store, cloud) {
    this.store = store;
    this.records = new Records(store);
    this.cloud = cloud;
    this.generation = 0;
  }

  get owner() { return this.store.meta('owner') ?? null; }
  get ownerEmail() { return this.store.meta('ownerEmail') ?? ''; }
  get lastSync() { const at = this.store.meta('lastSync'); return at ? new Date(at) : null; }

  claim(uid, email) {
    this.store.setMeta('owner', uid);
    this.store.setMeta('ownerEmail', email);
  }

  forget() {
    this.generation++;
    this.store.clearMeta();
  }

  base(id) { return this.store.meta(`b:${id}`) ?? null; }
  setBase(id, value) { this.store.setMeta(`b:${id}`, value); }
  knownIds() { return this.store.metaKeys().filter((k) => k.startsWith('b:')).map((k) => k.slice(2)); }

  get hasUnsynced() {
    return [...new Set([...this.records.ids(), ...this.knownIds()])].some((id) => {
      if (id.startsWith('t:')) return false;
      const base = this.base(id);
      if (this.records.read(id) === base) return false;
      return base !== null || !this.records.isUntouched(id);
    });
  }

  /** Returns the ids changed here. Throws if the cloud cannot be reached. */
  async sync(uid) {
    const generation = this.generation;
    // False once this browser is signed out, here or in another tab.
    const alive = () => generation === this.generation && this.owner === uid;
    const changed = new Set();
    const remote = await this.cloud.fetch(uid);
    if (!alive()) return changed;

    // An empty cloud where records are expected was wiped: upload again.
    if (remote.size === 0) for (const id of this.knownIds()) this.setBase(id, null);
    this.#finishInterrupted(remote, changed);

    const ids = new Set([...this.records.ids(), ...remote.keys(), ...this.knownIds()].filter((id) => !id.startsWith('t:')));
    const untouched = new Set([...ids].filter((id) =>
      this.base(id) === null && this.records.read(id) !== null && this.records.isUntouched(id)));

    const upload = new Map();
    for (const id of ids) {
      const theirs = remote.get(id) ?? null;
      const merged = mergeRecord(id, this.base(id), this.records.read(id), theirs, untouched.has(id));
      if (merged === theirs) {
        if (this.records.read(id) !== merged) {
          this.records.write(id, merged);
          changed.add(id);
        }
        if (this.base(id) !== theirs) this.setBase(id, theirs);
      } else if (!(theirs === null && untouched.has(id))) {
        const bucket = bucketOf(id);
        if (!upload.has(bucket)) upload.set(bucket, []);
        upload.get(bucket).push(id);
      }
    }

    for (const [bucket, list] of upload) {
      let snapshot = new Map(), written = new Map();
      await this.cloud.update(uid, bucket, (current) => {
        snapshot = new Map();
        written = new Map();
        const changes = {};
        if (!alive()) return changes;
        for (const id of list) {
          const local = this.records.read(id);
          const theirs = current.get(id) ?? null;
          const merged = mergeRecord(id, this.base(id), local, theirs, untouched.has(id));
          snapshot.set(id, local);
          written.set(id, merged);
          if (merged !== theirs) {
            changes[id] = merged;
            // Noted first, so a sync cut off here is not counted twice.
            this.store.setMeta(`w:${id}`, { s: local, w: merged });
          }
        }
        return changes;
      });
      if (!alive()) return changed;
      // Taps made while uploading are merged in.
      for (const [id, value] of written) {
        const now = this.records.read(id);
        const result = mergeRecord(id, snapshot.get(id), now, value);
        if (result !== now) {
          this.records.write(id, result);
          changed.add(id);
        }
        this.setBase(id, value);
        this.store.setMeta(`w:${id}`, null);
      }
    }
    if (!alive()) return changed;
    this.store.setMeta('lastSync', Date.now());
    return changed;
  }

  /** An upload that reached the cloud but was not noted here. */
  #finishInterrupted(remote, changed) {
    for (const key of this.store.metaKeys().filter((k) => k.startsWith('w:'))) {
      const id = key.slice(2);
      const note = this.store.meta(key);
      if ((remote.get(id) ?? null) === note.w) {
        const now = this.records.read(id);
        const result = mergeRecord(id, note.s, now, note.w);
        if (result !== now) {
          this.records.write(id, result);
          changed.add(id);
        }
        this.setBase(id, note.w);
      }
      this.store.setMeta(key, null);
    }
  }
}
