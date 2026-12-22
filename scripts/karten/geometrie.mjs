/*
 * Geometrie für das Karten-Werkzeug (`erzeugen.mjs`): Projektionen, gemeinsame Grenzen (kleine Topologie), Vereinfachung, Ausschnitt.
 * Bewusst ohne Fremdbibliothek. Punkte sind [x, y]; Ringe ohne wiederholten Endpunkt.
 */
const RAD = Math.PI / 180;

/** Flächentreue Azimutalprojektion (Lambert) um lon0/lat0; Ergebnis in Kilometern, y nach unten. */
export function laea(lon0, lat0) {
  const [l0, p0] = [lon0 * RAD, lat0 * RAD];
  return ([lon, lat]) => {
    const [l, p] = [lon * RAD - l0, lat * RAD];
    const c = 1 + Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l);
    const k = 6371 * Math.sqrt(2 / Math.max(c, 1e-6));
    return [k * Math.cos(p) * Math.sin(l), -k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l))];
  };
}

/** Equal Earth (Šavrič, Patterson, Jenny 2018), flächentreu, Mittelmeridian lon0; `lon` muss schon im Bereich lon0 ± 180 liegen. */
export function equalEarth(lon0) {
  const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
  return ([lon, lat]) => {
    const t = Math.asin((Math.sqrt(3) / 2) * Math.sin(lat * RAD));
    const [t2, t6] = [t * t, t ** 6];
    const x = ((2 * Math.sqrt(3)) * (lon - lon0) * RAD * Math.cos(t)) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1));
    return [6371 * x, -6371 * t * (A4 * t6 * t2 + A3 * t6 + A2 * t2 + A1)];
  };
}

export const ringArea = (r) => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2;

export function bbox(points) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
}

export function insideRing(r, [x, y]) {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit;
  return hit;
}
/** Punkt in einer Fläche aus mehreren Ringen (gerade-ungerade, Löcher zählen mit). */
export const insideRings = (rings, p) => rings.reduce((h, r) => h !== insideRing(r, p), false);

function segDist([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
export const ringDistance = (r, p) => r.reduce((m, a, i) => Math.min(m, segDist(p, a, r[(i + 1) % r.length])), Infinity);

/** Douglas-Peucker für einen offenen Linienzug (Enden bleiben). */
export function simplifyLine(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let [best, at] = [tol, -1];
    for (let i = a + 1; i < b; i++) { const d = segDist(pts[i], pts[a], pts[b]); if (d > best) [best, at] = [d, i]; }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
export function simplifyRing(r, tol) {
  let far = 0;
  r.forEach((p, i) => { if (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > Math.hypot(r[far][0] - r[0][0], r[far][1] - r[0][1])) far = i; });
  const a = simplifyLine(r.slice(0, far + 1), tol);
  const b = simplifyLine([...r.slice(far), r[0]], tol);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/** Halbebene: behält, was `side(p) >= 0` erfüllt (Sutherland-Hodgman). */
export function clipHalf(ring, side) {
  const out = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const [a, b] = [side(p), side(q)];
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
  });
  return out;
}
export function clipRect(ring, [x0, y0, x1, y1]) {
  let r = ring;
  for (const side of [(p) => p[0] - x0, (p) => x1 - p[0], (p) => p[1] - y0, (p) => y1 - p[1]]) { r = clipHalf(r, side); if (r.length < 3) return []; }
  return r;
}

/**
 * Vereinfacht alle Flächen gemeinsam: Grenzen zwischen zwei Flächen sind im Original punktgleich; sie werden an den Knoten (Dreiländerecken)
 * in Bögen zerlegt und jeder Bogen nur einmal vereinfacht, damit keine Lücken entstehen. Bögen, die dieselbe Fläche zweimal nutzt, fallen weg
 * (so verschmelzen z. B. die Staaten eines Kontinents und die Naht bei 180°).
 * `features`: Map Kennung → Ringe in Grad; Ergebnis: Map Kennung → vereinfachte Ringe in Projektionseinheiten.
 */
export function simplifyTopology(features, project, tolerance) {
  const key = (p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
  const pos = new Map();
  const near = new Map();
  const rings = [];
  for (const [id, list] of features)
    for (const raw of list) {
      const ks = [];
      for (const p of raw) { const k = key(p); if (ks[ks.length - 1] !== k) ks.push(k); if (!pos.has(k)) pos.set(k, project(p)); }
      while (ks.length > 1 && ks[0] === ks[ks.length - 1]) ks.pop();
      if (ks.length < 3) continue;
      ks.forEach((k, i) => { const s = near.get(k) ?? near.set(k, new Set()).get(k); s.add(ks[(i + 1) % ks.length]); s.add(ks[(i + ks.length - 1) % ks.length]); });
      rings.push({ id, ks });
    }
  const isNode = (k) => near.get(k).size > 2;
  const arcs = new Map(); // Kennung des Bogens → { pts, users }
  for (const { id, ks } of rings) {
    let nodes = ks.map((k, i) => (isNode(k) ? i : -1)).filter((i) => i >= 0);
    if (nodes.length < 2) {
      // Geschlossener Ring ohne Knoten: an zwei festen Stellen teilen (kleinster und größter Schlüssel), für jede Fläche gleich.
      let [lo, hi] = [0, 0];
      ks.forEach((k, i) => { if (k < ks[lo]) lo = i; if (k > ks[hi]) hi = i; });
      nodes = [...new Set([...nodes, lo, hi])].sort((a, b) => a - b);
    }
    nodes.forEach((a, i) => {
      const b = nodes[(i + 1) % nodes.length];
      const run = b > a ? ks.slice(a, b + 1) : [...ks.slice(a), ...ks.slice(0, b + 1)];
      const back = run.slice().reverse();
      const forward = run.join('|') < back.join('|');
      const canon = forward ? run : back;
      const name = canon.join('|');
      const arc = arcs.get(name) ?? arcs.set(name, { ks: canon, users: [] }).get(name);
      arc.users.push(id);
    });
  }
  const perId = new Map();
  for (const arc of arcs.values()) {
    const pts = simplifyLine(arc.ks.map((k) => pos.get(k)), tolerance);
    const count = new Map();
    for (const u of arc.users) count.set(u, (count.get(u) ?? 0) + 1);
    for (const [u, c] of count) if (c % 2) (perId.get(u) ?? perId.set(u, []).get(u)).push({ a: arc.ks[0], b: arc.ks[arc.ks.length - 1], pts });
  }
  const out = new Map();
  for (const [id, list] of perId) {
    const at = new Map();
    list.forEach((arc, i) => { for (const k of new Set([arc.a, arc.b])) (at.get(k) ?? at.set(k, []).get(k)).push(i); });
    const used = new Set();
    const res = [];
    list.forEach((first, i) => {
      if (used.has(i)) return;
      used.add(i);
      const ring = first.pts.slice();
      let end = first.b;
      while (end !== first.a) {
        const j = at.get(end).find((n) => !used.has(n));
        if (j === undefined) break;
        used.add(j);
        const next = list[j];
        const fwd = next.a === end;
        ring.push(...(fwd ? next.pts : next.pts.slice().reverse()).slice(1));
        end = fwd ? next.b : next.a;
      }
      if (ring.length > 1 && Math.hypot(ring[0][0] - ring.at(-1)[0], ring[0][1] - ring.at(-1)[1]) < 1e-9) ring.pop();
      if (ring.length >= 3) res.push(ring);
    });
    out.set(id, res);
  }
  return out;
}

/** Konvexe Hülle (für Inselstaaten als eine Trefferzone). */
export function hull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.slice().reverse())];
}

/** Korridor um einen Linienzug (Flüsse): ein Vieleck mit halber Breite r, erst die eine, dann die andere Seite. */
export function corridor(line, r) {
  const n = line.map((p, i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  return [...line.map((p, i) => [p[0] + n[i][0] * r, p[1] + n[i][1] * r]), ...line.map((p, i) => [p[0] - n[i][0] * r, p[1] - n[i][1] * r]).reverse()];
}

/** Punkt mit dem größten Abstand zum Rand (Platz für die Nummer). */
export function pole(ring) {
  const [x0, y0, x1, y1] = bbox(ring);
  let best = null;
  let [cx, cy, sx, sy] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  for (let round = 0; round < 4; round++) {
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
      const p = [cx + (i / 12) * sx, cy + (j / 12) * sy];
      if (!insideRing(ring, p)) continue;
      const d = ringDistance(ring, p);
      if (!best || d > best.d) best = { p, d };
    }
    if (!best) return { p: [(x0 + x1) / 2, (y0 + y1) / 2], d: 0 };
    [cx, cy] = best.p; sx /= 5; sy /= 5;
  }
  return best;
}
