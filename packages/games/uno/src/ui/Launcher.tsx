import React, { useEffect, useState } from 'react';
import type { SeatId } from '@brett-und-blatt/engine';

/*
 * Kartenwerfer (#1038): das Gerät auf dem Tisch und die große Spannungs-Animation nach einem Druck.
 * Ablauf: Gerät lädt auf (Lämpchen gehen an, es zittert immer stärker) – kurze Stille – dann entweder
 * ein Rauchwölkchen („Puh! Nichts.“) oder eine Salve Karten mit großem „+N!“.
 */

export interface LauncherShot {
  player: number;
  presses: number;
  count: number;
}

/** Zeitpunkt, ab dem das Ergebnis zu sehen ist. */
const CHARGE_MS = 1050;
const LEDS = 5;

function nameOf(seat: number, seatNames: string[], viewer: SeatId | 'spectator'): string {
  if (seat === viewer) return 'Du';
  return seatNames[seat] || `Spieler ${seat + 1}`;
}

/** Das Gerät selbst (auf dem Tisch an Stelle des Nachziehstapels und groß in der Animation). */
export function LauncherDevice({
  size = 'md',
  state = 'idle',
  leds = 0,
}: {
  size?: 'sm' | 'md' | 'lg';
  state?: 'idle' | 'ready' | 'charging' | 'fire' | 'dud';
  leds?: number;
}) {
  return (
    <div className={`uno-launcher uno-launcher-${size} uno-launcher-${state}`} aria-hidden="true">
      <div className="uno-launcher-mouth">
        <div className="uno-launcher-slot" />
      </div>
      <div className="uno-launcher-body">
        <div className="uno-launcher-leds">
          {Array.from({ length: LEDS }, (_, i) => (
            <span key={i} className={`uno-launcher-led ${i < leds ? 'uno-launcher-led-on' : ''}`} />
          ))}
        </div>
        <div className="uno-launcher-button" />
      </div>
    </div>
  );
}

/** Die große Animation über dem Tisch. */
export function LauncherShow({
  shots,
  seatNames,
  viewer,
  reduced,
}: {
  shots: LauncherShot[];
  seatNames: string[];
  viewer: SeatId | 'spectator';
  reduced: boolean;
}) {
  const [phase, setPhase] = useState<'charge' | 'result'>(reduced ? 'result' : 'charge');
  const [leds, setLeds] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const timers: number[] = [];
    for (let i = 1; i <= LEDS; i++) timers.push(window.setTimeout(() => setLeds(i), (i * CHARGE_MS) / (LEDS + 1)));
    timers.push(window.setTimeout(() => setPhase('result'), CHARGE_MS));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [reduced]);

  const total = shots.reduce((sum, s) => sum + s.count, 0);
  const single = shots.length === 1 ? shots[0]! : null;
  const presses = single?.presses ?? 1;
  const who = single ? nameOf(single.player, seatNames, viewer) : 'Alle';
  const dud = phase === 'result' && total === 0;
  const fire = phase === 'result' && total > 0;
  const flying = fire && !reduced ? Math.min(total, 14) : 0;

  let headline = `${who} ${who === 'Du' ? 'drückst' : 'drückt'}${presses > 1 ? ` ${presses} ×` : ''} …`;
  if (!single) headline = 'Alle drücken …';
  let result = '';
  if (dud) result = single ? 'Puh! Nichts.' : 'Puh! Niemand bekommt etwas.';
  else if (fire && single) result = `+${single.count}!`;

  return (
    <div className="uno-launcher-show" role="status" aria-live="assertive">
      <div className={`uno-launcher-stage ${fire ? 'uno-launcher-stage-fire' : ''}`}>
        <p className="uno-launcher-headline">{headline}</p>
        <div className="uno-launcher-device-wrap">
          <LauncherDevice size="lg" state={phase === 'charge' ? 'charging' : fire ? 'fire' : 'dud'} leds={phase === 'charge' ? leds : LEDS} />
          {dud && <div className="uno-launcher-puff" />}
          {Array.from({ length: flying }, (_, i) => {
            // Fächer nach oben, leicht zufällig gestreut (fest je Karte, damit nichts springt)
            const spread = flying === 1 ? 0 : (i / (flying - 1)) * 2 - 1;
            const angle = spread * 70 + ((i * 37) % 11) - 5;
            const distance = 150 + ((i * 53) % 60);
            return (
              <span
                key={i}
                className="uno-launcher-card"
                style={
                  {
                    '--uno-launcher-angle': `${angle}deg`,
                    '--uno-launcher-distance': `${distance}px`,
                    animationDelay: `${i * 45}ms`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
        {result && <p className={`uno-launcher-result ${dud ? 'uno-launcher-result-dud' : ''}`}>{result}</p>}
        {fire && single && single.count >= 5 && <p className="uno-launcher-extra">Volle Ladung!</p>}
        {phase === 'result' && !single && (
          <ul className="uno-launcher-list">
            {shots.map((s) => (
              <li key={s.player}>
                {nameOf(s.player, seatNames, viewer)}: {s.count === 0 ? 'nichts' : `+${s.count}`}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
