/*
 * Bestandsschutz (#2249): Welche Stellen eines Dokuments aus der Zeit vor der schwimmbaren Echaz brauchen den alten
 * Boden? Alles, was dort gebaut, verschoben, geformt oder gepflanzt wurde, wo sich der Boden geändert hat. Wird nur für
 * ältere Dokumente berechnet, einmal, und steht dann in `WeltBau.alt`. Rein, ohne DOM.
 */
import { hasKenneyModel, placementBox, type KenneyPlacement, type KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { ALT_ZELLE, BRUECKE_Z, KRANZ_ZELLE, alteBrueckenTeile, bodenGeaendert, buildUmland, kranzGeaendert } from '@brett-und-blatt/world-mutschelbach/grund';
import { FLAECHE_ZELLE } from './flaechen';
import { blockAusPunkten, blockPunkte, G_BLOCK, G_ZELLE, type GelaendeBlockDoc } from './gelaende';
import { basisKennungen } from './kennung';
import { zusammensetzen, type Eintrag, type Schritt } from './live';
import type { BasisTeil, WeltBau } from './types';

/** Höchstens so viele geschützte Zellen. */
export const ALT_MAX = 12_000;
/** Halbe Kantenlänge für Teile ohne bekanntes Modell (die größten erzeugten Teile sind etwa 35 m breit). */
const HALB_UNBEKANNT = 18;

/**
 * Die erzeugten Teile draußen (Bäume auf dem alten Boden, alte Brücke) nach ihrer Kennung, einmal je Seed. Die Stadt
 * bleibt außen vor: Sie zu bauen, zöge Browser-Code in den Server, und sie liegt weit vom Fluss. Wird eines ihrer Teile
 * dorthin verschoben, gilt `HALB_UNBEKANNT`.
 */
const erzeugt = new Map<string, Map<string, BasisTeil>>();
function erzeugteTeile(seed: string): Map<string, BasisTeil> {
  let m = erzeugt.get(seed);
  if (!m) {
    m = new Map();
    for (const teile of [buildUmland(seed).teile as BasisTeil[], alteBrueckenTeile()]) {
      const ids = basisKennungen(teile);
      teile.forEach((t, i) => m!.set(ids[i]!, t));
    }
    erzeugt.set(seed, m);
  }
  return m;
}

/** Welche Änderung am Boden geschützt wird: `echaz` (schwimmbare Echaz) oder `kranz` (Umbau Klimakranz). */
export type Stufe = 'echaz' | 'kranz';

export function altBauZellen(doc: WeltBau, seed: string, stufe: Stufe = 'echaz'): [number, number][] {
  const zelle = stufe === 'echaz' ? ALT_ZELLE : KRANZ_ZELLE;
  const geaendert = stufe === 'echaz' ? bodenGeaendert : kranzGeaendert;
  const zellen = new Map<string, [number, number]>();
  /** Schon geprüfte Zellen ohne Änderung (nur beim Klimakranz: Dort wird je Zelle einmal in der Mitte geprüft). */
  const frei = new Set<string>();
  const merke = (i: number, j: number) => {
    if (zellen.size < ALT_MAX) zellen.set(`${i},${j}`, [i, j]);
  };
  const punkt = (x: number, z: number) => {
    const i = Math.floor(x / zelle);
    const j = Math.floor(z / zelle);
    const k = `${i},${j}`;
    if (zellen.has(k) || frei.has(k)) return;
    const mitte = stufe === 'kranz';
    if (geaendert(mitte ? (i + 0.5) * zelle : x, mitte ? (j + 0.5) * zelle : z, seed)) merke(i, j);
    else if (mitte) frei.add(k);
  };
  const rechteck = (x0: number, z0: number, x1: number, z1: number) => {
    const nx = Math.max(1, Math.ceil((x1 - x0) / 2));
    const nz = Math.max(1, Math.ceil((z1 - z0) / 2));
    for (let a = 0; a <= nx; a += 1) for (let b = 0; b <= nz; b += 1) punkt(x0 + ((x1 - x0) * a) / nx, z0 + ((z1 - z0) * b) / nz);
  };
  const teil = (t: Partial<KenneyPlacement> & { pos: KenneyVec3 }) => {
    const voll = t as KenneyPlacement;
    if (t.kit && t.model && hasKenneyModel(voll)) {
      const b = placementBox(voll);
      rechteck(b.min[0], b.min[2], b.max[0], b.max[2]);
    } else rechteck(t.pos[0] - HALB_UNBEKANNT, t.pos[2] - HALB_UNBEKANNT, t.pos[0] + HALB_UNBEKANNT, t.pos[2] + HALB_UNBEKANNT);
  };

  for (const t of doc.neu) teil(t);
  const neu = new Map(doc.neu.map((t) => [t.id, t]));
  // Verschobene und ersetzte Teile: Maße und (ohne neue Lage) Platz kommen vom ursprünglichen Teil.
  for (const b of doc.bewegt) {
    const vorlage = neu.get(b.id) ?? erzeugteTeile(seed).get(b.id);
    const pos = b.pos ?? vorlage?.pos;
    if (pos) teil({ ...vorlage, ...b, pos });
  }
  // Wer an der alten Brücke etwas geändert hat, behält sie.
  const bruecke = new Set(basisKennungen(alteBrueckenTeile()));
  if (stufe === 'echaz' && (doc.weg.some((id) => bruecke.has(id)) || doc.bewegt.some((b) => bruecke.has(b.id)))) merke(0, Math.floor(BRUECKE_Z / ALT_ZELLE));

  for (const block of doc.gelaende?.bloecke ?? []) {
    const { h, b } = blockPunkte(block);
    for (let i = 0; i < h.length; i += 1) {
      if (h[i] === 0 && b[i] === 0) continue;
      punkt((block.c[0] * G_BLOCK + (i % G_BLOCK)) * G_ZELLE, (block.c[1] * G_BLOCK + Math.floor(i / G_BLOCK)) * G_ZELLE);
    }
  }
  for (const f of doc.flaechen ?? []) rechteck(f.c[0] * FLAECHE_ZELLE, f.c[1] * FLAECHE_ZELLE, (f.c[0] + 1) * FLAECHE_ZELLE, (f.c[1] + 1) * FLAECHE_ZELLE);
  // Wirkungen, Bewohner und Tiere, Stationen der Aufträge: Auch ihr Platz bleibt, wie er war.
  const platz = (p: readonly number[], halb: number) => rechteck(p[0]! - halb, p[2]! - halb, p[0]! + halb, p[2]! + halb);
  for (const w of doc.wirkungen ?? []) platz(w.p, 2);
  for (const w of doc.wesen ?? []) platz(w.p, w.r);
  for (const q of doc.auftraege ?? []) for (const p of q.s) platz(p, 2);
  return [...zellen.values()];
}

/** Vom Geländeblock nur die Punkte, die der Schritt ändert. */
function nurGeaendert(s: Schritt): GelaendeBlockDoc | null {
  const c = s.k.slice(2).split(',').map(Number) as [number, number];
  const alt = blockPunkte(s.alt as GelaendeBlockDoc | null);
  const neu = blockPunkte(s.v as GelaendeBlockDoc | null);
  for (let i = 0; i < neu.h.length; i += 1) {
    if (neu.h[i] !== alt.h[i] || neu.b[i] !== alt.b[i]) continue;
    neu.h[i] = 0;
    neu.b[i] = 0;
  }
  return blockAusPunkten(c, neu.h, neu.b);
}

/** Wie `altBauZellen`, aber nur für das, was diese Schritte auf dem alten Boden neu hinstellen oder zurückholen. */
export function altZellenAusSchritten(schritte: readonly Schritt[], seed: string, stufe: Stufe = 'echaz'): [number, number][] {
  const stand = new Map<string, Eintrag>();
  for (const s of schritte) {
    if (s.k.startsWith('h:') || s.k.startsWith('k:')) continue;
    const v = s.k.startsWith('c:') ? nurGeaendert(s) : s.v;
    if (v !== null) stand.set(s.k, v);
  }
  // Ein entferntes Teil (`w:`) zählt wie im Dokument (alte Brücke).
  return altBauZellen(zusammensetzen(stand, 'mutschelbach', ''), seed, stufe);
}
