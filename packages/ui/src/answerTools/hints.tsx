import { useState } from 'react';

/*
 * Hinweisstufen bei getippten Antworten (#1902, Phase 4): Stufe 1 nennt die Schreibweise der Antwort (nie den Wert), Stufe 2 gibt die
 * Aufgabe auf – der Zug zählt dann als falsch und die Rückmeldung zeigt die Lösung. Die Lehrkraft kann Hinweise für eine Klassenaufgabe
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

export function HintBar({ form, onGiveUp, disabled }: { form?: string; onGiveUp: () => void; disabled?: boolean }) {
  const [shown, setShown] = useState(false);
  if (hintsLocked()) return null;
  return (
    <div className="bub-hint-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 8 }}>
      {form && !shown && (
        <button type="button" className="bub-game-button" disabled={disabled} onClick={() => setShown(true)}>
          💡 Tipp
        </button>
      )}
      {form && shown && <span role="status">Antwort {form}.</span>}
      <button type="button" className="bub-game-button" disabled={disabled} onClick={onGiveUp}>
        Aufgeben und Lösung sehen
      </button>
    </div>
  );
}
