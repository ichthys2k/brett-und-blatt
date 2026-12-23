import { KnsButton } from '@brett-und-blatt/ui';
import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { LayerChoice } from './light/caveMap';

/*
 * Höhenebenen der Vollbildkarte: am rechten Rand ein senkrechter Schieber mit ▲/▼ und Schnellwahl; dieselbe Schnellwahl
 * steht im Kartenfenster, damit sie auch mit Steuerkreuz und A erreichbar ist (das Steuerkreuz verschiebt sonst die Karte).
 */

export interface LayerState {
  choice: LayerChoice;
  /** Gezeigte Schnitthöhe, `null` = Oberfläche. */
  level: number | null;
  /** Eigene Fußhöhe. */
  myY: number;
  /** Entdeckte Höhlenebenen, höchste zuerst. */
  levels: readonly number[];
  min: number;
  max: number;
  onChoose: (choice: LayerChoice) => void;
  /** Eine Stufe höher (1) oder tiefer (-1). */
  onStep: (step: 1 | -1) => void;
}

export const layerName = (level: number | null): string => (level === null ? 'Oberfläche' : `Ebene ${level}`);

function Choices({ layer, inPanel }: { layer: LayerState; inPanel?: boolean }) {
  const quick: [LayerChoice, string][] = [
    ['auto', 'Automatisch'],
    ['surface', 'Oberfläche'],
    ['me', 'Meine Höhe'],
    ...layer.levels.map((y): [LayerChoice, string] => [y, `Höhle ${y}`]),
  ];
  return (
    <>
      {inPanel && (
        <>
          <KnsButton onClick={() => layer.onStep(1)} data-fullmap-layer="up" data-bub-autofocus="">
            ▲ Höher
          </KnsButton>
          <KnsButton onClick={() => layer.onStep(-1)} data-fullmap-layer="down">
            ▼ Tiefer
          </KnsButton>
        </>
      )}
      {quick.map(([choice, label]) => (
        <KnsButton key={String(choice)} aria-pressed={layer.choice === choice} onClick={() => layer.onChoose(choice)} data-fullmap-layer={String(choice)}>
          {label}
        </KnsButton>
      ))}
    </>
  );
}

export function LayerPanel({ layer }: { layer: LayerState }) {
  return (
    <>
      <h3>Höhenebene: {layerName(layer.level)}</h3>
      <div className="hud-fullmap-choices">
        <Choices layer={layer} inPanel />
      </div>
    </>
  );
}

export function LayerControl({ layer }: { layer: LayerState }) {
  const track = useRef<HTMLDivElement>(null);
  const { min, max, level } = layer;
  const at = level ?? Math.floor(layer.myY + 0.1);
  const share = (y: number) => `${(100 * (Math.max(min, Math.min(max, y)) - min)) / (max - min)}%`;
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture?.(e.pointerId);
    else if (e.buttons === 0) return;
    const r = track.current!.getBoundingClientRect();
    layer.onChoose(Math.round(max - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * (max - min)));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    layer.onStep(step);
  };
  return (
    <div className="hud-layer" data-fullmap="layers">
      <KnsButton onClick={() => layer.onStep(1)} aria-label="Ebene höher" data-fullmap="up">
        ▲
      </KnsButton>
      <div
        ref={track}
        className="hud-layer-track"
        role="slider"
        tabIndex={0}
        aria-label="Schnitthöhe"
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={at}
        aria-valuetext={layerName(level)}
        data-layer-slider=""
        onPointerDown={drag}
        onPointerMove={drag}
        onKeyDown={key}
      >
        <span className="hud-layer-me" style={{ bottom: share(layer.myY) }} />
        <span className={`hud-layer-thumb${level === null ? ' hud-layer-thumb-off' : ''}`} style={{ bottom: share(at) }} />
      </div>
      <KnsButton onClick={() => layer.onStep(-1)} aria-label="Ebene tiefer" data-fullmap="down">
        ▼
      </KnsButton>
      <span className="hud-layer-name" data-fullmap="level">
        {layerName(level)}
      </span>
      <div className="hud-layer-choices" data-scroll-container>
        <Choices layer={layer} />
      </div>
    </div>
  );
}
