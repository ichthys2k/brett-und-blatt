/*
 * Angeln als ruhige Warte-Aktivität am Seeufer (L5, Issue #1944, Vorhaben #1865).
 * Reine Logik ohne three, React und DOM: wo die Angelstellen liegen, wann der Schwimmer zuckt und was die Taste gerade
 * tut. Die Bühne zeichnet nur (`ui/PlatzProps.tsx`) und verdrahtet die Eingabe (`ui/WorldStage.tsx`).
 *
 * Leitplanken (docs/jugendschutz.md): fester Zeittakt statt Zufall (alles ist eine Funktion der Zeit, keine
 * Zufallszahl); der Fang ist nur eine Animation und ein fester Satz, es gibt kein Zählen, keine Wertung, keine Rangliste,
 * keine Belohnung und keinen Beutel-Eintrag; Texte stammen aus festen Listen, nie ein Name, nie Freitext.
 */

import { CHUNK_SIZE, getVoxelBlockDef, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { surfaceFromGrid } from './tiere';

/** Eine Angelstelle am Ufer: wo man steht, wohin man blickt und wo der Schwimmer treibt. */
export interface Angelstelle {
  /** Feste Kennung (`ufer-1`), nur für Abgleiche. */
  id: string;
  x: number;
  z: number;
  /** Blickrichtung (Drehung um die Hochachse, 0 = nach +z), zum Wasser hin. */
  yaw: number;
  /** Ort des Schwimmers im Wasser (Blöcke); die Höhe der Wasserfläche liest die Bühne aus dem Gelände. */
  schwimmerX: number;
  schwimmerZ: number;
}

/** So weit liegt der Schwimmer vor der Person im Wasser (Blöcke). */
export const SCHWIMMER_ABSTAND = 2.2;

/** Wie nah man an einer Angelstelle stehen muss, damit „Angeln“ angeboten wird (Blöcke). */
export const ANGEL_REICHWEITE = 1.5;

/** Ab diesem Abstand gilt eine fremde Person als „steht auf der Angelstelle“ (Blöcke). */
export const ANGEL_AUF_STELLE = 0.25;

function stelle(id: string, x: number, z: number, yaw: number): Angelstelle {
  const r = Math.round(yaw * 1000) / 1000;
  return {
    id,
    x,
    z,
    yaw: r,
    schwimmerX: Math.round((x + Math.sin(yaw) * SCHWIMMER_ABSTAND) * 100) / 100,
    schwimmerZ: Math.round((z + Math.cos(yaw) * SCHWIMMER_ABSTAND) * 100) / 100,
  };
}

/**
 * Die Angelstellen im Startgelände von Klötzchenland: am östlichen und südlichen Ufer des Sees westlich des Dorfplatzes
 * und eine am nördlichen Zipfel. Wo Gelände fehlt (Wasser, Baum, anderer Seed), fällt die Stelle weg.
 * Alle liegen weit genug von Sitzplätzen, Tafel, Truhe und dem Startpunkt (`test/angeln.test.ts`).
 */
export const STELLEN: readonly Angelstelle[] = [
  stelle('ufer-1', 9.6, 13.5, -Math.PI / 2),
  stelle('ufer-2', 7.6, 17.5, -Math.PI / 2),
  stelle('ufer-3', 6.6, 20.5, -Math.PI / 2),
  stelle('ufer-sued', 2.5, 25.5, Math.PI),
  stelle('ufer-nord', 1.5, 3.5, 0),
];

/** Die nächste freie Angelstelle in Reichweite oder `null`. `besetzt` = Kennungen, an denen schon jemand steht. */
export function naechsteStelle(
  x: number,
  z: number,
  besetzt: ReadonlySet<string> = new Set(),
  reichweite = ANGEL_REICHWEITE,
  stellen: readonly Angelstelle[] = STELLEN,
): Angelstelle | null {
  let best: Angelstelle | null = null;
  let bestD = reichweite * reichweite;
  for (const s of stellen) {
    if (besetzt.has(s.id)) continue;
    const d = (x - s.x) ** 2 + (z - s.z) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/** Steht jemand genau auf einer Angelstelle? Liefert sie, sonst `null`. */
export function stelleAn(x: number, z: number, stellen: readonly Angelstelle[] = STELLEN): Angelstelle | null {
  return naechsteStelle(x, z, new Set(), ANGEL_AUF_STELLE, stellen);
}

// ---------------------------------------------------------------------------------------------------------------------
// Zeittakt: alles Funktion der Zeit, nichts Zufälliges

/** So lange fliegt der Schwimmer nach dem Auswerfen (Millisekunden). */
export const WURF_MS = 900;
/** So lange wartet man nach dem Auswerfen, bis es beißt (Millisekunden, fest: alle 8 Sekunden). */
export const WARTEN_MS = 8000;
/** So lange zuckt der Schwimmer, danach ist der Fisch weitergeschwommen (Millisekunden). */
export const BEISS_MS = 4000;
/** Ein ganzer Durchgang: warten, dann beißt es; danach beginnt er von vorn, solange die Leine draußen bleibt. */
export const PERIODE_MS = WARTEN_MS + BEISS_MS;
/** So lange zeigt die Figur nach dem Einholen den Fang (Millisekunden), dann ist sie wieder bereit. */
export const GESCHAFFT_MS = 2500;

export type AngelPhase = 'bereit' | 'ausgeworfen' | 'beisst' | 'eingeholt';

/** Lauf einer Angel-Sitzung an einer Stelle. Nur Zeitpunkte (Millisekunden), nie etwas Gezähltes. */
export interface AngelLauf {
  stelle: string;
  /** Zeitpunkt des Auswerfens; `null` = Leine nicht draußen. */
  ausgeworfenAm: number | null;
  /** Zeitpunkt des letzten erfolgreichen Einholens; `null` = noch keiner (nur für die Anzeige „Geschafft“). */
  eingeholtAm: number | null;
}

export function angelnStart(stelleId: string): AngelLauf {
  return { stelle: stelleId, ausgeworfenAm: null, eingeholtAm: null };
}

/** Zustand zum Zeitpunkt `jetzt`. */
export function angelPhase(l: AngelLauf, jetzt: number): AngelPhase {
  if (l.ausgeworfenAm !== null) {
    const seit = jetzt - l.ausgeworfenAm;
    if (seit < 0) return 'ausgeworfen';
    return seit % PERIODE_MS < WARTEN_MS ? 'ausgeworfen' : 'beisst';
  }
  if (l.eingeholtAm !== null && jetzt - l.eingeholtAm >= 0 && jetzt - l.eingeholtAm < GESCHAFFT_MS) return 'eingeholt';
  return 'bereit';
}

/** Wirft aus (aus „bereit“ oder „eingeholt“); sonst unverändert. */
export function auswerfen(l: AngelLauf, jetzt: number): AngelLauf {
  return l.ausgeworfenAm === null ? { ...l, ausgeworfenAm: jetzt, eingeholtAm: null } : l;
}

/** Holt die Leine ein. `fang` ist nur wahr, wenn es gerade beißt; zu früh eingeholt ist einfach nur eingeholt. */
export function einholen(l: AngelLauf, jetzt: number): { lauf: AngelLauf; fang: boolean } {
  if (l.ausgeworfenAm === null) return { lauf: l, fang: false };
  const fang = angelPhase(l, jetzt) === 'beisst';
  return { lauf: { ...l, ausgeworfenAm: null, eingeholtAm: fang ? jetzt : null }, fang };
}

/** Was tut die Taste jetzt? Aus „bereit“ und „eingeholt“ wirft sie aus, sonst holt sie ein. */
export function angelAktion(phase: AngelPhase): 'auswerfen' | 'einholen' {
  return phase === 'ausgeworfen' || phase === 'beisst' ? 'einholen' : 'auswerfen';
}

/** Feste Sätze für das Ereignisband; nie ein Name, nie Freitext. */
export const ANGEL_TEXTE: Readonly<Record<AngelPhase, string>> = {
  bereit: 'Ein ruhiger Platz am Wasser.',
  ausgeworfen: 'Warten – der Schwimmer treibt.',
  beisst: 'Es beißt!',
  eingeholt: 'Geschafft.',
};

/** Hinweis an der Stelle, bevor man angelt. */
export const ANGEL_STELLE_TEXT = 'Eine Angelstelle am See.';

/** Beschriftung des Hauptknopfes je Zustand. */
export function angelKnopf(phase: AngelPhase): string {
  return angelAktion(phase) === 'auswerfen' ? 'Auswerfen' : 'Einholen';
}

/** Kurze Ansicht für die Oberfläche: Zustand und feste Texte. */
export interface AngelAnsicht {
  phase: AngelPhase;
  text: string;
  knopf: string;
}

export function angelAnsicht(phase: AngelPhase): AngelAnsicht {
  return { phase, text: ANGEL_TEXTE[phase], knopf: angelKnopf(phase) };
}

/**
 * Wie tief der Schwimmer sinkt (Blöcke, 0 = obenauf), nur als Funktion der Zeit seit dem Auswerfen: beim Warten ein sanftes
 * Wippen, beim Beißen ein schnelleres Zucken mit kleinem Tauchen. Kein Zufall, also bei allen Geräten gleich.
 */
export function schwimmerTiefe(seitAuswerfenMs: number): number {
  if (seitAuswerfenMs < WURF_MS) return 0;
  const m = seitAuswerfenMs % PERIODE_MS;
  const t = seitAuswerfenMs / 1000;
  if (m < WARTEN_MS) return 0.02 + 0.02 * Math.sin(t * 2.1);
  const k = (m - WARTEN_MS) / 1000;
  return 0.1 + 0.08 * Math.sin(k * 14);
}

/** Wie weit der Schwimmer auf seinem Flug ist (0 = an der Spitze der Angel, 1 = im Wasser). */
export function wurfFortschritt(seitAuswerfenMs: number): number {
  return Math.min(1, Math.max(0, seitAuswerfenMs / WURF_MS));
}

/** Rückschalter: `?angeln=0` (oder gespeichert `0` unter `brett-und-blatt:angeln`) lässt die Angelstellen weg. */
export function angelnEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const q = /[?&]angeln=([^&#]*)/.exec(search)?.[1];
  if (q === '0' || q === 'aus') return false;
  try {
    return globalThis.localStorage?.getItem('brett-und-blatt:angeln') !== '0';
  } catch {
    return true;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Gelände: Höhe am Ufer und Wasserfläche vor der Stelle

/** Höhe der Wasserfläche in der Spalte (oberste Flüssigkeit, die von oben zuerst kommt) oder `null`, wenn dort Land liegt. */
export function wasserFlaeche(grid: VoxelWorldGrid, x: number, z: number): number | null {
  const wx = Math.floor(x);
  const wz = Math.floor(z);
  if (!grid.isInsideWorld(wx, 2, wz)) return null;
  if (!grid.hasChunk([Math.floor(wx / 16), 0, Math.floor(wz / 16)])) return null;
  for (let y = (grid.bounds.maxCy + 1) * CHUNK_SIZE - 2; y >= 1; y -= 1) {
    const def = getVoxelBlockDef(grid.getBlock(wx, y, wz));
    if (def.liquid) return y + 0.9;
    if (def.solid) return null;
  }
  return null;
}

/** Was die Bühne über eine Angelstelle weiß: Standhöhe, Wasserhöhe am Schwimmer; unbenutzbare Stellen stehen in `fehlt`. */
export interface AngelKarte {
  stand: Map<string, number>;
  wasser: Map<string, number>;
  fehlt: Set<string>;
}

/** Liest Stand- und Wasserhöhe einer Stelle aus dem Gelände; `null`, wenn die Chunks noch fehlen, `'fehlt'` wenn unbenutzbar. */
export function stelleLesen(grid: VoxelWorldGrid, s: Angelstelle): { stand: number; wasser: number } | null | 'fehlt' {
  const surface = surfaceFromGrid(grid);
  const wx = Math.floor(s.x);
  const wz = Math.floor(s.z);
  const vx = Math.floor(s.schwimmerX);
  const vz = Math.floor(s.schwimmerZ);
  if (![[wx, wz], [vx, vz]].every(([x, z]) => grid.isInsideWorld(x!, 2, z!) && grid.hasChunk([Math.floor(x! / 16), 0, Math.floor(z! / 16)]))) return null;
  const stand = surface(s.x, s.z);
  const wasser = wasserFlaeche(grid, s.schwimmerX, s.schwimmerZ);
  if (stand === null || wasser === null) return 'fehlt';
  return { stand, wasser };
}
