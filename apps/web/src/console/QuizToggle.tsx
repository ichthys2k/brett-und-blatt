import { baseGameId, isQuizHullId, quizEligible, quizHullId } from '@brett-und-blatt/engine';
import { KnsToggleRow } from '@brett-und-blatt/ui';
import { findGame } from '../lib/registry';

/** Schalter „Mit Fragen“ (#2216): wechselt zwischen dem Spiel und seiner Fassung mit Lernfragen (`quiz-<id>`). */
export function QuizToggle({ gameId, onSwitch }: { gameId: string; onSwitch: (target: string) => void }) {
  const info = findGame(baseGameId(gameId));
  if (!info || !quizEligible(info)) return null;
  const on = isQuizHullId(gameId);
  return (
    <KnsToggleRow
      label="Mit Fragen"
      hint="Ein Zug kostet eine richtige Antwort aus dem gewählten Lernstoff. Antworten geht auch schon, während die anderen ziehen."
      checked={on}
      onChange={(next) => onSwitch(next ? quizHullId(info.id) : info.id)}
    />
  );
}
