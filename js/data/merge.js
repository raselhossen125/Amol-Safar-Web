// Three-way merge of one stored record; a port of the app's sync_merge.dart.
// `base` is what the cloud and this device last agreed on. Each value is
// canonical JSON, or null when the record does not exist on that side.

/** JSON with map keys in order, so equal data gives equal text. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function mergeRecord(id, base, local, remote, untouched = false) {
  if (local === remote) return local;
  if (base === null && remote !== null && untouched) return remote;
  if (local === base) return remote;
  if (remote === base) return local;
  // Both changed. A change wins over a removal, so nothing is lost.
  if (local === null) return remote;
  if (remote === null) return local;
  try {
    const b = base === null ? null : JSON.parse(base);
    const l = JSON.parse(local);
    const r = JSON.parse(remote);
    switch (id[0]) {
      case 'd': return canonicalJson(items(b, l, r));
      case 'a': return canonicalJson(azkar(b, l, r));
      case 'p': return canonicalJson(fields(b, l, r));
      default: return base === null ? remote : local;
    }
  } catch {
    return local;
  }
}

function count(base, local, remote, hasBase) {
  if (!hasBase) return Math.max(local, remote);
  const b = base ?? 0;
  if (local === b) return remote;
  if (remote === b) return local;
  return Math.max(0, local + remote - b);
}

const byTitle = (list) => new Map(Array.isArray(list) ? list.map((e) => [e.t, e]) : []);

function items(base, local, remote) {
  if (!Array.isArray(local) || !Array.isArray(remote)) throw new TypeError('not a list');
  const b = byTitle(base), l = byTitle(local), r = byTitle(remote);
  const result = [];
  for (const title of new Set([...l.keys(), ...r.keys()])) {
    const bi = b.get(title), li = l.get(title), ri = r.get(title);
    if (!li || !ri) {
      const kept = li ?? ri;
      // Removed on one side: it stays only if the other side changed it.
      if (bi && canonicalJson(bi) === canonicalJson(kept)) continue;
      result.push(kept);
      continue;
    }
    const pick = (k) => (bi && li[k] === bi[k] ? ri[k] : li[k]);
    const arabic = pick('a');
    result.push({
      t: title,
      g: pick('g'),
      c: count(bi?.c, li.c, ri.c, base !== null),
      ...(arabic === undefined ? {} : { a: arabic }),
    });
  }
  return result;
}

const map = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const union = (a, b) => new Set([...Object.keys(a), ...Object.keys(b)]);

function azkar(base, local, remote) {
  const b = map(base), l = map(local), r = map(remote);
  const out = {};
  for (const s of union(l, r)) {
    out[s] = {};
    for (const n of union(map(l[s]), map(r[s]))) {
      out[s][n] = count(map(b[s])[n], map(l[s])[n] ?? 0, map(r[s])[n] ?? 0, base !== null);
    }
  }
  return out;
}

/** Field by field; where both changed one field, this device's wins. */
function fields(base, local, remote) {
  const b = map(base), l = map(local), r = map(remote);
  const out = {};
  for (const k of union(l, r)) {
    const v = base === null ? (l[k] ?? r[k]) : l[k] === b[k] ? r[k] : l[k];
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}
