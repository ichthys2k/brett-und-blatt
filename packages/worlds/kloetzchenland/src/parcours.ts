/*
 * Parcours-Kurzstrecke als Warte-Aktivität östlich des Dorfplatzes (L5, Issue #2047, Vorhaben #1865).
 * Reine Logik ohne three, React und DOM: wo Start, Ziel und Hindernisse liegen, wann Start und Ziel überquert sind und was
 * das Ziel meldet. Die Bühne zeichnet nur (`ui/ParcoursProps.tsx`) und prüft Treffer (`ui/WorldStage.tsx`).
 *
 * Die Hindernisse (Drehbalken, Klopfer) stammen aus `@brett-und-blatt/welt3d/light` (`hindernisse.ts`, dieselben wie im
 * Rumpelpfad) und sind reine Funktionen der Zeit: kein Zufall, nichts wird übers Netz geschickt. Jedes Gerät rechnet
 * dieselbe Lage aus der gemeinsamen Uhr; getroffen wird nur auf dem eigenen Gerät und wirkt als sanfter Stoß ohne Schaden.
 *
 * Leitplanken (docs/jugendschutz.md): keine Rangliste, keine Wertung anderer, kein Freitext; es zählt nur die eigene Zeit,
 * der eigene Sterne-Wert und die eigene Bestzeit auf diesem Gerät. Andere erfahren nichts über Zeit oder Ergebnis.
 */

import { starsForTime } from '@brett-und-blatt/hud/light';
import {
  pistonHit,
  sweeperHit,
  type ObstacleHit,
  type Piston,
  type Sweeper,
  type Vec3,
  type VoxelWorldGrid,
} from '@brett-und-blatt/welt3d/light';
import { surfaceFromGrid } from './tiere';

/**
 * Die Bahn liegt auf einem ebenen Stück östlich des Dorfplatzes (im Startgelände auf Höhe 10, Blöcke x 21 bis 30, z 3 bis 7).
 * Wo das Gelände nicht eben ist (anderer Seed, Bauwerk, Baum), fällt die Bahn weg (`parcoursLesen`).
 */
export const BAHN = { x0: 21, x1: 31, z0: 3, z1: 8 } as const;
export const BAHN_MITTE_Z = (BAHN.z0 + BAHN.z1) / 2;

/** Die Startlinie und das Ziel (Blöcke entlang +x). */
export const START_X = 22.2;
export const ZIEL_X = 30;

/** Der Start gilt, wenn man in dieser Tiefe hinter der Startlinie steht (Blöcke). */
export const START_TIEFE = 1.4;

/** Wer dieses Stück neben der Bahn ist oder davor, hat die Strecke verlassen (Blöcke). */
export const BAHN_RAND = 1.5;

/** Nach so langer Zeit ohne Ziel gilt der Lauf als abgebrochen (Millisekunden). */
export const MAX_LAUF_MS = 90_000;

/** So lange zeigt das Ereignisband das Ergebnis, dann ist die Strecke wieder bereit (Millisekunden). */
export const ERGEBNIS_MS = 7000;

/** Richtzeit für drei Sterne (Millisekunden); darüber bis das 1,4-Fache zwei, sonst einer. Vergleich nur mit der Strecke. */
export const RICHTZEIT_MS = 11_000;

/** Schlüssel der eigenen Bestzeit im Bestzeit-Buch dieses Geräts. */
export const BESTZEIT_KEY = 'kloetzchenland-parcours';

/** Höhe der Stoßstärke gegenüber dem Rumpelpfad: freundlich, damit niemand weit zurückgeworfen wird. */
export const STOSS_FAKTOR = 0.6;

/** Schutzzeit nach einem Treffer, in der kein neuer Stoß wirkt (Millisekunden). */
export const TREFFER_PAUSE_MS = 1200;

/** Zwei Drehbalken und ein Klopfer; Höhen sind relativ zum Boden und werden mit `hindernisse(boden)` absolut. */
export interface BahnHindernisse {
  sweepers: readonly Sweeper[];
  pistons: readonly Piston[];
}

const cache = new Map<number, BahnHindernisse>();

/** Die Hindernisse der Bahn auf dem Boden der Höhe `boden`. Langsam genug, um sie zu lesen: 4,4 bis 5,2 Sekunden je Umlauf. */
export function hindernisse(boden: number): BahnHindernisse {
  const known = cache.get(boden);
  if (known) return known;
  const made: BahnHindernisse = {
    sweepers: [
      { id: 'balken-1', x: 24.2, z: BAHN_MITTE_Z, bottom: boden, height: 0.6, length: 3.8, thickness: 0.4, periodMs: 5200, offsetMs: 0, dir: 1, color: '#e0a23a' },
      { id: 'balken-2', x: 28.4, z: BAHN_MITTE_Z, bottom: boden, height: 0.6, length: 3.8, thickness: 0.4, periodMs: 4600, offsetMs: 1300, dir: -1, color: '#e0a23a' },
    ],
    pistons: [
      { id: 'klopfer-1', x: 26.3, y: boden + 0.5, z0: BAHN_MITTE_Z, half: [0.5, 0.5, 0.5], amplitude: 1.3, periodMs: 4400, offsetMs: 600, color: '#d9694a' },
    ],
  };
  cache.set(boden, made);
  return made;
}

/** Trifft ein Hindernis die Figur am Fußpunkt `pos` zur Zeit `jetzt`? Stärke schon freundlich gedämpft. */
export function parcoursTreffer(pos: Vec3, jetzt: number, boden: number): ObstacleHit | null {
  const h = hindernisse(boden);
  let hit: ObstacleHit | null = null;
  for (const sw of h.sweepers) {
    hit = sweeperHit(sw, jetzt, pos);
    if (hit) break;
  }
  if (!hit) for (const p of h.pistons) {
    hit = pistonHit(p, jetzt, pos);
    if (hit) break;
  }
  return hit ? { ...hit, strength: hit.strength * STOSS_FAKTOR } : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Lauf: Start, Unterwegs, Ziel

export type ParcoursPhase = 'bereit' | 'unterwegs' | 'geschafft';

/** Lauf einer Person. Nur Zeitpunkte (Millisekunden) und der eigene Wert, nichts Gezähltes über andere. */
export interface ParcoursLauf {
  phase: ParcoursPhase;
  /** Zeitpunkt des Starts; `null` = nicht unterwegs. */
  startAm: number | null;
  /** Zeitpunkt des Ziels (für die Anzeige „Geschafft“). */
  zielAm: number | null;
  /** Erreichte Zeit; nur im Zustand „geschafft“. */
  zeitMs: number | null;
}

export type ParcoursEreignis = 'start' | 'ziel' | 'abbruch' | 'zurueck' | null;

export function parcoursStart(): ParcoursLauf {
  return { phase: 'bereit', startAm: null, zielAm: null, zeitMs: null };
}

function imStreifen(x: number, z: number, rand = 0): boolean {
  return z >= BAHN.z0 - rand && z <= BAHN.z1 + rand && x >= BAHN.x0 - rand && x <= BAHN.x1 + rand;
}

/**
 * Ein Schritt: wer hinter der Startlinie steht, startet die Uhr; wer das Ziel erreicht, hat die Zeit; wer die Bahn verlässt oder
 * zu lange braucht, beginnt später neu. Reine Funktion von Lage und Zeit.
 */
export function parcoursSchritt(l: ParcoursLauf, x: number, z: number, jetzt: number): { lauf: ParcoursLauf; ereignis: ParcoursEreignis } {
  if (l.phase === 'bereit') {
    if (imStreifen(x, z) && x >= START_X && x < START_X + START_TIEFE) {
      return { lauf: { phase: 'unterwegs', startAm: jetzt, zielAm: null, zeitMs: null }, ereignis: 'start' };
    }
    return { lauf: l, ereignis: null };
  }
  if (l.phase === 'unterwegs' && l.startAm !== null) {
    if (imStreifen(x, z) && x >= ZIEL_X) {
      const zeitMs = Math.max(0, Math.round(jetzt - l.startAm));
      return { lauf: { phase: 'geschafft', startAm: null, zielAm: jetzt, zeitMs }, ereignis: 'ziel' };
    }
    if (!imStreifen(x, z, BAHN_RAND) || jetzt - l.startAm > MAX_LAUF_MS) return { lauf: parcoursStart(), ereignis: 'abbruch' };
    // Wer hinter die Startlinie zurücktritt, ist wieder „bereit“ (ohne Meldung des Abbruchs).
    if (x < START_X - 0.2) return { lauf: parcoursStart(), ereignis: 'zurueck' };
    return { lauf: l, ereignis: null };
  }
  if (l.phase === 'geschafft' && l.zielAm !== null && jetzt - l.zielAm >= ERGEBNIS_MS) return { lauf: parcoursStart(), ereignis: null };
  return { lauf: l, ereignis: null };
}

/** Sterne einer Zeit (1 bis 3), nur gegen die Richtzeit der Strecke. */
export function parcoursSterne(zeitMs: number): number {
  return starsForTime(zeitMs, RICHTZEIT_MS);
}

/** Bahn erreichbar: ist die Person nah genug, damit sich der Hinweis lohnt (Blöcke)? */
export function nahBeiParcours(x: number, z: number, abstand = 6): boolean {
  return x >= BAHN.x0 - abstand && x <= BAHN.x1 + abstand && z >= BAHN.z0 - abstand && z <= BAHN.z1 + abstand;
}

// ---------------------------------------------------------------------------------------------------------------------
// Texte (feste Sätze, nie ein Name, nie Freitext)

export const PARCOURS_STELLE_TEXT = 'Eine kurze Strecke mit Hindernissen. Lauf zur Startlinie und dann nach Osten.';
export const PARCOURS_UNTERWEGS_TEXT = 'Los! Weich den Hindernissen aus oder spring drüber.';
export const PARCOURS_ABBRUCH_TEXT = 'Neuer Versuch: zurück an die Startlinie.';

/** Komma als Dezimalzeichen, eine Stelle: „12,4“. */
export function sekunden(ms: number): string {
  return (Math.floor(ms / 100) / 10).toFixed(1).replace('.', ',');
}

/** Satz für das Ergebnis: nur die eigene Zeit, die eigenen Sterne und die eigene Bestzeit. */
export function parcoursErgebnisText(zeitMs: number, sterne: number, bestMs: number | null, neueBestzeit: boolean): string {
  const st = `${sterne} ${sterne === 1 ? 'Stern' : 'Sterne'}`;
  const basis = `Geschafft in ${sekunden(zeitMs)} s – ${st}.`;
  if (neueBestzeit) return `${basis} Neue eigene Bestzeit!`;
  return bestMs !== null ? `${basis} Deine beste Zeit: ${sekunden(bestMs)} s.` : basis;
}

/** Was die Oberfläche vom Lauf wissen muss: Zustand, ganze Sekunden und ggf. der Ergebnissatz. Ändert sich höchstens einmal je Sekunde. */
export interface ParcoursAnsicht {
  phase: ParcoursPhase;
  sek: number;
  ergebnis: string | null;
}

export function parcoursAnsicht(l: ParcoursLauf, jetzt: number, ergebnis: string | null): ParcoursAnsicht {
  const sek = l.phase === 'unterwegs' && l.startAm !== null ? Math.max(0, Math.floor((jetzt - l.startAm) / 1000)) : 0;
  return { phase: l.phase, sek, ergebnis: l.phase === 'geschafft' ? ergebnis : null };
}

/** Schlüssel zum Erkennen einer Änderung der Ansicht. */
export function parcoursAnsichtKey(a: ParcoursAnsicht): string {
  return `${a.phase}:${a.sek}:${a.ergebnis ?? ''}`;
}

/** Satz im Ereignisband je Zustand. Feste Sätze, nie ein Name; die laufende Zeit nur als ganze Sekunden. */
export function parcoursText(a: ParcoursAnsicht): string {
  if (a.phase === 'unterwegs') return `${PARCOURS_UNTERWEGS_TEXT} ${a.sek} s`;
  if (a.phase === 'geschafft' && a.ergebnis) return a.ergebnis;
  return PARCOURS_STELLE_TEXT;
}

/** Rückschalter: `?parcours=0` (oder gespeichert `0` unter `brett-und-blatt:parcours`) lässt die Strecke weg. */
export function parcoursEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const q = /[?&]parcours=([^&#]*)/.exec(search)?.[1];
  if (q === '0' || q === 'aus') return false;
  try {
    return globalThis.localStorage?.getItem('brett-und-blatt:parcours') !== '0';
  } catch {
    return true;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Gelände: ebener Boden für die Bahn

/**
 * Höhe des Bodens der Bahn oder `null`, wenn die Chunks noch fehlen; `'fehlt'`, wenn das Gelände nicht eben und frei ist.
 * Geprüft wird ein Raster über die ganze Bahn: überall dieselbe Höhe, nirgends Wasser, Baum oder Zaun.
 */
export function parcoursLesen(grid: VoxelWorldGrid): number | null | 'fehlt' {
  const surface = surfaceFromGrid(grid);
  let boden: number | null = null;
  for (let x = BAHN.x0 + 0.5; x < BAHN.x1; x += 1) {
    for (let z = BAHN.z0 + 0.5; z < BAHN.z1; z += 1) {
      const wx = Math.floor(x);
      const wz = Math.floor(z);
      if (!grid.isInsideWorld(wx, 2, wz) || !grid.hasChunk([Math.floor(wx / 16), 0, Math.floor(wz / 16)])) return null;
      const h = surface(x, z);
      if (h === null) return 'fehlt';
      if (boden === null) boden = h;
      else if (h !== boden) return 'fehlt';
    }
  }
  return boden ?? 'fehlt';
}
