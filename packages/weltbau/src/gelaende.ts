/*
 * Terraforming (Welt-Editor, #2116): ein dünn besetztes Höhenraster über dem erzeugten Gelände einer Welt. Gespeichert wird nur der
 * Unterschied (Delta) zur Höhenfunktion der Welt, in Blöcken („Chunks“) von 32 × 32 Rasterpunkten im Meterabstand; Blöcke ohne Änderung
 * gibt es nicht. Dazu je Punkt eine überschriebene Bodenart (für die Färbung des Geländes). Rein, ohne three und DOM.
 */

/** Rasterweite in Metern (kleinster Pinsel, „filigran“). */
export const G_ZELLE = 1;
/** Rasterpunkte je Blockkante. */
export const G_BLOCK = 32;
/** Einheit der gespeicherten Höhen in Metern (int16, Bereich ± 1600 m). */
export const G_EINHEIT = 0.05;
/** Erlaubter Bereich der Gesamthöhe (Basis + Delta) in Metern. */
export const G_HOEHE_MIN = -20;
export const G_HOEHE_MAX = 160;
/** Höchstens so viele Blöcke im Dokument (die ganze Welt hätte rund 7 700). */
export const G_MAX_BLOECKE = 1800;

export const BODEN_ARTEN = ['wiese', 'acker', 'sand', 'fels', 'weg'] as const;
export type BodenArt = (typeof BODEN_ARTEN)[number];

const N = G_BLOCK * G_BLOCK;

/** Ein Block im Dokument: Kennung `c` (Spalte, Zeile), Höhen `h` und Bodenarten `b` als Text (Base64 eines kleinen Byte-Stroms). */
export interface GelaendeBlockDoc {
  c: [number, number];
  h?: string;
  b?: string;
}

export interface GelaendeDoc {
  /** Format; Rasterweite und Blockgröße sind darin festgelegt. */
  k: 1;
  bloecke: GelaendeBlockDoc[];
}

interface Block {
  /** Delta in Einheiten von `G_EINHEIT`. */
  h: Int16Array;
  /** 0 = unverändert, sonst 1 + Index in `BODEN_ARTEN`. */
  b: Uint8Array;
}

const key = (cx: number, cz: number): string => `${cx},${cz}`;

// ---------- Byte-Strom: Zickzack-Differenzen, Nullenfolgen, Base64 ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function nachBase64(bytes: readonly number[]): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    s += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + (i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '') + (i + 2 < bytes.length ? B64[n & 63]! : '');
  }
  return s;
}

function ausBase64(s: string, max: number): number[] | null {
  if (s.length > max * 2) return null;
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of s) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
      acc &= (1 << bits) - 1;
    }
  }
  return out.length <= max ? out : null;
}

/** Null-Bytes werden als `0, Anzahl` (1 bis 255) zusammengefasst. */
function lauf(bytes: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < bytes.length; ) {
    if (bytes[i] === 0) {
      let n = 0;
      while (i < bytes.length && bytes[i] === 0 && n < 255) {
        n += 1;
        i += 1;
      }
      out.push(0, n);
    } else {
      out.push(bytes[i]!);
      i += 1;
    }
  }
  return out;
}

function entlauf(bytes: readonly number[], max: number): number[] | null {
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === 0) {
      const n = bytes[i + 1];
      if (n === undefined || n === 0) return null;
      i += 1;
      for (let k = 0; k < n; k += 1) out.push(0);
    } else out.push(bytes[i]!);
    if (out.length > max) return null;
  }
  return out;
}

function hoehenCodieren(h: Int16Array): string {
  const bytes: number[] = [];
  let prev = 0;
  for (const v of h) {
    const d = v - prev;
    prev = v;
    let z = d >= 0 ? d * 2 : -d * 2 - 1;
    while (z >= 128) {
      bytes.push((z & 127) | 128);
      z >>>= 7;
    }
    bytes.push(z);
  }
  return nachBase64(lauf(bytes));
}

function hoehenLesen(s: string): Int16Array | null {
  const roh = ausBase64(s, N * 4);
  const bytes = roh ? entlauf(roh, N * 3) : null;
  if (!bytes) return null;
  const h = new Int16Array(N);
  let n = 0;
  let prev = 0;
  for (let i = 0; i < bytes.length; ) {
    let z = 0;
    let shift = 0;
    for (;;) {
      const by = bytes[i];
      i += 1;
      if (by === undefined || shift > 21) return null;
      z |= (by & 127) << shift;
      if (by < 128) break;
      shift += 7;
    }
    const d = z % 2 === 0 ? z / 2 : -(z + 1) / 2;
    prev += d;
    if (n >= N || prev < -32000 || prev > 32000) return null;
    h[n] = prev;
    n += 1;
  }
  return n === N ? h : null;
}

function bodenCodieren(b: Uint8Array): string {
  return nachBase64(lauf(Array.from(b)));
}

function bodenLesen(s: string): Uint8Array | null {
  const roh = ausBase64(s, N * 2);
  const bytes = roh ? entlauf(roh, N) : null;
  if (!bytes || bytes.length !== N || bytes.some((v) => v > BODEN_ARTEN.length)) return null;
  return Uint8Array.from(bytes);
}

/** Ein Block als Punktfelder (`h` in Einheiten, `b` Bodenart); fehlt der Block, sind alle Werte 0. */
export function blockPunkte(e: GelaendeBlockDoc | null): { h: Int16Array; b: Uint8Array } {
  return { h: (e?.h ? hoehenLesen(e.h) : null) ?? new Int16Array(N), b: (e?.b ? bodenLesen(e.b) : null) ?? new Uint8Array(N) };
}

/** Umkehrung von `blockPunkte`; ohne jede Änderung gibt es keinen Block (`null`). */
export function blockAusPunkten(c: [number, number], h: Int16Array, b: Uint8Array): GelaendeBlockDoc | null {
  const e: GelaendeBlockDoc = { c: [c[0], c[1]] };
  if (h.some((v) => v !== 0)) e.h = hoehenCodieren(h);
  if (b.some((v) => v !== 0)) e.b = bodenCodieren(b);
  return e.h === undefined && e.b === undefined ? null : e;
}

// ---------- Das Feld ----------

/** Rückgängig-Aufzeichnung eines Strichs: der Zustand der berührten Blöcke vor der Änderung (`null` = Block gab es nicht). */
export interface Strich {
  vorher: Map<string, Block | null>;
}

/** Höhenfunktion der Welt ohne Änderungen. */
export type Basis = (x: number, z: number) => number;

export class GelaendeFeld {
  private bloecke = new Map<string, Block>();
  /** Zählt jede Änderung; Zeichner und Zwischenspeicher fragen danach, ob sie neu bauen müssen. */
  version = 0;
  /** Stand (`version`) der letzten Änderung je Block, auch für gelöschte Blöcke: so baut der Zeichner nur Betroffenes neu. */
  private staende = new Map<string, number>();

  private merke(k: string): void {
    this.version += 1;
    this.staende.set(k, this.version);
  }

  /** Stand der jüngsten Änderung im Rechteck (Meter, mit Rand für die Interpolation), 0 ohne Änderung. */
  stand(x0: number, z0: number, x1: number, z1: number): number {
    const b = G_BLOCK * G_ZELLE;
    let s = 0;
    for (let cx = Math.floor((x0 - 2 * G_ZELLE) / b); cx <= Math.floor((x1 + 2 * G_ZELLE) / b); cx += 1) {
      for (let cz = Math.floor((z0 - 2 * G_ZELLE) / b); cz <= Math.floor((z1 + 2 * G_ZELLE) / b); cz += 1) s = Math.max(s, this.staende.get(key(cx, cz)) ?? 0);
    }
    return s;
  }

  /** Ersetzt den ganzen Inhalt (Rückgängig, Laden): geänderte und verschwundene Blöcke zählen als geändert. */
  lade(doc: GelaendeDoc | undefined): void {
    const neu = GelaendeFeld.ausDoc(doc).bloecke;
    const gleich = (a: Block, b: Block): boolean => a.h.every((v, i) => v === b.h[i]) && a.b.every((v, i) => v === b.b[i]);
    for (const k of new Set([...this.bloecke.keys(), ...neu.keys()])) {
      const a = this.bloecke.get(k);
      const b = neu.get(k);
      if (!a || !b || !gleich(a, b)) this.merke(k);
    }
    this.bloecke = neu;
  }

  get anzahlBloecke(): number {
    return this.bloecke.size;
  }

  /** Gibt es in diesem Rechteck (Meter) geänderte Punkte? */
  veraendert(x0: number, z0: number, x1: number, z1: number): boolean {
    for (let cx = Math.floor(x0 / (G_BLOCK * G_ZELLE)) - 0; cx <= Math.floor(x1 / (G_BLOCK * G_ZELLE)); cx += 1) {
      for (let cz = Math.floor(z0 / (G_BLOCK * G_ZELLE)); cz <= Math.floor(z1 / (G_BLOCK * G_ZELLE)); cz += 1) {
        if (this.bloecke.has(key(cx, cz))) return true;
      }
    }
    return false;
  }

  private punkt(i: number, j: number): [Block | undefined, number] {
    const cx = Math.floor(i / G_BLOCK);
    const cz = Math.floor(j / G_BLOCK);
    return [this.bloecke.get(key(cx, cz)), (j - cz * G_BLOCK) * G_BLOCK + (i - cx * G_BLOCK)];
  }

  /** Delta in Metern am Rasterpunkt `(i, j)`. */
  private deltaPunkt(i: number, j: number): number {
    const [blk, idx] = this.punkt(i, j);
    return blk ? blk.h[idx]! * G_EINHEIT : 0;
  }

  /** Höhenänderung in Metern bei `(x, z)` (bilinear zwischen den Rasterpunkten). */
  delta(x: number, z: number): number {
    if (this.bloecke.size === 0) return 0;
    const fx = x / G_ZELLE;
    const fz = z / G_ZELLE;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const a = this.deltaPunkt(i, j);
    const b = this.deltaPunkt(i + 1, j);
    const c = this.deltaPunkt(i, j + 1);
    const d = this.deltaPunkt(i + 1, j + 1);
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  /** Überschriebene Bodenart bei `(x, z)` (nächster Rasterpunkt) oder `null`. */
  boden(x: number, z: number): BodenArt | null {
    if (this.bloecke.size === 0) return null;
    const [blk, idx] = this.punkt(Math.round(x / G_ZELLE), Math.round(z / G_ZELLE));
    const v = blk?.b[idx] ?? 0;
    return v === 0 ? null : BODEN_ARTEN[v - 1]!;
  }

  beginneStrich(): Strich {
    return { vorher: new Map() };
  }

  private block(cx: number, cz: number, strich: Strich | null, anlegen: boolean): Block | undefined {
    const k = key(cx, cz);
    let blk = this.bloecke.get(k);
    if (!blk && !anlegen) return undefined;
    if (strich && !strich.vorher.has(k)) strich.vorher.set(k, blk ? { h: blk.h.slice(), b: blk.b.slice() } : null);
    if (!blk) {
      if (this.bloecke.size >= G_MAX_BLOECKE) return undefined;
      blk = { h: new Int16Array(N), b: new Uint8Array(N) };
      this.bloecke.set(k, blk);
    }
    return blk;
  }

  /** Setzt das Delta eines Rasterpunkts (Meter). Gibt zurück, ob sich etwas geändert hat. */
  setzeDelta(i: number, j: number, meter: number, strich: Strich | null): boolean {
    const cx = Math.floor(i / G_BLOCK);
    const cz = Math.floor(j / G_BLOCK);
    const idx = (j - cz * G_BLOCK) * G_BLOCK + (i - cx * G_BLOCK);
    const wert = Math.max(-32000, Math.min(32000, Math.round(meter / G_EINHEIT)));
    const alt = this.bloecke.get(key(cx, cz))?.h[idx] ?? 0;
    if (wert === alt) return false;
    const blk = this.block(cx, cz, strich, true);
    if (!blk) return false;
    blk.h[idx] = wert;
    this.merke(key(cx, cz));
    return true;
  }

  setzeBoden(i: number, j: number, art: BodenArt | null, strich: Strich | null): boolean {
    const cx = Math.floor(i / G_BLOCK);
    const cz = Math.floor(j / G_BLOCK);
    const idx = (j - cz * G_BLOCK) * G_BLOCK + (i - cx * G_BLOCK);
    const wert = art === null ? 0 : BODEN_ARTEN.indexOf(art) + 1;
    const alt = this.bloecke.get(key(cx, cz))?.b[idx] ?? 0;
    if (wert === alt) return false;
    const blk = this.block(cx, cz, strich, true);
    if (!blk) return false;
    blk.b[idx] = wert;
    this.merke(key(cx, cz));
    return true;
  }

  /** Macht einen Strich rückgängig; derselbe Aufruf mit dem Ergebnis stellt ihn wieder her (Tausch). */
  tausche(strich: Strich): Strich {
    const andere: Strich = { vorher: new Map() };
    for (const [k, vorher] of strich.vorher) {
      const jetzt = this.bloecke.get(k);
      andere.vorher.set(k, jetzt ? { h: jetzt.h.slice(), b: jetzt.b.slice() } : null);
      if (vorher) this.bloecke.set(k, { h: vorher.h.slice(), b: vorher.b.slice() });
      else this.bloecke.delete(k);
      this.merke(k);
    }
    return andere;
  }

  leer(): boolean {
    return this.bloecke.size === 0;
  }

  /** Entfernt Blöcke ohne jede Änderung (nach Glätten oder Rückgängig). */
  aufraeumen(): void {
    for (const [k, blk] of this.bloecke) if (blk.h.every((v) => v === 0) && blk.b.every((v) => v === 0)) this.bloecke.delete(k);
  }

  zuDoc(): GelaendeDoc | undefined {
    this.aufraeumen();
    if (this.bloecke.size === 0) return undefined;
    const bloecke: GelaendeBlockDoc[] = [];
    for (const [k, blk] of [...this.bloecke].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const [cx, cz] = k.split(',').map(Number) as [number, number];
      const e: GelaendeBlockDoc = { c: [cx, cz] };
      if (blk.h.some((v) => v !== 0)) e.h = hoehenCodieren(blk.h);
      if (blk.b.some((v) => v !== 0)) e.b = bodenCodieren(blk.b);
      bloecke.push(e);
    }
    return { k: 1, bloecke };
  }

  static ausDoc(doc: GelaendeDoc | undefined): GelaendeFeld {
    const f = new GelaendeFeld();
    for (const e of doc?.bloecke ?? []) {
      const blk: Block = { h: (e.h ? hoehenLesen(e.h) : null) ?? new Int16Array(N), b: (e.b ? bodenLesen(e.b) : null) ?? new Uint8Array(N) };
      f.bloecke.set(key(e.c[0], e.c[1]), blk);
    }
    return f;
  }
}

/** Liest ein Gelände-Dokument aus beliebigen Daten: ungültige Blöcke fallen weg, mehr als `G_MAX_BLOECKE` werden abgeschnitten. */
export function gelaendeLesen(daten: unknown, radius: number): { doc: GelaendeDoc | undefined; verworfen: number } {
  if (typeof daten !== 'object' || daten === null || (daten as { k?: unknown }).k !== 1) return { doc: undefined, verworfen: 0 };
  const roh = (daten as { bloecke?: unknown }).bloecke;
  if (!Array.isArray(roh)) return { doc: undefined, verworfen: 0 };
  const bloecke: GelaendeBlockDoc[] = [];
  const gesehen = new Set<string>();
  let verworfen = 0;
  const grenze = Math.ceil(radius / (G_BLOCK * G_ZELLE)) + 1;
  for (const r of roh.slice(0, G_MAX_BLOECKE + 1)) {
    const o = (r ?? {}) as { c?: unknown; h?: unknown; b?: unknown };
    const c = o.c;
    const gueltig =
      Array.isArray(c) && c.length === 2 && c.every((n) => Number.isInteger(n) && Math.abs(n as number) <= grenze) &&
      !gesehen.has(String(c)) &&
      (o.h === undefined || (typeof o.h === 'string' && hoehenLesen(o.h) !== null)) &&
      (o.b === undefined || (typeof o.b === 'string' && bodenLesen(o.b) !== null)) &&
      (o.h !== undefined || o.b !== undefined) &&
      bloecke.length < G_MAX_BLOECKE;
    if (!gueltig) {
      verworfen += 1;
      continue;
    }
    gesehen.add(String(c));
    const e: GelaendeBlockDoc = { c: [(c as number[])[0]!, (c as number[])[1]!] };
    if (typeof o.h === 'string') e.h = o.h;
    if (typeof o.b === 'string') e.b = o.b;
    bloecke.push(e);
  }
  return { doc: bloecke.length > 0 ? { k: 1, bloecke } : undefined, verworfen };
}

// ---------- Pinsel ----------

export type GelaendeWerkzeug = 'heben' | 'senken' | 'glaetten' | 'einebnen' | 'boden';

export interface Pinsel {
  /** Radius in Metern (1 bis 80). */
  radius: number;
  /** Stärke 0 bis 1: wie viel pro Aufruf passiert (Heben: bis 0,6 m, Glätten und Einebnen: Anteil des Abstands). */
  staerke: number;
  /** Weicher Rand 0 bis 1: Anteil des Radius, in dem die Wirkung ausläuft (0 = harte Kante, 1 = ganz weich). */
  weich: number;
  /** Nur für `boden`: die Art, `null` löscht die Überschreibung. */
  boden?: BodenArt | null;
}

export const PINSEL_RADIUS_MAX = 80;

/** Wirkung 0 bis 1 in Abstand `d` vom Mittelpunkt. */
export function gewicht(d: number, p: Pinsel): number {
  if (d >= p.radius) return 0;
  const innen = p.radius * (1 - Math.min(1, Math.max(0, p.weich)));
  if (d <= innen) return 1;
  const t = (d - innen) / Math.max(1e-6, p.radius - innen);
  return 1 - t * t * (3 - 2 * t);
}

function begrenzt(basis: number, delta: number): number {
  return Math.min(G_HOEHE_MAX, Math.max(G_HOEHE_MIN, basis + delta)) - basis;
}

/** Gesamthöhe am Rasterpunkt. */
function hoeheAnPunkt(feld: GelaendeFeld, basis: Basis, i: number, j: number): number {
  const x = i * G_ZELLE;
  const z = j * G_ZELLE;
  return basis(x, z) + feld.delta(x, z);
}

/**
 * Trägt mit dem Werkzeug an `(x, z)` auf. Heben und Senken ändern die Höhe, Glätten gleicht an den Mittelwert der Umgebung an,
 * Einebnen zieht auf die Höhe `ziel` (beim Strichbeginn die Höhe unter dem Zeiger), Boden überschreibt die Bodenart.
 * Gibt zurück, ob sich etwas geändert hat.
 */
export function trage(feld: GelaendeFeld, basis: Basis, werkzeug: GelaendeWerkzeug, x: number, z: number, p: Pinsel, strich: Strich | null, ziel?: number): boolean {
  const r = Math.min(PINSEL_RADIUS_MAX, Math.max(G_ZELLE, p.radius));
  const pin = { ...p, radius: r };
  const s = Math.min(1, Math.max(0, p.staerke));
  const i0 = Math.floor((x - r) / G_ZELLE);
  const i1 = Math.ceil((x + r) / G_ZELLE);
  const j0 = Math.floor((z - r) / G_ZELLE);
  const j1 = Math.ceil((z + r) / G_ZELLE);
  const sonde = Math.max(G_ZELLE, r * 0.25);
  // Alle neuen Höhen zuerst rechnen, dann setzen: Glätten darf nicht von bereits geänderten Nachbarn im selben Aufruf abhängen.
  const neu: [number, number, number][] = [];
  let geaendert = false;
  for (let j = j0; j <= j1; j += 1) {
    for (let i = i0; i <= i1; i += 1) {
      const px = i * G_ZELLE;
      const pz = j * G_ZELLE;
      const w = gewicht(Math.hypot(px - x, pz - z), pin);
      if (w <= 0) continue;
      if (werkzeug === 'boden') {
        if (w >= 0.5 && feld.setzeBoden(i, j, p.boden ?? null, strich)) geaendert = true;
        continue;
      }
      const basisY = basis(px, pz);
      const delta = feld.delta(px, pz);
      const jetzt = basisY + delta;
      let ziel2 = jetzt;
      if (werkzeug === 'heben') ziel2 = jetzt + 0.6 * s * w;
      else if (werkzeug === 'senken') ziel2 = jetzt - 0.6 * s * w;
      else if (werkzeug === 'einebnen') ziel2 = jetzt + ((ziel ?? hoeheAnPunkt(feld, basis, Math.round(x / G_ZELLE), Math.round(z / G_ZELLE))) - jetzt) * Math.min(1, s * w * 1.5);
      else {
        let summe = jetzt;
        for (const [dx, dz] of RING) summe += feld.delta(px + dx * sonde, pz + dz * sonde) + basis(px + dx * sonde, pz + dz * sonde);
        ziel2 = jetzt + (summe / (RING.length + 1) - jetzt) * Math.min(1, s * w * 1.2);
      }
      neu.push([i, j, begrenzt(basisY, ziel2 - basisY)]);
    }
  }
  for (const [i, j, d] of neu) if (feld.setzeDelta(i, j, d, strich)) geaendert = true;
  return geaendert;
}

const RING: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071],
];

/** Höhe der Gesamtfläche (Basis + Delta) bei `(x, z)`; für „Einebnen auf die Höhe unter dem Zeiger“. */
export function hoeheBei(feld: GelaendeFeld, basis: Basis, x: number, z: number): number {
  return basis(x, z) + feld.delta(x, z);
}

/** Rampe: eine Fläche der Breite `2 · radius` von `a` nach `b`, die gleichmäßig von der Höhe bei `a` zur Höhe bei `b` ansteigt. */
export function rampe(feld: GelaendeFeld, basis: Basis, a: readonly [number, number], b: readonly [number, number], p: Pinsel, strich: Strich | null, hoeheA?: number, hoeheB?: number): boolean {
  const ya = hoeheA ?? hoeheBei(feld, basis, a[0], a[1]);
  const yb = hoeheB ?? hoeheBei(feld, basis, b[0], b[1]);
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  const r = Math.min(PINSEL_RADIUS_MAX, Math.max(G_ZELLE, p.radius));
  const pin = { ...p, radius: r };
  const i0 = Math.floor((Math.min(a[0], b[0]) - r) / G_ZELLE);
  const i1 = Math.ceil((Math.max(a[0], b[0]) + r) / G_ZELLE);
  const j0 = Math.floor((Math.min(a[1], b[1]) - r) / G_ZELLE);
  const j1 = Math.ceil((Math.max(a[1], b[1]) + r) / G_ZELLE);
  if ((i1 - i0) * (j1 - j0) > 400_000) return false;
  const neu: [number, number, number][] = [];
  for (let j = j0; j <= j1; j += 1) {
    for (let i = i0; i <= i1; i += 1) {
      const px = i * G_ZELLE;
      const pz = j * G_ZELLE;
      const t = len2 < 1e-9 ? 0 : Math.min(1, Math.max(0, ((px - a[0]) * dx + (pz - a[1]) * dz) / len2));
      const w = gewicht(Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz)), pin);
      if (w <= 0) continue;
      const basisY = basis(px, pz);
      const jetzt = basisY + feld.delta(px, pz);
      const ziel = ya + (yb - ya) * t;
      neu.push([i, j, begrenzt(basisY, jetzt + (ziel - jetzt) * Math.min(1, w * (0.25 + 0.75 * Math.min(1, Math.max(0, p.staerke)))) - basisY)]);
    }
  }
  let geaendert = false;
  for (const [i, j, d] of neu) if (feld.setzeDelta(i, j, d, strich)) geaendert = true;
  return geaendert;
}

/** Welche Teile folgen dem Gelände? Wald und nicht von Hand verschoben (dessen Höhe steht schon im Dokument). */
export function folgtDemGelaende(bewegt: readonly { id: string; pos?: unknown }[]): (t: { id?: string; from?: string }) => boolean {
  const fest = new Set(bewegt.filter((b) => b.pos !== undefined).map((b) => b.id));
  return (t) => t.from === 'wald' && !(t.id !== undefined && fest.has(t.id));
}

/** Setzt Teile (Bäume, Pflanzen …) auf das geänderte Gelände: ihre Höhe folgt dem Delta am Fuß. */
export function folgeGelaende<T extends { pos: readonly [number, number, number] }>(teile: readonly T[], feld: GelaendeFeld, folgt: (t: T) => boolean): T[] {
  if (feld.leer()) return teile as T[];
  return teile.map((t) => {
    if (!folgt(t)) return t;
    const d = feld.delta(t.pos[0], t.pos[2]);
    return d === 0 ? t : { ...t, pos: [t.pos[0], t.pos[1] + d, t.pos[2]] as [number, number, number] };
  });
}

/** Strukturell wie `Relief` der Welten. */
export interface ReliefBasis {
  y(x: number, z: number): number;
  steigung(x: number, z: number): number;
  stand?(x0: number, z0: number, x1: number, z1: number): number;
  ohneBruecke?: boolean;
  geschuetzt?(x: number, z: number): boolean;
}

export interface ReliefMitFeld extends ReliefBasis {
  boden(x: number, z: number): BodenArt | null;
  bearbeitet(x0: number, z0: number, x1: number, z1: number): boolean;
  stand(x0: number, z0: number, x1: number, z1: number): number;
  readonly version: number;
}

/** Das Relief der Welt mit dem Terraforming-Feld darüber: Höhe, Steigung, Bodenart und `version` für den Zeichner folgen dem Feld (live). */
export function reliefMitFeld(relief: ReliefBasis, feld: GelaendeFeld): ReliefMitFeld {
  const y = (x: number, z: number): number => relief.y(x, z) + feld.delta(x, z);
  return {
    y,
    steigung(x, z) {
      const e = 1;
      return Math.hypot((y(x + e, z) - y(x - e, z)) / (2 * e), (y(x, z + e) - y(x, z - e)) / (2 * e));
    },
    boden: (x, z) => feld.boden(x, z),
    bearbeitet: (x0, z0, x1, z1) => feld.veraendert(x0, z0, x1, z1),
    stand: (x0, z0, x1, z1) => feld.stand(x0, z0, x1, z1) + (relief.stand?.(x0, z0, x1, z1) ?? 0),
    ohneBruecke: relief.ohneBruecke ?? false,
    ...(relief.geschuetzt ? { geschuetzt: relief.geschuetzt.bind(relief) } : {}),
    get version() {
      return feld.version;
    },
  };
}
