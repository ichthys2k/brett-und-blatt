import { useState } from 'react';

/*
 * Antwort tippen (#1129): Eingabefeld mit Ziffernblock für Brüche, gemischte Zahlen, Dezimalzahlen, negative Zahlen und Prozent.
 * Tastatur, Finger und Controller (Steuerkreuz + A über die Knöpfe) gehen gleichermaßen. Auch Wörter lassen sich über die Tastatur
 * tippen. Gleichwertigkeit prüft das Spiel (`checkTypedAnswer`), nicht diese Oberfläche.
 * Bei Vergleichsaufgaben (Format `zeichen`, #1392) ist die Antwort immer genau eines der drei Zeichen – mit `signs` zeigt der
 * Ziffernblock statt der Ziffern nur „<“, „=“ und „>“ an; ein Tastendruck ersetzt die Eingabe, statt sie zu verlängern.
 * Die Zifferntastatur des Handys erscheint nur mit `numeric` (Antwort ist eine Zahl); Wörter brauchen die Buchstaben.
 */

const KEYS = ['7', '8', '9', '/', '4', '5', '6', ',', '1', '2', '3', '%', '−', '0', '␣', '⌫'] as const;
const SIGN_KEYS = ['<', '=', '>', '⌫'] as const;

const LETTER_KEYS: readonly string[] = [...'abcdefghijklmnopqrstuvwxyz', '⌫'];

export function TypedAnswer({
  onSubmit,
  disabled = false,
  maxLength = 40,
  label = 'Deine Antwort',
  signs = false,
  numeric = false,
  words = false,
  letters = false,
}: {
  onSubmit: (text: string) => void;
  disabled?: boolean;
  maxLength?: number;
  label?: string;
  signs?: boolean;
  /** Die erwartete Antwort ist eine Zahl; sonst bekommt das Handy die Buchstabentastatur. */
  numeric?: boolean;
  /** Die Lösung besteht aus Wörtern: kein Ziffernblock, nur die Tastatur des Geräts. */
  words?: boolean;
  /** Die Lösung ist ein Wort und soll ohne Gerätetastatur gehen (Finger, Controller): Buchstaben statt Ziffern. */
  letters?: boolean;
}) {
  const [text, setText] = useState('');
  const keys: readonly string[] = letters ? LETTER_KEYS : signs ? SIGN_KEYS : KEYS;
  const press = (key: string) => {
    if (key === '⌫') setText((t) => t.slice(0, -1));
    else if (signs) setText(key);
    else setText((t) => (t + (key === '␣' ? ' ' : key)).slice(0, maxLength));
  };
  const submit = () => {
    if (!text.trim() || disabled) return;
    onSubmit(text.trim());
    setText('');
  };
  return (
    <form
      className="bub-typed"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="bub-typed-label">
        {label}
        <input
          className="bub-typed-input"
          value={text}
          maxLength={maxLength}
          inputMode={numeric && !signs ? 'decimal' : 'text'}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {!words && <div className={letters ? 'bub-typed-keys bub-typed-letters' : 'bub-typed-keys'} role="group" aria-label={letters ? 'Buchstaben' : signs ? 'Vergleichszeichen' : 'Ziffernblock'}>
        {keys.map((key) => (
          <button key={key} type="button" className="bub-game-button bub-typed-key" disabled={disabled} onClick={() => press(key)} aria-label={key === '⌫' ? 'Zeichen löschen' : key === '␣' ? 'Leerzeichen' : key}>
            {key}
          </button>
        ))}
      </div>}
      <button type="submit" className="bub-game-button bub-game-primary bub-typed-send" disabled={disabled || !text.trim()}>
        Antworten
      </button>
    </form>
  );
}
