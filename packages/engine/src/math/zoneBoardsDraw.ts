/*
 * Zeichenhilfen für Bildzonen-Tafeln (#2006, Lernart „Bild-Hotspot“): Formen aus Punktlisten, die zugleich gezeichnet und als Maske verwendet
 * werden. So liegt jede Zone genau auf dem gezeichneten Teil. Alle Angaben in Zeicheneinheiten der Tafel (`w` × `h`), y nach unten.
 *
 * Aufbau einer Tafel: Formen (`blob`, `poly`, `oval`, `tube`) ergeben mit `paint` das Bild und mit `zone` die Maske; `boardOf` rechnet daraus das
 * Anki-Feld „Occlusion“, die Anker der Nummern und die Zielpunkte der Führungslinien.
 */
import type { ZoneBoard } from './zoneBoards';

export type Pt = readonly [number, number];

/** Umrisse deckender Formen: immer dunkel, damit helle Flächen (Knochen) auch im dunklen Aussehen Konturen haben. */
export const INK = '#262b33';
/** Umrisse durchscheinender Formen und Linien direkt auf dem Grund: passen sich hell und dunkel an. */
export const EDGE = 'currentColor';

/** Ruhige, mittelhelle Flächenfarben: Sie decken und bleiben auf hellem wie auf dunklem Grund mit `currentColor`-Linien lesbar. */
export const TONE = {
  red: '#d9756b',
  redDeep: '#b9524c',
  blue: '#6f9fd0',
  blueDeep: '#4f7fb3',
  pink: '#e3a3a8',
  rose: '#d98aa8',
  skin: '#dcb592',
  bone: '#d9ccae',
  cream: '#e2d6b8',
  yellow: '#e0b84f',
  orange: '#e09a4f',
  brown: '#a9805c',
  green: '#7fae6a',
  greenDeep: '#5c8f56',
  teal: '#6fb0a8',
  violet: '#a58cc4',
  grey: '#a3abb3',
  white: '#eceae4',
} as const;

const n2 = (x: number): string => String(Math.round(x * 100) / 100);
const n4 = (x: number): string => String(Math.round(x * 10000) / 10000).replace(/^(-?)0\./, '$1.');
const n3 = (x: number): string => String(Math.round(x * 1000) / 1000).replace(/^(-?)0\./, '$1.');

/** Eine Form: ihr SVG-Element ohne Füllung und Linie (`open`) und ihr Umriss als Maske. */
export interface Shape {
  open: string;
  mask: { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number } | { kind: 'polygon'; points: Pt[] };
}

/** Punkte einer glatten Kurve (Catmull-Rom) durch die Stützpunkte. */
export function smooth(pts: readonly Pt[], closed: boolean, per: number): Pt[] {
  const k = pts.length;
  const at = (i: number): Pt => (closed ? pts[(i + k) % k]! : pts[Math.max(0, Math.min(k - 1, i))]!);
  const out: Pt[] = [];
  for (let i = 0; i < (closed ? k : k - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < per; s++) {
      const t = s / per;
      const c = (a: 0 | 1): number => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t * t * t);
      out.push([c(0), c(1)]);
    }
  }
  if (!closed) out.push(pts[k - 1]!);
  return out;
}

/** Pfad einer glatten Kurve durch die Stützpunkte (Bézier-Form derselben Kurve). */
export function curvePath(pts: readonly Pt[], closed = false): string {
  const k = pts.length;
  const at = (i: number): Pt => (closed ? pts[(i + k) % k]! : pts[Math.max(0, Math.min(k - 1, i))]!);
  let d = `M${n2(pts[0]![0])} ${n2(pts[0]![1])}`;
  for (let i = 0; i < (closed ? k : k - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${[p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]].map(n2).join(' ')}`;
  }
  return closed ? `${d}Z` : d;
}

/** Glatte geschlossene Form durch die Stützpunkte. */
export const blob = (...pts: Pt[]): Shape => ({ open: `<path d="${curvePath(pts, true)}"`, mask: { kind: 'polygon', points: smooth(pts, true, pts.length > 14 ? 1 : 2) } });

/** Vieleck mit leicht gerundeten Ecken (Linienverbindung rund). */
export const poly = (...pts: Pt[]): Shape => ({ open: `<path d="M${pts.map((p) => `${n2(p[0])} ${n2(p[1])}`).join('L')}Z"`, mask: { kind: 'polygon', points: [...pts] } });

export const box = (x: number, y: number, w: number, h: number): Shape => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);

export const oval = (cx: number, cy: number, rx: number, ry: number = rx): Shape => ({
  open: `<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2(rx)}" ry="${n2(ry)}"`,
  mask: { kind: 'ellipse', cx, cy, rx, ry },
});

/** Ausschnitt eines Rings um (cx, cy) zwischen den Radien r1 und r2, Winkel in Grad (0 = rechts, 90 = unten). */
export function ringPart(cx: number, cy: number, r1: number, r2: number, from: number, to: number, steps = 12): Shape {
  const arc = (r: number, a: number, b: number): Pt[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const w = ((a + ((b - a) * i) / steps) * Math.PI) / 180;
      return [cx + r * Math.cos(w), cy + r * Math.sin(w)] as const;
    });
  const [a, b, c, d] = [arc(r2, from, to)[0]!, arc(r2, from, to)[steps]!, arc(r1, from, to)[steps]!, arc(r1, from, to)[0]!];
  const large = to - from > 180 ? 1 : 0;
  const p = (q: Pt): string => `${n2(q[0])} ${n2(q[1])}`;
  return {
    open: `<path d="M${p(a)}A${n2(r2)} ${n2(r2)} 0 ${large} 1 ${p(b)}L${p(c)}A${n2(r1)} ${n2(r1)} 0 ${large} 0 ${p(d)}Z"`,
    mask: { kind: 'polygon', points: [...arc(r2, from, to), ...arc(r1, to, from)] },
  };
}

/** Schlauch (Gefäß, Darm, Knochenschaft) entlang einer glatten Mittellinie mit fester oder am Ende anderer Breite. */
export function tube(pts: readonly Pt[], width: number, end: number = width, per = 4): Shape {
  const mid = smooth(pts, false, per);
  const [left, right]: [Pt[], Pt[]] = [[], []];
  mid.forEach((p, i) => {
    const a = mid[Math.max(0, i - 1)]!;
    const b = mid[Math.min(mid.length - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const half = (width + ((end - width) * i) / (mid.length - 1)) / 2;
    const [nx, ny] = [(-(b[1] - a[1]) / len) * half, ((b[0] - a[0]) / len) * half];
    left.push([p[0] + nx, p[1] + ny]);
    right.push([p[0] - nx, p[1] - ny]);
  });
  return poly(...left, ...right.reverse());
}

/** Zeichnet eine Form mit Füllung und Umriss. */
export const paint = (shape: Shape, fill: string, stroke = 2, extra = ''): string =>
  `${shape.open} fill="${fill}" ${stroke > 0 ? `stroke="${extra.includes('fill-opacity') || fill === 'none' ? EDGE : INK}" stroke-width="${n2(stroke)}" stroke-linejoin="round"` : ''} ${extra}/>`;

/** Glatte Linie ohne Füllung. */
export const line = (pts: readonly Pt[], width = 2, color: string = INK, extra = ''): string =>
  `<path d="${curvePath(pts)}" fill="none" stroke="${color}" stroke-width="${n2(width)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

/** Schlauch als Linie mit Umriss (für Verzweigungen: erst alle `rim`, dann alle `core`, dann gibt es keine Nähte). */
export const rim = (pts: readonly Pt[], width: number): string => line(pts, width + 4);
export const core = (pts: readonly Pt[], width: number, color: string): string => line(pts, width, color);

/** Zeichnet mehrere Linienzüge als einen zusammenhängenden Schlauch. */
export const pipes = (parts: readonly { pts: readonly Pt[]; w: number }[], color: string): string => parts.map((p) => rim(p.pts, p.w)).join('') + parts.map((p) => core(p.pts, p.w, color)).join('');

/** Spiegelt Punkte an der senkrechten Achse x = `axis`. */
export const mirror = (axis: number, pts: readonly Pt[]): Pt[] => pts.map(([x, y]) => [2 * axis - x, y] as const);

export interface ZoneSpec {
  shape: Shape;
  /** Mitte der Nummernplakette. */
  at: Pt;
  /** Ziel der Führungslinie auf dem Teil; ohne Angabe sitzt die Plakette auf dem Teil selbst. */
  to?: Pt;
}
export const zone = (shape: Shape, at: Pt, to?: Pt): ZoneSpec => ({ shape, at, ...(to ? { to } : {}) });

/** Setzt eine Tafel zusammen; die Reihenfolge der Zonen ist die Nummer 1, 2, … */
export function boardOf(label: string, w: number, h: number, body: string, zones: readonly ZoneSpec[]): ZoneBoard {
  const anchors: Record<number, [number, number]> = {};
  const targets: Record<number, [number, number]> = {};
  const share = ([x, y]: Pt): [number, number] => [Math.round((x / w) * 10000) / 10000, Math.round((y / h) * 10000) / 10000];
  const occlusion = zones.map(({ shape: { mask }, at, to }, i) => {
    const n = i + 1;
    anchors[n] = share(at);
    if (to) targets[n] = share(to);
    if (mask.kind === 'ellipse') return `{{c${n}::image-occlusion:ellipse:left=${n4((mask.cx - mask.rx) / w)}:top=${n4((mask.cy - mask.ry) / h)}:rx=${n4(mask.rx / w)}:ry=${n4(mask.ry / h)}:oi=1}}`;
    // Anki braucht beim Vieleck die linke obere Ecke zusätzlich zu den Punkten.
    const left = Math.min(...mask.points.map((p) => p[0])) / w;
    const top = Math.min(...mask.points.map((p) => p[1])) / h;
    return `{{c${n}::image-occlusion:polygon:left=${n3(left)}:top=${n3(top)}:points=${mask.points.map((p) => `${n3(p[0] / w)},${n3(p[1] / h)}`).join(' ')}:oi=1}}`;
  });
  return { label, w, h, body, occlusion: occlusion.join('<br>'), anchors, ...(Object.keys(targets).length ? { targets } : {}) };
}
