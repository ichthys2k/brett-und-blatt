/*
 * Die Feldflur (Etappe 1): Parzellen beiderseits der Südstraße vor dem Südtor. Auf der eigenen Parzelle liegen die Beete
 * des Hofs (`#/hof`) zum Säen, Gießen und Ernten. Den Stand führt die Web-App; die Welt zeigt ihn nur an. Die Lage steht
 * allein in `FELDFLUR` und lässt sich dort verschieben. Rein, ohne three, React und DOM.
 */
import { NEUE_FLUR_Z, STADT_NEU } from './stadtNeu/an';
import { standHoehe } from './bruecke';
import { platzFrei } from './greifen';
import type { Welt } from './welt';

export const FELDFLUR = {
  /** Mitte der Südstraße und Nordrand der Flur. */
  x: 0,
  /** In der neuen Stadt liegt die Flur hinter der neuen Südmauer (`stadtNeu/an.ts`); die Parzellen behalten ihre Nummern. */
  z: STADT_NEU ? NEUE_FLUR_Z : 70,
  /** Abstand der inneren Parzellen von der Straßenmitte. */
  gasse: 5,
  /** Parzellen je Straßenseite und Reihen nach Süden: 2 × 4 × 8 = 64, so viele wie eine Stadt fasst. */
  spalten: 4,
  reihen: 8,
  breite: 13,
  tiefe: 12,
} as const;

/** Beete je Reihe, wie `PLOT_COLS` im Hof. */
const BEET_SPALTEN = 2;
export const BEET_KANTE = 2;
const BEET_ABSTAND = 2.8;
/** So nah muss man an der Beetmitte stehen. */
export const BEET_REICHWEITE = 1.5;
const SCHILD_REICHWEITE = 1.8;

export interface Parzelle {
  nr: number;
  /** Mitte. */
  x: number;
  z: number;
}

/** Alle Parzellen, die nächste am Tor zuerst, je Reihe von der Straße nach außen, abwechselnd links und rechts. */
export const PARZELLEN: readonly Parzelle[] = Array.from({ length: FELDFLUR.reihen }, (_, reihe) =>
  Array.from({ length: FELDFLUR.spalten }, (_, spalte) =>
    ([1, -1] as const).map((seite) => ({
      x: FELDFLUR.x + seite * (FELDFLUR.gasse + (spalte + 0.5) * FELDFLUR.breite),
      z: FELDFLUR.z + (reihe + 0.5) * FELDFLUR.tiefe,
    })),
  ).flat(),
)
  .flat()
  .map((p, i) => ({ nr: i + 1, ...p }));

export const imFeld = (x: number, z: number): boolean =>
  Math.abs(x - FELDFLUR.x) <= FELDFLUR.gasse + FELDFLUR.spalten * FELDFLUR.breite && z >= FELDFLUR.z && z <= FELDFLUR.z + FELDFLUR.reihen * FELDFLUR.tiefe;

/** Mitte des Beets `index` auf der Parzelle. */
export function beetPlatz(p: Parzelle, index: number): [number, number] {
  return [p.x + (((index % BEET_SPALTEN) - (BEET_SPALTEN - 1) / 2) * BEET_ABSTAND), p.z - 1.4 + Math.floor(index / BEET_SPALTEN) * BEET_ABSTAND];
}

/** Das Schild steht am Nordrand, dem Tor zugewandt. */
export const schildPlatz = (p: Parzelle): [number, number] => [p.x, p.z - FELDFLUR.tiefe / 2 + 1.6];

export type FeldNah = { art: 'beet'; index: number } | { art: 'schild' } | null;

export function feldNah(p: Parzelle, beete: number, x: number, z: number): FeldNah {
  // Das nächste Beet zählt. Die Reichweite deckt auch den Gang zwischen den Beeten ab.
  let naechstes: { index: number; weit: number } | null = null;
  for (let i = 0; i < beete; i += 1) {
    const [bx, bz] = beetPlatz(p, i);
    const weit = Math.hypot(x - bx, z - bz);
    if (weit <= BEET_REICHWEITE && (!naechstes || weit < naechstes.weit)) naechstes = { index: i, weit };
  }
  if (naechstes) return { art: 'beet', index: naechstes.index };
  const [sx, sz] = schildPlatz(p);
  return Math.hypot(x - sx, z - sz) <= SCHILD_REICHWEITE ? { art: 'schild' } : null;
}

/** Die Parzellen, auf denen nichts gebaut, gegraben oder gepflanzt ist. */
export const freieParzellen = (welt: Welt): Parzelle[] => PARZELLEN.filter((p) => platzFrei(welt, p.x, p.z, 4.5));

/** Höhe des Bodens an einer Stelle der Flur. */
export const feldHoehe = (welt: Welt, x: number, z: number): number => standHoehe(welt.relief, x, z);

/** Was die Web-App über ein Beet sagt. */
export interface FeldBeet {
  stand: 'leer' | 'waechst' | 'durstig' | 'reif';
  /** 0 leer, 1 Keimling, 2 halb, 3 ausgewachsen. */
  stufe: 0 | 1 | 2 | 3;
  /** Farbe der Frucht. */
  farbe?: string;
  titel: string;
  text: string;
  knoepfe: readonly { label: string; run: () => void }[];
}

export interface FeldflurBindung {
  beete: readonly FeldBeet[];
  /** Gießwasser in der Kanne. */
  wasser: number;
  hofOeffnen: () => void;
}

/*
 * Farmen der anderen (Etappe 2): nur in geschlossenen Runden (privater Raum, Klassenstadt), nur flüchtig über die
 * Welt-Ereignisse. Übertragen werden je Beet Wuchsstufe und Fruchtfarbe als kleine Zahl, sonst nichts.
 */

/** Feste Fruchtfarben; übertragen wird die Stelle in der Liste. */
export const FRUCHT_FARBEN = ['#e8c33a', '#ffd34d', '#9fe0b0', '#d9453a', '#ee8a2a'] as const;
export const FELD_BEETE_MAX = 4;

export type FeldEreignis = { type: 'feld'; by: string; b: number[] };

/** Je Beet `stufe + 4 × Farbe`. */
export const feldCodes = (beete: readonly Pick<FeldBeet, 'stufe' | 'farbe'>[]): number[] =>
  beete.slice(0, FELD_BEETE_MAX).map((b) => b.stufe + 4 * (b.stufe ? Math.max(0, FRUCHT_FARBEN.indexOf(b.farbe as (typeof FRUCHT_FARBEN)[number])) : 0));

export const beeteAusCodes = (codes: readonly number[]): { stufe: FeldBeet['stufe']; farbe: string }[] =>
  codes.map((c) => ({ stufe: (c % 4) as FeldBeet['stufe'], farbe: FRUCHT_FARBEN[Math.floor(c / 4)] ?? FRUCHT_FARBEN[0] }));

export function istFeldEreignis(ev: unknown): ev is FeldEreignis {
  const e = ev as Partial<FeldEreignis> | null;
  return !!e && e.type === 'feld' && typeof e.by === 'string' && Array.isArray(e.b) && e.b.length <= FELD_BEETE_MAX && e.b.every((c) => Number.isInteger(c) && c >= 0 && c < 4 * FRUCHT_FARBEN.length);
}

export interface Nachbarfeld {
  id: string;
  name: string;
  parzelle: Parzelle;
  codes: readonly number[];
}

/**
 * Wem gehört welche Parzelle? Alle in der Runde bekommen sie in der Reihenfolge der Mitgliederliste, so rechnet jedes
 * Gerät dasselbe aus. Außerhalb geschlossener Runden (`mitglieder` leer) ist die erste die eigene.
 */
export function parzellenVerteilung(frei: readonly Parzelle[], mitglieder: readonly string[], ich: string | null): { eigene: Parzelle | null; von: ReadonlyMap<string, Parzelle> } {
  const von = new Map<string, Parzelle>();
  mitglieder.forEach((id, i) => {
    const p = frei[i];
    if (p) von.set(id, p);
  });
  return { eigene: (ich !== null && mitglieder.length > 0 ? von.get(ich) : frei[0]) ?? null, von };
}

/** Steht man an einem Beet oder Schild eines Nachbarfelds? Liefert dessen Besitzer. */
export const nachbarNah = (nachbarn: readonly Nachbarfeld[], x: number, z: number): string | null =>
  nachbarn.find((n) => Math.abs(x - n.parzelle.x) < FELDFLUR.breite / 2 && Math.abs(z - n.parzelle.z) < FELDFLUR.tiefe / 2 && feldNah(n.parzelle, n.codes.length, x, z) !== null)?.id ?? null;

/** Ein Satz über ein fremdes Feld. */
export function feldSatz(codes: readonly number[]): string {
  const stufen = codes.map((c) => c % 4);
  const reif = stufen.filter((s) => s === 3).length;
  const waechst = stufen.filter((s) => s === 1 || s === 2).length;
  if (!reif && !waechst) return 'Hier ist noch nichts gesät.';
  return [reif ? `${reif} ${reif === 1 ? 'Beet ist' : 'Beete sind'} reif` : '', waechst ? `${waechst} ${waechst === 1 ? 'wächst' : 'wachsen'}` : ''].filter(Boolean).join(', ') + '.';
}
