/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): die Frage (Bild und Antworten) auf dem Schild, die Antworten als Knöpfe
 * mit Buchstaben; nach der Antwort „Weiter“. Die richtige Antwort steht in der Sicht nur nach der Auflösung.
 */
import { signImageLines } from '@brett-und-blatt/engine';
import { moveButtons, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { BibleQuizMove, BibleQuizState } from './rules';

export function table(view: BibleQuizState, moves: readonly BibleQuizMove[], seat: number | null): TableSpec {
  const q = view.currentQuestion;
  const zones: Zone[] = [{ kind: 'sign', id: 'frage', lines: [`${q?.emojis ?? ''} ${q?.prompt ?? ''}`.trim() || 'Frage', ...signImageLines(q?.image), `Frage ${view.currentRound} von ${view.totalRounds}`], at: [0, -0.3] }];
  const { zone, actions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m));
  if (zone) zones.push(zone);
  return { zones, objects: [], actions, hint: `Frage ${view.currentRound} von ${view.totalRounds}` };
}
