import React, { useEffect, useState } from 'react';
import type { SeatId } from '@brett-und-blatt/engine';
import { SPIN_FIELDS, type SpinField, type UnoColor } from '../types';

/*
 * Glücksrad (#1039): fünf gleich große Felder; im Feld „Farbe ziehen“ entscheidet der Farbabschnitt.
 * Die Animation lässt das Rad mit Schwung anlaufen, lange auslaufen, knapp über das Ziel hinaus
 * kriechen und zurückrucken – erst dann steht das Ergebnis groß da.
 */

export interface WheelSpin {
  player: number;
  field: SpinField;
  color?: UnoColor;
}

const SECTOR = 360 / SPIN_FIELDS.length;
const COLOR_DRAW_SLICES: { color: UnoColor; fill: string }[] = [
  { color: 'red', fill: '#dc2626' },
  { color: 'yellow', fill: '#eab308' },
  { color: 'green', fill: '#16a34a' },
  { color: 'blue', fill: '#2563eb' },
];

const FIELD_STYLE: Record<SpinField, { fill: string; label: string; icon: string }> = {
  colorDraw: { fill: '#18181b', label: 'Ziehen', icon: '+?' },
  wildColorDraw: { fill: '#3f3f46', label: 'Joker', icon: '★+?' },
  colorDiscard: { fill: '#0f766e', label: 'Abwerfen', icon: '▤' },
  swapHands: { fill: '#7c3aed', label: 'Tausch', icon: '⇆' },
  doubleSpin: { fill: '#c2410c', label: 'Doppelt', icon: '2×' },
};

const COLOR_NAMES: Partial<Record<UnoColor, string>> = { red: 'Rot', yellow: 'Gelb', green: 'Grün', blue: 'Blau' };

/** Überschrift des Ergebnisses. */
export function spinHeadline(spin: WheelSpin): string {
  switch (spin.field) {
    case 'colorDraw':
      return `Ziehen bis ${COLOR_NAMES[spin.color ?? 'red']}!`;
    case 'wildColorDraw':
      return 'Joker: Farbe wählen und ziehen!';
    case 'colorDiscard':
      return 'Eine Farbe abwerfen!';
    case 'swapHands':
      return 'Handtausch!';
    case 'doubleSpin':
      return 'Doppel-Dreh: zwei Karten je Zug!';
  }
}

/** Gute oder schlechte Nachricht für den Dreher (für die Farbe der Überschrift). */
const GOOD: Record<SpinField, boolean> = {
  colorDraw: false,
  wildColorDraw: false,
  colorDiscard: true,
  swapHands: true,
  doubleSpin: true,
};

function polar(r: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [100 + r * Math.cos(rad), 100 + r * Math.sin(rad)];
}

function arc(r: number, from: number, to: number): string {
  const [x1, y1] = polar(r, from);
  const [x2, y2] = polar(r, to);
  const large = to - from > 180 ? 1 : 0;
  return `M100,100 L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z`;
}

/** Winkel (im Uhrzeigersinn ab oben) der Mitte des Ziels auf dem Rad. */
function targetAngle(spin: WheelSpin): { center: number; half: number } {
  const index = SPIN_FIELDS.indexOf(spin.field);
  if (spin.field === 'colorDraw') {
    const slice = Math.max(0, COLOR_DRAW_SLICES.findIndex((s) => s.color === spin.color));
    const width = SECTOR / COLOR_DRAW_SLICES.length;
    return { center: index * SECTOR + (slice + 0.5) * width, half: width / 2 };
  }
  return { center: (index + 0.5) * SECTOR, half: SECTOR / 2 };
}

/** Das Rad als SVG; `rotation` dreht es im Uhrzeigersinn. */
export function WheelFace({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <circle cx="100" cy="100" r="98" fill="#fef3c7" />
      {SPIN_FIELDS.map((field, i) => {
        const from = i * SECTOR;
        if (field === 'colorDraw') {
          const width = SECTOR / COLOR_DRAW_SLICES.length;
          return (
            <g key={field}>
              {COLOR_DRAW_SLICES.map((slice, j) => (
                <path key={slice.color} d={arc(94, from + j * width, from + (j + 1) * width)} fill={slice.fill} stroke="#fff7ed" strokeWidth="1" />
              ))}
            </g>
          );
        }
        return <path key={field} d={arc(94, from, from + SECTOR)} fill={FIELD_STYLE[field].fill} stroke="#fff7ed" strokeWidth="1.5" />;
      })}
      {SPIN_FIELDS.map((field, i) => {
        const mid = (i + 0.5) * SECTOR;
        const [x, y] = polar(62, mid);
        const [lx, ly] = polar(38, mid);
        return (
          <g key={`t-${field}`}>
            <text x={x} y={y} fill="#fff" fontSize="17" fontWeight="900" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid} ${x} ${y})`}>
              {FIELD_STYLE[field].icon}
            </text>
            <text x={lx} y={ly} fill="#fff" fontSize="9" fontWeight="800" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid} ${lx} ${ly})`}>
              {FIELD_STYLE[field].label}
            </text>
          </g>
        );
      })}
      <circle cx="100" cy="100" r="97" fill="none" stroke="#fbbf24" strokeWidth="4" />
      {Array.from({ length: 20 }, (_, i) => {
        const [x, y] = polar(97, i * 18);
        return <circle key={i} cx={x} cy={y} r="2.4" fill="#fff7ed" />;
      })}
      <circle cx="100" cy="100" r="14" fill="#fbbf24" stroke="#fff7ed" strokeWidth="3" />
    </svg>
  );
}

/** Kleines Rad für den Tisch (Knopf „Drehen!“). */
export function WheelMini({ spinning = false }: { spinning?: boolean }) {
  return (
    <div className={`uno-wheel-mini ${spinning ? 'uno-wheel-mini-idle' : ''}`}>
      <WheelFace className="uno-wheel-mini-face" />
      <span className="uno-wheel-pointer uno-wheel-pointer-mini" />
    </div>
  );
}

/** Die große Animation über dem Tisch. */
export function WheelShow({
  spin,
  seatNames,
  viewer,
  reduced,
}: {
  spin: WheelSpin;
  seatNames: string[];
  viewer: SeatId | 'spectator';
  reduced: boolean;
}) {
  const [done, setDone] = useState(reduced);
  const { center, half } = targetAngle(spin);
  // Knapp, aber sicher im Ziel: Das Rad kriecht fast bis an den Rand ins nächste Feld und ruckt dann zurück.
  const stop = center - half * 0.6;
  const end = 360 * 6 - stop;

  useEffect(() => {
    if (reduced) return;
    const t = window.setTimeout(() => setDone(true), 2950);
    return () => window.clearTimeout(t);
  }, [reduced]);

  const who = spin.player === viewer ? 'Du drehst' : `${seatNames[spin.player] || `Spieler ${spin.player + 1}`} dreht`;

  return (
    <div className="uno-wheel-show" role="status" aria-live="assertive">
      <div className="uno-wheel-stage">
        <p className="uno-wheel-headline">{who} am Glücksrad …</p>
        <div className={`uno-wheel-big ${done ? 'uno-wheel-big-done' : ''}`}>
          <div
            className={`uno-wheel-rotor ${reduced ? '' : 'uno-wheel-rotor-spin'}`}
            style={
              {
                '--uno-wheel-end': `${end}deg`,
                '--uno-wheel-over': `${end + half * 0.32}deg`,
                transform: reduced ? `rotate(${end}deg)` : undefined,
              } as React.CSSProperties
            }
          >
            <WheelFace className="uno-wheel-face" />
          </div>
          <span className={`uno-wheel-pointer ${reduced ? '' : 'uno-wheel-pointer-tick'}`} />
        </div>
        {done && (
          <p className={`uno-wheel-result ${GOOD[spin.field] ? 'uno-wheel-result-good' : ''}`}>{spinHeadline(spin)}</p>
        )}
      </div>
    </div>
  );
}
