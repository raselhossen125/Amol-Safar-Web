// Who is signed in, and when the data is synced: at sign-in, when the site is
// opened, when it is left, after the list is edited and after a quiet moment.
import { SyncEngine } from './data/sync.js';
import { AuthFailure } from './data/firebase.js';

const locked = (work) => (navigator.locks ? navigator.locks.request('amol-sync', work) : work());

export class Account {
  constructor(store, backend, { onPhase, onRemoteChanges, onDataCleared }) {
    this.auth = backend.auth;
    this.cloud = backend.cloud;
    this.engine = new SyncEngine(store, backend.cloud);
    this.store = store;
    this.onPhase = onPhase;
    this.onRemoteChanges = onRemoteChanges;
    this.onDataCleared = onDataCleared;
    this.phase = 'starting';
    this.user = null;
    this.syncing = false;
    this.failed = false;
    this.leaving = false;
  }

  start() { this.auth.onChange((u) => this.#onUser(u)); }

  #show(phase) {
    this.phase = phase;
    this.onPhase();
  }

  async #onUser(next) {
    const previous = this.user;
    this.user = next;
    if (!next) return this.#show('signedOut');
    if (previous?.uid === next.uid) return this.onPhase();
    if (this.engine.owner && this.engine.owner !== next.uid) return this.#show('otherAccount');
    await this.#enter(next);
  }

  async #enter(next) {
    const first = !this.engine.lastSync;
    this.engine.claim(next.uid, next.email);
    if (first) {
      this.#show('preparing');
      await this.syncNow();
      if (this.user?.uid !== next.uid) return;
      this.#show('ready');
    } else {
      this.#show('ready');
      this.syncNow();
    }
  }

  /** False if the cloud could not be reached; changes then wait here. */
  syncNow() {
    if (!this.user || this.leaving || this.engine.owner !== this.user.uid) return Promise.resolve(false);
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.#sync().finally(() => { this.running = null; });
    return this.running;
  }

  async #sync() {
    this.syncing = true;
    this.onPhase(true);
    let ok = true;
    do {
      this.again = false;
      try {
        const uid = this.user?.uid;
        if (!uid || this.leaving) break;
        const changed = await locked(() => (this.engine.owner === uid ? this.engine.sync(uid) : new Set()));
        if (changed.size) this.onRemoteChanges(changed);
      } catch (e) {
        console.warn('Sync failed:', e);
        ok = false;
      }
    } while (this.again && ok && !this.leaving);
    this.syncing = false;
    this.failed = !ok;
    this.onPhase(true);
    return ok;
  }

  /** Short waits follow an edit; long ones a quiet moment after counting. A
   *  new tap restarts only its own wait, so counting never holds an edit back. */
  syncSoon(delay = 3000) {
    const slot = delay < 10000 ? 'soon' : 'idle';
    clearTimeout(this[slot]);
    this[slot] = setTimeout(() => this.syncNow(), delay);
  }

  async #stopSync() {
    this.leaving = true;
    clearTimeout(this.soon);
    clearTimeout(this.idle);
    await Promise.race([this.running, new Promise((r) => setTimeout(r, 5000))]);
  }

  async #clearDevice() {
    await locked(() => {
      this.engine.forget();
      this.engine.records.clear();
    });
    this.onDataCleared();
  }

  async signOut() {
    await this.#stopSync();
    try {
      await this.#clearDevice();
      await this.auth.signOut();
    } finally {
      this.leaving = false;
    }
  }

  async replaceOtherData() {
    const next = this.user;
    if (!next) return;
    this.#show('preparing');
    await this.#clearDevice();
    await this.#enter(next);
  }

  cancelOtherAccount() { return this.auth.signOut(); }

  /** Deletes the account, its cloud copy and the data in this browser. */
  async deleteAccount(password) {
    const uid = this.user?.uid;
    if (!uid) return;
    await this.auth.confirmIdentity(password);
    await this.#stopSync();
    try {
      try {
        await this.cloud.deleteAll(uid);
      } catch {
        throw new AuthFailure('No internet connection.');
      }
      // If the next step fails, the data here is uploaded again, not removed.
      const email = this.user?.email ?? '';
      this.engine.forget();
      this.engine.claim(uid, email);
      await this.auth.deleteUser();
      await this.#clearDevice();
    } finally {
      this.leaving = false;
    }
  }
}
