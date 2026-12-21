import { useState } from 'react';
import { SPECIAL_CHARACTERS } from '@brett-und-blatt/engine';

const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];

/**
 * Tasten für Wörter (#2006): die Sonderzeichen der Sprache in einer Leiste, dazu auf Wunsch das ganze Alphabet – damit geht die Eingabe auch
 * nur mit Steuerkreuz und A. `onKey` bekommt das Zeichen, `⌫` löscht. Maus und Finger lassen den Fokus im Eingabefeld (die Bildschirmtastatur bleibt offen).
 */
export function CharacterKeys({ language, onKey, disabled = false }: { language: string; onKey: (key: string) => void; disabled?: boolean }) {
  const [letters, setLetters] = useState(false);
  const [upper, setUpper] = useState(false);
  const special = SPECIAL_CHARACTERS[language] ?? [];
  const shown = (c: string): string => (upper && c !== 'ß' ? c.toUpperCase() : c);
  const key = (c: string, label = c) => (
    <button
      key={c}
      type="button"
      className="bub-game-button bub-zt-key"
      disabled={disabled}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onKey(c);
        // Großschreibung gilt für einen Buchstaben
        if (/\p{L}/u.test(c)) setUpper(false);
      }}
    >
      {c === ' ' ? '␣' : c}
    </button>
  );
  return (
    <div className="bub-zt-keys">
      {special.length > 0 && (
        <div className="bub-zt-row" role="group" aria-label="Sonderzeichen">
          {special.map((c) => key(shown(c), c === '’' ? 'Apostroph' : shown(c)))}
        </div>
      )}
      {letters && (
        <div className="bub-zt-row" role="group" aria-label="Buchstaben">
          {LETTERS.map((c) => key(shown(c)))}
          {key(' ', 'Leerzeichen')}
        </div>
      )}
      <div className="bub-zt-row">
        <button type="button" className="bub-game-button bub-zt-key bub-zt-wide" disabled={disabled} aria-expanded={letters} onClick={() => setLetters((v) => !v)}>
          {letters ? 'Buchstaben aus' : 'Buchstaben'}
        </button>
        <button type="button" className="bub-game-button bub-zt-key" disabled={disabled} aria-pressed={upper} aria-label="Großbuchstabe" onClick={() => setUpper((v) => !v)}>
          ⇧
        </button>
        {key('⌫', 'Zeichen löschen')}
      </div>
    </div>
  );
}
