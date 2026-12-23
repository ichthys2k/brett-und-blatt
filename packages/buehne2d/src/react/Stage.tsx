/**
 * Die Bühne: links die eigene Gruppe, rechts die Gegenüber (hochkant: oben Gegenüber, unten die Gruppe), Kulisse,
 * Zettel über den Köpfen, Balken und die Effekte (aufsteigende Zahlen, Funken, Wackeln). Kennt keine Spielregeln.
 */
import type { CSSProperties, ReactNode } from 'react';
import type { Action, FigureId, Mood } from '../types';
import { Figure } from './Figure';
import type { StageDimension } from './preferences';
import './stage.css';

export type BurstTone = 'loss' | 'calm' | 'courage' | 'status';

export interface Burst {
  id: number;
  text: string;
  tone: BurstTone;
}

export interface StageBar {
  value: number;
  max: number;
  label: string;
  tone: 'grumble' | 'courage';
}

export interface StageUnit {
  id: string;
  side: 'party' | 'foe';
  figure: FigureId;
  name: string;
  mood: Mood;
  action: Action;
  actionKey: number;
  bar: StageBar;
  /** Kurze Zusätze unter dem Balken, z. B. Gelassenheit oder Status. */
  tags?: string[];
  /** Zettel über dem Kopf. */
  note?: ReactNode;
  bursts?: Burst[];
  /** Gesetzt, wenn die Figur gerade als Ziel gewählt werden kann. */
  onTarget?: () => void;
  targetLabel?: string;
  /** Die eigene Figur. */
  mine?: boolean;
  faded?: boolean;
}

export interface StageProps {
  units: StageUnit[];
  dimension: StageDimension;
  still?: boolean;
  /** Ändert sich der Wert, wackelt die Bühne einmal. */
  shake?: number;
  /** Läuft gerade eine Wiedergabe, überspringt ein Tipp auf die Bühne sie. */
  onSkip?: () => void;
  onUnavailable?: () => void;
  label: string;
  /** Gemalter Grund hoch- und querkant; ohne ihn zeichnet die Bühne Papierhügel. */
  backdrop?: { tall: string; wide: string };
  children?: ReactNode;
}

const SPARKS = Array.from({ length: 8 }, (_, i) => ({ '--bn2-x': `${Math.round(Math.cos(i * 0.79) * 46)}px`, '--bn2-y': `${Math.round(Math.sin(i * 0.79) * 38)}px` }) as CSSProperties);

function Unit({ unit, dimension, still, onUnavailable }: { unit: StageUnit; dimension: StageDimension; still?: boolean; onUnavailable?: () => void }) {
  const { bar } = unit;
  const body = (
    <>
      <span className="bn2-note">{unit.note}</span>
      <Figure figure={unit.figure} mood={unit.mood} action={unit.action} actionKey={unit.actionKey} dimension={dimension} still={still} onUnavailable={onUnavailable} />
      <span className="bn2-name">{unit.name}</span>
      <span className="bn2-bar" data-tone={bar.tone} role="img" aria-label={bar.label}>
        <i style={{ width: `${bar.max > 0 ? Math.max(0, Math.min(100, (bar.value / bar.max) * 100)) : 0}%` }} />
        <b>{bar.label}</b>
      </span>
      <span className="bn2-tags">{unit.tags?.join(' · ')}</span>
      <span className="bn2-bursts" aria-hidden="true">
        {unit.bursts?.map((burst) => (
          <span key={burst.id} className="bn2-burst" data-tone={burst.tone}>
            <span className="bn2-number">{burst.text}</span>
            {burst.tone === 'loss' && SPARKS.map((style, i) => <span key={i} className="bn2-spark" style={style} />)}
          </span>
        ))}
      </span>
    </>
  );
  const props = { className: 'bn2-unit', 'data-side': unit.side, 'data-mine': unit.mine || undefined, 'data-faded': unit.faded || undefined, 'data-unit': unit.id, 'data-figure': unit.figure };
  return unit.onTarget ? (
    <button type="button" {...props} data-target="" aria-label={unit.targetLabel ?? unit.name} onClick={unit.onTarget}>
      {body}
    </button>
  ) : (
    <div {...props}>{body}</div>
  );
}

export function Stage({ units, dimension, still, shake = 0, onSkip, onUnavailable, label, backdrop, children }: StageProps) {
  const side = (which: 'party' | 'foe') => units.filter((u) => u.side === which);
  return (
    <div className="bn2-stage" role="group" aria-label={label} data-backdrop={backdrop ? '' : undefined} onClick={onSkip}>
      {backdrop ? (
        <div className="bn2-backdrop" aria-hidden="true" style={{ '--bn2-tall': `url("${backdrop.tall}")`, '--bn2-wide': `url("${backdrop.wide}")` } as CSSProperties} />
      ) : (
      <svg className="bn2-hills" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 62 Q18 34 38 62 Q58 26 80 62 Q92 46 100 56 V62Z" />
        <path d="M0 70 Q26 52 52 68 Q76 54 100 66 V100 H0Z" />
      </svg>
      )}
      <div key={shake} className="bn2-scene" data-shake={shake > 0 || undefined}>
        {(['party', 'foe'] as const).map((which) => (
          <div key={which} className="bn2-side" data-side={which} data-crowded={side(which).length >= 4 || undefined} style={{ '--bn2-count': side(which).length } as CSSProperties}>
            {side(which).map((unit) => (
              <Unit key={unit.id} unit={unit} dimension={dimension} still={still} onUnavailable={onUnavailable} />
            ))}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

/** Umschalter Papiertheater/3D. */
export function DimensionToggle({ value, onChange }: { value: StageDimension; onChange: (next: StageDimension) => void }) {
  return (
    <div className="bn2-toggle" role="group" aria-label="Darstellung" onClick={(e) => e.stopPropagation()}>
      {(
        [
          ['2d', 'Papier', 'Darstellung: Papiertheater'],
          ['3d', '3D', 'Darstellung: 3D'],
        ] as const
      ).map(([dimension, text, label]) => (
        <button key={dimension} type="button" className="bn2-toggle-button" aria-pressed={value === dimension} aria-label={label} onClick={() => onChange(dimension)}>
          {text}
        </button>
      ))}
    </div>
  );
}
