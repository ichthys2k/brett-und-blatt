import { useState } from 'react';
import { MathText } from '../math/MathText';

/*
 * Hinweisstufen bei getippten Antworten (#1902, Phase 4): Stufe 1 nennt die Schreibweise der Antwort (nie den Wert), Stufe 2 zeigt den
 * Hinweis der Vorlage (Spalte „Hinweis“, ein Satz zum Ansatz), Stufe 3 gibt die Aufgabe auf – der Zug zählt dann als falsch und die Rückmeldung zeigt die Lösung. Die Lehrkraft kann Hinweise für eine Klassenaufgabe
 * sperren; die Sperre merkt sich dieses Browser-Fenster (sessionStorage), gesetzt beim Start der Aufgabe.
 */

export const HINTS_LOCK_KEY = 'brett-und-blatt:hinweise-gesperrt';

export function hintsLocked(): boolean {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(HINTS_LOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setHintsLocked(locked: boolean): void {
  try {
    if (locked) window.sessionStorage.setItem(HINTS_LOCK_KEY, '1');
    else window.sessionStorage.removeItem(HINTS_LOCK_KEY);
  } catch {
    // ohne Speicher gilt keine Sperre
  }
}

/** Antwort, die immer falsch ist und die Aufgabe aufgibt (wie die „?“ der Bots). */
export const GIVE_UP_ANSWER = '?';

export function HintBar({ form, hint, onGiveUp, disabled }: { form?: string; hint?: string; onGiveUp: () => void; disabled?: boolean }) {
  // Stufen: 0 nichts gezeigt, 1 Antwortform, 2 Hinweis zum Ansatz. Fehlt die Form, beginnt der Tipp gleich mit dem Hinweis.
  const stages = [form ? 'form' : null, hint ? 'hint' : null].filter((x): x is 'form' | 'hint' => x !== null);
  const [level, setLevel] = useState(0);
  if (hintsLocked()) return null;
  const shown = stages.slice(0, level);
  return (
    <div className="bub-hint-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 8 }}>
      {shown.map((stage) => (
        <span key={stage} role="status">
          {stage === 'form' ? `Antwort ${form}.` : <MathText text={`Hinweis: ${hint}`} />}
        </span>
      ))}
      {level < stages.length && (
        <button type="button" className="bub-game-button" disabled={disabled} onClick={() => setLevel(level + 1)}>
          {level === 0 ? '💡 Tipp' : '💡 Noch ein Tipp'}
        </button>
      )}
      <button type="button" className="bub-game-button" disabled={disabled} onClick={onGiveUp}>
        Aufgeben und Lösung sehen
      </button>
    </div>
  );
}
