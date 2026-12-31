// Puts the pieces together: the screens, what each tap does and when to sync.
import { L10n, tr, textDate, parseCount } from './core.js';
import { Store } from './data/store.js';
import { Repo } from './data/repo.js';
import { createFirebase, AuthFailure } from './data/firebase.js';
import { Model } from './model.js';
import { Account } from './account.js';
import { zikrLibrary } from './gen/library.js';
import { esc, icon, btn, $, openLayer, closeLayer, closeAll, refreshOverlays, overlayOpen, confirmDialog, toast } from './ui/dom.js';
import { todayPage, todayList, openCounter, openForm, resetCount, deleteZikr, askCopy, libraryEntry } from './ui/today.js';
import { progressPage, prayersPage } from './ui/progress.js';
import { reportPage, paintReport, exportReport, libraryPage, libraryList, openAbout, assistantPage, Chat, settingsPage, calendarFile } from './ui/more.js';
import { loginPage, startingPage, preparingPage, otherAccountPage } from './ui/auth.js';

const PAGES = { today: todayPage, progress: progressPage, prayers: prayersPage, report: reportPage, library: libraryPage, assistant: assistantPage, settings: settingsPage };
const NAV = [['today', 'sun', 'Today'], ['progress', 'chart', 'Progress'], ['prayers', 'clock', 'Prayers'], ['report', 'share', 'Report'],
  ['library', 'book', 'Zikr guide'], ['assistant', 'chat', 'Assistant'], ['settings', 'gear', 'Settings']];

const store = new Store(localStorage);
const repo = new Repo(store);
const model = new Model(repo);
const root = $('#app');

const ui = { page: 'today', query: '', filter: 'all', kind: 'week', offset: 0, reportKind: 'day', reportOffset: 0,
  libraryQuery: '', draft: '', counter: null, register: false, authName: '', authEmail: '', authError: '', busy: false, exporting: false };

let installPrompt = null;
const ctx = {
  store, repo, model, ui,
  get userName() { return account.user?.name || account.user?.email?.split('@')[0] || ''; },
  get showArabic() { return store.local('showArabic', true); },
  get installable() { return !!installPrompt; },
  refresh: () => render(),
};

// Tests put their own sign-in and cloud here.
const backend = window.__amolBackend ?? createFirebase();
const account = new Account(store, backend, {
  onPhase: (quiet) => {
    if (quiet && (account.phase !== 'ready' || ui.page !== 'settings')) return;
    render();
    if (account.phase === 'ready') offerCopy();
  },
  onRemoteChanges: () => {
    applyLook();
    // Keeps the day being looked at.
    if (account.phase === 'ready') {
      model.year = store.get('selectedYear') ?? model.year;
      model.load();
    } else model.reload();
    offerCopy();
  },
  onDataCleared: () => { closeAll(); model.reload(); applyLook(); ui.page = 'today'; history.replaceState(null, '', '#today'); },
});
ctx.account = account;
const chat = new Chat(store, () => { if (ui.page === 'assistant') render(); });
ctx.chat = chat;

model.onChange = (counted) => {
  if (counted) account.syncSoon(30000);
  render();
  refreshOverlays();
};
model.onListEdited = () => account.syncSoon(3000);

// --- Look --------------------------------------------------------------------

const dark = matchMedia('(prefers-color-scheme: dark)');
function applyLook() {
  const language = store.get('language') ?? (navigator.language?.startsWith('bn') ? 'bn' : 'en');
  L10n.bangla = language === 'bn';
  document.documentElement.lang = language;
  const theme = store.local('themeMode', 'system');
  const isDark = theme === 'dark' || (theme === 'system' && dark.matches);
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = isDark ? '#06211B' : '#0F5C4A';
  document.title = tr('Amar Safar');
}
dark.addEventListener('change', applyLook);

// --- Drawing the screen -------------------------------------------------------

let shownPage = '';
function render() {
  const key = account.phase === 'ready' ? ui.page : account.phase;
  const focus = document.activeElement;
  const inApp = root.contains(focus);
  const keep = inApp ? { id: focus.id, a: focus.dataset.a, v: focus.dataset.v, at: focus.selectionStart } : null;
  const strips = [...root.querySelectorAll('[data-strip]')].map((s) => s.scrollLeft);
  const same = key === shownPage;
  shownPage = key;
  if (account.phase !== 'ready') {
    root.innerHTML = { starting: startingPage, signedOut: loginPage, preparing: preparingPage, otherAccount: otherAccountPage }[account.phase](ctx);
  } else {
    const items = NAV.map(([id, ic, label]) => `<a href="#${id}" class="${ui.page === id ? 'on' : ''} n-${id}"${ui.page === id ? ' aria-current="page"' : ''}>${icon(ic)}<span>${esc(tr(label))}</span></a>`).join('');
    root.innerHTML = `<div class="shell"><nav><div class="logo"><img src="icons/icon-180.png" alt="" width="40" height="40"><b>${esc(tr('Amar Safar'))}</b></div>${items}</nav>
      <main class="${same ? '' : 'enter'}">${PAGES[ui.page](ctx)}</main></div>`;
  }
  if (keep) {
    const next = keep.id ? document.getElementById(keep.id)
      : keep.a ? root.querySelector(`[data-a="${keep.a}"][data-v="${CSS.escape(keep.v ?? '')}"]`) : null;
    next?.focus({ preventScroll: true });
    if (keep.id && keep.at != null) try { next.setSelectionRange(keep.at, keep.at); } catch { /* not a text box */ }
  }
  root.querySelectorAll('[data-strip]').forEach((s, i) => {
    if (same && strips[i] !== undefined) s.scrollLeft = strips[i];
    const on = s.querySelector('.on');
    if (on && (on.offsetLeft < s.scrollLeft || on.offsetLeft + on.offsetWidth > s.scrollLeft + s.clientWidth)) s.scrollLeft = on.offsetLeft - s.clientWidth / 2;
  });
  root.querySelectorAll('[data-end]').forEach((s) => { s.scrollLeft = s.scrollWidth; });
  if (account.phase === 'ready' && ui.page === 'report') paintReport(ctx);
}

function route() {
  const page = location.hash.slice(1);
  ui.page = PAGES[page] ? page : 'today';
  closeAll();
  render();
  scrollTo(0, 0);
}
const go = (page) => { if (location.hash === `#${page}`) route(); else location.hash = page; };

let asking = false;
async function offerCopy() {
  if (asking || account.phase !== 'ready' || ui.page !== 'today' || overlayOpen() || account.syncing) return;
  asking = true;
  try { await askCopy(ctx); } finally { asking = false; }
}

// --- What a tap does -----------------------------------------------------------

function count(title) {
  const milestone = model.increment(title);
  if (milestone) toast(milestone);
  else if (model.summary.items && model.summary.completed === model.summary.items && model.find(title)?.currentCount === model.find(title)?.target) {
    toast(tr('MashaAllah! Goal complete.'));
  }
}

async function auth(work) {
  if (ui.busy) return;
  ui.busy = true;
  ui.authError = '';
  render();
  try {
    await work();
  } catch (e) {
    ui.authError = e instanceof AuthFailure ? e.message : 'Something went wrong. Please try again.';
  }
  ui.busy = false;
  render();
}

function deleteAccountDialog() {
  const password = account.user?.hasPassword;
  const layer = openLayer(() => `<form><h2>${esc(tr('Delete account?'))}</h2>
    <p>${esc(tr('Your account and all its data are deleted from the cloud and this browser. This cannot be undone.'))}</p>
    ${password ? `<label>${esc(tr('Password'))}<input type="password" name="password" autocomplete="current-password"></label>` : `<p class="hint">${esc(tr('Google will ask you to sign in again.'))}</p>`}
    <p class="error" role="alert"></p><div class="row end">${btn('close', esc(tr('Cancel')), { cls: 'btn ghost' })}
    <button type="submit" class="btn danger">${esc(tr('Delete account'))}</button></div></form>`, { kind: 'dialog' });
  layer.static = true;
  const form = $('form', layer.el);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = password ? form.elements.password.value : null;
    if (value === '') { $('.error', form).textContent = tr('Enter your password.'); return; }
    const submit = $('[type=submit]', form);
    submit.disabled = true;
    try {
      await account.deleteAccount(value);
      closeAll();
      toast(tr('Account deleted'), tr('Your data has been removed.'));
    } catch (error) {
      submit.disabled = false;
      $('.error', form).textContent = tr(error instanceof AuthFailure ? error.message : 'Something went wrong. Please try again.');
    }
  });
}

const actions = {
  close: () => closeLayer(),
  go,
  mode: (v) => { model.setMode(v === 'daily'); ui.offset = ui.reportOffset = 0; ui.filter = 'all'; offerCopy(); },
  date: (v) => { ui.offset = ui.reportOffset = 0; model.selectDate(textDate(v)); offerCopy(); },
  day: (v) => { ui.offset = ui.reportOffset = 0; model.selectDay(Number(v)); offerCopy(); },
  pickDate: () => {
    const input = document.createElement('input');
    const layer = openLayer(() => `<h2>${esc(tr('Pick a date'))}</h2><input type="date"><div class="row end">${btn('close', esc(tr('Close')), { cls: 'btn ghost' })}</div>`, { kind: 'dialog' });
    layer.static = true;
    const field = $('input', layer.el);
    Object.assign(field, { min: dateKey(model.firstDate), max: dateKey(model.today), value: dateKey(model.date) });
    field.addEventListener('change', () => {
      const date = textDate(field.value);
      if (date && date >= model.firstDate && date <= model.today) { closeLayer(layer); actions.date(field.value); }
    });
  },
  filter: (v) => { ui.filter = v; render(); },
  open: (v) => openCounter(ctx, v),
  count,
  undo: (v) => model.undo(v),
  reset: (v) => resetCount(ctx, v),
  edit: (v) => openForm(ctx, v),
  delete: (v) => deleteZikr(ctx, v),
  favorite: (v) => model.toggleFavorite(v),
  add: () => openForm(ctx),
  copyPrevious: () => askCopy(ctx, true),
  about: (v) => { const z = libraryEntry(v) ?? zikrLibrary.find((x) => x.name === v); if (z) openAbout(ctx, z); },
  addFromGuide: (v) => {
    const z = zikrLibrary.find((x) => x.name === v);
    if (z && model.add(z.name, z.target, z.arabic)) toast(tr('Added to {day}.', { day: model.dayLabel }), z.name);
    refreshOverlays();
  },
  cyclePrayer: (v) => {
    const day = repo.prayerDay(model.ref);
    const next = { undefined: 'onTime', onTime: 'jamaat', jamaat: 'qaza' }[day.prayers[v]];
    setPrayer(day, v, next);
  },
  prayer: (v) => {
    const [id, status] = v.split(':');
    const day = repo.prayerDay(model.ref);
    setPrayer(day, id, day.prayers[id] === status ? undefined : status);
  },
  prayerStep: (v) => {
    const by = Number(v);
    if (model.isDaily) actions.date(dateKey(new Date(model.date.getFullYear(), model.date.getMonth(), model.date.getDate() + by)));
    else {
      const open = model.openDays;
      const next = open[open.indexOf(model.day) + by];
      if (next) actions.day(next);
    }
  },
  kind: (v) => { ui.kind = v; ui.offset = 0; render(); },
  shift: (v) => { ui.offset += Number(v); render(); },
  openDay: (v) => { if (model.isDaily) actions.date(v); else actions.day(v); go('today'); },
  reportKind: (v) => { ui.reportKind = v; ui.reportOffset = 0; render(); },
  reportShift: (v) => { ui.reportOffset += Number(v); render(); },
  design: (v) => { store.setLocal('cardDesign', v); render(); },
  export: (v) => exportReport(ctx, v),
  layout: (v) => { store.setLocal('homeLayout', v); render(); },
  calendarFile: (v) => calendarFile(ctx, v),
  ask: (v) => chat.send(tr(v)),
  retry: () => chat.request(),
  clearChat: async () => { if (await confirmDialog(tr('Clear chat?'), tr('This removes the conversation from this device.'), tr('Clear'), { danger: true })) chat.clear(); },
  copyAnswer: (v) => navigator.clipboard.writeText(chat.messages[v]?.content ?? '').then(() => toast(tr('Copied'), tr('The answer is on the clipboard.')), () => {}),
  sync: () => account.syncNow(),
  signOut: async () => {
    if (!await confirmDialog(tr('Sign out?'), tr('Your data stays in your account and is removed from this browser.'), tr('Sign out'))) return;
    const ok = await account.syncNow();
    if ((!ok || account.engine.hasUnsynced) &&
        !await confirmDialog(tr('Changes not uploaded'), tr('Some changes have not reached your account. Signing out now loses them.'), tr('Sign out anyway'), { danger: true })) return;
    try { await account.signOut(); } catch (e) { toast(tr(e.message), '', true); }
  },
  deleteAccount: deleteAccountDialog,
  resetYear: async () => {
    const year = model.year;
    if (!repo.yearHasCounts(year)) return toast(tr('Nothing to reset'), tr('This year has no counts.'));
    if (!await confirmDialog(tr('Reset Ramadan {year}?', { year }), tr('All counts for {year} return to zero. Your Zikr list and other years are kept.', { year }), tr('Reset'), { danger: true })) return;
    repo.resetYear(year);
    model.history.clear();
    model.load();
    account.syncSoon();
    toast(tr('Counts reset'), tr('You can undo this from Settings.'));
  },
  undoReset: async () => {
    if (!await confirmDialog(tr('Put earlier data back?'), tr('Ramadan counts made since that reset will be lost.'), tr('Undo'))) return;
    const ok = repo.undoReset();
    model.load();
    account.syncSoon();
    toast(tr(ok ? 'Restored' : 'Could not undo'), ok ? tr('Your earlier data is back.') : '');
  },
  install: async () => { await installPrompt?.prompt(); installPrompt = null; render(); },
  language: () => { setLanguage(L10n.bangla ? 'en' : 'bn'); },
  authMode: (v) => { ui.register = v === 'up'; ui.authError = ''; render(); },
  google: () => auth(() => backend.auth.google()),
  forgot: () => {
    if (!ui.authEmail.trim()) { ui.authError = 'Type your email above first.'; return render(); }
    return auth(async () => {
      await backend.auth.resetPassword(ui.authEmail);
      toast(tr('If an account exists, a reset link has been emailed.'));
    });
  },
  goBack: () => account.cancelOtherAccount(),
  replace: () => account.replaceOtherData(),
};

const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function setPrayer(day, id, status) {
  if (model.locked) return;
  if (status) day.prayers[id] = status;
  else delete day.prayers[id];
  repo.setPrayerDay(model.ref, day);
  render();
  account.syncSoon(10000);
}

function setLanguage(code) {
  store.set('language', code);
  applyLook();
  render();
  account.syncSoon();
}

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-a]');
  if (!target || target.disabled) return;
  actions[target.dataset.a]?.(target.dataset.v);
});

document.addEventListener('input', (e) => {
  const key = e.target.dataset.i;
  if (!key) return;
  ui[key] = e.target.value;
  if (key === 'query') $('#list').innerHTML = todayList(ctx);
  if (key === 'libraryQuery') $('#guide').innerHTML = libraryList(ctx);
});

document.addEventListener('change', (e) => {
  const { c, s } = e.target.dataset;
  if (c === 'showPassword') $('#password').type = e.target.checked ? 'text' : 'password';
  else if (c === 'ramadan') actions.mode(e.target.checked ? 'ramadan' : 'daily');
  else if (c === 'tarawih') {
    const day = repo.prayerDay(model.ref);
    day.tarawih = e.target.checked;
    repo.setPrayerDay(model.ref, day);
    render();
    account.syncSoon(10000);
  } else if (c) {
    store.setLocal(c, e.target.checked);
    render();
  }
  const value = e.target.value;
  if (s === 'year') { model.setYear(parseCount(value)); account.syncSoon(); }
  else if (s === 'ramadanStart') { const d = textDate(value); if (d) model.setRamadanStart(d); }
  else if (s === 'language') setLanguage(value);
  else if (s === 'place') { store.setLocal(s, value); model.load(); }
  else if (s) { store.setLocal(s, value); applyLook(); render(); }
});

document.addEventListener('submit', (e) => {
  const kind = e.target.dataset.f;
  if (!kind) return;
  e.preventDefault();
  if (kind === 'ask') {
    const text = ui.draft;
    if (!text.trim() || chat.sending) return;
    ui.draft = '';
    chat.send(text);
    return;
  }
  const form = e.target.elements;
  const email = form.email.value.trim(), password = form.password.value;
  const name = form.name?.value.trim() ?? '';
  const problem = ui.register && !name ? 'Enter your name.' : !/^\S+@\S+\.\S+$/.test(email) ? 'That email address is not valid.'
    : !password ? 'Enter your password.' : ui.register && password.length < 6 ? 'At least 6 characters.' : null;
  if (problem) { $('.error', e.target).textContent = tr(problem); return; }
  // The form is redrawn while waiting; the password is put back.
  auth(async () => {
    if (!ui.register) return backend.auth.signIn(email, password);
    // The name is saved just after the account appears.
    const made = await backend.auth.register(name, email, password);
    if (made && account.user) account.user.name = made.name;
  })
    .then(() => { const box = $('#password'); if (box) box.value = password; });
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlayOpen()) closeLayer(); });

// --- When to look again ----------------------------------------------------------

addEventListener('hashchange', () => { if (account.phase === 'ready') { route(); offerCopy(); } });

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (model.tick()) refreshOverlays(); }
  account.syncNow();
});
addEventListener('online', () => account.syncNow());
setInterval(() => {
  if (document.visibilityState === 'visible' && !overlayOpen() && model.tick()) offerCopy();
}, 15000);

// Another tab of this site changed the data.
addEventListener('storage', (e) => {
  if (!e.key?.startsWith('as:') || e.key.startsWith('as:m:')) return;
  clearTimeout(model.other);
  model.other = setTimeout(() => { applyLook(); model.load(); refreshOverlays(); }, 100);
});

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (ui.page === 'settings') render(); });

// The day is decided only once the account's data is here.
const settle = account.onPhase;
account.onPhase = (quiet) => {
  if (account.phase === 'ready' && !quiet) {
    applyLook();
    model.settle();
    ui.page = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
  }
  settle(quiet);
};

applyLook();
render();
account.start();
if ('serviceWorker' in navigator && !window.__amolBackend) navigator.serviceWorker.register('sw.js').catch(() => {});
