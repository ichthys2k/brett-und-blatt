import { TEAM_INFO } from '@brett-und-blatt/strategie/light';

import type { ArenaFrame } from '../game';

/* Die große Kugel unter den Fahnen: Ansage mit Countdown, dann wo sie liegt und wer sie rollt. */

const PUSH_TEXT = ['Die Kugel liegt still', `${TEAM_INFO[1].name} rollt!`, `${TEAM_INFO[2].name} rollt!`, 'Gerangel: Die Kugel steht'] as const;

export function EventBar({ f }: { f: ArenaFrame }) {
  const [phase = 0, seconds = 0] = f.event ?? [];
  if (phase === 0 && !f.ball) {
    return <p className="sba-event sba-event-wait bub-game-panel">Nächste große Kugel in {seconds} s</p>;
  }
  const push = f.ball?.[3] ?? 0;
  const at = f.ball?.[4] ?? 50;
  return (
    <div className="sba-event bub-game-panel" data-arena-ball={phase} style={{ ['--sba-left' as string]: TEAM_INFO[1].color, ['--sba-right' as string]: TEAM_INFO[2].color }}>
      <span>{phase === 1 ? `Die große Kugel kommt: los in ${seconds} s` : PUSH_TEXT[push]}</span>
      <span className="sba-event-track" role="img" aria-label={`Die Kugel ist bei ${at} Prozent auf dem Weg von ${TEAM_INFO[1].name} zu ${TEAM_INFO[2].name}`}>
        <span className={`sba-event-ball${push === 3 ? ' sba-event-stuck' : ''}`} style={{ left: `${Math.max(0, Math.min(100, at))}%` }} />
      </span>
    </div>
  );
}
