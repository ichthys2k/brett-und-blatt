import { turnCode } from './logic';

export interface KnsCodeLockProps {
  /** Zahlenschloss (Ziffern) oder Wortschloss (Buchstaben A–Z). */
  kind: 'zahl' | 'wort';
  /** Der eingestellte Code, ein Zeichen je Rädchen (die Länge bestimmt die Zahl der Rädchen). */
  value: string;
  onChange: (value: string) => void;
  /** Vorleser-Name des Schlosses, z. B. „Zahlenschloss Hintertür“. */
  label: string;
  /** Aufgegangen: die Rädchen stehen still. */
  open?: boolean;
  disabled?: boolean;
  /** Texte der Rädchen-Knöpfe; `{n}` ist die Nummer des Rädchens. */
  turnUpLabel?: string;
  turnDownLabel?: string;
}

/**
 * Code-Schloss der Konsole (#1770): ein Rädchen je Stelle mit Knöpfen „hoch“ und „runter“ (je mindestens so groß wie ein Fingerziel).
 * Alles sind echte Knöpfe, damit Finger, Maus, Tastatur und Controller (Steuerkreuz zwischen den Rädchen, A dreht) gleich arbeiten.
 * Das Schloss prüft nichts selbst: Wer es einbaut, vergleicht `value` und zeigt das Ergebnis. Kein Zeitdruck, keine Fehlversuche.
 */
export function KnsCodeLock({ kind, value, onChange, label, open = false, disabled = false, turnUpLabel = 'Rädchen {n} hochdrehen', turnDownLabel = 'Rädchen {n} zurückdrehen' }: KnsCodeLockProps) {
  const chars = [...value];
  const off = disabled || open;
  return (
    <div className="kns-lock" role="group" aria-label={label} data-open={open ? 'true' : 'false'} data-kind={kind}>
      {chars.map((char, i) => {
        const n = i + 1;
        return (
          <div key={i} className="kns-lock-wheel">
            <button type="button" className="kns-lock-turn" disabled={off} aria-label={turnUpLabel.replace('{n}', String(n))} onClick={() => onChange(turnCode(kind, value, i, 1))}>
              ▲
            </button>
            <span className="kns-lock-symbol" role="img" aria-label={`${n}: ${char}`}>
              {char}
            </span>
            <button type="button" className="kns-lock-turn" disabled={off} aria-label={turnDownLabel.replace('{n}', String(n))} onClick={() => onChange(turnCode(kind, value, i, -1))}>
              ▼
            </button>
          </div>
        );
      })}
      <span className="kns-lock-state" aria-hidden="true">
        {open ? '🔓' : '🔒'}
      </span>
    </div>
  );
}
