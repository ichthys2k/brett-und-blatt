import type { CashUnit } from '@brett-und-blatt/engine';

/*
 * Münzen und Scheine für die Kasse (#1769): eigene, schlichte Zeichnungen – bewusst keine echten Münzbilder. Die Farbe folgt dem Wert
 * (Kupfer, Gold, Silber mit goldener Mitte; Scheine in Grau, Rot, Blau, Orange), der Wert steht groß darauf. Die Zeichnung ist nur Zierde,
 * den Namen trägt der Knopf (`aria-label`).
 */

const COIN_RADIUS: Readonly<Record<number, number>> = { 1: 22, 2: 24, 5: 26, 10: 24, 20: 26, 50: 28, 100: 27, 200: 29 };
const NOTE_COLOR: Readonly<Record<number, string>> = { 500: '#8f98a3', 1000: '#d0584f', 2000: '#4f7fc4', 5000: '#e29a3a' };

export function CashPiece({ unit }: { unit: CashUnit }) {
  if (unit.kind === 'note') {
    const color = NOTE_COLOR[unit.cents] ?? '#8f98a3';
    return (
      <svg className="bub-ks-note" viewBox="0 0 96 52" aria-hidden="true" focusable="false">
        <rect x="2" y="2" width="92" height="48" rx="5" fill={color} stroke="rgba(0,0,0,.45)" strokeWidth="2" />
        <rect x="8" y="8" width="80" height="36" rx="3" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.5" strokeDasharray="4 3" />
        <circle cx="20" cy="26" r="7" fill="rgba(255,255,255,.35)" />
        <text x="62" y="33" textAnchor="middle" fontSize="20" fontWeight="800" fill="#fff" stroke="rgba(0,0,0,.35)" strokeWidth="0.6">
          {unit.label}
        </text>
      </svg>
    );
  }
  const r = COIN_RADIUS[unit.cents] ?? 24;
  const bimetal = unit.cents >= 100;
  const fill = unit.cents < 10 ? '#c27a4a' : unit.cents < 100 ? '#e0b64a' : unit.cents === 100 ? '#d6d9de' : '#e0b64a';
  const inner = unit.cents === 100 ? '#e0b64a' : '#d6d9de';
  return (
    <svg className="bub-ks-coin" viewBox="0 0 60 60" aria-hidden="true" focusable="false">
      <circle cx="30" cy="30" r={r} fill={fill} stroke="rgba(0,0,0,.45)" strokeWidth="2" />
      {bimetal && <circle cx="30" cy="30" r={r - 7} fill={inner} stroke="rgba(0,0,0,.25)" strokeWidth="1.5" />}
      {!bimetal && <circle cx="30" cy="30" r={r - 4} fill="none" stroke="rgba(255,255,255,.4)" strokeWidth="1.5" />}
      <text x="30" y="36" textAnchor="middle" fontSize={unit.label.length > 4 ? 14 : 17} fontWeight="800" fill="#2b2b2b">
        {unit.label.replace(' ', '\u00a0')}
      </text>
    </svg>
  );
}
