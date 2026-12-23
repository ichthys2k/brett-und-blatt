import type { DorfTisch } from '@brett-und-blatt/world-kloetzchenland';
import { DORF_TABLE_SITES } from './karte';
import spiele from './tischSpiele.json';

/*
 * Tische im Dorf (D2 #1896), reine Zuordnung ohne three und DOM.
 *
 * Die Karte hat zwölf Tischplätze (`DORF_TABLE_SITES`), die Bibliothek viel mehr Spiele. Darum bekommt jeder
 * Platz eine Rubrik (vier Brettspiel-, vier Kartenspiel-, vier Familienspiel-Tische) und das Spiel an einem Platz
 * wechselt täglich (UTC) reihum durch die Spiele seiner Rubrik. Alle Geräte rechnen dasselbe, ohne Server;
 * wer ein bestimmtes Spiel sucht, findet seine offenen Runden am Schwarzen Brett. Die Spieleliste steht als
 * Daten in `tischSpiele.json` (`tests/dorf-tischspiele.test.ts` hält sie gegen Bibliothek und Server).
 */

export type TischRubrik = 'brett' | 'karten' | 'familie';

export interface TischSpiel {
  id: string;
  name: string;
  rubrik: TischRubrik;
  min: number;
  max: number;
}

export const TISCH_SPIELE: readonly TischSpiel[] = spiele as readonly TischSpiel[];

export const TISCH_RUBRIK_NAMEN: Readonly<Record<TischRubrik, string>> = {
  brett: 'Brettspiele',
  karten: 'Kartenspiele',
  familie: 'Familienspiele',
};

/** Rubrik je Tischplatz, in der Reihenfolge von `DORF_TABLE_SITES`. */
export const TISCH_RUBRIKEN_JE_PLATZ: readonly TischRubrik[] = ['brett', 'brett', 'brett', 'brett', 'karten', 'karten', 'karten', 'karten', 'familie', 'familie', 'familie', 'familie'];

/** Wie lange ein Spiel an seinem Tisch bleibt. */
export const TISCH_WECHSEL_MS = 24 * 60 * 60 * 1000;

export function tischSlot(now: number): number {
  return Math.floor(now / TISCH_WECHSEL_MS);
}

export function spieleDerRubrik(rubrik: TischRubrik): readonly TischSpiel[] {
  return TISCH_SPIELE.filter((s) => s.rubrik === rubrik);
}

/** Das Spiel an einem Tischplatz in einem Zeitabschnitt. Zwei Plätze derselben Rubrik zeigen nie dasselbe Spiel. */
export function tischSpielAm(platz: number, slot: number): TischSpiel {
  const rubrik = TISCH_RUBRIKEN_JE_PLATZ[platz];
  if (!rubrik) throw new Error(`Kein Tischplatz ${platz}`);
  const liste = spieleDerRubrik(rubrik);
  const jeRubrik = TISCH_RUBRIKEN_JE_PLATZ.filter((r) => r === rubrik).length;
  const lokal = TISCH_RUBRIKEN_JE_PLATZ.slice(0, platz).filter((r) => r === rubrik).length;
  return liste[(((slot * jeRubrik + lokal) % liste.length) + liste.length) % liste.length]!;
}

/** Die Tische des Dorfs für die Bühne (`KloetzchenVariant.tables`, gleiche Reihenfolge wie `DORF_TABLE_SITES`). */
export function dorfTische(now: number = Date.now()): readonly DorfTisch[] {
  const slot = tischSlot(now);
  return DORF_TABLE_SITES.map((_, platz) => {
    const s = tischSpielAm(platz, slot);
    return { game: s.id, name: s.name, rubrik: TISCH_RUBRIK_NAMEN[s.rubrik], min: s.min, max: s.max };
  });
}

/**
 * Bewusst nicht am Dorftisch (Jugendschutz, Leitplanke 1: Fremde sehen nie Freitext): Spiele, in denen man Wörter oder
 * Sätze tippt oder frei legt, ein Spiel mit Geld-Anmutung, eines, das mindestens acht Personen braucht,, Sechser-Schach (braucht sechs Plätze) und die Klassenspiele „Einer gegen die Klasse“ und „Der große Preis“ (Beamer und Lehrkraft).
 */
export const TISCH_AUSGESCHLOSSEN: readonly string[] = ['word-salad', 'describe-duel', 'category-sprint', 'who-am-i', 'scrabble', 'poker', 'wolves-sheep', 'einer-gegen-alle', 'grosser-preis', 'six-player-chess'];
