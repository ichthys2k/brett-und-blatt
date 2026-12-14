/*
 * Vorlesen für Spiele mit eigener Fragekarte (#1508): Knopf 🔊 und Sprechen beim Wechsel der Frage
 * bzw. der Auflösung. Die Teile laufen als Folge (Frage, A, Antwort, B, …), so wie in der Quiz-Hülle –
 * ein zusammengesetzter Satz würde „A: 0“ als Rechnung lesen.
 */
import { useEffect } from 'react';
import { speakUiSequence, speechMode } from './speech';

/** Teile einer Frage mit Antworten: Frage, dann Buchstabe und Text jeder Antwort. */
export function questionSpeechParts(question: string, options: readonly string[]): string[] {
  return [question, ...options.flatMap((text, i) => [String.fromCharCode(65 + i), text])];
}

/** Teile einer Auflösung: Urteil, richtige Antwort, Erklärung. */
export function answerSpeechParts(right: boolean, correct: string, info?: string): string[] {
  const parts = right ? ['Richtig.', correct] : ['Falsch.', 'Richtig war:', correct];
  if (info) parts.push(info);
  return parts;
}

/** Spricht `parts`, sobald sich `key` ändert – nur in der Einstellung „automatisch“. `null` spricht nichts. */
export function useAutoSpeak(parts: string[] | null, key: string): void {
  useEffect(() => {
    if (parts && speechMode() === 'auto') speakUiSequence(parts, { force: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** Lautsprecher-Knopf; fehlt, solange „Vorlesen“ aus ist. */
export function SpeakButton({ parts, label = 'Vorlesen', className = '' }: { parts: string[]; label?: string; className?: string }) {
  if (speechMode() === 'off') return null;
  return (
    <button type="button" className={`bub-game-button bub-game-button-icon ${className}`.trim()} aria-label={label} title={label} onClick={() => speakUiSequence(parts, { force: true })}>
      🔊
    </button>
  );
}
