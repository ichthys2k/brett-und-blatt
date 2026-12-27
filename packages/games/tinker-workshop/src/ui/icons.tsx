/** Strichsymbole der Waren, 10 × 10 groß um die Mitte. Jede Ware hat eigene Form und Farbe. */
import { WARES, type WareKey } from '@brett-und-blatt/fabrik';

const ICONS: Partial<Record<WareKey, { color: string; path: string }>> = {
  grain: { color: '#c98a12', path: 'M0 4.5V-2M0-2C-1.6-2.8-1.6-4 0-4.8 1.6-4 1.6-2.8 0-2M0 1C-2.6 1-3-.8-2.9-1.6-1-1.7 0-.6 0 1 0-.6 1-1.7 2.9-1.6 3-.8 2.6 1 0 1M0 3.6C-2.6 3.6-3 1.8-2.9 1-1 .9 0 2 0 3.6 0 2 1 .9 2.9 1 3 1.8 2.6 3.6 0 3.6' },
  water: { color: '#2f7fc1', path: 'M0-4.4C2 -1.6 3.2 0 3.2 1.6A3.2 3.2 0 0 1-3.2 1.6C-3.2 0-2-1.6 0-4.4ZM-1.4 1.8A1.5 1.5 0 0 0 0 3.2' },
  wood: { color: '#8a5528', path: 'M-4-2H2.6M-4 2.4H2.6M-4-2A1.4 2.2 0 0 0-4 2.4M2.6-2A1.4 2.2 0 0 1 2.6 2.4 1.4 2.2 0 0 1 2.6-2M2.6-.4V.8M-2.6.2H-.4' },
  flour: { color: '#7d7468', path: 'M-1.8-2.6H1.8M-1.8-2.6C-4.6.4-4 4.2-2.4 4.2H2.4C4 4.2 4.6.4 1.8-2.6M-1.8-2.6-2.6-4.4H2.6L1.8-2.6M-1.4 1.2H1.4' },
  dough: { color: '#b98b4e', path: 'M-4.2 2.6C-4.8-1-2-3 .2-2.8 3-2.6 4.6-.4 4.2 2.6ZM-1.6-.2C-1-.9 0-1 .8-.8' },
  mutschel: { color: '#a8541c', path: 'M0-4.6 1.3-1.8 4.4-1.4 2.1.8 2.7 3.9 0 2.4-2.7 3.9-2.1.8-4.4-1.4-1.3-1.8ZM-.9 0A.9.9 0 1 0 .9 0 .9.9 0 1 0-.9 0' },
  clay: { color: '#a5603a', path: 'M-4.4 3.6C-4.4 0-2-2.4 0-2.4S4.4 0 4.4 3.6ZM-1.6.4C-1-.4 0-.6 .8-.4' },
  rags: { color: '#7a4f86', path: 'M-4-3 -1-2 1.4-4 4-2.6 2.6 0 4 3.4 .6 2.2 -2.4 4 -2.6 1-4.4 0ZM-.8-.6 .8 .8' },
  wool: { color: '#8a8f99', path: 'M-2.8 2.6A2 2 0 0 1-3-1.2 2.2 2.2 0 0 1 0-3 2.2 2.2 0 0 1 3-1.2 2 2 0 0 1 2.8 2.6 2.4 2.4 0 0 1 0 3.2 2.4 2.4 0 0 1-2.8 2.6Z' },
  yarn: { color: '#b0447a', path: 'M-3.2 0A3.2 3.2 0 1 0 3.2 0 3.2 3.2 0 1 0-3.2 0M-2.6-1.8C0-1 1.6 1 1.8 2.6M-1-3C1.4-2 2.8-.2 3 1.2M2.2 2.4 4.4 4.4' },
  cloth: { color: '#2e7d68', path: 'M-4-3.6H4V3.6H-4ZM-1.4-3.6V3.6M1.4-3.6V3.6M-4-1.2H4M-4 1.2H4' },
  paper: { color: '#56708a', path: 'M-3-4.4H1.4L3.4-2.4V4.4H-3ZM1.4-4.4V-2.4H3.4M-1.4 0H1.8M-1.4 2H1.8' },
  'raw-jug': { color: '#9b8572', path: 'M-1.6-4.2H1.6M-1.2-4.2-1-2.4C-4.2 0-3.4 4.2-1.8 4.2H1.8C3.4 4.2 4.2 0 1-2.4L1.2-4.2' },
  jug: { color: '#1f5f8b', path: 'M-2.2-4.2H1.4M-1.8-4.2-1.6-2.4C-4.6 0-3.8 4.2-2.2 4.2H1.4C3 4.2 3.8 0 .8-2.4L1-4.2M2-1.6C5.2-2 4.8 2 2.4 2' },
  board: { color: '#6d6a1e', path: 'M-4.4 1.6 1.6-3.6 4.4-1.6-1.6 3.8ZM-4.4 1.6V2.8L-1.6 5 4.4-.4V-1.6M-1.6 3.8V5' },
};

/** Symbol einer Ware. Waren ohne eigenes Symbol zeigen ihren Anfangsbuchstaben. */
export function WareIcon({ ware, x, y, size }: { ware: number; x: number; y: number; size: number }) {
  const { key, name } = WARES[ware]!;
  const icon = ICONS[key];
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 10})`}>
      {icon
        ? <path d={icon.path} fill="none" stroke={icon.color} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" />
        : <text className="tuw-letter" y={2.6} textAnchor="middle">{name[0]!.toUpperCase()}</text>}
    </g>
  );
}

/** Weiche: ein Weg wird zu zweien. Zusammenführung: zwei Wege werden zu einem. */
export function RouterIcon({ merge = false }: { merge?: boolean }) {
  const d = merge
    ? 'M-3-2.4.2 0H3.2M-3 2.4.2 0M1.8-1.4 3.4 0 1.8 1.4'
    : 'M-3.2 0H-.6L2.6-2.4M-.6 0 2.6 2.4M1-2.9 3-2.7 2.3-.8M1 2.9 3 2.7 2.3.8';
  return <path d={d} fill="none" stroke="#fffaf0" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" />;
}
