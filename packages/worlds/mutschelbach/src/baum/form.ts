/*
 * Probe Neue Bäume: Comic-Bäume (Buche, Fichte) aus dem Rechner, ohne Bilddatei. Alles opake Dreiecke mit weichen Normalen
 * (wie von einer Kugel um die Krone) und einem Verlauf in den Vertexfarben (unten und innen dunkel, oben hell). Maße in
 * Kronen-Halbmessern wie die bisherigen Formen (`ui/Trauf.tsx`): Mitte der Krone im Ursprung, Stamm nach unten.
 * `aLeaf` ist 1 an der Krone (bekommt die Laubfarbe der Instanz) und 0 am Holz. Nur three, ohne DOM.
 */
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** `hoch`: Rechner ab hoher Grafikstufe. `spar`: Fire-Tablets, „Sparsam“ und Brille. */
export type Guete = 'hoch' | 'normal' | 'spar';
export type Ferne = 'nah' | 'mittel' | 'fern';
/** `schirm`: flache, breite Krone (Akazie und Verwandte). */
export type Art = 'buche' | 'fichte' | 'schirm';

type V = readonly [number, number, number];

/** Sammelt Ecken und Dreiecke eines Baums. */
class Netz {
  private readonly pos: number[] = [];
  private readonly normal: number[] = [];
  private readonly farbe: number[] = [];
  private readonly laub: number[] = [];
  private readonly index: number[] = [];

  ecke(p: V, n: V, f: V, laub: number): number {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.pos.push(p[0], p[1], p[2]);
    this.normal.push(n[0] / l, n[1] / l, n[2] / l);
    this.farbe.push(f[0], f[1], f[2]);
    this.laub.push(laub);
    return this.laub.length - 1;
  }

  /** Neue Ecke an der Stelle einer anderen, mit eigener Normale und Farbe. */
  kopie(i: number, n: V, f: V): number {
    return this.ecke([this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!], n, f, this.laub[i]!);
  }

  dreieck(a: number, b: number, c: number): void {
    this.index.push(a, b, c);
  }

  fertig(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(Float32Array.from(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(Float32Array.from(this.normal), 3));
    g.setAttribute('color', new BufferAttribute(Float32Array.from(this.farbe), 3));
    g.setAttribute('aLeaf', new BufferAttribute(Float32Array.from(this.laub), 1));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/** Fester Zufall 0..1 aus einer Stelle. */
const zufall = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Weiches Rauschen −1..1, nur aus der Stelle (gleiche Ecke, gleiche Beule). */
const beule = (x: number, y: number, z: number): number => (Math.sin(x * 5.3 + y * 2.1) + Math.sin(y * 6.1 - z * 3.7) + Math.sin(z * 4.9 + x * 3.3)) / 3;

const misch = (a: number, b: number, t: number): number => a + (b - a) * t;
const stufe = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const BUCHEN_RINDE: V = [0.3, 0.24, 0.19];
const FICHTEN_RINDE: V = [0.25, 0.14, 0.09];

/** Runder, sich verjüngender Ast von `a` nach `b`, offen an beiden Enden. */
function ast(netz: Netz, a: V, b: V, ra: number, rb: number, seiten: number, rinde: V): void {
  const achse = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new Vector3(0, 0, 1).cross(achse);
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
  u.normalize();
  const v = achse.clone().cross(u);
  const ring = (c: V, r: number, hell: number) =>
    Array.from({ length: seiten }, (_, i) => {
      const w = (i / seiten) * Math.PI * 2;
      const n: V = [u.x * Math.cos(w) + v.x * Math.sin(w), u.y * Math.cos(w) + v.y * Math.sin(w), u.z * Math.cos(w) + v.z * Math.sin(w)];
      return netz.ecke([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n, [rinde[0] * hell, rinde[1] * hell, rinde[2] * hell], 0);
    });
  const [unten, oben] = [ring(a, ra, 1.15), ring(b, rb, 0.75)];
  for (let i = 0; i < seiten; i += 1) {
    const j = (i + 1) % seiten;
    netz.dreieck(unten[i]!, unten[j]!, oben[j]!);
    netz.dreieck(unten[i]!, oben[j]!, oben[i]!);
  }
}

/** Büschel der Buche: Mitte und Halbmesser, das erste trägt die Krone. */
const BUESCHEL: readonly (readonly [number, number, number, number])[] = [
  [0, 0.02, 0, 0.74],
  [0.58, -0.22, 0.16, 0.47],
  [-0.57, -0.16, -0.22, 0.48],
  [0.06, 0.56, 0.06, 0.49],
  [-0.2, -0.32, 0.56, 0.45],
  [0.24, -0.24, -0.56, 0.46],
  [-0.38, 0.32, 0.3, 0.39],
];

/** Kugel mit gemeinsamen Ecken, je Feinheit einmal gerechnet. */
const kugeln = new Map<number, { punkte: Float32Array; index: ArrayLike<number> }>();
function kugel(fein: number): { punkte: Float32Array; index: ArrayLike<number> } {
  let k = kugeln.get(fein);
  if (!k) {
    const roh = new IcosahedronGeometry(1, fein);
    roh.deleteAttribute('uv');
    roh.deleteAttribute('normal');
    const g = mergeVertices(roh, 1e-3);
    kugeln.set(fein, (k = { punkte: g.getAttribute('position').array as Float32Array, index: g.getIndex()!.array }));
  }
  return k;
}

const kipp = (x: number, y: number, z: number): V => {
  const [a, b] = [x * 0.76 - y * 0.65, x * 0.65 + y * 0.76];
  return [a, b * 0.8 - z * 0.6, b * 0.6 + z * 0.8];
};

/** Acht Dreiecke: für die Büschel in der Ferne. */
const OKTAEDER = {
  // Gekippt, damit oben keine Spitze steht.
  punkte: Float32Array.from([1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1].flatMap((_, i, e) => (i % 3 ? [] : kipp(e[i]!, e[i + 1]!, e[i + 2]!)))),
  index: [0, 2, 4, 4, 2, 1, 1, 2, 5, 5, 2, 0, 0, 4, 3, 4, 1, 3, 1, 5, 3, 5, 0, 3],
};

/** Ein verbeultes Büschel; `voll` = alle Büschel der Krone (für den Schatten dazwischen). */
function bueschel(netz: Netz, nr: number, form: { punkte: Float32Array; index: ArrayLike<number> }, groesser: number, wellig: number, voll: readonly (readonly [number, number, number, number])[], unten = 0.9): void {
  const [cx, cy, cz, cr] = BUESCHEL[nr]!;
  const ecken: number[] = [];
  for (let i = 0; i < form.punkte.length; i += 3) {
    const [dx, dy, dz] = [form.punkte[i]!, form.punkte[i + 1]!, form.punkte[i + 2]!];
    const l = Math.hypot(dx, dy, dz);
    const [ex, ey, ez] = [dx / l, dy / l, dz / l];
    const r = cr * groesser * (1 + wellig * (0.75 * beule(ex + nr, ey + nr * 0.7, ez) + 0.5 * beule(ex * 2.3, ey * 2.3 + nr, ez * 2.3)));
    // Unten etwas flacher, wie bei einer Laubkrone.
    const p: V = [cx + ex * r, cy + ey * r * (ey < 0 ? unten : 1), cz + ez * r];
    const vonMitte = Math.hypot(p[0], p[1], p[2]) || 1;
    const n: V = [misch((p[0] / vonMitte), ex, 0.45), misch(p[1] / vonMitte, ey, 0.45) + 0.12, misch(p[2] / vonMitte, ez, 0.45)];
    // Wie tief die Ecke in einem anderen Büschel steckt.
    let tief = 0;
    voll.forEach(([ox, oy, oz, or], o) => {
      if (o !== nr) tief = Math.max(tief, stufe(-0.04, 0.22, or - Math.hypot(p[0] - ox, p[1] - oy, p[2] - oz)));
    });
    const hoch = stufe(-0.72, 0.95, p[1] + ey * cr * 0.35);
    const hell = misch(0.62, 1.55, hoch) * misch(0.82, 1, stufe(0.45, 0.95, vonMitte)) * (1 - 0.34 * tief);
    // Oben ein warmer Schimmer, unten kühler.
    ecken.push(netz.ecke(p, n, [hell * misch(0.94, 1.1, hoch), hell * misch(0.98, 1.04, hoch), hell * misch(1.08, 0.86, hoch)], 1));
  }
  for (let i = 0; i < form.index.length; i += 3) netz.dreieck(ecken[form.index[i]!]!, ecken[form.index[i + 1]!]!, ecken[form.index[i + 2]!]!);
}

function buche(ferne: Ferne, guete: Guete): BufferGeometry {
  const netz = new Netz();
  if (ferne === 'fern' || (guete === 'spar' && ferne === 'mittel')) {
    // Ein Büschel und (außer auf Spargeräten) zwei kleine für den Umriss.
    bueschel(netz, 0, kugel(0), guete === 'spar' ? 1.32 : 1.08, 0.2, [], 1.15);
    if (guete !== 'spar') for (const nr of [1, 2, 4]) bueschel(netz, nr, OKTAEDER, 1.34, 0.14, []);
    ast(netz, [0, -1.7, 0], [0, -0.3, 0], 0.17, 0.1, 3, BUCHEN_RINDE);
    return netz.fertig();
  }
  const zahl = ferne === 'mittel' ? 6 : guete === 'hoch' ? 6 : 7;
  const voll = BUESCHEL.slice(0, zahl);
  for (let nr = 0; nr < zahl; nr += 1) {
    const fein = ferne === 'nah' ? (guete === 'hoch' ? 3 : guete === 'normal' ? 1 : 0) : nr === 0 ? 1 : 0;
    bueschel(netz, nr, kugel(fein), fein === 0 ? 1.1 : 1, ferne === 'nah' ? 0.17 : 0.14, voll);
  }
  const seiten = ferne === 'nah' && guete !== 'spar' ? 6 : 4;
  // Wurzelanlauf, Stamm und Astansätze in die Büschel.
  ast(netz, [0, -1.7, 0], [0, -1.18, 0], 0.2, 0.12, seiten, BUCHEN_RINDE);
  ast(netz, [0, -1.18, 0], [0, -0.3, 0], 0.12, 0.09, seiten, BUCHEN_RINDE);
  if (ferne === 'nah') {
    ast(netz, [0, -0.95, 0], [0.5, -0.32, 0.15], 0.075, 0.04, 3, BUCHEN_RINDE);
    ast(netz, [0, -0.82, 0], [-0.5, -0.24, -0.2], 0.075, 0.04, 3, BUCHEN_RINDE);
    ast(netz, [0, -0.76, 0], [-0.14, -0.4, 0.5], 0.065, 0.035, 3, BUCHEN_RINDE);
  }
  return netz.fertig();
}

interface Etagen {
  zahl: number;
  /** Zacken rundum. */
  ecken: number;
  /** Mit Zwischenring (weichere Wölbung). */
  ring: number;
  unten: boolean;
}

const ETAGEN: Readonly<Record<Guete, Record<Ferne, Etagen>>> = {
  hoch: { nah: { zahl: 7, ecken: 28, ring: 2, unten: true }, mittel: { zahl: 6, ecken: 10, ring: 0, unten: true }, fern: { zahl: 3, ecken: 7, ring: 0, unten: true } },
  normal: { nah: { zahl: 6, ecken: 18, ring: 1, unten: true }, mittel: { zahl: 6, ecken: 10, ring: 0, unten: true }, fern: { zahl: 3, ecken: 7, ring: 0, unten: true } },
  spar: { nah: { zahl: 6, ecken: 8, ring: 1, unten: true }, mittel: { zahl: 2, ecken: 5, ring: 0, unten: false }, fern: { zahl: 2, ecken: 5, ring: 0, unten: false } },
};

function fichte(ferne: Ferne, guete: Guete): BufferGeometry {
  return fichteAus(ETAGEN[guete][ferne], ferne === 'nah' ? 0.16 : 0.14, ferne === 'nah' && guete !== 'spar' ? 6 : 3);
}

function fichteAus({ zahl, ecken, ring, unten }: Etagen, stamm: number, seiten: number): BufferGeometry {
  const netz = new Netz();
  /** Höhe 0..1 über die ganze Krone, für Verlauf und Normalen. */
  const anteil = (y: number) => stufe(-1.25, 1.35, y);
  for (let e = 0; e < zahl; e += 1) {
    const t = zahl === 1 ? 0 : e / (zahl - 1);
    // Wenige Etagen in der Ferne greifen weiter, damit der Umriss gleich bleibt.
    const dick = Math.sqrt(6 / Math.max(3, zahl));
    const radius = misch(0.86, 0.34, t ** 0.9) * (1 + 0.07 * (zufall(e, 3, 1) - 0.5));
    const basis = misch(-1.08, 0.7, t);
    const hoehe = misch(0.74, 0.66, t) * Math.max(1, dick);
    const dreh = e * 2.39996;
    const versatz: V = [(zufall(e, 1, 5) - 0.5) * 0.07, 0, (zufall(e, 2, 7) - 0.5) * 0.07];
    const ecke = (r: number, y: number, w: number, hell: number): number => {
      const p: V = [versatz[0] + Math.cos(w) * r, y, versatz[2] + Math.sin(w) * r];
      const h = anteil(y);
      const f = misch(0.72, 1.5, h) * hell;
      return netz.ecke(p, [Math.cos(w) * (r > 0.01 ? 1 : 0), 0.62 + h * 0.5, Math.sin(w) * (r > 0.01 ? 1 : 0)], [f * misch(0.92, 1.1, h), f, f * misch(1.12, 0.9, h)], 1);
    };
    const ringEcken = (anteilR: number, anteilY: number, hell: number, zacken: number) =>
      Array.from({ length: ecken }, (_, i) => {
        const w = dreh + (i / ecken) * Math.PI * 2;
        // Abwechselnd lange Zweigspitzen und Kerben, dazu etwas Unruhe.
        const z = zufall(e, i, anteilR);
        const aus = 1 + zacken * ((i % 2 ? -0.16 : 0.12) + (z - 0.5) * 0.24);
        return ecke(radius * anteilR * aus, basis + hoehe * anteilY - (i % 2 ? 0 : zacken * 0.07) + (z - 0.5) * 0.05 * zacken, w, hell * (i % 2 ? 1 - 0.16 * zacken : 1));
      });
    // Oben an der Etage liegt der Schatten der nächsten, außen die helle Spitze.
    const ringe = [...Array.from({ length: ring }, (_, k) => ringEcken(ring === 1 ? 0.56 : k === 0 ? 0.36 : 0.72, ring === 1 ? 0.4 : k === 0 ? 0.64 : 0.24, misch(0.8, 1.02, (k + 1) / (ring + 1)), 0.4)), ringEcken(1, 0, 1.16, 1)];
    const spitze = ecke(0, basis + hoehe, 0, e === zahl - 1 ? 1.15 : 0.7);
    for (let i = 0; i < ecken; i += 1) {
      const j = (i + 1) % ecken;
      netz.dreieck(spitze, ringe[0]![j]!, ringe[0]![i]!);
      for (let k = 0; k + 1 < ringe.length; k += 1) {
        const [o, u] = [ringe[k]!, ringe[k + 1]!];
        netz.dreieck(o[i]!, o[j]!, u[j]!);
        netz.dreieck(o[i]!, u[j]!, u[i]!);
      }
    }
    if (!unten) continue;
    // Unterseite nach innen hochgezogen und dunkel; eigene Ecken, damit die Normale nach unten zeigt.
    const rand = ringe[ringe.length - 1]!.map((k, i) => {
      const w = dreh + (i / ecken) * Math.PI * 2;
      return netz.kopie(k, [Math.cos(w) * 0.6, -0.8, Math.sin(w) * 0.6], [0.5, 0.58, 0.6]);
    });
    const mitte = netz.ecke([versatz[0], basis + hoehe * 0.2, versatz[2]], [0, -1, 0], [0.36, 0.42, 0.44], 1);
    for (let i = 0; i < ecken; i += 1) netz.dreieck(mitte, rand[i]!, rand[(i + 1) % ecken]!);
  }
  // Länger als nötig: Auch gestreckt oder gestaucht steht der Stamm im Boden.
  ast(netz, [0, -2, 0], [0, -0.7, 0], stamm, 0.09, seiten, FICHTEN_RINDE);
  return netz.fertig();
}

/** Drückt die Krone flach; der Stamm bleibt. */
function alsSchirm(g: BufferGeometry): BufferGeometry {
  const ort = g.getAttribute('position');
  const laub = g.getAttribute('aLeaf');
  for (let i = 0; i < ort.count; i += 1) if (laub.getX(i) > 0.5) ort.setY(i, ort.getY(i) * 0.55 + 0.1);
  g.computeBoundingSphere();
  return g;
}

/** Etagen der sparsamen Nadelbäume, reichste zuerst. */
const SPAR_ETAGEN: readonly Etagen[] = [
  { zahl: 5, ecken: 9, ring: 1, unten: true },
  { zahl: 5, ecken: 7, ring: 1, unten: true },
  { zahl: 6, ecken: 9, ring: 0, unten: true },
  { zahl: 5, ecken: 8, ring: 0, unten: true },
  { zahl: 4, ecken: 8, ring: 0, unten: true },
  { zahl: 5, ecken: 9, ring: 0, unten: false },
  { zahl: 4, ecken: 9, ring: 0, unten: false },
  { zahl: 3, ecken: 7, ring: 0, unten: false },
];
const etagenDreiecke = ({ zahl, ecken, ring, unten }: Etagen): number => zahl * ecken * (1 + 2 * ring + (unten ? 1 : 0));

/**
 * Die reichste Form mit höchstens `hoechstens` Dreiecken (ab 40): Damit ersetzt ein runder Baum ein Kenney-Modell, ohne
 * dass ein schwaches Gerät mehr zu tun bekommt.
 */
export function sparForm(art: Art, hoechstens: number): BufferGeometry {
  /** Der Stamm aus drei Seiten. */
  const frei = Math.max(34, hoechstens - 6);
  if (art === 'fichte') return fichteAus(SPAR_ETAGEN.find((e) => etagenDreiecke(e) <= frei) ?? SPAR_ETAGEN[SPAR_ETAGEN.length - 1]!, 0.15, 3);
  const netz = new Netz();
  const gross = Math.max(1, Math.min(5, Math.floor((frei - 24) / 20)));
  const klein = Math.max(0, Math.min(6 - gross, Math.floor((frei - gross * 20) / 8)));
  for (let nr = 0; nr < gross; nr += 1) bueschel(netz, nr, kugel(0), gross === 1 ? 1.1 : 1.12, 0.17, BUESCHEL.slice(0, gross));
  for (let nr = gross; nr < gross + klein; nr += 1) bueschel(netz, nr, OKTAEDER, 1.3, 0.14, []);
  ast(netz, [0, -1.7, 0], [0, -0.3, 0], 0.17, 0.1, 3, BUCHEN_RINDE);
  const g = netz.fertig();
  return art === 'schirm' ? alsSchirm(g) : g;
}

export const baumForm = (art: Art, ferne: Ferne, guete: Guete): BufferGeometry => (art === 'fichte' ? fichte(ferne, guete) : art === 'schirm' ? alsSchirm(buche(ferne, guete)) : buche(ferne, guete));

const cache = new Map<string, BufferGeometry>();
/** Wie `baumForm`, je Art, Ferne und Güte nur einmal gerechnet und von allen geteilt. */
export function geteilteForm(art: Art, ferne: Ferne, guete: Guete): BufferGeometry {
  const key = `${art}|${ferne}|${guete}`;
  let g = cache.get(key);
  if (!g) cache.set(key, (g = baumForm(art, ferne, guete)));
  return g;
}

export const dreiecke = (g: BufferGeometry): number => (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;

/** Wie sich ein Baum von seinen Nachbarn unterscheidet; aus der Stelle, auf jedem Gerät gleich. */
export function baumEigen(x: number, z: number): { dreh: number; breit: number; hoch: number; hell: number; warm: number } {
  const w = (n: number) => zufall(x * 0.13 + n, z * 0.17, n * 3.1);
  return { dreh: w(1) * Math.PI * 2, breit: 0.92 + w(2) * 0.16, hoch: 0.9 + w(3) * 0.22, hell: 0.86 + w(4) * 0.28, warm: w(5) - 0.5 };
}

/**
 * Tanne der fernen Wand (Höhe 1 ab dem Boden, Halbmesser 1): gezackte Etagen mit weichen Normalen. Eine Etage hat `ecken`
 * Dreiecke; die Vertexfarben sind nur Helligkeit, die Farbe kommt je Baum.
 */
export function wandTanne(etagen: number, ecken: number): BufferGeometry {
  const netz = new Netz();
  for (let e = 0; e < etagen; e += 1) {
    const t = e / etagen;
    const [unten, oben, r] = [t * 0.82, e === etagen - 1 ? 1 : t * 0.82 + 1.5 / etagen, 1 - t * 0.62];
    const hell = (y: number): V => {
      const h = misch(0.62, 1.5, y);
      return [h * misch(0.9, 1.1, y), h, h * misch(1.14, 0.9, y)];
    };
    const rand = Array.from({ length: ecken }, (_, i) => {
      const w = ((i + e * 0.5) / ecken) * Math.PI * 2;
      // Lange Zweigspitzen und Kerben im Wechsel, die Spitzen hängen.
      const lang = i % 2 ? 0.74 : 1.06;
      const y = unten + (i % 2 ? 0.06 : 0) / etagen;
      return netz.ecke([Math.cos(w) * r * lang, y, Math.sin(w) * r * lang], [Math.cos(w), 0.5, Math.sin(w)], hell(y), 1);
    });
    const spitze = netz.ecke([0, oben, 0], [0, 1, 0], hell(Math.min(1, oben + 0.1)), 1);
    for (let i = 0; i < ecken; i += 1) netz.dreieck(spitze, rand[(i + 1) % ecken]!, rand[i]!);
  }
  return netz.fertig();
}
