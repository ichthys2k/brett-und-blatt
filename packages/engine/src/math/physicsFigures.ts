/*
 * Bildfamilien für Physik-Aufgaben (#1860, Phase P1): Diagramme, Schaltskizzen, Strahlengänge, Kräfte und weitere Zeichnungen. Sie hängen
 * im Katalog von `figures.ts` (`Object.assign(FIGURES, PHYSICS_FIGURES)`) und folgen denselben Regeln: Das Bild entsteht nur aus Zahlen,
 * enthält keinen freien Text (nur feste Beschriftungen wie „t in s“ oder „F₁“, dazu die Zahlen selbst), nutzt `currentColor` und ein festes
 * Orange. Gesuchte Größen stehen nur als „?“ bzw. Buchstabe im Bild und nicht im Alternativtext.
 *
 * Aufrufe (Winkel in Grad, Richtungen mathematisch: 0° rechts, 90° oben):
 *  - Diagramme: `stdiagramm(t1; s1; …)`, `vtdiagramm(t1; v1; …)`, `messreihe(gerade; x1; y1; …)`, `federdehnung(gerade; s1; F1; …)`
 *  - Schaltungen: `reihenschaltung(n)`, `parallelschaltung(n)`, `stromkreis(anordnung; n; schalter; messgerät; stelle; art)`
 *  - Strahlen: `schatten(a; b; d; q)`, `spiegelung(α; frage)`, `brechung(α; medium; frage)`, `sammellinse(g; f; bild)`, `lochkamera(g; b)`
 *  - Kräfte: `kraftpfeile(F1; w1; …)`, `kraeftegleichgewicht(F1; w1; F2; w2; frage)`, `schiefeebene(α)`, `hebel(F; lF; L; lL)`
 *  - Sonstiges: `energiefluss(zu; nutz)`, `mondphase(tage)`, `thermometer(wert; skala)`, `welle(A; λ; frage; einheit)`,
 *    `zerfallskurve(T; N0)`, `atommodell(protonen; neutronen; elektronen)`
 */
import { MathError } from './rational';

/** Gleiche Gestalt wie `FigureDef` in `figures.ts` (dort nicht ausgeführt, um keinen Importkreis zu bauen). */
export interface PhysicsFigureDef {
  label: string;
  usage: string;
  min: number;
  max: number;
  check: (a: number[]) => void;
  draw: (a: number[]) => { w: number; h: number; body: string };
  alt: (a: number[]) => string;
}

const ACCENT = '#e8590c';
const INK = 'currentColor';
const RAD = Math.PI / 180;

const de = (x: number): string => {
  const r = Math.round(x * 1000) / 1000;
  return String(r).replace('-', '−').replace('.', ',');
};
/** Eine Nachkommastelle (für berechnete Werte im Bild). */
const de1 = (x: number): string => de(Math.round(x * 10) / 10);
const fmt = (x: number): string => String(Math.round(x * 100) / 100);
const int = (x: number) => Number.isInteger(x);
const need = (ok: boolean, msg: string) => {
  if (!ok) throw new MathError(msg);
};
const intIn = (x: number, lo: number, hi: number, what: string) => need(int(x) && x >= lo && x <= hi, `${what} muss eine ganze Zahl von ${lo} bis ${hi} sein, nicht ${de(x)}`);
const numIn = (x: number, lo: number, hi: number, what: string) => need(x >= lo && x <= hi, `${what} muss zwischen ${de(lo)} und ${de(hi)} liegen, nicht ${de(x)}`);
const pos = (x: number, hi: number, what: string) => need(x > 0 && x <= hi, `${what} muss größer als 0 und höchstens ${de(hi)} sein, nicht ${de(x)}`);

const line = (x1: number, y1: number, x2: number, y2: number, width = 1.5, extra = '') =>
  `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}"${/\sstroke=/.test(extra) ? '' : ` stroke="${INK}"`} stroke-width="${width}" stroke-linecap="round"${extra}/>`;
const text = (x: number, y: number, s: string, size = 10, anchor = 'middle', extra = '') =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}" text-anchor="${anchor}"${/\sfill=/.test(extra) ? '' : ` fill="${INK}"`} font-family="system-ui, sans-serif"${extra}>${s}</text>`;
const rect = (x: number, y: number, w: number, h: number, extra = '') => `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"${extra}/>`;
const circ = (cx: number, cy: number, r: number, extra = '') => `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}"${extra}/>`;
const dot = (cx: number, cy: number, r = 2.2, color = INK) => circ(cx, cy, r, ` fill="${color}"`);
const DASH = ' stroke-dasharray="4 3"';
const FAINT = ' stroke-opacity="0.35"';
/** Tiefgestellter Index hinter einem Buchstaben, z. B. `F` + `G`. */
const sub = (base: string, idx: string) => `${base}<tspan dy="2.5" font-size="7">${idx}</tspan>`;
const poly = (pts: [number, number][], extra = '') => `<polygon points="${pts.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ')}"${extra}/>`;

/** Pfeil mit gefüllter Spitze von (x1, y1) nach (x2, y2). */
function arrow(x1: number, y1: number, x2: number, y2: number, width = 1.8, color = INK, head = 7, extra = ''): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const bx = x2 - ux * head;
  const by = y2 - uy * head;
  const hw = head * 0.4;
  return (
    line(x1, y1, bx + ux, by + uy, width, ` stroke="${color}"${extra}`) +
    poly([[x2, y2], [bx - uy * hw, by + ux * hw], [bx + uy * hw, by - ux * hw]], ` fill="${color}"`)
  );
}

/** Punkt auf einem Kreis um (cx, cy); Winkel in Grad mathematisch (y nach oben). */
const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.cos(deg * RAD), cy - r * Math.sin(deg * RAD)];
/** Kreisbogen von a1 nach a2 (Grad, mathematisch gegen den Uhrzeigersinn, a2 > a1). */
function arc(cx: number, cy: number, r: number, a1: number, a2: number, extra = ''): string {
  const [x1, y1] = polar(cx, cy, r, a1);
  const [x2, y2] = polar(cx, cy, r, a2);
  return `<path d="M${fmt(x1)} ${fmt(y1)} A${fmt(r)} ${fmt(r)} 0 ${a2 - a1 > 180 ? 1 : 0} 0 ${fmt(x2)} ${fmt(y2)}" fill="none" stroke="${INK}" stroke-width="1.2"${extra}/>`;
}

/** Schöne Schrittweite für eine Achsenlänge (1, 2, 5, 10 …), etwa fünf Teilstriche. */
function niceStep(span: number): number {
  const raw = span / 5;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  for (const f of [1, 2, 5, 10]) if (f * p >= raw) return f * p;
  return 10 * p;
}

const BIG = 1_000_000;
const pairsOf = (a: number[]): { x: number; y: number }[] => {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < a.length; i += 2) out.push({ x: a[i]!, y: a[i + 1]! });
  return out;
};
const dePt = (p: { x: number; y: number }) => `(${de(p.x)} | ${de(p.y)})`;

// ---------------------------------------------------------------------------------------------------------------------------------
// F1 Diagramme

interface ChartOptions {
  xlab: string;
  ylab: string;
  /** Streckenzug durch die Punkte. */
  path?: boolean;
  /** Ausgleichsgerade: allgemein (kleinste Quadrate) oder durch den Ursprung. */
  fit?: 'ols' | 'origin';
}

/** Gerade y = m·x + c durch die Punkte (null, wenn sie nicht festliegt). */
function fitLine(pts: { x: number; y: number }[], through0: boolean): { m: number; c: number } | null {
  const n = pts.length;
  if (through0) {
    const sxx = pts.reduce((s, p) => s + p.x * p.x, 0);
    if (sxx === 0) return null;
    return { m: pts.reduce((s, p) => s + p.x * p.y, 0) / sxx, c: 0 };
  }
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  if (sxx < 1e-12) return null;
  const m = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx;
  return { m, c: my - m * mx };
}

function chart(pts: { x: number; y: number }[], o: ChartOptions): { w: number; h: number; body: string } {
  const L = 48;
  const T = 20;
  const PW = 220;
  const PH = 108;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  let xmin = Math.min(0, ...xs);
  let xmax = Math.max(0, ...xs);
  let ymin = Math.min(0, ...ys);
  let ymax = Math.max(0, ...ys);
  const sx = niceStep(xmax - xmin || 1);
  const sy = niceStep(ymax - ymin || 1);
  xmin = Math.floor(xmin / sx + 1e-9) * sx;
  xmax = Math.ceil(xmax / sx - 1e-9) * sx;
  ymin = Math.floor(ymin / sy + 1e-9) * sy;
  ymax = Math.ceil(ymax / sy - 1e-9) * sy;
  if (xmax === xmin) xmax = xmin + sx;
  if (ymax === ymin) ymax = ymin + sy;
  const X = (x: number) => L + ((x - xmin) / (xmax - xmin)) * PW;
  const Y = (y: number) => T + PH - ((y - ymin) / (ymax - ymin)) * PH;
  let s = '';
  for (let k = Math.ceil(xmin / sx - 1e-9); k * sx <= xmax + 1e-9; k++) {
    const v = k * sx;
    s += line(X(v), T, X(v), T + PH, 0.6, FAINT) + text(X(v), T + PH + 12, de(v), 9);
  }
  for (let k = Math.ceil(ymin / sy - 1e-9); k * sy <= ymax + 1e-9; k++) {
    const v = k * sy;
    s += line(L, Y(v), L + PW, Y(v), 0.6, FAINT) + text(L - 5, Y(v) + 3.2, de(v), 9, 'end');
  }
  s += line(L, T, L, T + PH, 1.4) + line(L, T + PH, L + PW, T + PH, 1.4);
  if (xmin < 0 && xmax > 0) s += line(X(0), T, X(0), T + PH, 1.4);
  if (ymin < 0 && ymax > 0) s += line(L, Y(0), L + PW, Y(0), 1.4);
  s += text(L + PW, T + PH + 24, o.xlab, 9.5, 'end', ' font-style="italic"') + text(L - 4, T - 7, o.ylab, 9.5, 'end', ' font-style="italic"');
  if (o.fit) {
    const f = fitLine(pts, o.fit === 'origin');
    if (f) {
      let xa = xmin;
      let xb = xmax;
      if (Math.abs(f.m) > 1e-12) {
        const x1 = (ymin - f.c) / f.m;
        const x2 = (ymax - f.c) / f.m;
        xa = Math.max(xmin, Math.min(x1, x2));
        xb = Math.min(xmax, Math.max(x1, x2));
      }
      if (xa < xb) s += line(X(xa), Y(f.m * xa + f.c), X(xb), Y(f.m * xb + f.c), 1.6, ` stroke="${INK}"`);
    }
  }
  if (o.path) s += `<polyline points="${pts.map((p) => `${fmt(X(p.x))},${fmt(Y(p.y))}`).join(' ')}" fill="none" stroke="${ACCENT}" stroke-width="2.2" stroke-linejoin="round"/>`;
  for (const p of pts) s += dot(X(p.x), Y(p.y), o.path ? 3 : 3.4, ACCENT);
  return { w: L + PW + 14, h: T + PH + 30, body: s };
}

function checkPairs(a: number[], what: string, increasing: boolean, lo: number): void {
  need(a.length % 2 === 0, `${what}: Werte paarweise angeben`);
  const pts = pairsOf(a);
  for (const p of pts) {
    need(Math.abs(p.x) <= BIG && Math.abs(p.y) <= BIG, `${what}: Werte müssen zwischen −1 000 000 und 1 000 000 liegen`);
    if (lo === 0) need(p.x >= 0, `${what}: Zeiten dürfen nicht negativ sein`);
  }
  if (increasing) for (let i = 1; i < pts.length; i++) need(pts[i]!.x > pts[i - 1]!.x, `${what}: Zeiten müssen aufsteigen`);
}

/** Messreihe mit Kennzeichen vorn: 0 keine Gerade, 1 Ausgleichsgerade, 2 Ursprungsgerade. */
function checkSeries(a: number[], what: string): void {
  intIn(a[0]!, 0, 2, 'Gerade (0 keine, 1 Ausgleichsgerade, 2 durch den Ursprung)');
  checkPairs(a.slice(1), what, false, 1);
  const pts = pairsOf(a.slice(1));
  need(pts.some((p) => p.x !== pts[0]!.x) || a[0] === 0, `${what}: für die Gerade müssen die x-Werte verschieden sein`);
  if (a[0] === 1) need(fitLine(pts, false) !== null, `${what}: die Ausgleichsgerade liegt nicht fest`);
  if (a[0] === 2) need(fitLine(pts, true) !== null, `${what}: die Ursprungsgerade liegt nicht fest`);
}
const fitName = (g: number) => (g === 1 ? ' mit Ausgleichsgerade' : g === 2 ? ' mit Ursprungsgerade' : '');

// ---------------------------------------------------------------------------------------------------------------------------------
// F2 Schaltskizzen

interface Part {
  c: number;
  hw: number;
}
/** Waagerechter Draht von x1 nach x2 mit Lücken für Bauteile. */
function hwire(x1: number, x2: number, y: number, parts: Part[]): string {
  let s = '';
  let cur = x1;
  for (const p of [...parts].sort((a, b) => a.c - b.c)) {
    s += line(cur, y, p.c - p.hw, y, 1.5);
    cur = p.c + p.hw;
  }
  return s + line(cur, y, x2, y, 1.5);
}
function vwire(x: number, y1: number, y2: number, parts: Part[]): string {
  let s = '';
  let cur = y1;
  for (const p of [...parts].sort((a, b) => a.c - b.c)) {
    s += line(x, cur, x, p.c - p.hw, 1.5);
    cur = p.c + p.hw;
  }
  return s + line(x, cur, x, y2, 1.5);
}
const lamp = (x: number, y: number, lit: boolean) =>
  circ(x, y, 9, ` fill="${lit ? ACCENT : 'none'}" fill-opacity="0.35" stroke="${INK}" stroke-width="1.5"`) + line(x - 6.4, y - 6.4, x + 6.4, y + 6.4, 1.3) + line(x - 6.4, y + 6.4, x + 6.4, y - 6.4, 1.3);
const resistor = (x: number, y: number, vertical: boolean) => (vertical ? rect(x - 5, y - 12, 10, 24, ` fill="none" stroke="${INK}" stroke-width="1.5"`) : rect(x - 12, y - 5, 24, 10, ` fill="none" stroke="${INK}" stroke-width="1.5"`));
const meter = (x: number, y: number, letter: string) => circ(x, y, 10, ` fill="none" stroke="${INK}" stroke-width="1.5"`) + text(x, y + 3.8, letter, 11, 'middle', ' font-weight="600"');
/** Batterie auf einer senkrechten Leitung: langer Strich oben (Pluspol), kurzer dicker unten. */
const battery = (x: number, y: number) => line(x - 10, y - 3.5, x + 10, y - 3.5, 1.5) + line(x - 5.5, y + 3.5, x + 5.5, y + 3.5, 3.2) + text(x + 14, y - 5.5, '+', 9, 'start');
const switchSym = (x: number, y: number, closed: boolean) => dot(x - 12, y, 2.4) + dot(x + 12, y, 2.4) + (closed ? line(x - 12, y, x + 12, y, 1.5) : line(x - 12, y, x + 9, y - 11, 1.5));

const KIND_NAME = ['Lampe', 'Widerstand'];
const METER_NAME = ['', 'Amperemeter', 'Voltmeter'];

/** `stromkreis(anordnung; n; schalter; messgerät; stelle; art)`. */
function circuit(a: number[]): { w: number; h: number; body: string } {
  const [mode, n, closed, mt, at, kind = 0] = a as [number, number, number, number, number, number?];
  const load = (x: number, y: number, vertical: boolean) => (kind === 1 ? resistor(x, y, vertical) : lamp(x, y, closed === 1));
  const hw = 12;
  let s = '';
  if (mode === 0) {
    const xl = 40;
    const xr = 280;
    const yt = 50;
    const yb = 120;
    const xk = (i: number) => xl + ((i + 1) * (xr - xl)) / (n + 1);
    const top: Part[] = Array.from({ length: n }, (_, i) => ({ c: xk(i), hw }));
    s += hwire(xl, xr, yt, top) + hwire(xl, xr, yb, [{ c: 160, hw: 12 }]);
    s += vwire(xl, yt, yb, [{ c: 85, hw: 4 }]) + vwire(xr, yt, yb, mt === 1 ? [{ c: 85, hw: 10 }] : []);
    s += battery(xl, 85) + switchSym(160, yb, closed === 1);
    for (let i = 0; i < n; i++) s += load(xk(i), yt, false);
    if (mt === 1) s += meter(xr, 85, 'A');
    if (mt === 2 && at >= 1) {
      const k = at - 1;
      const x1 = xk(k) - hw - 5;
      const x2 = xk(k) + hw + 5;
      s += dot(x1, yt) + dot(x2, yt) + line(x1, yt, x1, 24, 1.5) + line(x2, yt, x2, 24, 1.5) + line(x1, 24, xk(k) - 10, 24, 1.5) + line(xk(k) + 10, 24, x2, 24, 1.5) + meter(xk(k), 24, 'V');
    }
    if (mt === 2 && at === 0) s += dot(xl, 70) + dot(xl, 100) + line(xl, 70, 14, 70, 1.5) + line(14, 70, 14, 75, 1.5) + line(14, 95, 14, 100, 1.5) + line(14, 100, xl, 100, 1.5) + meter(14, 85, 'V');
    return { w: 300, h: 140, body: s };
  }
  const xl = 40;
  const yt = 30;
  const yb = 120;
  const xk = (i: number) => 100 + i * 64;
  const xe = xk(n - 1);
  s += hwire(xl, xe, yt, [{ c: 70, hw: 12 }]) + hwire(xl, xe, yb, mt === 1 && at === 0 ? [{ c: 70, hw: 10 }] : []);
  s += vwire(xl, yt, yb, [{ c: 75, hw: 4 }]) + battery(xl, 75) + switchSym(70, yt, closed === 1);
  if (mt === 1 && at === 0) s += meter(70, yb, 'A');
  for (let i = 0; i < n; i++) {
    const x = xk(i);
    const parts: Part[] = [{ c: 75, hw: kind === 1 ? 12 : 9 }];
    if (mt === 1 && at === i + 1) parts.push({ c: 52, hw: 10 });
    s += vwire(x, yt, yb, parts) + load(x, 75, true);
    if (i > 0) s += dot(x, yt) + dot(x, yb);
    if (mt === 1 && at === i + 1) s += meter(x, 52, 'A');
    if (mt === 2 && at === i + 1) s += dot(x, 60) + dot(x, 90) + line(x, 60, x + 30, 60, 1.5) + line(x + 30, 60, x + 30, 65, 1.5) + line(x + 30, 85, x + 30, 90, 1.5) + line(x + 30, 90, x, 90, 1.5) + meter(x + 30, 75, 'V');
  }
  if (mt === 2 && at === 0) s += dot(xl, 52) + dot(xl, 98) + line(xl, 52, 14, 52, 1.5) + line(14, 52, 14, 65, 1.5) + line(14, 85, 14, 98, 1.5) + line(14, 98, xl, 98, 1.5) + meter(14, 75, 'V');
  return { w: xe + 56, h: 140, body: s };
}

function circuitAlt(a: number[]): string {
  const [mode, n, closed, mt, at, kind = 0] = a as [number, number, number, number, number, number?];
  const things = `${n} ${n === 1 ? KIND_NAME[kind] : kind === 1 ? 'Widerstände' : 'Lampen'}`;
  let s = `Schaltskizze: ${mode === 0 ? 'Reihenschaltung' : 'Parallelschaltung'} von ${things} mit Batterie, Schalter ${closed === 1 ? 'geschlossen' : 'offen'}`;
  if (mt === 1) s += mode === 0 ? '; ein Amperemeter liegt im Stromkreis' : at === 0 ? '; ein Amperemeter liegt in der Hauptleitung' : `; ein Amperemeter liegt im Zweig ${at}`;
  if (mt === 2) s += at === 0 ? '; ein Voltmeter liegt an der Batterie' : `; ein Voltmeter liegt parallel zu ${kind === 1 ? 'Widerstand' : 'Lampe'} ${at}`;
  return s;
}

function checkCircuit(a: number[]): void {
  const [mode, n, closed, mt, at, kind = 0] = a as [number, number, number, number, number, number?];
  intIn(mode, 0, 1, 'Anordnung (0 Reihe, 1 parallel)');
  intIn(n, mode === 0 ? 1 : 2, 4, mode === 0 ? 'Zahl der Verbraucher' : 'Zahl der Zweige');
  intIn(closed, 0, 1, 'Schalter (0 offen, 1 geschlossen)');
  intIn(mt, 0, 2, 'Messgerät (0 keins, 1 Amperemeter, 2 Voltmeter)');
  intIn(at, 0, n, 'Stelle des Messgeräts');
  intIn(kind, 0, 1, 'Art (0 Lampe, 1 Widerstand)');
  if (mt === 2 && mode === 0) need(at <= n, 'Voltmeter: Stelle 0 (Batterie) oder 1 bis n (Verbraucher)');
  if (mt === 1 && mode === 1) need(at <= n, 'Amperemeter: Stelle 0 (Hauptleitung) oder 1 bis n (Zweig)');
  if (mt === 0) need(at === 0, 'Ohne Messgerät muss die Stelle 0 sein');
}

// ---------------------------------------------------------------------------------------------------------------------------------
// F3 Strahlen

/** Schatten einer Lichtquelle (Höhe q, 0 = punktförmig) hinter einem Gegenstand (Höhe d) auf einem Schirm. Rechnung wie in Klasse 7. */
function shadowGeometry(a: number, b: number, d: number, q: number) {
  const x = a + b;
  return { umbra: q / 2 + ((d - q) / 2) * (x / a), penumbra: ((d + q) / 2) * (x / a) - q / 2 };
}

function drawShadow([a, b, d, q]: number[]): { w: number; h: number; body: string } {
  const { umbra, penumbra } = shadowGeometry(a!, b!, d!, q!);
  const Wpx = 250;
  const total = a! + b!;
  const sx = Wpx / total;
  const half = Math.max(q! / 2, d! / 2, penumbra);
  const sy = Math.min(60 / half, sx * 2);
  const x0 = 24;
  const cy = 70;
  const X = (x: number) => x0 + x * sx;
  const Y = (y: number) => cy - y * sy;
  const xo = X(a!);
  const xs = X(total);
  let s = '';
  s += poly([[xo, Y(d! / 2)], [xs, Y(penumbra)], [xs, Y(-penumbra)], [xo, Y(-d! / 2)]], ` fill="${INK}" fill-opacity="0.13"`);
  if (umbra > 0) s += poly([[xo, Y(d! / 2)], [xs, Y(umbra)], [xs, Y(-umbra)], [xo, Y(-d! / 2)]], ` fill="${INK}" fill-opacity="0.38"`);
  s += line(x0 - 8, cy, xs + 8, cy, 0.8, ` stroke-dasharray="2 3" stroke-opacity="0.5"`);
  // Randstrahlen: von den Rändern der Lichtquelle an den Rändern des Gegenstands vorbei bis zum Schirm.
  const rays: [number, number][] = [];
  if (q! > 0) rays.push([q! / 2, -d! / 2], [-q! / 2, d! / 2], [q! / 2, d! / 2], [-q! / 2, -d! / 2]);
  else rays.push([0, d! / 2], [0, -d! / 2]);
  for (const [ys, yo] of rays) {
    const yEnd = ys + ((yo - ys) / a!) * total;
    s += line(X(0), Y(ys), xs, Y(yEnd), 1, ` stroke="${ACCENT}" stroke-opacity="0.85"`);
  }
  if (q! > 0) s += rect(X(0) - 3, Y(q! / 2), 6, q! * sy, ` fill="${ACCENT}" stroke="${INK}" stroke-width="1"`);
  else s += dot(X(0), cy, 4.5, ACCENT);
  s += rect(xo - 2.5, Y(d! / 2), 5, d! * sy, ` fill="${INK}"`);
  s += line(xs, cy - 66, xs, cy + 66, 2.4);
  s += text(X(0), 152, 'Q', 10) + text(xo, 152, 'G', 10) + text(xs, 152, 'S', 10);
  return { w: x0 + Wpx + 24, h: 158, body: s };
}

function drawMirror([alpha, ask = 0]: number[]): { w: number; h: number; body: string } {
  const px = 110;
  const py = 100;
  const R = 78;
  let s = line(20, py, 200, py, 2.2);
  for (let x = 28; x <= 196; x += 10) s += line(x, py + 1, x - 7, py + 9, 1, FAINT);
  s += line(px, 14, px, py, 1, ` stroke-dasharray="3 3"`);
  const sa = Math.sin(alpha! * RAD);
  const ca = Math.cos(alpha! * RAD);
  s += arrow(px - R * sa, py - R * ca, px - 1.5 * sa, py - 1.5 * ca, 1.9, ACCENT, 8);
  s += arrow(px + 1.5 * sa, py - 1.5 * ca, px + R * sa, py - R * ca, 1.9, ACCENT, 8);
  s += arc(px, py, 30, 90, 90 + alpha!) + arc(px, py, 30, 90 - alpha!, 90);
  const [lx, ly] = polar(px, py, 42, 90 + alpha! / 2);
  const [rx, ry] = polar(px, py, 42, 90 - alpha! / 2);
  s += text(lx - 1, ly + 3, 'α', 11, 'end', ' font-style="italic"') + text(rx + 1, ry + 3, 'β', 11, 'start', ' font-style="italic"');
  s += text(8, 14, `α = ${ask === 2 ? '?' : `${de(alpha!)}°`}`, 10, 'start') + text(212, 14, `β = ${ask === 1 ? '?' : `${de(alpha!)}°`}`, 10, 'end');
  s += text(px + 4, 22, 'Lot', 9, 'start');
  return { w: 220, h: 122, body: s };
}

const MEDIA = [
  { top: 'Luft', bottom: 'Wasser', n1: 1, n2: 1.33 },
  { top: 'Luft', bottom: 'Glas', n1: 1, n2: 1.5 },
  { top: 'Wasser', bottom: 'Luft', n1: 1.33, n2: 1 },
  { top: 'Glas', bottom: 'Luft', n1: 1.5, n2: 1 },
];
const refraction = (alpha: number, medium: number) => {
  const m = MEDIA[medium - 1]!;
  const sinB = (m.n1 / m.n2) * Math.sin(alpha * RAD);
  return { m, total: sinB > 1, beta: sinB > 1 ? NaN : Math.asin(sinB) / RAD };
};

function drawRefraction([alpha, medium, ask = 0]: number[]): { w: number; h: number; body: string } {
  const px = 110;
  const py = 90;
  const R = 70;
  const { m, total, beta } = refraction(alpha!, medium!);
  let s = rect(10, py, 200, 74, ` fill="${INK}" fill-opacity="0.09"`);
  s += line(10, py, 210, py, 2) + line(px, 12, px, 166, 1, ` stroke-dasharray="3 3"`);
  const sa = Math.sin(alpha! * RAD);
  const ca = Math.cos(alpha! * RAD);
  s += arrow(px - R * sa, py - R * ca, px - 1.5 * sa, py - 1.5 * ca, 1.9, ACCENT, 8);
  s += arc(px, py, 28, 90, 90 + alpha!);
  const [lx, ly] = polar(px, py, 40, 90 + alpha! / 2);
  s += text(lx - 1, ly + 3, 'α', 11, 'end', ' font-style="italic"');
  if (total) {
    s += arrow(px + 1.5 * sa, py - 1.5 * ca, px + R * sa, py - R * ca, 1.9, ACCENT, 8);
  } else {
    const sb = Math.sin(beta * RAD);
    const cb = Math.cos(beta * RAD);
    s += arrow(px + 1.5 * sb, py + 1.5 * cb, px + R * sb, py + R * cb, 1.9, ACCENT, 8);
    s += arc(px, py, 28, -90, -90 + beta);
    const [bx, by] = polar(px, py, 42, -90 + beta / 2);
    s += text(bx + 1, by + 4, 'β', 11, 'start', ' font-style="italic"');
  }
  s += text(8, 14, `α = ${de(alpha!)}°`, 10, 'start');
  if (!total) s += text(212, 160, `β = ${ask === 1 ? '?' : `${de1(beta)}°`}`, 10, 'end');
  s += text(14, py - 6, m.top, 9, 'start') + text(14, py + 14, m.bottom, 9, 'start');
  return { w: 220, h: 170, body: s };
}

/** Maße der Konstruktion einer Sammellinse: Bildweite b (negativ = virtuell) und Vergrößerung. */
const lensImage = (g: number, f: number) => ({ b: (g * f) / (g - f), v: f / (g - f) });

function drawLens([g, f, show = 1]: number[]): { w: number; h: number; body: string } {
  const { b } = lensImage(g!, f!);
  const virtual = b < 0;
  const left = Math.max(g!, f!, virtual ? -b : 0);
  const right = Math.max(f!, virtual ? 0 : b);
  const W = 300;
  const sx = (W - 40) / (left + right);
  const x0 = 20 + left * sx;
  const cy = 80;
  const gpx = g! * sx;
  const fpx = f! * sx;
  const bpx = b * sx;
  const absB = Math.abs(b);
  const G = Math.min(30, (58 * g!) / absB);
  let s = line(10, cy, W - 6 + 10, cy, 1) + line(x0, cy - 62, x0, cy + 62, 2);
  s += poly([[x0, cy - 66], [x0 - 4, cy - 58], [x0 + 4, cy - 58]], ` fill="${INK}"`) + poly([[x0, cy + 66], [x0 - 4, cy + 58], [x0 + 4, cy + 58]], ` fill="${INK}"`);
  for (const sign of [-1, 1]) s += line(x0 + sign * fpx, cy - 3, x0 + sign * fpx, cy + 3, 1.3) + text(x0 + sign * fpx, cy + 14, sign < 0 ? 'F' : 'F′', 9.5);
  const tipX = x0 - gpx;
  const tipY = cy - G;
  s += arrow(tipX, cy, tipX, tipY, 2.2, INK, 7);
  const ray = (extra = '') => ` stroke="${ACCENT}"${extra}`;
  // 1: Parallelstrahl zur Linse, danach durch F′
  s += line(tipX, tipY, x0, tipY, 1.2, ray());
  // 2: Mittelpunktstrahl
  // 3: Brennpunktstrahl: durch F zur Linse, danach parallel
  const yl = virtual ? cy - (G * f!) / (f! - g!) : cy + (G * f!) / (g! - f!);
  const ray3 = Math.abs(yl - cy) <= 60;
  if (ray3) s += line(tipX, tipY, x0, yl, 1.2, ray());
  s += line(tipX, tipY, x0, cy, 1.2, ray());
  if (show === 1) {
    const endX = virtual ? x0 + Math.min(right * sx + 10, W - x0) : x0 + bpx;
    // Strahl 1 nach der Linse durch F′ (y fällt von tipY auf cy bei fpx)
    const slope1 = (cy - tipY) / fpx;
    const end1 = virtual ? x0 + Math.min(fpx * 1.5, W - 14 - x0) : endX;
    s += line(x0, tipY, end1, tipY + slope1 * (end1 - x0), 1.2, ray());
    // Strahl 2 geradeaus durch den Mittelpunkt
    const slope2 = (cy - tipY) / gpx;
    const end2 = virtual ? end1 : endX;
    s += line(x0, cy, end2, cy + slope2 * (end2 - x0), 1.2, ray());
    if (ray3) s += line(x0, yl, virtual ? end1 : endX, yl, 1.2, ray());
    if (virtual) {
      // gestrichelt rückwärts bis zum virtuellen Bild
      const ix = x0 + bpx;
      const iy = cy - (G * absB) / g!;
      s += line(x0, tipY, ix, iy, 1.2, ray(DASH));
      s += line(x0, cy, ix, iy, 1.2, ray(DASH));
      if (ray3) s += line(x0, yl, ix, iy, 1.2, ray(DASH));
      s += arrow(ix, cy, ix, iy, 2.2, ACCENT, 7, DASH);
      s += text(ix, cy + 14, 'B', 10);
    } else {
      const iy = cy + (G * b) / g!;
      s += arrow(x0 + bpx, cy, x0 + bpx, iy, 2.2, ACCENT, 7);
      s += text(x0 + bpx + 7, iy + 3, 'B', 10, 'start');
    }
  } else {
    // nur die Strahlen bis zur Linse: Linse trägt die Aufgabe
  }
  s += text(tipX - 6, tipY + 3, 'G', 10, 'end');
  return { w: W + 10, h: 168, body: s };
}

function drawPinhole([g, b]: number[]): { w: number; h: number; body: string } {
  const total = g! + b!;
  const sx = 250 / total;
  const x0 = 20;
  const cy = 76;
  const hx = x0 + g! * sx;
  const xs = x0 + total * sx;
  const G = Math.min(30, (56 * g!) / b!);
  const B = (G * b!) / g!;
  let s = line(x0 - 8, cy, xs + 8, cy, 0.8, ` stroke-dasharray="2 3" stroke-opacity="0.5"`);
  s += arrow(x0, cy, x0, cy - G, 2.4, INK, 7);
  s += line(hx, 8, hx, cy - 3, 3) + line(hx, cy + 3, hx, 144, 3);
  s += line(xs, 12, xs, 140, 2.4);
  s += line(x0, cy - G, xs, cy + B, 1.2, ` stroke="${ACCENT}"`) + line(x0, cy, xs, cy, 1.2, ` stroke="${ACCENT}"`);
  s += arrow(xs - 5, cy, xs - 5, cy + B, 2.4, ACCENT, 7);
  s += text(x0 - 6, cy - G + 4, 'G', 10, 'end') + text(xs + 6, cy + B + 4, 'B', 10, 'start');
  // Maßlinien g und b
  const yd = 156;
  s += line(x0, yd, hx, yd, 1) + line(hx, yd, xs, yd, 1) + line(x0, yd - 3, x0, yd + 3, 1) + line(hx, yd - 3, hx, yd + 3, 1) + line(xs, yd - 3, xs, yd + 3, 1);
  s += text((x0 + hx) / 2, yd + 12, 'g', 10, 'middle', ' font-style="italic"') + text((hx + xs) / 2, yd + 12, 'b', 10, 'middle', ' font-style="italic"');
  return { w: 290, h: 174, body: s };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// F4 Kräfte

const idx = ['₁', '₂', '₃', '₄'];
const forceLabel = (i: number, v: number) => `F${idx[i]} = ${de(v)} N`;
function labelAt(x: number, y: number, ux: number, uy: number, s: string, extra = ''): string {
  const anchor = ux > 0.3 ? 'start' : ux < -0.3 ? 'end' : 'middle';
  const dy = uy < -0.3 ? -5 : uy > 0.3 ? 12 : 3.5;
  return text(x + ux * 6, y + uy * 6 + dy, s, 10, anchor, extra);
}

function drawForces(a: number[]): { w: number; h: number; body: string } {
  const f = pairsOf(a);
  const cx = 130;
  const cy = 94;
  const mx = Math.max(...f.map((p) => p.x));
  let s = rect(cx - 11, cy - 11, 22, 22, ` fill="${INK}" fill-opacity="0.12" stroke="${INK}" stroke-width="1.5"`);
  f.forEach((p, i) => {
    const ux = Math.cos(p.y * RAD);
    const uy = -Math.sin(p.y * RAD);
    const len = Math.max(16, (64 * p.x) / mx);
    const x2 = cx + ux * (len + 11);
    const y2 = cy + uy * (len + 11);
    s += arrow(cx + ux * 6, cy + uy * 6, x2, y2, 2, i % 2 === 0 ? ACCENT : INK, 8) + labelAt(x2, y2, ux, uy, forceLabel(i, p.x), ' font-weight="500"');
  });
  s += dot(cx, cy, 2.2);
  return { w: 260, h: 184, body: s };
}

function resultant(a: number[]): { x: number; y: number; len: number; deg: number } {
  const [f1, w1, f2, w2] = a as [number, number, number, number];
  const x = f1 * Math.cos(w1 * RAD) + f2 * Math.cos(w2 * RAD);
  const y = f1 * Math.sin(w1 * RAD) + f2 * Math.sin(w2 * RAD);
  const len = Math.hypot(x, y);
  return { x, y, len, deg: ((Math.atan2(y, x) / RAD) + 360) % 360 };
}

function drawParallelogram(a: number[]): { w: number; h: number; body: string } {
  const [f1, w1, f2, w2, ask = 0] = a as [number, number, number, number, number?];
  const r = resultant(a);
  const cx = 130;
  const cy = 98;
  const mx = Math.max(f1, f2, r.len);
  const k = 62 / mx;
  const v = (fv: number, w: number): [number, number] => [fv * k * Math.cos(w * RAD), -fv * k * Math.sin(w * RAD)];
  const [ax, ay] = v(f1, w1);
  const [bx, by] = v(f2, w2);
  let s = rect(cx - 6, cy - 6, 12, 12, ` fill="${INK}" fill-opacity="0.12" stroke="${INK}" stroke-width="1.5"`);
  s += line(cx + ax, cy + ay, cx + ax + bx, cy + ay + by, 1, ` stroke-dasharray="4 3" stroke-opacity="0.7"`) + line(cx + bx, cy + by, cx + ax + bx, cy + ay + by, 1, ` stroke-dasharray="4 3" stroke-opacity="0.7"`);
  s += arrow(cx, cy, cx + ax, cy + ay, 2, INK, 8) + arrow(cx, cy, cx + bx, cy + by, 2, INK, 8);
  s += labelAt(cx + ax, cy + ay, Math.cos(w1 * RAD), -Math.sin(w1 * RAD), `${sub('F', '1')} = ${de(f1)} N`) + labelAt(cx + bx, cy + by, Math.cos(w2 * RAD), -Math.sin(w2 * RAD), `${sub('F', '2')} = ${de(f2)} N`);
  if (r.len > 1e-9) {
    const ux = r.x / r.len;
    const uy = -r.y / r.len;
    s += arrow(cx, cy, cx + ax + bx, cy + ay + by, 2.4, ACCENT, 9);
    s += labelAt(cx + ax + bx, cy + ay + by, ux, uy, `${sub('F', 'res')} = ${ask === 1 ? '?' : `${de1(r.len)} N`}`, ' font-weight="600"');
  }
  return { w: 260, h: 176, body: s };
}

function drawSlope([alpha]: number[]): { w: number; h: number; body: string } {
  const a = alpha! * RAD;
  const Lh = Math.min(200 / Math.cos(a), 105 / Math.sin(a));
  const dx = Lh * Math.cos(a);
  const dy = Lh * Math.sin(a);
  const A: [number, number] = [28, 130];
  const B: [number, number] = [28 + dx, 130];
  const C: [number, number] = [28 + dx, 130 - dy];
  let s = poly([A, B, C], ` fill="${INK}" fill-opacity="0.08" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`);
  const u: [number, number] = [Math.cos(a), -Math.sin(a)];
  const n: [number, number] = [-Math.sin(a), -Math.cos(a)];
  const t = 0.58 * Lh;
  const P: [number, number] = [A[0] + u[0] * t, A[1] + u[1] * t];
  const M: [number, number] = [P[0] + n[0] * 14, P[1] + n[1] * 14];
  s += `<g transform="rotate(${fmt(-alpha!)} ${fmt(M[0])} ${fmt(M[1])})">${rect(M[0] - 14, M[1] - 14, 28, 28, ` fill="${INK}" fill-opacity="0.18" stroke="${INK}" stroke-width="1.6"`)}</g>`;
  const F = 44;
  s += arrow(M[0], M[1], M[0], M[1] + F, 2, INK, 8) + text(M[0] + 6, M[1] + F - 2, sub('F', 'G'), 10, 'start');
  const fh = F * Math.sin(a);
  s += arrow(M[0], M[1], M[0] - u[0] * fh, M[1] - u[1] * fh, 2, ACCENT, 8) + text(M[0] - u[0] * fh - 6, M[1] - u[1] * fh + 12, sub('F', 'H'), 10, 'end', ` fill="${ACCENT}"`);
  const fn = F * Math.cos(a);
  s += arrow(M[0], M[1], M[0] + n[0] * fn, M[1] + n[1] * fn, 2, INK, 8) + text(M[0] + n[0] * fn - 6, M[1] + n[1] * fn - 3, sub('F', 'N'), 10, 'end');
  s += arc(A[0], A[1], 34, 0, alpha!) + text(A[0] + 40, A[1] + 14, `α = ${de(alpha!)}°`, 10, 'start');
  return { w: 250, h: 150, body: s };
}

function drawLever([F, lF, Ld, lL]: number[]): { w: number; h: number; body: string } {
  const unknownArm = (x: number) => (x === 0 ? 2 : x);
  const aF = unknownArm(lF!);
  const aL = unknownArm(lL!);
  const sc = 112 / Math.max(aF, aL);
  const px = 140;
  const by = 73;
  const xF = px + Math.max(16, aF * sc);
  const xL = px - Math.max(16, aL * sc);
  const fMax = Math.max(F! || 1, Ld! || 1);
  const fl = (v: number) => 16 + (22 * (v || fMax * 0.6)) / fMax;
  let s = rect(xL - 6, by - 3, xF - xL + 12, 6, ` fill="${INK}" fill-opacity="0.25" stroke="${INK}" stroke-width="1.5"`);
  s += poly([[px, by + 3], [px - 12, by + 27], [px + 12, by + 27]], ` fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`);
  s += line(px - 24, by + 27, px + 24, by + 27, 1.6);
  const lf = fl(F!);
  s += arrow(xF, by - 3 - lf, xF, by - 3, 2.2, ACCENT, 8) + text(xF, by - 8 - lf, `F = ${F === 0 ? '?' : `${de(F!)} N`}`, 10, 'middle', ' font-weight="600"');
  const ll = fl(Ld!);
  s += arrow(xL, by + 3, xL, by + 3 + ll, 2.2, INK, 8) + text(xL, by + 16 + ll, `${sub('F', 'L')} = ${Ld === 0 ? '?' : `${de(Ld!)} N`}`, 10, 'middle', ' font-weight="600"');
  const yd = 146;
  s += line(xL, yd, px, yd, 1) + line(px, yd, xF, yd, 1) + line(xL, yd - 3, xL, yd + 3, 1) + line(px, yd - 3, px, yd + 3, 1) + line(xF, yd - 3, xF, yd + 3, 1);
  s += text(px - 4, yd + 12, `${sub('l', 'L')} = ${lL === 0 ? '?' : `${de(lL!)} cm`}`, 10, 'end') + text(px + 4, yd + 12, `${sub('l', 'F')} = ${lF === 0 ? '?' : `${de(lF!)} cm`}`, 10, 'start');
  return { w: 280, h: 166, body: s };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// F5 Sonstiges

function drawSankey([zu, nutz]: number[]): { w: number; h: number; body: string } {
  const Hz = 52;
  const Hn = Math.max(4, (Hz * nutz!) / zu!);
  const Hv = Hz - Hn;
  const y0 = 24;
  let s = rect(10, y0, 70, Hz, ` fill="${ACCENT}" fill-opacity="0.55"`);
  s += rect(80, y0, 170, Hn, ` fill="${ACCENT}" fill-opacity="0.9"`);
  if (Hv > 0.5) {
    const yl = 100;
    s += `<path d="M80 ${fmt(y0 + Hn)} C130 ${fmt(y0 + Hn)} 130 ${yl} 180 ${yl} L250 ${yl} L250 ${fmt(yl + Hv)} L180 ${fmt(yl + Hv)} C130 ${fmt(yl + Hv)} 130 ${fmt(y0 + Hz)} 80 ${fmt(y0 + Hz)} Z" fill="${INK}" fill-opacity="0.3"/>`;
    s += text(250, yl + Hv + 13, sub('E', 'V'), 10, 'end');
  }
  s += text(10, y0 - 8, `${sub('E', 'zu')} = ${de(zu!)}`, 10, 'start') + text(250, y0 - 8, `${sub('E', 'nutz')} = ${de(nutz!)}`, 10, 'end');
  return { w: 264, h: 160, body: s };
}

const SYNODIC = 29.53;
function moonName(tage: number): string {
  const p = tage / SYNODIC;
  if (p < 0.03 || p > 0.97) return 'Neumond';
  if (Math.abs(p - 0.25) < 0.03) return 'erstes Viertel (zunehmender Halbmond)';
  if (Math.abs(p - 0.5) < 0.03) return 'Vollmond';
  if (Math.abs(p - 0.75) < 0.03) return 'letztes Viertel (abnehmender Halbmond)';
  return p < 0.25 ? 'zunehmende Sichel' : p < 0.5 ? 'zunehmender Mond (mehr als halb)' : p < 0.75 ? 'abnehmender Mond (mehr als halb)' : 'abnehmende Sichel';
}

function drawMoon([tage]: number[]): { w: number; h: number; body: string } {
  const r = 52;
  const cx = 64;
  const cy = 64;
  const p = tage! / SYNODIC;
  const q = p <= 0.5 ? p : 1 - p;
  const k = Math.cos(2 * Math.PI * q);
  const rx = Math.abs(k) * r;
  let s = circ(cx, cy, r, ` fill="${INK}" fill-opacity="0.2" stroke="${INK}" stroke-width="1.3"`);
  if (q > 0.002) {
    // Hellen Teil als Pfad: rechter Halbkreis, dann die Grenzlinie (Ellipsenhälfte) zurück nach oben.
    const sweep = k > 0 ? 0 : 1;
    const d = `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx} ${cy + r} A${fmt(rx)} ${r} 0 0 ${sweep} ${cx} ${cy - r} Z`;
    const mirror = p > 0.5 ? ` transform="translate(${2 * cx} 0) scale(-1 1)"` : '';
    s += `<path d="${d}" fill="${ACCENT}" fill-opacity="0.9"${mirror}/>`;
  }
  return { w: 128, h: 128, body: s };
}

const THERMO = [
  { lo: -30, hi: 50, step: 10, minor: 5 },
  { lo: 0, hi: 100, step: 10, minor: 5 },
  { lo: -10, hi: 40, step: 10, minor: 2 },
  { lo: 35, hi: 42, step: 1, minor: 0.2 },
];
function drawThermo([wert, skala]: number[]): { w: number; h: number; body: string } {
  const t = THERMO[skala! - 1]!;
  const y0 = 150;
  const y1 = 18;
  const Y = (v: number) => y0 - ((v - t.lo) / (t.hi - t.lo)) * (y0 - y1);
  const cx = 52;
  let s = `<path d="M${cx - 6} ${y1 - 8} a6 6 0 0 1 12 0 L${cx + 6} ${y0 + 4} A14 14 0 1 1 ${cx - 6} ${y0 + 4} Z" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  s += circ(cx, y0 + 18, 9, ` fill="${ACCENT}"`) + rect(cx - 2.6, Y(wert!), 5.2, y0 + 18 - Y(wert!), ` fill="${ACCENT}"`);
  const n = Math.round((t.hi - t.lo) / t.minor);
  for (let i = 0; i <= n; i++) {
    const v = t.lo + i * t.minor;
    const major = Math.abs(v / t.step - Math.round(v / t.step)) < 1e-6;
    s += line(cx + 8, Y(v), cx + (major ? 17 : 12), Y(v), major ? 1.3 : 0.9);
    if (major) s += text(cx + 21, Y(v) + 3.3, de(Math.round(v * 10) / 10), 9, 'start');
  }
  s += text(cx + 66, y1 - 6, '°C', 10, 'start');
  return { w: 118, h: 192, body: s };
}

const UNITS = ['', ' cm', ' m', ' mm'];
function drawWave([amp, lam, ask = 0, unit = 1]: number[]): { w: number; h: number; body: string } {
  const lpx = 88;
  const apx = (lpx * amp!) / lam!;
  const x0 = 34;
  const cy = 72;
  const periods = 2;
  const pts: string[] = [];
  for (let i = 0; i <= 160; i++) {
    const x = (i / 160) * periods * lpx;
    pts.push(`${fmt(x0 + x)},${fmt(cy - apx * Math.sin((2 * Math.PI * x) / lpx))}`);
  }
  let s = line(x0 - 8, cy, x0 + periods * lpx + 14, cy, 1) + `<polyline points="${pts.join(' ')}" fill="none" stroke="${ACCENT}" stroke-width="2.4"/>`;
  const xc = x0 + 0.25 * lpx;
  s += arrow(xc, cy, xc, cy - apx + 1, 1.2, INK, 5);
  s += text(xc + 7, cy - apx - 5, `A = ${ask === 1 ? '?' : `${de(amp!)}${UNITS[unit]}`}`, 10, 'start');
  const yd = cy + apx + 16;
  const xa = x0 + 0.5 * lpx;
  const xb = x0 + 1.5 * lpx;
  s += line(xa, cy, xa, yd + 3, 0.8, ` stroke-dasharray="2 2"`) + line(xb, cy, xb, yd + 3, 0.8, ` stroke-dasharray="2 2"`);
  s += arrow(xa + 2, yd, xb - 2, yd, 1.2, INK, 5) + arrow(xb - 2, yd, xa + 2, yd, 1.2, INK, 5);
  s += text((xa + xb) / 2, yd + 13, `λ = ${ask === 2 ? '?' : `${de(lam!)}${UNITS[unit]}`}`, 10);
  return { w: x0 + periods * lpx + 24, h: cy + apx + 38, body: s };
}

function drawDecay([T, N0]: number[]): { w: number; h: number; body: string } {
  const L = 52;
  const Tp = 16;
  const PW = 210;
  const PH = 108;
  const periods = 5;
  const sy = niceStep(N0!);
  const ymax = Math.ceil(N0! / sy - 1e-9) * sy;
  const X = (t: number) => L + (t / (periods * T!)) * PW;
  const Y = (n: number) => Tp + PH - (n / ymax) * PH;
  let s = '';
  for (let k = 0; k * sy <= ymax + 1e-9; k++) s += line(L, Y(k * sy), L + PW, Y(k * sy), 0.6, FAINT) + text(L - 5, Y(k * sy) + 3.2, de(k * sy), 9, 'end');
  for (let k = 0; k <= periods; k++) s += line(X(k * T!), Tp, X(k * T!), Tp + PH, 0.6, FAINT) + text(X(k * T!), Tp + PH + 12, de(k * T!), 9);
  s += line(L, Tp, L, Tp + PH, 1.4) + line(L, Tp + PH, L + PW, Tp + PH, 1.4);
  s += text(L + PW, Tp + PH + 24, 't', 9.5, 'end', ' font-style="italic"') + text(L - 4, Tp - 6, 'N', 9.5, 'end', ' font-style="italic"');
  const pts: string[] = [];
  for (let i = 0; i <= 100; i++) {
    const t = (i / 100) * periods * T!;
    pts.push(`${fmt(X(t))},${fmt(Y(N0! * 2 ** (-t / T!)))}`);
  }
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${ACCENT}" stroke-width="2.2"/>`;
  return { w: L + PW + 14, h: Tp + PH + 30, body: s };
}

/** Elektronen je Schale nach dem Schalenmodell (2, 8, 8, 2 für die ersten 20 Elemente). */
const shells = (e: number): number[] => {
  const cap = [2, 8, 8, 2];
  const out: number[] = [];
  let rest = e;
  for (const c of cap) {
    if (rest <= 0) break;
    out.push(Math.min(c, rest));
    rest -= c;
  }
  return out;
};

function drawAtom([p, nn, e = p]: number[]): { w: number; h: number; body: string } {
  const total = p! + nn!;
  const cx = 88;
  const cy = 88;
  const rn = 3.6;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const Rn = 3.9 * Math.sqrt(total) + rn;
  const sh = shells(e);
  let s = '';
  for (let i = 0; i < sh.length; i++) s += circ(cx, cy, Rn + 12 + i * 13, ` fill="none" stroke="${INK}" stroke-opacity="0.45" stroke-width="1"`);
  // Protonen und Neutronen gleichmäßig durchmischt (Bresenham über die Reihenfolge).
  let acc = 0;
  for (let i = 0; i < total; i++) {
    acc += p! / total;
    const isProton = acc >= 1 - 1e-9 ? ((acc -= 1), true) : false;
    const r = 3.9 * Math.sqrt(i + 0.5);
    const ang = i * golden;
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    s += isProton ? circ(x, y, rn, ` fill="${ACCENT}" stroke="${INK}" stroke-width="0.6"`) : circ(x, y, rn, ` fill="${INK}" fill-opacity="0.3" stroke="${INK}" stroke-width="0.6"`);
  }
  sh.forEach((count, i) => {
    const R = Rn + 12 + i * 13;
    for (let j = 0; j < count; j++) {
      const ang = (j / count) * 2 * Math.PI + i * 0.7;
      s += circ(cx + R * Math.cos(ang), cy + R * Math.sin(ang), 3.1, ` fill="#1c7ed6" stroke="${INK}" stroke-width="0.6"`);
    }
  });
  const ly = 184;
  s += circ(22, ly, 4, ` fill="${ACCENT}" stroke="${INK}" stroke-width="0.6"`) + text(30, ly + 3.5, 'p⁺', 9.5, 'start');
  s += circ(66, ly, 4, ` fill="${INK}" fill-opacity="0.3" stroke="${INK}" stroke-width="0.6"`) + text(74, ly + 3.5, 'n', 9.5, 'start');
  s += circ(106, ly, 3.4, ` fill="#1c7ed6" stroke="${INK}" stroke-width="0.6"`) + text(114, ly + 3.5, 'e⁻', 9.5, 'start');
  return { w: 176, h: 196, body: s };
}

// ---------------------------------------------------------------------------------------------------------------------------------

const STD_USAGE = (name: string, y: string) => `${name}(t1; ${y}1; t2; ${y}2; …) – Streckenzug durch 2 bis 8 Punkte, Zeiten aufsteigend ab 0`;

export const PHYSICS_FIGURES: Record<string, PhysicsFigureDef> = {
  stdiagramm: {
    label: 'Weg-Zeit-Diagramm',
    usage: STD_USAGE('stdiagramm', 's'),
    min: 4,
    max: 16,
    check: (a) => checkPairs(a, 'Weg-Zeit-Diagramm', true, 0),
    draw: (a) => chart(pairsOf(a), { xlab: 't in s', ylab: 's in m', path: true }),
    alt: (a) => `Weg-Zeit-Diagramm, Streckenzug durch die Punkte (t | s): ${pairsOf(a).map(dePt).join(', ')}`,
  },
  vtdiagramm: {
    label: 'Geschwindigkeit-Zeit-Diagramm',
    usage: STD_USAGE('vtdiagramm', 'v'),
    min: 4,
    max: 16,
    check: (a) => checkPairs(a, 'Geschwindigkeit-Zeit-Diagramm', true, 0),
    draw: (a) => chart(pairsOf(a), { xlab: 't in s', ylab: 'v in m/s', path: true }),
    alt: (a) => `Geschwindigkeit-Zeit-Diagramm, Streckenzug durch die Punkte (t | v): ${pairsOf(a).map(dePt).join(', ')}`,
  },
  messreihe: {
    label: 'Messreihe',
    usage: 'messreihe(gerade; x1; y1; x2; y2; …) – 2 bis 10 Messpunkte; gerade 0 ohne, 1 Ausgleichsgerade, 2 Gerade durch den Ursprung',
    min: 5,
    max: 21,
    check: (a) => checkSeries(a, 'Messreihe'),
    draw: (a) => chart(pairsOf(a.slice(1)), { xlab: 'x', ylab: 'y', fit: a[0] === 1 ? 'ols' : a[0] === 2 ? 'origin' : undefined }),
    alt: (a) => `Messpunkte-Diagramm${fitName(a[0]!)}, Punkte (x | y): ${pairsOf(a.slice(1)).map(dePt).join(', ')}`,
  },
  federdehnung: {
    label: 'Federdehnung',
    usage: 'federdehnung(gerade; s1; F1; s2; F2; …) – Kraft F in N über der Dehnung s in cm, 2 bis 10 Messpunkte; gerade 0 ohne, 1 Ausgleichsgerade, 2 durch den Ursprung',
    min: 5,
    max: 21,
    check: (a) => {
      checkSeries(a, 'Federdehnung');
      for (const p of pairsOf(a.slice(1))) need(p.x >= 0 && p.y >= 0, 'Federdehnung: Dehnung und Kraft dürfen nicht negativ sein');
    },
    draw: (a) => chart(pairsOf(a.slice(1)), { xlab: 's in cm', ylab: 'F in N', fit: a[0] === 1 ? 'ols' : a[0] === 2 ? 'origin' : undefined }),
    alt: (a) => `Kraft-Dehnungs-Diagramm einer Feder${fitName(a[0]!)}, Punkte (s in cm | F in N): ${pairsOf(a.slice(1)).map(dePt).join(', ')}`,
  },
  reihenschaltung: {
    label: 'Reihenschaltung',
    usage: 'reihenschaltung(n) – Batterie, Schalter (geschlossen) und 1 bis 4 Lampen in Reihe',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 1, 4, 'Zahl der Lampen'),
    draw: ([n]) => circuit([0, n!, 1, 0, 0, 0]),
    alt: ([n]) => circuitAlt([0, n!, 1, 0, 0, 0]),
  },
  parallelschaltung: {
    label: 'Parallelschaltung',
    usage: 'parallelschaltung(n) – Batterie, Schalter (geschlossen) und 2 bis 4 Lampen nebeneinander',
    min: 1,
    max: 1,
    check: ([n]) => intIn(n!, 2, 4, 'Zahl der Zweige'),
    draw: ([n]) => circuit([1, n!, 1, 0, 0, 0]),
    alt: ([n]) => circuitAlt([1, n!, 1, 0, 0, 0]),
  },
  stromkreis: {
    label: 'Stromkreis',
    usage: 'stromkreis(anordnung; n; schalter; messgerät; stelle; art) – anordnung 0 Reihe, 1 parallel; n Verbraucher (Reihe 1–4, parallel 2–4); schalter 0 offen, 1 geschlossen; messgerät 0 keins, 1 Amperemeter, 2 Voltmeter; stelle: Amperemeter parallel 0 Hauptleitung, 1–n Zweig, Voltmeter 0 an der Batterie, 1–n am Verbraucher; art 0 Lampe (Vorgabe), 1 Widerstand',
    min: 5,
    max: 6,
    check: checkCircuit,
    draw: circuit,
    alt: circuitAlt,
  },
  schatten: {
    label: 'Schattenbildung',
    usage: 'schatten(a; b; d; q) – Abstand Lichtquelle–Gegenstand a, Gegenstand–Schirm b, Höhe des Gegenstands d, Höhe der Lichtquelle q (0 = punktförmig, sonst Kern- und Halbschatten)',
    min: 4,
    max: 4,
    check: ([a, b, d, q]) => {
      pos(a!, 1000, 'Abstand a');
      pos(b!, 1000, 'Abstand b');
      pos(d!, 1000, 'Höhe des Gegenstands');
      numIn(q!, 0, 1000, 'Höhe der Lichtquelle');
      need(shadowGeometry(a!, b!, d!, q!).penumbra / Math.max(d!, q!) < 40, 'Der Schatten wäre zu groß für das Bild');
    },
    draw: drawShadow,
    alt: ([a, b, d, q]) => {
      const g = shadowGeometry(a!, b!, d!, q!);
      return q === 0
        ? 'Schattenbildung: punktförmige Lichtquelle, Gegenstand und Schirm auf einer Achse; die Randstrahlen begrenzen einen scharfen Schatten auf dem Schirm'
        : `Schattenbildung: ausgedehnte Lichtquelle, Gegenstand und Schirm auf einer Achse; Randstrahlen begrenzen auf dem Schirm einen Kernschatten${g.umbra > 0 ? '' : ' (hier erreicht der Kernschatten den Schirm nicht)'} und einen Halbschatten`;
    },
  },
  spiegelung: {
    label: 'Reflexion am ebenen Spiegel',
    usage: 'spiegelung(α; frage) – Einfallswinkel α zum Lot, 1 bis 89 Grad; frage 0 beide Winkel angegeben (Vorgabe), 1 Reflexionswinkel gesucht, 2 Einfallswinkel gesucht',
    min: 1,
    max: 2,
    check: ([alpha, ask = 0]) => {
      numIn(alpha!, 1, 89, 'Einfallswinkel');
      intIn(ask, 0, 2, 'Frage');
    },
    draw: drawMirror,
    alt: ([alpha, ask = 0]) => `Reflexion am ebenen Spiegel: ein Lichtstrahl trifft im Einfallslot-Punkt auf und wird gespiegelt${ask === 2 ? '; der Einfallswinkel ist gesucht' : `; Einfallswinkel α = ${de(alpha!)}°`}${ask === 1 ? '; der Reflexionswinkel β ist gesucht' : ask === 0 ? `, Reflexionswinkel β = ${de(alpha!)}°` : `, Reflexionswinkel β = ${de(alpha!)}°`}`,
  },
  brechung: {
    label: 'Brechung an einer Grenzfläche',
    usage: 'brechung(α; medium; frage) – Einfallswinkel α, 1 bis 89 Grad; medium 1 Luft→Wasser, 2 Luft→Glas, 3 Wasser→Luft, 4 Glas→Luft (über dem Grenzwinkel Totalreflexion); frage 0 Brechungswinkel angegeben (Vorgabe), 1 gesucht',
    min: 2,
    max: 3,
    check: ([alpha, medium, ask = 0]) => {
      numIn(alpha!, 1, 89, 'Einfallswinkel');
      intIn(medium!, 1, 4, 'Medium (1 Luft→Wasser, 2 Luft→Glas, 3 Wasser→Luft, 4 Glas→Luft)');
      intIn(ask, 0, 1, 'Frage');
    },
    draw: drawRefraction,
    alt: ([alpha, medium, ask = 0]) => {
      const r = refraction(alpha!, medium!);
      const base = `Brechung: ein Lichtstrahl trifft unter dem Einfallswinkel α = ${de(alpha!)}° von ${r.m.top} auf ${r.m.bottom}`;
      return r.total ? `${base}; es tritt Totalreflexion auf, der Strahl wird an der Grenzfläche zurückgeworfen` : ask === 1 ? `${base}; der Brechungswinkel β ist gesucht` : `${base} und wird zum Lot ${r.m.n2 > r.m.n1 ? 'hin' : 'weg'} gebrochen, Brechungswinkel β = ${de1(r.beta)}°`;
    },
  },
  sammellinse: {
    label: 'Sammellinse mit Konstruktionsstrahlen',
    usage: 'sammellinse(g; f; bild) – Gegenstandsweite g und Brennweite f (gleiche Einheit, g/f zwischen 0,25 und 6, nicht zwischen 0,75 und 1,25); bild 1 mit Bild (Vorgabe), 0 nur die Strahlen bis zur Linse',
    min: 2,
    max: 3,
    check: ([g, f, show = 1]) => {
      pos(f!, 1000, 'Brennweite');
      pos(g!, 6000, 'Gegenstandsweite');
      need(g! / f! >= 0.25 && g! / f! <= 6, 'Gegenstandsweite und Brennweite: g/f muss zwischen 0,25 und 6 liegen');
      need(Math.abs(g! - f!) >= f! / 4 - 1e-9, 'Gegenstand zu nah am Brennpunkt: |g − f| muss mindestens f/4 sein');
      intIn(show, 0, 1, 'Bild (0 ohne, 1 mit)');
    },
    draw: drawLens,
    alt: ([g, f, show = 1]) => {
      const { b, v } = lensImage(g!, f!);
      const lens = `Sammellinse mit Brennweite f = ${de(f!)} und Gegenstand in der Gegenstandsweite g = ${de(g!)}; eingezeichnet sind Parallel-, Mittelpunkt- und Brennpunktstrahl`;
      if (show === 0) return `${lens} bis zur Linse; das Bild ist gesucht`;
      return b < 0 ? `${lens}; die gebrochenen Strahlen laufen auseinander, das Bild ist virtuell, aufrecht und vergrößert` : `${lens}; die Strahlen schneiden sich im reellen, umgekehrten Bild${v > 1 ? ', vergrößert' : v < 1 ? ', verkleinert' : ' in Gegenstandsgröße'}`;
    },
  },
  lochkamera: {
    label: 'Lochkamera',
    usage: 'lochkamera(g; b) – Gegenstandsweite g (Gegenstand bis Loch) und Bildweite b (Loch bis Schirm); das Bild steht auf dem Kopf',
    min: 2,
    max: 2,
    check: ([g, b]) => {
      pos(g!, 100_000, 'Gegenstandsweite');
      pos(b!, 100_000, 'Bildweite');
      need(b! / g! >= 0.1 && b! / g! <= 10, 'b/g muss zwischen 0,1 und 10 liegen');
    },
    draw: drawPinhole,
    alt: ([g, b]) => `Lochkamera: Gegenstand im Abstand g = ${de(g!)} vor dem Loch, Schirm im Abstand b = ${de(b!)} hinter dem Loch; zwei Strahlen durch das Loch erzeugen ein umgekehrtes Bild`,
  },
  kraftpfeile: {
    label: 'Kräfte an einem Körper',
    usage: 'kraftpfeile(F1; w1; F2; w2; …) – 1 bis 4 Kräfte mit Betrag in N und Richtung w in Grad (0 rechts, 90 oben, 180 links, 270 unten); die Pfeillängen sind proportional zum Betrag',
    min: 2,
    max: 8,
    check: (a) => {
      need(a.length % 2 === 0, 'Kräfte paarweise angeben (Betrag; Richtung)');
      for (const p of pairsOf(a)) {
        pos(p.x, 100_000, 'Betrag');
        numIn(p.y, 0, 359.99, 'Richtung');
      }
    },
    draw: drawForces,
    alt: (a) => `Kräfte an einem Körper: ${pairsOf(a).map((p, i) => `F${i + 1} = ${de(p.x)} N in Richtung ${de(p.y)}°`).join('; ')} (0° rechts, 90° oben)`,
  },
  kraeftegleichgewicht: {
    label: 'Kräfteparallelogramm',
    usage: 'kraeftegleichgewicht(F1; w1; F2; w2; frage) – zwei Kräfte (Betrag in N, Richtung in Grad) mit Parallelogramm und Resultierender; frage 0 Betrag der Resultierenden angegeben (Vorgabe), 1 gesucht (nur „?“)',
    min: 4,
    max: 5,
    check: ([f1, w1, f2, w2, ask = 0]) => {
      pos(f1!, 100_000, 'Betrag F₁');
      pos(f2!, 100_000, 'Betrag F₂');
      numIn(w1!, 0, 359.99, 'Richtung w₁');
      numIn(w2!, 0, 359.99, 'Richtung w₂');
      intIn(ask, 0, 1, 'Frage');
    },
    draw: drawParallelogram,
    alt: (a) => {
      const [f1, w1, f2, w2, ask = 0] = a as [number, number, number, number, number?];
      const r = resultant(a);
      const base = `Kräfteparallelogramm: F₁ = ${de(f1)} N in Richtung ${de(w1)}°, F₂ = ${de(f2)} N in Richtung ${de(w2)}°`;
      if (r.len < 1e-9) return `${base}; die beiden Kräfte heben sich auf (Kräftegleichgewicht)`;
      return ask === 1 ? `${base}; die Resultierende ist als Diagonale eingezeichnet, ihr Betrag ist gesucht` : `${base}; die Resultierende ist ${de1(r.len)} N`;
    },
  },
  schiefeebene: {
    label: 'Schiefe Ebene',
    usage: 'schiefeebene(α) – Neigungswinkel α von 5 bis 60 Grad; gezeichnet sind Gewichtskraft, Hangabtriebskraft und Normalkraft (ohne Beträge)',
    min: 1,
    max: 1,
    check: ([alpha]) => numIn(alpha!, 5, 60, 'Neigungswinkel'),
    draw: drawSlope,
    alt: ([alpha]) => `Schiefe Ebene mit Neigungswinkel α = ${de(alpha!)}°: ein Körper liegt auf der Ebene; eingezeichnet sind die Gewichtskraft nach unten, die Hangabtriebskraft längs der Ebene und die Normalkraft senkrecht zur Ebene`,
  },
  hebel: {
    label: 'Hebel',
    usage: 'hebel(F; lF; L; lL) – Kraft F in N und Kraftarm lF in cm (rechts), Last FL in N und Lastarm lL in cm (links); genau eine Größe darf 0 sein und erscheint als „?“',
    min: 4,
    max: 4,
    check: ([F, lF, Ld, lL]) => {
      for (const [x, what] of [[F, 'Kraft'], [lF, 'Kraftarm'], [Ld, 'Last'], [lL, 'Lastarm']] as [number, string][]) numIn(x, 0, 100_000, what);
      need([F, lF, Ld, lL].filter((x) => x === 0).length <= 1, 'Höchstens eine Größe darf 0 (gesucht) sein');
    },
    draw: drawLever,
    alt: ([F, lF, Ld, lL]) => {
      const part = (name: string, x: number, unit: string) => (x === 0 ? `${name} gesucht` : `${name} ${de(x)} ${unit}`);
      return `Zweiseitiger Hebel mit der Drehachse in der Mitte: links die Last (${part('Gewichtskraft', Ld!, 'N')}, ${part('Lastarm', lL!, 'cm')}), rechts die Kraft (${part('Kraft', F!, 'N')}, ${part('Kraftarm', lF!, 'cm')})`;
    },
  },
  energiefluss: {
    label: 'Energieflussdiagramm',
    usage: 'energiefluss(zugeführt; nutzbar) – Sankey-Band: zugeführte und nutzbare Energie (gleiche Einheit, 0 < nutzbar ≤ zugeführt); der Verlust läuft unten ab',
    min: 2,
    max: 2,
    check: ([zu, nutz]) => {
      pos(zu!, BIG, 'Zugeführte Energie');
      pos(nutz!, BIG, 'Nutzbare Energie');
      need(nutz! <= zu!, 'Die nutzbare Energie darf nicht größer sein als die zugeführte');
    },
    draw: drawSankey,
    alt: ([zu, nutz]) => `Energieflussdiagramm: zugeführte Energie ${de(zu!)}, nutzbare Energie ${de(nutz!)}${nutz === zu ? '' : '; der Rest geht als Verlust ab'}`,
  },
  mondphase: {
    label: 'Mondphase',
    usage: 'mondphase(tage) – Tage seit Neumond, 0 bis 29,5 (Neumond 0, Vollmond etwa 14,8); gesehen von der Nordhalbkugel',
    min: 1,
    max: 1,
    check: ([tage]) => numIn(tage!, 0, 29.5, 'Tage seit Neumond'),
    draw: drawMoon,
    alt: ([tage]) => `Mondphase ${de(tage!)} Tage nach Neumond: ${moonName(tage!)}`,
  },
  thermometer: {
    label: 'Thermometer',
    usage: 'thermometer(wert; skala) – Flüssigkeitsstand in °C; skala 1 −30 bis 50 °C, 2 0 bis 100 °C, 3 −10 bis 40 °C, 4 Fieberthermometer 35 bis 42 °C',
    min: 2,
    max: 2,
    check: ([wert, skala]) => {
      intIn(skala!, 1, 4, 'Skala (1–4)');
      const t = THERMO[skala! - 1]!;
      numIn(wert!, t.lo, t.hi, 'Temperatur');
    },
    draw: drawThermo,
    alt: ([, skala]) => {
      const t = THERMO[skala! - 1]!;
      return `Flüssigkeitsthermometer mit Skala von ${de(t.lo)} bis ${de(t.hi)} °C; der Stand der Flüssigkeit ist abzulesen`;
    },
  },
  welle: {
    label: 'Welle',
    usage: 'welle(A; λ; frage; einheit) – Amplitude A und Wellenlänge λ (A/λ zwischen 0,1 und 0,5); frage 0 beide angegeben (Vorgabe), 1 A gesucht, 2 λ gesucht; einheit 0 ohne, 1 cm (Vorgabe), 2 m, 3 mm',
    min: 2,
    max: 4,
    check: ([amp, lam, ask = 0, unit = 1]) => {
      pos(amp!, BIG, 'Amplitude');
      pos(lam!, BIG, 'Wellenlänge');
      need(amp! / lam! >= 0.1 - 1e-9 && amp! / lam! <= 0.5 + 1e-9, 'A/λ muss zwischen 0,1 und 0,5 liegen');
      intIn(ask, 0, 2, 'Frage');
      intIn(unit, 0, 3, 'Einheit');
    },
    draw: drawWave,
    alt: ([amp, lam, ask = 0, unit = 1]) => `Transversalwelle mit zwei Wellenlängen; ${ask === 1 ? 'die Amplitude A ist gesucht' : `Amplitude A = ${de(amp!)}${UNITS[unit]}`}, ${ask === 2 ? 'die Wellenlänge λ ist gesucht' : `Wellenlänge λ = ${de(lam!)}${UNITS[unit]}`}`,
  },
  zerfallskurve: {
    label: 'Zerfallskurve',
    usage: 'zerfallskurve(T; N0) – exponentieller Zerfall über fünf Halbwertszeiten T; Anfangsmenge N0 (Zahl der Kerne oder Aktivität)',
    min: 2,
    max: 2,
    check: ([T, N0]) => {
      pos(T!, BIG, 'Halbwertszeit');
      pos(N0!, BIG, 'Anfangswert');
    },
    draw: drawDecay,
    alt: ([T, N0]) => `Zerfallskurve: Anfangswert N₀ = ${de(N0!)}, Halbwertszeit T = ${de(T!)}; die Kurve fällt über fünf Halbwertszeiten exponentiell ab`,
  },
  atommodell: {
    label: 'Atommodell',
    usage: 'atommodell(protonen; neutronen; elektronen) – Kern aus 1 bis 20 Protonen und 0 bis 24 Neutronen, Elektronen auf Schalen (2, 8, 8, 2); elektronen 0 bis 20, Vorgabe = Protonenzahl (neutrales Atom)',
    min: 2,
    max: 3,
    check: ([p, n, e = p]) => {
      intIn(p!, 1, 20, 'Protonenzahl');
      intIn(n!, 0, 24, 'Neutronenzahl');
      intIn(e!, 0, 20, 'Elektronenzahl');
    },
    draw: drawAtom,
    alt: ([p, n, e = p]) => `Atommodell: Kern mit ${p} Protonen und ${n} Neutronen, ${e} Elektronen auf ${shells(e!).length} ${shells(e!).length === 1 ? 'Schale' : 'Schalen'}${e === p ? '' : e! < p! ? ' (positives Ion)' : ' (negatives Ion)'}`,
  },
};
