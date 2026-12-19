import { useState } from 'react';
import { turnCode } from './logic';

export interface KnsCodeLockProps {
  /** Zahlenschloss (Ziffern) oder Wortschloss (Buchstaben A–Z). */
  kind: 'zahl' | 'wort';
  /** Der eingestellte Code, ein Zeichen je Rädchen (die Länge bestimmt die Zahl der Rädchen). */
  value: string;
  onChange: (value: string) => void;
  /** Vorleser-Name des Schlosses, z. B. „Zahlenschloss Hintertür“. */
  label: string;
  /** Aufgegangen: Bügel springt auf, die Rädchen stehen still. */
  open?: boolean;
  /** Zähler falscher Versuche; jede Erhöhung lässt das Schloss kurz rütteln (ohne Bewegung nur ein roter Schein). */
  wrong?: number;
  disabled?: boolean;
  /** Texte der Rädchen-Knöpfe; `{n}` ist die Nummer des Rädchens. */
  turnUpLabel?: string;
  turnDownLabel?: string;
}

/**
 * Gezeichnetes Vorhängeschloss (Messing und Stahl) aus reinem SVG. `open` hebt den Bügel an, `state` färbt den Körper
 * (`idle`, `current` hell, `done` mit Funkeln). Ohne Text: rein dekorativ (`aria-hidden`), die Bedeutung steht daneben.
 */
export function KnsPadlock({ open = false, className = '' }: { open?: boolean; className?: string }) {
  return (
    <svg className={`kns-padlock ${className}`.trim()} viewBox="0 0 100 112" aria-hidden="true" focusable="false" data-open={open ? 'true' : 'false'}>
      <g className="kns-padlock-shackle">
        <path d="M31 52 V36 a19 19 0 0 1 38 0 V52" fill="none" stroke="var(--kns-lock-steel-dark, #7b838c)" strokeWidth="11" strokeLinecap="round" />
        <path d="M31 52 V36 a19 19 0 0 1 38 0 V52" fill="none" stroke="var(--kns-lock-steel, #c3c9cf)" strokeWidth="6.5" strokeLinecap="round" />
      </g>
      <rect x="14" y="50" width="72" height="54" rx="11" fill="var(--kns-lock-brass-dark, #8f6416)" />
      <rect x="14" y="50" width="72" height="50" rx="11" fill="var(--kns-lock-brass, #d6a53a)" />
      <rect x="20" y="55" width="60" height="16" rx="8" fill="#fff" opacity="0.28" />
      <circle cx="24" cy="95" r="2.6" fill="var(--kns-lock-brass-dark, #8f6416)" />
      <circle cx="76" cy="95" r="2.6" fill="var(--kns-lock-brass-dark, #8f6416)" />
      <circle cx="50" cy="75" r="7.5" fill="var(--kns-lock-hole, #3a2a12)" />
      <path d="M46.5 78 H53.5 L55.5 92 H44.5 Z" fill="var(--kns-lock-hole, #3a2a12)" />
    </svg>
  );
}

const SPARKS = 12;

/**
 * Code-Schloss der Konsole (#1770): gezeichnetes Vorhängeschloss und darunter ein Rädchen (Walze) je Stelle mit Knöpfen „hoch“ und „runter“
 * (je mindestens so groß wie ein Fingerziel). Alles sind echte Knöpfe, damit Finger, Maus, Tastatur und Controller (Steuerkreuz zwischen den
 * Rädchen, A dreht) gleich arbeiten. Die Walze rollt beim Drehen, ein falscher Code rüttelt, ein richtiger lässt den Bügel aufspringen und
 * funkeln; `prefers-reduced-motion` schaltet jede Bewegung ab.
 * Das Schloss prüft nichts selbst: Wer es einbaut, vergleicht `value` und zeigt das Ergebnis. Kein Zeitdruck, keine Fehlversuche.
 */
export function KnsCodeLock({ kind, value, onChange, label, open = false, wrong = 0, disabled = false, turnUpLabel = 'Rädchen {n} hochdrehen', turnDownLabel = 'Rädchen {n} zurückdrehen' }: KnsCodeLockProps) {
  const chars = [...value];
  const off = disabled || open;
  const [dirs, setDirs] = useState<number[]>([]);
  // Der rote Schein gilt nur für den Code, der falsch war; sobald ein Rädchen sich dreht, verschwindet er.
  const [mark, setMark] = useState({ wrong, value });
  if (mark.wrong !== wrong) setMark({ wrong, value });
  const showWrong = wrong > 0 && mark.value === value;
  const turn = (i: number, by: 1 | -1) => {
    setDirs((all) => {
      const next = [...all];
      next[i] = by;
      return next;
    });
    onChange(turnCode(kind, value, i, by));
  };
  return (
    <div className="kns-lock" role="group" aria-label={label} data-open={open ? 'true' : 'false'} data-kind={kind} data-wrong={showWrong ? 'true' : 'false'}>
      <div className="kns-lock-body" key={wrong}>
        <div className="kns-lock-art" aria-hidden="true">
          <KnsPadlock open={open} />
          {open && (
            <span className="kns-lock-sparks">
              {Array.from({ length: SPARKS }, (_, i) => (
                <i key={i} style={{ ['--a' as string]: `${(360 / SPARKS) * i}deg`, ['--d' as string]: `${46 + (i % 3) * 14}px`, ['--k' as string]: String(i % 4) }} />
              ))}
            </span>
          )}
        </div>
        <div className="kns-lock-row">
          {chars.map((char, i) => {
            const n = i + 1;
            return (
              <div key={i} className="kns-lock-wheel">
                <button type="button" className="kns-lock-turn" disabled={off} aria-label={turnUpLabel.replace('{n}', String(n))} onClick={() => turn(i, 1)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M5 15 L12 8 L19 15" />
                  </svg>
                </button>
                <span className="kns-lock-symbol" role="img" aria-label={`${n}: ${char}`}>
                  <span className="kns-lock-glyph" key={`${char}:${dirs[i] ?? 0}`} data-dir={dirs[i] === -1 ? 'down' : dirs[i] === 1 ? 'up' : 'none'} aria-hidden="true">
                    {char}
                  </span>
                </span>
                <button type="button" className="kns-lock-turn" disabled={off} aria-label={turnDownLabel.replace('{n}', String(n))} onClick={() => turn(i, -1)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M5 9 L12 16 L19 9" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
