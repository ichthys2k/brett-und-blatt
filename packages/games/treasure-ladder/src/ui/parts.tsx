import { useState, type CSSProperties } from 'react';
import { useInspect, useInspectProps } from '@brett-und-blatt/ui';
import { OPTION_LETTERS } from '../describe';
import { PRIZES, formatTaler, safeStages, type LadderOutcome, type LadderPhase, type LadderVariant, type Lifeline } from '../rules';
import { paintImage } from './bilder';

export const LIFELINE_ICONS: Record<Lifeline, string> = {
  fifty: '½',
  audience: '👥',
  advisor: '🦉',
  swap: '🔄',
};

/** Die Leiter: Stufe 15 oben, Sicherheitsstufen hervorgehoben, die aktuelle Stufe leuchtet. */
export function Ladder({ variant, stage, phase, outcome }: { variant: LadderVariant; stage: number; phase: LadderPhase; outcome: LadderOutcome | null }) {
  const safe = safeStages(variant);
  const tower = paintImage('turm');
  const lock = paintImage('sicherheit');
  return (
    <ol className="sl-ladder" aria-label="Leiter der Goldtaler" reversed style={{ '--sl-turm': tower ? `url(${tower})` : 'none' } as CSSProperties}>
      {PRIZES.map((prize, index) => {
        const rung = index + 1;
        const reached = rung < stage || (rung === stage && phase !== 'question' && outcome !== 'lost' && outcome !== 'quit');
        const state = rung === stage && phase === 'question' ? 'current' : reached ? 'done' : undefined;
        return (
          <li
            key={rung}
            className="sl-rung"
            data-state={state}
            data-safe={safe.includes(rung) || undefined}
            aria-current={state === 'current' ? 'step' : undefined}
            style={{ '--sl-i': rung } as CSSProperties}
          >
            <span className="sl-rung-stage">
              {lock && safe.includes(rung) && <img className="sl-art sl-rung-lock" src={lock} alt="" draggable={false} />}
              {rung}
            </span>
            <span className="sl-rung-prize">{formatTaler(prize)}</span>
          </li>
        );
      }).reverse()}
    </ol>
  );
}

export function AudienceBars({ votes, removed }: { votes: number[]; removed: number[] }) {
  return (
    <div className="sl-audience bub-game-panel" role="img" aria-label={`Publikum: ${votes.map((v, i) => `${OPTION_LETTERS[i]} ${v} Prozent`).join(', ')}`}>
      {votes.map((pct, index) => (
        <div key={index} className="sl-audience-col" data-removed={removed.includes(index) || undefined}>
          <span className="sl-audience-pct">{pct} %</span>
          <span className="sl-audience-bar" style={{ height: `${Math.max(2, pct)}%` }} />
          <span className="sl-audience-letter">{OPTION_LETTERS[index]}</span>
        </div>
      ))}
    </div>
  );
}
