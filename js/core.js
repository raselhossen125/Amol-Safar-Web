// Language, dates and days. Mirrors the phone app so both read the same data.
import bn from './gen/bn.js';
import webBn from './bn-web.js';
import { places } from './gen/places.js';
import { firstYear, yearCount, daysPerYear } from './config.js';

export const L10n = { bangla: false };
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export const digits = (v) =>
  L10n.bangla ? String(v).replace(/[0-9]/g, (d) => BN_DIGITS[+d]) : String(v);

export function parseCount(text) {
  const t = String(text).trim().replace(/[০-৯]/g, (d) => BN_DIGITS.indexOf(d));
  return /^\d+$/.test(t) ? Number(t) : null;
}

export function tr(english, args = {}) {
  let text = L10n.bangla ? (bn[english] ?? webBn[english] ?? english) : english;
  for (const [k, v] of Object.entries(args)) {
    text = text.replaceAll(`{${k}}`, typeof v === 'number' ? digits(v) : String(v));
  }
  return text;
}

const fmt = {};
function part(date, options) {
  const locale = L10n.bangla ? 'bn-BD' : 'en-US';
  const key = locale + JSON.stringify(options);
  fmt[key] ??= new Intl.DateTimeFormat(locale, options);
  return fmt[key].format(date);
}

export function formatDate(pattern, date) {
  return pattern.replace(/EEEE|EEE|MMMM|MMM|yyyy|d|h|mm|a/g, (t) => {
    switch (t) {
      case 'EEEE': return part(date, { weekday: 'long' });
      case 'EEE': return part(date, { weekday: 'short' });
      case 'MMMM': return part(date, { month: 'long' });
      case 'MMM': return part(date, { month: 'short' });
      case 'yyyy': return digits(date.getFullYear());
      case 'd': return digits(date.getDate());
      case 'h': return digits(date.getHours() % 12 || 12);
      case 'mm': return digits(String(date.getMinutes()).padStart(2, '0'));
      default: return date.getHours() < 12 ? 'AM' : 'PM';
    }
  });
}

// --- Dates -------------------------------------------------------------------

export const dateOnly = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const two = (n) => String(n).padStart(2, '0');
export const dateText = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const daysBetween = (a, b) =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
    Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
export function textDate(text) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text ?? '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

// --- A day of either kind ----------------------------------------------------

export const ramadanRef = (year, day) => ({ year, day, date: null, isDaily: false, key: `${year}_${day}` });
export function dateRef(value) {
  const date = dateOnly(value);
  return { year: date.getFullYear(), day: date.getDate(), date, isDaily: true, key: `date_${dateText(date)}` };
}
export const parseDateKey = (key) => (key.startsWith('date_') ? textDate(key.slice(5)) : null);
export function parseRef(key) {
  const date = parseDateKey(key);
  if (date) return dateRef(date);
  const m = /^(\d+)_(\d+)$/.exec(key);
  return m ? ramadanRef(+m[1], +m[2]) : null;
}

// --- Sunset and Ramadan ------------------------------------------------------

export { places };
export const placeById = (id) => places.find((p) => p[0] === id) ?? places[0];

/** The moment of sunset at a place on the calendar date of `date`. */
export function sunset(date, [, , latitude, longitude]) {
  const rad = (d) => (d * Math.PI) / 180;
  const days =
    Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2000, 0, 1)) / 86400000) -
    longitude / 360;
  const anomaly = rad((357.5291 + 0.98560028 * days) % 360);
  const centre = 1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly);
  const lambda = rad(((anomaly * 180) / Math.PI + centre + 180 + 102.9372) % 360);
  const noon = days + 0.0053 * Math.sin(anomaly) - 0.0069 * Math.sin(2 * lambda);
  const declination = Math.asin(Math.sin(lambda) * Math.sin(rad(23.4397)));
  const lat = rad(latitude);
  const cos = (Math.sin(rad(-0.833)) - Math.sin(lat) * Math.sin(declination)) / (Math.cos(lat) * Math.cos(declination));
  const hour = Math.acos(Math.max(-1, Math.min(1, cos)));
  const since = noon + hour / (2 * Math.PI);
  return new Date(Date.UTC(2000, 0, 1, 12) + Math.round(since * 86400) * 1000);
}

export const maghrib = (store, date) => sunset(date, placeById(store.local('place', 'dhaka')));

/** A Ramadan day begins at Maghrib, so from sunset it is already tomorrow's. */
export function ramadanDate(store, now) {
  const date = dateOnly(now);
  return now < maghrib(store, date) ? date : addDays(date, 1);
}

/** 1 Ramadan from the arithmetic calendar plus a day for moon sighting. */
export function estimatedRamadanStart(year) {
  for (let h = year - 580; h <= year - 576; h++) {
    const jdn = 237 + (h - 1) * 354 + Math.trunc((3 + 11 * h) / 30) + 1948439;
    const date = new Date(2000, 0, 1 + jdn - 2451545 + 1);
    if (date.getFullYear() === year) return date;
  }
  return new Date(year, 2, 1);
}

export const ramadanStart = (store, year) =>
  textDate(store.get(`ramadanStart_${year}`)) ?? estimatedRamadanStart(year);

export function currentRamadanYear(store, today) {
  const over = daysBetween(ramadanStart(store, today.getFullYear()), today) >= daysPerYear;
  const year = over ? today.getFullYear() + 1 : today.getFullYear();
  return Math.max(firstYear, Math.min(firstYear + yearCount - 1, year));
}
