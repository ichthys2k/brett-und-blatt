/*
 * Antwort-Werkzeug `taste(ton)` (#2006): eine Oktave Klaviertasten, das Kind tippt die gesuchte Taste an. Die Antwort ist der Tonname; bei
 * schwarzen Tasten in der Schreibweise der Aufgabe (gesucht „ges“: Taste zwischen f und g heißt „ges“, nicht „fis“). Die Oktave zählt nicht.
 */
import { isTon, midiOf, parseTonId, splitTon, tonName } from './theory';

export interface KeyTask {
  /** Gesuchter Ton (`theory.ts`). */
  ton: number;
}

const SHARPS = [0, 0.1, 1, 1.1, 2, 3, 3.1, 4, 4.1, 5, 5.1, 6];
const FLATS = [0, 0.9, 1, 1.9, 2, 3, 3.9, 4, 4.9, 5, 5.9, 6];
/** Halbtöne der weißen Tasten. */
export const WHITE_KEYS: readonly number[] = [0, 2, 4, 5, 7, 9, 11, 12];
export const BLACK_KEYS: readonly number[] = [1, 3, 6, 8, 10];

/** Liest den Wert im Aufruf: Zahl („5.9“) oder Kennung („b1“). */
export function buildKeyTask(value: string): KeyTask | string {
  const v = value.trim().replace(',', '.');
  const ton = /^-?\d+(?:\.\d)?$/.test(v) ? Number(v) : parseTonId(v);
  return ton !== null && isTon(ton) ? { ton } : `Werkzeug taste: „${value.trim()}“ ist kein Ton, erwartet z. B. taste(fis1).`;
}

export const keyResult = (task: KeyTask): string => tonName(task.ton);

/** Name der Taste `semitone` (0 = c bis 12 = c): die gesuchte trägt den gesuchten Namen, alle anderen den gewöhnlichen. */
export function keyName(task: KeyTask, semitone: number): string {
  if ((((midiOf(task.ton) - semitone) % 12) + 12) % 12 === 0) return tonName(task.ton);
  return tonName((splitTon(task.ton)!.acc < 0 ? FLATS : SHARPS)[semitone % 12]!);
}

/** Lage in Worten, ohne den Namen zu verraten. */
export const keyPlace = (semitone: number): string => {
  const white = WHITE_KEYS.indexOf(semitone);
  return white >= 0 ? `${white + 1}. weiße Taste` : `${BLACK_KEYS.indexOf(semitone) + 1}. schwarze Taste`;
};
