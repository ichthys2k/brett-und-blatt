import { KnsStepperRow } from '@brett-und-blatt/ui';
import { half } from './light';

/*
 * Mengenleiste (Abschnitt 4.1 Punkt 3, Entscheidung 8): Liegt ein Stapel mit mehr als einem Stück in der Hand, wählt das
 * Kind „1 · Hälfte · Alle“ oder stellt die Menge mit − und + ein. Derselbe Weg auf jedem Gerät; Rechtsklick bleibt die
 * Großansicht. Tasten im Fenster: `−`/`+` (und Mausrad über der Leiste).
 */

export interface AmountBarProps {
  max: number;
  value: number;
  onChange: (value: number) => void;
}

export function AmountBar({ max, value, onChange }: AmountBarProps) {
  if (max <= 1) return null;
  const presets: [string, number][] = [
    ['1', 1],
    ['Hälfte', half(max)],
    ['Alle', max],
  ];
  return (
    <div
      className="hud-amount"
      role="group"
      aria-label="Menge"
      onWheel={(event) => {
        if (event.deltaY === 0) return;
        onChange(Math.max(1, Math.min(max, value + (event.deltaY < 0 ? 1 : -1))));
      }}
    >
      <div className="hud-amount-presets">
        {presets.map(([label, n]) => (
          <button key={label} type="button" className="hud-amount-preset bub-game-button" aria-pressed={value === n} data-hud-amount={label} onClick={() => onChange(n)}>
            {label}
          </button>
        ))}
      </div>
      <KnsStepperRow className="hud-amount-stepper" label="Menge" value={value} min={1} max={max} onChange={onChange} format={(n) => `${n} von ${max}`} />
    </div>
  );
}
