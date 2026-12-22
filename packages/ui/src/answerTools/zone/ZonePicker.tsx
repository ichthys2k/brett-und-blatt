import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { OcclusionShape, ZoneAnswerTool, ZoneDirection } from '@brett-und-blatt/engine';
import { useInputIntent } from '../../input/InputContext';
import { useFigureData } from '../../math/useFigureData';
import type { AnswerToolProps } from '../types';
import { nextZone, zoneAtPixel, zoneLabel, zoneLayout, zoneMessage, type ZoneLayout } from './zoneModel';

/*
 * Bildzonen antippen (#2012): das Antwort-Werkzeug `zone(<tafel>)` der Lernart „Bild-Hotspot“. Die Tafel erscheint ohne Markierung, über jeder Zone
 * liegt eine nummerierte Plakette (ein Knopf, mindestens 44 × 44 px). Ein Tippen wählt die Zone (dicke Linie, Strichmuster, Nummer), ein zweites
 * Tippen auf dieselbe Zone oder „Abgeben“ gibt ihre Nummer ab. Ein Tippen neben eine Zone wählt die nächste im Umkreis von 22 px. Tastatur:
 * Tab in der Reihenfolge der Nummern, Pfeiltasten springen geometrisch; Steuerkreuz und A wie bei den anderen Werkzeugen. Die Beschriftungen
 * der Zonen sind die Lösung und kommen hier nirgends vor.
 */

export interface ZonePickerProps extends AnswerToolProps {
  /** Beim Einbau den Fokus auf die erste Plakette setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function ZonePicker(props: ZonePickerProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'zone' ? <Picture {...props} tool={props.tool} /> : null;
}

const KEY_DIRECTION: Readonly<Record<string, ZoneDirection>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** Eine Zone als Form im Anteilsraum 0 bis 1 (Rand ohne Verzerrung der Strichstärke). */
function ShapeMark({ shape, ...rest }: { shape: OcclusionShape } & Record<string, unknown>) {
  if (shape.kind === 'rect') return <rect x={shape.left} y={shape.top} width={shape.width} height={shape.height} {...rest} />;
  if (shape.kind === 'ellipse') return <ellipse cx={shape.left + shape.rx} cy={shape.top + shape.ry} rx={shape.rx} ry={shape.ry} {...rest} />;
  return <polygon points={shape.points.map(([x, y]) => `${x},${y}`).join(' ')} {...rest} />;
}

function Picture({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<ZonePickerProps, 'tool'> & { tool: ZoneAnswerTool }) {
  const { version, failed } = useFigureData(`figur:${tool.task.board}()`);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` zählt hoch, sobald nachgeladene Karten da sind
  const layout = useMemo(() => zoneLayout(tool.task.board), [tool.task.board, version]);
  if (!layout) return <div className="bub-zp-loading" role="status">{failed ? 'Karte konnte nicht geladen werden.' : 'Karte wird geladen …'}</div>;
  return <Stage layout={layout} onSubmit={onSubmit} disabled={disabled} autoFocus={autoFocus} />;
}

function Stage({ layout, onSubmit, disabled, autoFocus }: { layout: ZoneLayout; onSubmit: (answer: string) => void; disabled: boolean; autoFocus: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pins = useRef(new Map<number, HTMLButtonElement>());
  const sent = useRef(false);
  const patternId = useId();
  const numbers = layout.shapes.map((s) => s.n);

  useEffect(() => {
    if (autoFocus) pins.current.get(numbers[0]!)?.focus({ preventScroll: true });
    // Nur beim Einbau.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wird das Werkzeug gesperrt und wieder frei (nächste Frage, ohne dass die Oberfläche es neu einbaut), beginnt es von vorn.
  const wasDisabled = useRef(disabled);
  useEffect(() => {
    if (wasDisabled.current && !disabled) {
      sent.current = false;
      setSelected(null);
    }
    wasDisabled.current = disabled;
  }, [disabled]);

  const submit = (n: number) => {
    if (disabled || sent.current) return;
    sent.current = true;
    onSubmit(String(n));
  };
  /** Erstes Tippen wählt, zweites Tippen auf dieselbe Zone gibt ab. */
  const choose = (n: number) => {
    if (disabled || sent.current) return;
    if (selected === n) submit(n);
    else setSelected(n);
  };
  const focusZone = (n: number) => pins.current.get(n)?.focus({ preventScroll: true });
  const move = (from: number, dir: ZoneDirection): boolean => {
    const to = nextZone(layout, from, dir);
    if (to === null) return false;
    focusZone(to);
    return true;
  };

  const onStageClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const n = zoneAtPixel(layout, e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
    if (n !== null) {
      focusZone(n);
      choose(n);
    }
  };
  const onPinKey = (n: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const dir = KEY_DIRECTION[e.key];
    if (!dir || e.ctrlKey || e.metaKey || e.altKey || disabled) return;
    if (move(n, dir)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Steuerkreuz: springt geometrisch von Plakette zu Plakette, solange eine den Fokus hat; am Rand zieht der Fokus weiter (etwa zu „Abgeben“).
  // A klickt die fokussierte Plakette (wählt bzw. gibt beim zweiten Mal ab) – das erledigt die allgemeine Steuerung.
  useInputIntent((intent) => {
    if (disabled || (intent !== 'left' && intent !== 'right' && intent !== 'up' && intent !== 'down')) return false;
    const active = document.activeElement;
    const from = numbers.find((n) => pins.current.get(n) === active);
    return from !== undefined && move(from, intent);
  });

  const chosen = selected === null ? undefined : layout.shapes.find((s) => s.n === selected);
  return (
    <div className="bub-zp" aria-label="Bild mit Teilen zum Antippen">
      <p className="bub-zp-message" role="status" aria-live="polite" data-kind={selected === null ? 'hint' : 'info'}>
        {zoneMessage(layout, selected)}
      </p>
      <div ref={stageRef} className="bub-zp-stage" style={{ aspectRatio: String(layout.aspect) }} onClick={onStageClick} data-disabled={disabled || undefined} data-dense={layout.dense || undefined}>
        <div className="bub-zp-picture" dangerouslySetInnerHTML={{ __html: layout.svg }} />
        <svg className="bub-zp-marks" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id={patternId} patternUnits="userSpaceOnUse" width="0.03" height="0.03" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="0.03" className="bub-zp-hatch" />
            </pattern>
          </defs>
          {chosen && (
            <>
              <ShapeMark shape={chosen} className="bub-zp-fill" fill={`url(#${patternId})`} />
              <ShapeMark shape={chosen} className="bub-zp-line" fill="none" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        {numbers.map((n) => {
          const [x, y] = layout.anchors[n]!;
          return (
            <button
              key={n}
              ref={(el) => {
                if (el) pins.current.set(n, el);
                else pins.current.delete(n);
              }}
              type="button"
              className="bub-zp-pin"
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              aria-label={zoneLabel(layout, n)}
              aria-pressed={selected === n}
              data-selected={selected === n || undefined}
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                choose(n);
              }}
              onKeyDown={onPinKey(n)}
            >
              <span className="bub-zp-badge" aria-hidden="true">
                {n}
              </span>
            </button>
          );
        })}
      </div>
      <div className="bub-zp-actions">
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || selected === null} onClick={() => selected !== null && submit(selected)}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
