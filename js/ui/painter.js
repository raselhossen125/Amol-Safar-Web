// Draws a report on a canvas: the share card, and the pages of the PDF.
// A port of the app's report_painter.dart; units are on a page 1080 wide.
import { tr, digits, formatDate } from '../core.js';
import { PRAYERS, STATUSES } from '../data/repo.js';

export const CARD = [1080, 1920];
export const PAGE = [1080, 1528];
const ROWS = 30;
const FONT = '"Hind Siliguri", "Noto Sans Bengali", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const design = (id, name, head, hero, rows, bg, ink, accent, gold, panel, onAccent, round = 24, line = false) =>
  ({ id, name, head, hero, rows, bg, ink, accent, gold, panel, onAccent, round, line });

export const DESIGNS = [
  design('emerald', 'Emerald', 'band', 'ringLeft', 'bar', ['#F8F4EA', '#F1EAD8'], '#10261F', '#0F5C4A', '#C9A24B', '#FFFFFF', '#FFFFFF'),
  design('night', 'Night sky', 'moon', 'centre', 'card', ['#122B45', '#060F1F'], '#F3F6FB', '#4F86C6', '#F2D27A', 'rgba(255,255,255,0.12)', '#FFFFFF'),
  design('arch', 'Mihrab', 'arch', 'centre', 'pill', ['#FBF3E6', '#F3E2C6'], '#3B2414', '#8A4B25', '#C28B3C', '#FFFBF4', '#FFF6E8', 40),
  design('frame', 'Certificate', 'frame', 'ringRight', 'table', ['#FFFDF7', '#FFFDF7'], '#1F2A44', '#26365E', '#B08D3C', '#F4F1E8', '#FFFFFF', 6),
  design('rose', 'Rose garden', 'ribbon', 'ringRight', 'dot', ['#FFF4F4', '#FBE3E8'], '#45182B', '#9D3A5E', '#D08A5E', '#FFFFFF', '#FFFFFF', 24, true),
  design('side', 'Teal edge', 'sidebar', 'number', 'bar', ['#FFFFFF', '#E4F3F1'], '#0B2B30', '#0E7C86', '#E0A43B', '#FFFFFF', '#FFFFFF', 12, true),
  design('royal', 'Royal', 'medallion', 'centre', 'card', ['#2D1B52', '#140B29'], '#F7F1FF', '#7C5CC4', '#E9C46A', 'rgba(255,255,255,0.12)', '#FFFFFF'),
  design('sunset', 'Sunset', 'split', 'number', 'pill', ['#FFF1DE', '#FFE1D0'], '#3D1F1A', '#C0492F', '#F0A33A', '#FFFAF2', '#FFFFFF'),
  design('paper', 'Simple', 'plain', 'number', 'table', ['#FFFFFF', '#F4F4F5'], '#151515', '#222222', '#8A8A8A', '#FFFFFF', '#FFFFFF', 8),
  design('gold', 'Black gold', 'dome', 'ringLeft', 'dot', ['#1B1A17', '#0A0A09'], '#F6EBCB', '#7A5C1C', '#D9B35A', 'rgba(255,255,255,0.08)', '#FFF4D2', 24, true),
];
export const designById = (id) => DESIGNS.find((d) => d.id === id) ?? DESIGNS[0];

export function dayName(ref) {
  return ref.isDaily ? formatDate('EEE d MMM', ref.date) : tr('Day {day}', { day: ref.day });
}
export function periodLabel(p) {
  const a = p.anchor;
  if (a.isDaily) {
    if (p.kind === 'day') return formatDate('EEEE, d MMMM yyyy', a.date);
    if (p.kind === 'week') return `${formatDate('d MMM', p.days[0].date)} – ${formatDate('d MMM yyyy', p.days.at(-1).date)}`;
    return formatDate('MMMM yyyy', a.date);
  }
  const ramadan = tr('Ramadan {year}', { year: a.year });
  if (p.kind === 'day') return `${ramadan} · ${tr('Day {day}', { day: a.day })}`;
  if (p.kind === 'week') return `${ramadan} · ${tr('Days {from}–{to}', { from: p.days[0].day, to: p.days.at(-1).day })}`;
  return ramadan;
}
export const kindName = (k) => tr({ day: 'Daily report', week: 'Weekly report', month: 'Monthly report' }[k]);

/** The day-by-day lines of a week or month, split into pages. */
export function detailPages(report) {
  if (report.period.kind === 'day') return [];
  const pages = [];
  let page = [];
  for (const day of report.days) {
    if (!day.items.length) continue;
    const head = { day: dayName(day.ref), count: day.summary.count, target: day.summary.target };
    if (page.length > ROWS - 2) { pages.push(page); page = []; }
    page.push(head);
    for (const e of day.items) {
      if (page.length >= ROWS) { pages.push(page); page = [head]; }
      page.push({ name: e.title, count: e.currentCount, target: e.target });
    }
  }
  if (page.length) pages.push(page);
  return pages;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const alpha = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;
const mix = (a, b, t) => `rgb(${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t)).join(',')})`;
const R = (x, y, w, h) => ({ x, y, w, h, get r() { return this.x + this.w; }, get b() { return this.y + this.h; }, get cx() { return this.x + this.w / 2; }, get cy() { return this.y + this.h / 2; } });
const LTRB = (l, t, r, b) => R(l, t, r - l, b - t);
const deflate = (r, n) => R(r.x + n, r.y + n, r.w - 2 * n, r.h - 2 * n);

/** Draws onto `ctx`, whose canvas is `width` pixels wide. */
export function drawReport(ctx, width, height, report, d, { userName = '', page = null, pageNumber = 1, pageCount = 1 } = {}) {
  const W = 1080;
  const H = (height * W) / width;
  const dark = rgb(d.ink).reduce((s, v) => s + v, 0) > 400;
  const P = Math.PI;

  const path = (r, radius) => {
    ctx.beginPath();
    const c = Math.max(0, Math.min(radius, r.w / 2, r.h / 2));
    ctx.moveTo(r.x + c, r.y);
    ctx.arcTo(r.r, r.y, r.r, r.b, c);
    ctx.arcTo(r.r, r.b, r.x, r.b, c);
    ctx.arcTo(r.x, r.b, r.x, r.y, c);
    ctx.arcTo(r.x, r.y, r.r, r.y, c);
    ctx.closePath();
  };
  const box = (r, color, radius = d.round) => { path(r, radius); ctx.fillStyle = color; ctx.fill(); };
  const stroke = (r, color, w, radius) => { path(r, radius); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };
  const circle = (x, y, radius, color) => { ctx.beginPath(); ctx.arc(x, y, radius, 0, 2 * P); ctx.fillStyle = color; ctx.fill(); };
  const rect = (r, color) => { ctx.fillStyle = color; ctx.fillRect(r.x, r.y, r.w, r.h); };
  const linear = (x0, y0, x1, y1, colors) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  };
  const accentShade = (r) => linear(r.x, r.y, r.r, r.b, [d.accent, mix(d.accent, '#000000', 0.32)]);

  /** One line, made smaller if needed; very long names are cut short. */
  function text(value, r, size, { color = d.ink, weight = 500, align = 'left' } = {}) {
    let s = String(value);
    if (!s || r.w <= 0) return;
    let font = size;
    const set = () => { ctx.font = `${weight} ${font}px ${FONT}`; return ctx.measureText(s).width; };
    let w = set();
    for (let i = 0; i < 3 && (w > r.w || font * 1.25 > r.h + 2); i++) {
      font *= Math.min(r.w / w, Math.min(1, r.h / (font * 1.25))) * 0.98;
      w = set();
    }
    if (font < size * 0.7) {
      font = size * 0.7;
      w = set();
      if (w > r.w) {
        const chars = [...s];
        while (chars.length > 1 && w > r.w) { chars.pop(); s = chars.join('') + '…'; w = ctx.measureText(s).width; }
      }
    }
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const x = align === 'center' ? r.cx - w / 2 : align === 'right' ? r.r - w : r.x;
    ctx.fillText(s, x, r.cy);
  }

  /** A raised panel: a soft shadow on light designs, a fine edge on dark. */
  function card(r, radius = d.round) {
    ctx.save();
    if (!dark) {
      ctx.shadowColor = alpha(d.accent, 0.16);
      ctx.shadowBlur = 24 * (width / W);
      ctx.shadowOffsetY = 8 * (width / W);
    }
    box(r, d.panel, radius);
    ctx.restore();
    stroke(r, alpha(d.gold, dark ? 0.35 : 0.22), 2, radius);
  }
  function glow(x, y, radius, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, alpha(color, dark ? 0.2 : 0.1));
    g.addColorStop(1, alpha(color, 0));
    circle(x, y, radius, g);
  }
  function bar(r, value, track) {
    box(r, track, r.h / 2);
    if (value <= 0) return;
    const w = Math.max(r.h, r.w * Math.min(1, value));
    box(R(r.x, r.y, w, r.h), linear(r.x, 0, r.r, 0, value >= 1 ? [d.gold, mix(d.gold, '#FFFFFF', 0.3)] : [d.accent, d.gold]), r.h / 2);
  }
  function check(x, y, size, color) {
    ctx.beginPath();
    ctx.moveTo(x - size * 0.5, y);
    ctx.lineTo(x - size * 0.12, y + size * 0.38);
    ctx.lineTo(x + size * 0.52, y - size * 0.36);
    ctx.strokeStyle = color;
    ctx.lineWidth = size * 0.22;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  function ring(x, y, radius, percent) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * P);
    ctx.lineWidth = radius * 0.19;
    ctx.strokeStyle = alpha(d.ink, 0.09);
    ctx.stroke();
    if (percent <= 0) return;
    let g = d.accent;
    if (ctx.createConicGradient) {
      g = ctx.createConicGradient(-P / 2, x, y);
      [d.gold, d.accent, d.gold].forEach((c, i) => g.addColorStop(i / 2, c));
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, -P / 2, -P / 2 + (2 * P * percent) / 100);
    ctx.strokeStyle = g;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  function gauge(x, y, radius) {
    ring(x, y, radius, report.percent);
    text(`${digits(report.percent)}%`, R(x - radius * 0.7, y - radius * 0.41, radius * 1.4, radius * 0.66), radius * 0.5, { weight: 900, align: 'center' });
    text(tr('of the goal'), R(x - radius * 0.65, y + radius * 0.2, radius * 1.3, radius * 0.28), radius * 0.19, { color: alpha(d.ink, 0.6), align: 'center' });
  }
  function star(x, y, radius, color, outline = 0) {
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((i * P) / 4);
      const k = radius * 0.76;
      const r = R(-k, -k, 2 * k, 2 * k);
      outline ? stroke(r, color, outline, radius * 0.14) : box(r, color, radius * 0.14);
      ctx.restore();
    }
  }
  function crescent(x, y, radius, color) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(x + radius * 0.46, y - radius * 0.28, radius * 0.84, 0, 2 * P);
    ctx.clip('evenodd');
    circle(x, y, radius, color);
    ctx.restore();
  }

  const kind = report.period.kind;
  const subtitle = userName ? `${kindName(kind)} · ${userName}` : kindName(kind);
  const ramadan = !report.period.anchor.isDaily;

  function titles(r, { color = d.ink, capsule = alpha(d.gold, 0.2), capsuleInk = d.ink, align = 'center' } = {}) {
    ctx.font = `700 28px ${FONT}`;
    const w = Math.min(r.w, ctx.measureText(subtitle).width + 60);
    const pill = R(align === 'left' ? r.x : r.cx - w / 2, r.y, w, 52);
    box(pill, capsule, 26);
    text(subtitle, deflate(pill, 6), 28, { color: capsuleInk, weight: 700, align: 'center' });
    text(periodLabel(report.period), R(r.x, r.y + 66, r.w, 84), 60, { color, weight: 900, align });
  }

  function header() {
    const onPill = 'rgba(255,255,255,0.18)';
    const onAccent = { color: d.onAccent, capsule: onPill, capsuleInk: d.onAccent };
    switch (d.head) {
      case 'band': {
        const r = R(0, 0, W, 250);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 180);
        ctx.arcTo(W, 250, W - 70, 250, 70); ctx.lineTo(70, 250); ctx.arcTo(0, 250, 0, 180, 70);
        ctx.closePath();
        ctx.fillStyle = accentShade(r);
        ctx.fill();
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, 250); ctx.clip();
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath(); ctx.arc(1040, 20, i * 80, 0, 2 * P);
          ctx.lineWidth = 3; ctx.strokeStyle = alpha(d.gold, 0.35); ctx.stroke();
        }
        ctx.restore();
        titles(R(60, 50, 960, 160), onAccent);
        return 290;
      }
      case 'arch': {
        const shape = (dy) => {
          ctx.beginPath();
          ctx.moveTo(70, 300 + dy); ctx.lineTo(70, 180 + dy);
          ctx.bezierCurveTo(70, 70 + dy, 420, 80 + dy, 540, 16 + dy);
          ctx.bezierCurveTo(660, 80 + dy, 1010, 70 + dy, 1010, 180 + dy);
          ctx.lineTo(1010, 300 + dy); ctx.closePath();
        };
        shape(0); ctx.fillStyle = accentShade(R(70, 16, 940, 284)); ctx.fill();
        shape(-10); ctx.lineWidth = 4; ctx.strokeStyle = d.gold; ctx.stroke();
        titles(R(120, 108, 840, 160), onAccent);
        return 336;
      }
      case 'frame': {
        const outer = R(24, 24, 1032, H - 48);
        stroke(outer, d.gold, 6, 18);
        stroke(deflate(outer, 14), d.accent, 2, 10);
        for (const [x, y] of [[24, 24], [1056, 24], [24, H - 24], [1056, H - 24]]) star(x, y, 30, d.gold);
        titles(R(90, 72, 900, 160), { color: d.accent });
        rect(R(390, 250.5, 300, 3), d.gold);
        star(540, 252, 14, d.gold);
        return 284;
      }
      case 'sidebar': {
        rect(R(0, 0, 34, H), accentShade(R(0, 0, 34, H)));
        rect(R(34, 0, 6, H), d.gold);
        star(960, 130, 70, alpha(d.accent, 0.14));
        crescent(960, 130, 34, d.gold);
        titles(R(86, 56, 780, 160), { align: 'left', capsule: d.accent, capsuleInk: d.onAccent });
        return 244;
      }
      case 'medallion': {
        glow(540, 130, 230, d.gold);
        star(540, 130, 104, d.accent);
        star(540, 130, 84, d.gold, 3);
        const a = report.period.anchor;
        if (kind === 'day') text(digits(a.isDaily ? a.date.getDate() : a.day), R(484, 74, 112, 112), 68, { color: d.onAccent, weight: 900, align: 'center' });
        else crescent(540, 130, 46, d.gold);
        titles(R(60, 250, 960, 160));
        return 432;
      }
      case 'split': {
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 230);
        ctx.quadraticCurveTo(760, 180, 540, 250); ctx.quadraticCurveTo(300, 325, 0, 270); ctx.closePath();
        ctx.fillStyle = accentShade(R(0, 0, W, 310)); ctx.fill();
        circle(940, 110, 64, alpha(d.gold, 0.9));
        circle(940, 110, 94, alpha(d.gold, 0.22));
        titles(R(60, 46, 790, 160), { align: 'left', ...onAccent });
        return 330;
      }
      case 'moon': {
        glow(930, 124, 190, d.gold);
        crescent(930, 124, 76, d.gold);
        for (let i = 0; i < 34; i++) circle(30 + ((i * 397) % 1020), 12 + ((i * 83) % 270), i % 4 === 0 ? 3.5 : 1.8, 'rgba(255,255,255,0.7)');
        titles(R(60, 64, 760, 160), { align: 'left', capsule: onPill });
        return 264;
      }
      case 'plain': {
        titles(R(60, 54, 960, 160), { align: 'left', capsule: d.accent, capsuleInk: d.onAccent });
        rect(R(60, 222, 120, 8), d.accent);
        rect(R(180, 225, 840, 2), alpha(d.gold, 0.5));
        return 256;
      }
      case 'ribbon': {
        const r = R(40, 40, 1000, 220);
        box(r, accentShade(r), 110);
        stroke(deflate(r, 12), d.gold, 3, 98);
        star(140, 150, 30, d.gold);
        star(940, 150, 30, d.gold);
        titles(R(190, 70, 700, 160), onAccent);
        return 292;
      }
      default: {
        ctx.beginPath(); ctx.ellipse(540, 310, 450, 280, 0, P, 2 * P); ctx.closePath();
        ctx.fillStyle = linear(0, 30, 0, 310, [alpha(d.accent, 0.75), alpha(d.accent, 0)]); ctx.fill();
        for (const grow of [0, 18]) {
          ctx.beginPath(); ctx.ellipse(540, 310, 450 + grow, 280 + grow, 0, P, 2 * P);
          ctx.lineWidth = grow === 0 ? 4 : 2; ctx.strokeStyle = d.gold; ctx.stroke();
        }
        crescent(540, 88, 30, d.gold);
        titles(R(150, 140, 780, 160), { color: d.onAccent });
        return 324;
      }
    }
  }

  function figure(r, [label, value], align = 'center') {
    text(value, R(r.x, r.y, r.w, r.h * 0.64), r.h * 0.5, { weight: 900, align });
    text(label, R(r.x, r.y + r.h * 0.66, r.w, r.h * 0.34), 26, { color: alpha(d.ink, 0.62), align });
  }

  function hero(r) {
    card(r, d.round + 8);
    const body = LTRB(r.x, r.y, r.r, r.b - 70);
    const first = report.days[0].summary;
    const figures = [
      [tr('Total count'), digits(report.totalCount)],
      kind === 'day' ? [tr('Goals done'), digits(`${first.completed}/${first.items}`)] : [tr('Daily average'), digits(report.averageCount)],
    ];
    const radius = body.h * 0.4;
    if (d.hero === 'ringLeft' || d.hero === 'ringRight') {
      const left = d.hero === 'ringLeft';
      const cx = left ? r.x + radius + 60 : r.r - radius - 60;
      gauge(cx, body.cy + 8, radius);
      const side = LTRB(left ? cx + radius + 50 : r.x + 50, body.y + 16, left ? r.r - 40 : cx - radius - 50, body.b);
      figures.forEach((f, i) => figure(R(side.x, side.y + (i * side.h) / 2, side.w, side.h / 2 - 6), f, 'left'));
    } else if (d.hero === 'centre') {
      gauge(r.cx, body.cy + 8, radius);
      const w = r.w / 2 - radius - 50;
      figures.forEach((f, i) => figure(R(i === 0 ? r.x + 20 : r.r - 20 - w, body.cy - 56, w, 130), f));
    } else {
      const half = r.w * 0.55;
      figure(R(r.x + 44, body.y + 20, half - 44, 160), figures[0], 'left');
      figure(R(r.x + half + 20, body.y + 46, r.w - half - 60, 122), figures[1], 'right');
      const b = LTRB(r.x + 44, body.b - 40, r.r - 190, body.b - 14);
      bar(b, report.percent / 100, alpha(d.ink, 0.1));
      text(`${digits(report.percent)}%`, LTRB(b.r + 12, b.y - 14, r.r - 40, b.b + 14), 44, { weight: 900, align: 'right' });
    }
    const line = LTRB(r.x + 26, r.b - 66, r.r - 26, r.b - 14);
    box(line, alpha(d.gold, 0.18), 26);
    const headline = report.totalTarget > 0 && report.percent === 100
      ? tr('Every goal is done, Alhamdulillah')
      : kind === 'day' ? tr('Goals left: {n}', { n: first.items - first.completed })
      : tr('Days fully complete: {n}', { n: report.fullDays });
    const top = report.amols[0]?.count ? report.amols[0] : null;
    text([headline, ...(top ? [`${tr('Most recited')}: ${top.title}`] : [])].join('   ✦   '), deflate(line, 8), 28, { weight: 700, align: 'center' });
  }

  function journey(r) {
    const first = report.days[0].ref.day, last = report.days.at(-1).ref.day;
    text(first === last ? tr('Day {day} of 30', { day: first }) : tr('Days {from}–{to}', { from: first, to: last }),
      R(r.x, r.y, r.w * 0.6, 40), 28, { weight: 800 });
    text(tr('Days left: {n}', { n: 30 - last }), R(r.x + r.w * 0.6, r.y, r.w * 0.4, 40), 26, { color: alpha(d.ink, 0.65), align: 'right' });
    const step = r.w / 30;
    for (let n = 1; n <= 30; n++) {
      const current = n >= first && n <= last;
      box(R(r.x + (n - 1) * step + 3, r.y + (current ? 48 : 56), step - 6, current ? 38 : 22),
        current ? d.gold : n < first ? alpha(d.accent, dark ? 0.9 : 0.55) : alpha(d.ink, 0.1), 8);
    }
  }

  function prayerDay(r) {
    const day = report.days[0].prayers;
    const count = PRAYERS.length + (day.tarawih ? 1 : 0);
    const w = (r.w - 14 * (count - 1)) / count;
    for (let i = 0; i < count; i++) {
      const tarawih = i === PRAYERS.length;
      const status = tarawih ? null : day.prayers[PRAYERS[i][0]];
      const done = tarawih || !!status;
      const cell = R(r.x + i * (w + 14), r.y, w, r.h);
      card(cell, Math.min(d.round, 28));
      circle(cell.cx, cell.y + 46, 27, !done ? alpha(d.ink, 0.1) : status === 'qaza' ? alpha(d.gold, 0.6) : d.accent);
      if (done) check(cell.cx, cell.y + 46, 26, d.onAccent);
      text(tr(tarawih ? 'Tarawih' : PRAYERS[i][1]), R(cell.x + 6, cell.y + 80, w - 12, 36), 26, { weight: 800, align: 'center' });
      const label = status ? tr(STATUSES.find((s) => s[0] === status)[1]) : tarawih ? '' : '—';
      text(label, R(cell.x + 6, cell.y + 116, w - 12, 30), 21, { color: alpha(d.ink, 0.62), align: 'center' });
    }
  }

  function prayerTotals(r) {
    const figures = [
      [tr('Prayers'), digits(`${report.prayersMarked}/${report.openDays.length * 5}`)],
      ...['jamaat', 'onTime', 'qaza'].map((s) => [tr(STATUSES.find((x) => x[0] === s)[1]), digits(report.prayerCount(s))]),
      ...(report.tarawih ? [[tr('Tarawih'), digits(report.tarawih)]] : []),
    ];
    card(r, Math.min(d.round, 30));
    const w = r.w / figures.length;
    figures.forEach((f, i) => figure(R(r.x + i * w + 6, r.y + 12, w - 12, r.h - 22), f));
  }

  const short = (day) => (day.ref.isDaily && kind === 'week' ? formatDate('EEE', day.ref.date) : digits(day.ref.day));

  function columns(r) {
    const step = r.w / report.days.length;
    report.days.forEach((day, i) => {
      const x = r.x + i * step + step * 0.18, w = step * 0.64;
      const track = LTRB(x, r.y + 40, x + w, r.b - 42);
      box(track, alpha(d.ink, 0.08), 12);
      const value = (day.percent ?? 0) / 100;
      if (value > 0) box(LTRB(x, track.b - track.h * value, x + w, track.b), value >= 1 ? d.gold : d.accent, 12);
      text(day.open ? digits(day.summary.count) : '', R(x - 8, r.y, w + 16, 34), 24, { align: 'center', weight: 700 });
      text(short(day), R(x - 8, r.b - 34, w + 16, 34), 24, { align: 'center' });
    });
  }

  function lineChart(r) {
    const plot = LTRB(r.x + 70, r.y + 14, r.r - 14, r.b - 40);
    for (let p = 0; p <= 100; p += 50) {
      const y = plot.b - (plot.h * p) / 100;
      rect(R(plot.x, y - 1, plot.w, 2), alpha(d.ink, 0.12));
      text(`${digits(p)}%`, R(r.x, y - 16, 62, 32), 22, { align: 'right' });
    }
    const n = report.days.length;
    const points = [];
    let drawing = false;
    ctx.beginPath();
    report.days.forEach((day, i) => {
      const x = plot.x + (plot.w * i) / Math.max(1, n - 1);
      if (n <= 7 || i % 5 === 0) text(short(day), R(x - 34, plot.b + 8, 68, 30), 22, { align: 'center' });
      if (!day.open) { drawing = false; return; }
      const y = plot.b - (plot.h * (day.percent ?? 0)) / 100;
      points.push([x, y, drawing]);
      drawing = true;
    });
    ctx.beginPath();
    for (const [x, y, joined] of points) joined ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    ctx.strokeStyle = d.accent; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke();
    for (const [x, y] of points) circle(x, y, 7, d.gold);
  }

  function heatmap(r) {
    const first = report.days[0].ref;
    const blanks = first.isDaily ? (first.date.getDay() + 1) % 7 : 0;
    const rows = Math.ceil((blanks + report.days.length) / 7);
    const w = r.w / 7, h = r.h / rows;
    report.days.forEach((day, i) => {
      const at = i + blanks;
      const cell = deflate(R(r.x + (at % 7) * w, r.y + Math.floor(at / 7) * h, w, h), 4);
      const p = day.percent;
      const strength = !p ? 0 : p >= 100 ? 1 : p >= 75 ? 0.75 : p >= 50 ? 0.5 : 0.25;
      box(cell, strength === 0 ? alpha(d.ink, day.open ? 0.08 : 0.02) : alpha(d.accent, strength), 10);
      if (p === 100) stroke(cell, d.gold, 4, 10);
      text(day.open && p !== null ? `${digits(day.ref.day)} · ${digits(p)}%` : digits(day.ref.day), deflate(cell, 3), 23,
        { color: strength >= 0.5 ? d.onAccent : d.ink, weight: 700, align: 'center' });
    });
  }

  function row(r, a, index) {
    const value = a.percent / 100;
    const done = a.percent >= 100;
    const amount = `${digits(a.count)} / ${digits(a.target)}`;
    const font = Math.min(36, r.h * 0.38);
    const side = Math.min(r.w * 0.36, 260);
    const pad = Math.min(26, r.h * 0.24);
    const labels = (line) => {
      text(a.title, R(line.x, line.y, line.w - side - 10, line.h), font, { weight: 700 });
      text(amount, R(line.r - side, line.y, side, line.h), font, { weight: 800, align: 'right' });
    };
    const badge = (x, y, radius, label) => {
      circle(x, y, radius, done ? d.gold : d.accent);
      if (done) check(x, y, radius, dark ? d.bg[1] : '#FFFFFF');
      else text(label, R(x - radius * 0.82, y - radius * 0.82, radius * 1.64, radius * 1.64), radius * 0.8, { color: d.onAccent, weight: 800, align: 'center' });
    };
    const track = alpha(d.ink, 0.1);
    const radius = Math.min(d.round, r.h / 2);
    if (r.w < 360) {
      card(r, Math.min(radius, 16));
      const line = LTRB(r.x + 12, r.y, r.r - 12, r.y + r.h * 0.78);
      text(a.title, R(line.x, line.y, line.w * 0.58, line.h), font, { weight: 700 });
      text(amount, LTRB(line.x + line.w * 0.6, line.y, line.r, line.b), font, { weight: 800, align: 'right' });
      bar(LTRB(line.x, r.b - r.h * 0.18, line.r, r.b - r.h * 0.08), value, track);
      return;
    }
    if (d.rows === 'bar') {
      card(r, radius);
      labels(LTRB(r.x + pad, r.y, r.r - pad, r.y + r.h * 0.7));
      bar(LTRB(r.x + pad, r.b - r.h * 0.24, r.r - pad, r.b - r.h * 0.12), value, track);
    } else if (d.rows === 'table') {
      if (index % 2 === 0) card(r, radius);
      const mark = r.h * 0.3;
      badge(r.x + pad + mark, r.cy, mark, digits(a.percent));
      labels(LTRB(r.x + pad + mark * 2 + 18, r.y, r.r - pad, r.b));
      rect(R(r.x, r.b + 1, r.w, 1.5), track);
    } else if (d.rows === 'pill') {
      card(r, r.h / 2);
      if (value > 0) {
        ctx.save();
        path(r, r.h / 2);
        ctx.clip();
        const fill = R(r.x, r.y, r.w * value, r.h);
        rect(fill, linear(fill.x, 0, fill.r, 0, [alpha(d.gold, 0.12), alpha(d.gold, 0.46)]));
        ctx.restore();
      }
      labels(deflate(r, Math.min(34, r.h * 0.3)));
    } else if (d.rows === 'card') {
      card(r, radius);
      const k = r.h * 0.3, x = r.x + pad + k;
      ring(x, r.cy, k, a.percent);
      if (done) check(x, r.cy, k, d.gold);
      else text(digits(a.percent), R(x - k * 0.72, r.cy - k * 0.72, k * 1.44, k * 1.44), k * 0.66, { weight: 800, align: 'center' });
      labels(LTRB(x + k + 22, r.y, r.r - pad, r.b));
    } else {
      card(r, radius);
      const k = r.h * 0.3, x = r.x + pad + k;
      badge(x, r.cy, k, digits(index + 1));
      const from = x + k + 20;
      labels(LTRB(from, r.y, r.r - pad, r.y + r.h * 0.74));
      bar(LTRB(from, r.b - r.h * 0.2, r.r - pad, r.b - r.h * 0.13), value, track);
    }
  }

  function list(area) {
    const amols = report.amols;
    if (!amols.length) {
      text(tr('No Zikr recorded in this period.'), R(area.x, area.y, area.w, 80), 34, { align: 'center' });
      return;
    }
    let cols = 1;
    while (cols < 4 && area.h / Math.ceil(amols.length / cols) < (cols < 3 ? 62 : 46)) cols++;
    const rowHeight = Math.min(142, area.h / Math.ceil(amols.length / cols));
    const w = (area.w - 20 * (cols - 1)) / cols;
    amols.forEach((a, i) => row(R(area.x + (i % cols) * (w + 20), area.y + Math.floor(i / cols) * rowHeight, w, rowHeight * 0.86), a, i));
  }

  function footer(left, w) {
    const r = R(left, H - (d.head === 'frame' ? 100 : 76), w, 40);
    const paged = pageCount > 1;
    star(paged ? r.x + 16 : r.cx - 110, r.cy, 13, d.gold);
    if (!paged) star(r.cx + 110, r.cy, 13, d.gold);
    text('Amol Safar', paged ? R(r.x + 42, r.y, 300, r.h) : r, 28, { color: d.gold, weight: 800, align: paged ? 'left' : 'center' });
    if (paged) text(`${digits(pageNumber)} / ${digits(pageCount)}`, r, 24, { align: 'right' });
  }

  function summary() {
    const left = d.head === 'sidebar' ? 80 : 64;
    const w = W - left - 64;
    let top = header();
    const tall = H > 1700;
    const compact = report.amols.length > 14;
    const gap = tall && !compact ? 30 : 16;
    const heroHeight = tall && !compact ? 340 : compact ? 260 : 290;
    hero(R(left, top, w, heroHeight));
    top += heroHeight + gap;
    if (ramadan && kind !== 'month') { journey(R(left, top, w, 86)); top += 86 + gap; }
    if (report.prayersMarked || report.tarawih) {
      const h = kind === 'day' ? 160 : 130;
      (kind === 'day' ? prayerDay : prayerTotals)(R(left, top, w, h));
      top += h + gap;
    }
    if (kind !== 'day') {
      const h = compact ? (tall ? 300 : 190) : tall ? 380 : 260;
      const area = R(left, top, w, h);
      card(area);
      const inner = deflate(area, 22);
      d.line ? lineChart(inner) : kind === 'month' ? heatmap(inner) : columns(inner);
      top += h + gap;
    }
    list(LTRB(left, top, left + w, H - 112));
    footer(left, w);
  }

  function table() {
    const left = 70, w = 940;
    box(R(left, 56, w, 110), d.accent);
    text(`${periodLabel(report.period)} · ${tr('Day by day')}`, R(left + 24, 66, w - 48, 90), 42, { color: d.onAccent, weight: 900, align: 'center' });
    const cells = (y, h, a, b, c, weight = 500) => {
      text(a, R(left + 20, y, 560, h), 26, { weight });
      text(b, R(left + 590, y, 190, h), 26, { weight, align: 'right' });
      text(c, R(left + 790, y, 130, h), 26, { weight, align: 'right' });
    };
    cells(184, 44, tr('Zikr name'), tr('Count'), tr('Target'), 800);
    const h = (H - 340) / ROWS;
    let y = 236;
    for (const line of page) {
      if (line.day) {
        box(R(left, y + 2, w, h - 4), alpha(d.gold, 0.28), 8);
        cells(y, h, line.day, digits(line.count), digits(line.target), 800);
      } else {
        cells(y, h, `   ${line.name}`, digits(line.count), digits(line.target));
        rect(R(left, y + h - 1, w, 1), alpha(d.ink, 0.12));
      }
      y += h;
    }
    footer(left, w);
  }

  ctx.save();
  ctx.scale(width / W, width / W);
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  rect(R(0, 0, W, H), linear(0, 0, 0, H, d.bg));
  glow(1010, 620, 520, d.accent);
  glow(40, H - 260, 480, d.gold);
  // Faint eight-pointed stars, the app's mark.
  for (let y = 0; y < H + 90; y += 90) {
    for (let x = 0; x < W + 90; x += 90) star(x + (y % 180 ? 45 : 0), y, 22, alpha(d.gold, 0.08), 2);
  }
  page ? table() : summary();
  ctx.restore();
}

export function renderCanvas(size, report, d, options, width = size[0]) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * size[1]) / size[0]);
  drawReport(canvas.getContext('2d'), canvas.width, canvas.height, report, d, options);
  return canvas;
}
