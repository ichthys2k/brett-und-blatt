import { vorlagenBlock, type Vorlage, type VorlagenBlock } from './vorlagen';

/*
 * Bauwerkzeuge für Voxel-Welten (Welten-Ausbau 3.E, #1845, „Hytale-Stil“): Auswahlrahmen aus zwei Ecken, Füllen, Hülle,
 * Leeren, Ersetzen, Kopieren und Einfügen (im Format der Bauvorlagen aus `vorlagen.ts`, damit Stempel und Kopie dasselbe
 * Format teilen) und ein Verlauf für Rückgängig und Wiederholen der eigenen Schritte.
 *
 * Rein, ohne three.js, DOM und Netz. Jede Operation wird beim Absender in einzelne Zellen zerlegt („Bau-Zellen“); die Welt
 * setzt sie nach und nach und schickt sie als Stapel `bau` (3.N). Empfänger rechnen nichts nach.
 */

/** Eine Blockzelle im Weltraum. */
export type BauPunkt = readonly [x: number, y: number, z: number];

/** Auswahlrahmen: kleinste und größte Ecke, beide eingeschlossen. */
export interface Auswahl {
  min: BauPunkt;
  max: BauPunkt;
}

/** Block und Zustand einer Zelle. */
export type BauWert = readonly [block: number, meta: number];

/** Liest Block und Zustand einer Zelle (Luft = `[0, 0]`). */
export type BauLeser = (x: number, y: number, z: number) => BauWert;

/**
 * Zelle, die eine Operation setzen will. `erwartet`: nur setzen, wenn die Zelle gerade genau so aussieht (Rückgängig und
 * Wiederholen setzen nur zurück, was seither niemand anderes geändert hat).
 */
export interface BauZelle {
  x: number;
  y: number;
  z: number;
  block: number;
  meta: number;
  erwartet?: BauWert;
}

/** Eine wirklich gesetzte Zelle mit Stand davor und danach (für den Verlauf). */
export interface BauAenderung {
  x: number;
  y: number;
  z: number;
  vorher: BauWert;
  nachher: BauWert;
}

/** Höchstens so viele Blöcke je Operation (Missbrauchsgrenze, 16 × 16 × 16). */
export const BAU_MAX_BLOECKE = 4096;
/** Größte Kantenlänge des Rahmens: allein 16, in Räumen (Kinderräumen) 8. */
export const AUSWAHL_KANTE = 16;
export const AUSWAHL_KANTE_RAUM = 8;
/** So viele eigene Schritte merkt sich der Verlauf. */
export const BAU_VERLAUF_MAX = 20;

/**
 * Rahmen aus zwei Ecken. Ist eine Kante länger als `maxKante`, rückt die zweite Ecke an die erste heran
 * (`begrenzt: true`); die erste Ecke bleibt, wo sie ist.
 */
export function auswahlAus(a: BauPunkt, b: BauPunkt, maxKante = AUSWAHL_KANTE): { auswahl: Auswahl; begrenzt: boolean } {
  const k = Math.max(1, Math.trunc(maxKante));
  let begrenzt = false;
  const clamp = (from: number, to: number) => {
    if (Math.abs(to - from) + 1 <= k) return to;
    begrenzt = true;
    return to > from ? from + k - 1 : from - k + 1;
  };
  const bx = clamp(a[0], b[0]);
  const by = clamp(a[1], b[1]);
  const bz = clamp(a[2], b[2]);
  return {
    auswahl: {
      min: [Math.min(a[0], bx), Math.min(a[1], by), Math.min(a[2], bz)],
      max: [Math.max(a[0], bx), Math.max(a[1], by), Math.max(a[2], bz)],
    },
    begrenzt,
  };
}

/** Breite, Höhe, Tiefe eines Rahmens. */
export function auswahlMasse(s: Auswahl): readonly [number, number, number] {
  return [s.max[0] - s.min[0] + 1, s.max[1] - s.min[1] + 1, s.max[2] - s.min[2] + 1];
}

/** Anzahl der Zellen eines Rahmens. */
export function auswahlAnzahl(s: Auswahl): number {
  const [w, h, d] = auswahlMasse(s);
  return w * h * d;
}

function* zellenIn(s: Auswahl): Generator<BauPunkt> {
  // Von unten nach oben (wie die Vorlagen), damit nichts in der Luft hängt, während gebaut wird.
  for (let y = s.min[1]; y <= s.max[1]; y += 1)
    for (let z = s.min[2]; z <= s.max[2]; z += 1) for (let x = s.min[0]; x <= s.max[0]; x += 1) yield [x, y, z];
}

function amRand(s: Auswahl, [x, y, z]: BauPunkt): boolean {
  return x === s.min[0] || x === s.max[0] || y === s.min[1] || y === s.max[1] || z === s.min[2] || z === s.max[2];
}

/** Optionen jeder Operation: `geschuetzt` hält Zellen fest (Spieltisch, Türen, gefüllte Kisten …). */
export interface BauOptionen {
  geschuetzt?: (x: number, y: number, z: number, wert: BauWert) => boolean;
}

function plane(
  zellen: Iterable<BauPunkt>,
  read: BauLeser,
  ziel: (p: BauPunkt, jetzt: BauWert) => BauWert | null,
  opts: BauOptionen,
): BauZelle[] {
  const out: BauZelle[] = [];
  for (const p of zellen) {
    const jetzt = read(p[0], p[1], p[2]);
    const neu = ziel(p, jetzt);
    if (!neu || (neu[0] === jetzt[0] && neu[1] === jetzt[1])) continue;
    if (opts.geschuetzt?.(p[0], p[1], p[2], jetzt)) continue;
    out.push({ x: p[0], y: p[1], z: p[2], block: neu[0], meta: neu[1] });
  }
  return out;
}

/** Füllen: jede Zelle des Rahmens wird `block` (bereits passende Zellen entfallen). */
export function planeFuellen(s: Auswahl, block: number, meta: number, read: BauLeser, opts: BauOptionen = {}): BauZelle[] {
  return plane(zellenIn(s), read, () => [block, meta], opts);
}

/** Leeren: jede Zelle des Rahmens wird Luft. */
export function planeLeeren(s: Auswahl, read: BauLeser, opts: BauOptionen = {}): BauZelle[] {
  return plane(zellenIn(s), read, () => [0, 0], opts);
}

/** Hülle: nur Wände, Boden und Decke des Rahmens werden `block`; innen bleibt alles, wie es ist. */
export function planeHuelle(s: Auswahl, block: number, meta: number, read: BauLeser, opts: BauOptionen = {}): BauZelle[] {
  return plane(zellenIn(s), read, (p) => (amRand(s, p) ? [block, meta] : null), opts);
}

/** Ersetzen: nur Blöcke der Art `von` werden `block`; alles andere bleibt. */
export function planeErsetzen(s: Auswahl, von: number, block: number, meta: number, read: BauLeser, opts: BauOptionen = {}): BauZelle[] {
  return plane(zellenIn(s), read, (_p, jetzt) => (jetzt[0] === von ? [block, meta] : null), opts);
}

/**
 * Kopieren: alle Blöcke außer Luft (und außer `auslassen`) als Vorlage, mit Zustand; die Vorlage ist auf ihre Blöcke
 * zugeschnitten (wie `Bau.fertig`). `null`, wenn nichts darin steht.
 */
export function kopiere(
  s: Auswahl,
  read: BauLeser,
  opts: { id?: string; name?: string; auslassen?: (wert: BauWert) => boolean } = {},
): Vorlage | null {
  const roh: VorlagenBlock[] = [];
  for (const p of zellenIn(s)) {
    const w = read(p[0], p[1], p[2]);
    if (w[0] === 0 || opts.auslassen?.(w)) continue;
    roh.push(vorlagenBlock(p[0], p[1], p[2], w[0], w[1]));
  }
  if (roh.length === 0) return null;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const [x, y, z] of roh) {
    minX = Math.min(minX, x); minY = Math.min(minY, y); minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); maxZ = Math.max(maxZ, z);
  }
  const bloecke = roh
    .map(([x, y, z, b, m]) => vorlagenBlock(x - minX, y - minY, z - minZ, b, m ?? 0))
    .sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  return {
    id: opts.id ?? 'ablage',
    name: opts.name ?? 'Kopie',
    kategorie: 'eigene',
    groesse: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1],
    bloecke,
  };
}

/** Einfügen: die Blöcke (Weltkoordinaten, z. B. aus `vorlageInWelt`) als Bau-Zellen; was schon so aussieht, entfällt. */
export function planeEinfuegen(
  bloecke: readonly { x: number; y: number; z: number; block: number; meta?: number }[],
  read: BauLeser,
  opts: BauOptionen = {},
): BauZelle[] {
  const ziel = new Map<string, BauWert>();
  for (const b of bloecke) ziel.set(`${b.x},${b.y},${b.z}`, [b.block, b.meta ?? 0]);
  const punkte = bloecke.map((b): BauPunkt => [b.x, b.y, b.z]);
  return plane(punkte, read, (p) => ziel.get(`${p[0]},${p[1]},${p[2]}`) ?? null, opts);
}

/** Rahmen um eine Liste von Zellen (für die Vorschau beim Einfügen); `null` ohne Zellen. */
export function rahmenUm(zellen: readonly { x: number; y: number; z: number }[]): Auswahl | null {
  if (zellen.length === 0) return null;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const { x, y, z } of zellen) {
    minX = Math.min(minX, x); minY = Math.min(minY, y); minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); maxZ = Math.max(maxZ, z);
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

/**
 * Zellen, die einen Schritt umkehren: jede Zelle zurück auf `vorher`, aber nur, wenn sie noch `nachher` ist. Damit setzt
 * Rückgängig nichts zurück, was seither jemand anderes geändert hat. Umgekehrte Reihenfolge (von oben nach unten).
 */
export function umkehrZellen(schritt: readonly BauAenderung[]): BauZelle[] {
  const out: BauZelle[] = [];
  for (let i = schritt.length - 1; i >= 0; i -= 1) {
    const c = schritt[i]!;
    out.push({ x: c.x, y: c.y, z: c.z, block: c.vorher[0], meta: c.vorher[1], erwartet: c.nachher });
  }
  return out;
}

/**
 * Wendet Bau-Zellen an (`write` gibt `false` zurück, wenn die Welt die Zelle nicht annimmt, z. B. Grundgestein).
 * Liefert die wirklich gesetzten Änderungen und wie viele Zellen entfielen, weil sie nicht mehr `erwartet` aussahen
 * oder geschützt sind. Die Bühne macht dasselbe Zelle für Zelle über mehrere Bilder.
 */
export function wendeBauZellenAn(
  zellen: readonly BauZelle[],
  read: BauLeser,
  write: (x: number, y: number, z: number, block: number, meta: number) => boolean,
  opts: BauOptionen = {},
): { geaendert: BauAenderung[]; fremd: number } {
  const geaendert: BauAenderung[] = [];
  let fremd = 0;
  for (const c of zellen) {
    const r = bauZelleSetzen(c, read, write, opts);
    if (r === 'fremd') fremd += 1;
    else if (r) geaendert.push(r);
  }
  return { geaendert, fremd };
}

/** Eine Zelle anwenden: Änderung, `'fremd'` (sieht nicht mehr erwartet aus oder geschützt) oder `null` (nichts zu tun). */
export function bauZelleSetzen(
  c: BauZelle,
  read: BauLeser,
  write: (x: number, y: number, z: number, block: number, meta: number) => boolean,
  opts: BauOptionen = {},
): BauAenderung | 'fremd' | null {
  const jetzt = read(c.x, c.y, c.z);
  if (c.erwartet && (jetzt[0] !== c.erwartet[0] || jetzt[1] !== c.erwartet[1])) return 'fremd';
  if (jetzt[0] === c.block && jetzt[1] === c.meta) return null;
  if (opts.geschuetzt?.(c.x, c.y, c.z, jetzt)) return 'fremd';
  if (!write(c.x, c.y, c.z, c.block, c.meta)) return null;
  return { x: c.x, y: c.y, z: c.z, vorher: [jetzt[0], jetzt[1]], nachher: [c.block, c.meta] };
}

/**
 * Verlauf der eigenen Bau-Schritte (höchstens `BAU_VERLAUF_MAX`). Ein Schritt ist die Liste der Zellen, die eine Operation
 * wirklich geändert hat. Rückgängig nimmt den jüngsten Schritt und legt, was dabei wirklich zurückgesetzt wurde, auf den
 * Wiederholen-Stapel; ein neuer Schritt leert ihn.
 */
export class BauVerlauf {
  private readonly undo: BauAenderung[][] = [];
  private readonly redo: BauAenderung[][] = [];

  constructor(private readonly max = BAU_VERLAUF_MAX) {}

  get kannRueckgaengig(): boolean {
    return this.undo.length > 0;
  }
  get kannWiederholen(): boolean {
    return this.redo.length > 0;
  }
  get schritte(): number {
    return this.undo.length;
  }

  /** Neuer eigener Schritt (leere Schritte entfallen); Wiederholen geht danach nicht mehr. */
  neu(schritt: readonly BauAenderung[]): void {
    if (schritt.length === 0) return;
    this.undo.push([...schritt]);
    while (this.undo.length > this.max) this.undo.shift();
    this.redo.length = 0;
  }

  /** Jüngsten Schritt zum Rückgängigmachen herausnehmen; die Zellen dazu liefert `umkehrZellen`. */
  nimmRueckgaengig(): BauAenderung[] | null {
    return this.undo.pop() ?? null;
  }

  /** Jüngsten zurückgenommenen Schritt zum Wiederholen herausnehmen. */
  nimmWiederholen(): BauAenderung[] | null {
    return this.redo.pop() ?? null;
  }

  /** Was Rückgängig wirklich geändert hat, kommt auf den Wiederholen-Stapel. */
  nachRueckgaengig(geaendert: readonly BauAenderung[]): void {
    if (geaendert.length === 0) return;
    this.redo.push([...geaendert]);
    while (this.redo.length > this.max) this.redo.shift();
  }

  /** Was Wiederholen wirklich geändert hat, kommt wieder auf den Rückgängig-Stapel (Wiederholen bleibt möglich). */
  nachWiederholen(geaendert: readonly BauAenderung[]): void {
    if (geaendert.length === 0) return;
    this.undo.push([...geaendert]);
    while (this.undo.length > this.max) this.undo.shift();
  }

  leeren(): void {
    this.undo.length = 0;
    this.redo.length = 0;
  }
}
