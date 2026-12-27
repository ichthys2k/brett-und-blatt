/*
 * Vorlesen für Spiele mit eigener Fragekarte (#1508): Knopf 🔊 und Sprechen beim Wechsel der Frage
 * bzw. der Auflösung. Die Teile laufen als Folge (Frage, A, Antwort, B, …), so wie in der Quiz-Hülle –
 * ein zusammengesetzter Satz würde „A: 0“ als Rechnung lesen.
 */
import { useEffect, useState } from 'react';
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

/** Was ein Teil von `answerSpeechParts` ist: Urteil, richtige Antwort oder Erklärung (`null`: nichts gesprochen). */
export function answerPartKind(part: number | null, right: boolean, hasInfo: boolean): 'verdict' | 'correct' | 'info' | null {
  if (part === null) return null;
  const correctAt = right ? 1 : 2;
  if (part < correctAt) return 'verdict';
  if (part === correctAt) return 'correct';
  return hasInfo ? 'info' : null;
}

/**
 * Spricht `parts`, sobald sich `key` ändert (nur in der Einstellung „automatisch“; `null` spricht nichts).
 * `part` ist der Index des gerade gesprochenen Teils (oder `null`), damit die Oberfläche das passende Element
 * hervorhebt – wer nicht lesen kann, ordnet so Ton und Element zu. `speak` ist für den Lautsprecher-Knopf.
 * `auto: false` liest nur auf Knopfdruck, etwa wenn mehrere Kinder an einem Gerät eigene Fragen haben.
 */
export function useSpokenParts(parts: string[] | null, key: string, { auto = true }: { auto?: boolean } = {}): { part: number | null; speak: () => void } {
  const [part, setPart] = useState<number | null>(null);
  useEffect(() => {
    setPart(null);
    if (auto && parts && speechMode() === 'auto') speakUiSequence(parts, { force: false, onPart: setPart });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { part, speak: () => parts && speakUiSequence(parts, { force: true, onPart: setPart }) };
}

/** Index des Antwort-Elements zu einem Teil von `questionSpeechParts` (Teil 0 ist die Frage), sonst `null`. */
export function optionOfPart(part: number | null): number | null {
  return part !== null && part >= 1 ? Math.floor((part - 1) / 2) : null;
}

/** Lautsprecher-Knopf; fehlt, solange „Vorlesen“ aus ist. */
export function SpeakButton({ speak, label = 'Vorlesen', className = '' }: { speak: () => void; label?: string; className?: string }) {
  if (speechMode() === 'off') return null;
  return (
    <button type="button" className={`bub-game-button bub-game-button-icon ${className}`.trim()} aria-label={label} title={label} onClick={speak}>
      🔊
    </button>
  );
}
