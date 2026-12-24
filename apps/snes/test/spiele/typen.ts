/*
 * Ein Adapter verbindet ein Spiel im ROM mit seinem TypeScript-Modul: Er übersetzt Züge und
 * Spielstand der Web-App in die Bytes, die das ROM im Prüfmodus ausgibt.
 */
import type { Options } from '../../../../packages/engine/src/types';

export interface Variante {
  /** Kurzer Name im Testbericht. */
  name: string;
  /** Optionswerte für das ROM (Index je Option, wie in src/<spiel>.c). */
  snes: number[];
  /** Dieselben Optionen für die Web-App. */
  optionen: Options;
  /** Zahl der Plätze (Standard 2). */
  plaetze?: number;
  /** Nötige Siege von „schwer“ gegen Zufall, wenn sie vom Adapter abweichen (etwa bei vielen Mitspielern). */
  siege?: number;
}

export interface SpielAdapter<S, M> {
  /** Index in `spiele[]` (src/main.c). */
  nr: number;
  id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  modul: any;
  varianten: Variante[];
  /** Zugbytes wie im ROM. */
  zug(stand: S, zug: M): number[];
  /** Erwartete Ausgabe von Spiel.ausgeben. */
  stand(stand: S): number[];
  /** Zufallspartien je Variante für den Regelvergleich. */
  partien: number;
  /** Höchste Rechenzeit der Bots in Bildern je Stufe (leicht, mittel, schwer). */
  botBilder: [number, number, number];
  /** Freie Eingaben: Sind diese Zugbytes erlaubt (wie isLegal), obwohl sie in keiner Liste stehen? */
  pruefen?: (stand: S, bytes: number[]) => boolean;
  /** Zusatzzüge wie isLegal, aber nicht in legalMoves (z. B. Würfel halten). */
  extra?: (stand: S) => M[];
  /** Partien Bot „schwer“ gegen Zufall und nötige Siege. */
  gegenZufall: [partien: number, siege: number];
}

export const KEIN = 0xff;
export const platz = (p: number | null | undefined) => (p === null || p === undefined ? KEIN : p);

/** „Rest beanspruchen“ (#2394) ist eine Abkürzung der Web-App, die das ROM nicht kennt: aus den Zuglisten nehmen. */
export function ohneRestAnspruch<S, A, M extends { type: string }, G extends { legalMoves: (state: S, actor: A) => M[] }>(modul: G & { legalMoves: (state: S, actor: A) => M[] }): G {
  return { ...modul, legalMoves: (state: S, actor: A) => modul.legalMoves(state, actor).filter((move) => move.type !== 'claimRest') };
}
