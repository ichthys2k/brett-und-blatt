import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { curveWording, gridPointText, isVertex, LINE_RANGE, movePoint, onParabola, parabolaEquation, parabolaHint, parabolaSubmitText, type CurveShape, type GridPoint, type ParabolaAnswerTool } from '@brett-und-blatt/engine';
import { useInputIntent } from '../../input/InputContext';
import type { AnswerToolProps } from '../types';
import { GRID_CELL, GRID_SIZE, samePoint, snapToGrid, toX, toY, togglePoint } from '../gerade/lineModel';

/*
 * Parabel zeichnen (#1902): das Antwort-Werkzeug `parabel`. Im Koordinatengitter (−5 bis 5) setzt das Kind zuerst den Scheitel A, dann einen
 * Punkt B der Parabel y = a·(x − d)² + e; durch beide erscheint die Parabel. Bedienung: auf eine Gitterstelle tippen (setzt oder entfernt den Punkt), oder den
 * Zeiger mit Pfeilknöpfen, Pfeiltasten und Steuerkreuz bewegen und „Punkt setzen“ drücken. Stimmen beide Punkte, gibt das
 * Werkzeug den Formfaktor a ab (die Antwort der Aufgabe), sonst die Gleichung der gezeichneten Parabel.
 */

export interface ParabolaProps extends AnswerToolProps {
  /** Beim Einbau den Fokus aufs Gitter setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function Parabola(props: ParabolaProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'parabel' || props.tool.kind === 'betrag' || props.tool.kind === 'wurzel' ? <Plane {...props} tool={props.tool} /> : null;
}

/** Die Parabel durch Scheitel `v` und Punkt `p` als Linienzug (in Schritten von 0,25 über das Gitter); null bei gleicher Stelle oder senkrecht. */
function parabolaPath(v: GridPoint, p: GridPoint, shape: CurveShape = 'parabel'): string | null {
  if (v.x === p.x) return null;
  if (shape === 'wurzel' && p.x < v.x) return null;
  const dx = p.x - v.x;
  const a = shape === 'betrag' ? (p.y - v.y) / Math.abs(dx) : shape === 'wurzel' ? (p.y - v.y) / Math.sqrt(dx) : (p.y - v.y) / dx ** 2;
  const reach = LINE_RANGE + 1;
  let d = '';
  for (let x = shape === 'wurzel' ? v.x : -reach; x <= reach + 1e-9; x += 0.25) {
    const y = shape === 'betrag' ? a * Math.abs(x - v.x) + v.y : shape === 'wurzel' ? a * Math.sqrt(x - v.x) + v.y : a * (x - v.x) ** 2 + v.y;
    d += `${d ? 'L' : 'M'}${toX(x).toFixed(1)} ${toY(Math.max(-40, Math.min(40, y))).toFixed(1)}`;
  }
  return d;
}

/** Punkt A ist der Scheitel, B liegt auf der Parabel; alles andere ist falsch (Farbe und Hinweis). */
const pointOk = (task: ParabolaAnswerTool['task'], pt: GridPoint, index: number): boolean => (index === 0 ? isVertex(task, pt) : onParabola(task, pt) && pt.x !== task.d);

const TICKS = Array.from({ length: 2 * LINE_RANGE + 1 }, (_, i) => i - LINE_RANGE);

function Plane({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<ParabolaProps, 'tool'> & { tool: ParabolaAnswerTool }) {
  const task = tool.task;
  const [points, setPoints] = useState<GridPoint[]>([]);
  const [cursor, setCursor] = useState<GridPoint>({ x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (autoFocus) gridRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const place = (p: GridPoint) => {
    if (disabled) return;
    setCursor(p);
    setPoints((list) => togglePoint(list, p));
  };
  const move = (dx: number, dy: number) => {
    if (!disabled) setCursor((c) => movePoint(c, dx, dy));
  };
  const submit = () => {
    if (disabled || sent.current || points.length < 2) return;
    const text = parabolaSubmitText(task, points[0]!, points[1]!);
    if (text === null) return;
    sent.current = true;
    onSubmit(text);
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (disabled || !rect || rect.width <= 0) return;
    gridRef.current?.focus({ preventScroll: true });
    const scale = GRID_SIZE / rect.width;
    place(snapToGrid((e.clientX - rect.left) * scale, (e.clientY - rect.top) * scale));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || disabled) return;
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.key === 'ArrowLeft') (handled(), move(-1, 0));
    else if (e.key === 'ArrowRight') (handled(), move(1, 0));
    else if (e.key === 'ArrowUp') (handled(), move(0, 1));
    else if (e.key === 'ArrowDown') (handled(), move(0, -1));
    else if (e.key === ' ' || e.key === 'Enter') (handled(), e.key === 'Enter' && points.length === 2 ? submit() : place(cursor));
  };

  // Steuerkreuz: den Zeiger bewegen, solange das Gitter den Fokus hat; A setzt den Punkt. Am Rand des Gitters zieht der Fokus weiter,
  // und B (Zurück) verlässt das Gitter zu den Knöpfen darunter (zuerst „Abgeben“, wenn es bereit ist) – sonst bliebe der Fokus im Gitter hängen.
  useInputIntent((intent, source) => {
    if (disabled || document.activeElement !== gridRef.current) return false;
    const room = { left: cursor.x > -LINE_RANGE, right: cursor.x < LINE_RANGE, up: cursor.y < LINE_RANGE, down: cursor.y > -LINE_RANGE };
    if (intent === 'left' || intent === 'right' || intent === 'up' || intent === 'down') {
      if (!room[intent]) return false;
      if (intent === 'left') move(-1, 0);
      else if (intent === 'right') move(1, 0);
      else if (intent === 'up') move(0, 1);
      else move(0, -1);
    } else if (intent === 'confirm' && source === 'gamepad') place(cursor);
    else if (intent === 'cancel' && source === 'gamepad') {
      const next = rootRef.current?.querySelector<HTMLElement>(canSubmit ? '.bub-gz-actions .bub-game-primary' : '.bub-gz-set');
      if (!next) return false;
      next.focus({ preventScroll: false });
    } else return false;
    return true;
  });

  const [p, q] = points;
  const curve = p && q ? parabolaPath(p, q, task.shape) : null;
  const canSubmit = points.length === 2 && !!curve;
  const here = points.some((pt) => samePoint(pt, cursor));
  const message = parabolaHint(task, points);
  const wording = curveWording(task.shape);
  return (
    <div ref={rootRef} className="bub-gz" aria-label={`${wording.name} zeichnen`}>
      <p className="bub-gz-equation">
        {wording.name} <strong>{parabolaEquation(task)}</strong>
      </p>
      <div
        ref={gridRef}
        className="bub-gz-grid"
        tabIndex={0}
        role="application"
        aria-label={`Koordinatengitter. Zeiger bei ${gridPointText(cursor)}. Pfeiltasten bewegen den Zeiger, Leertaste setzt oder entfernt einen Punkt.`}
        aria-disabled={disabled || undefined}
        onKeyDown={onKeyDown}
      >
        <svg ref={svgRef} className="bub-gz-svg" viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`} onPointerDown={onPointerDown} role="img" aria-label={`Koordinatensystem von −${LINE_RANGE} bis ${LINE_RANGE}${points.length ? `, Punkte ${points.map(gridPointText).join(' und ')}` : ''}`}>
          <defs>
            <clipPath id={`bub-gz-clip-p-${task.a}-${task.d}-${task.e}`}>
              <rect x={toX(-LINE_RANGE)} y={toY(LINE_RANGE)} width={toX(LINE_RANGE) - toX(-LINE_RANGE)} height={toY(-LINE_RANGE) - toY(LINE_RANGE)} />
            </clipPath>
          </defs>
          {TICKS.map((t) => (
            <g key={t} aria-hidden="true">
              <line className="bub-gz-gridline" x1={toX(t)} y1={toY(LINE_RANGE)} x2={toX(t)} y2={toY(-LINE_RANGE)} />
              <line className="bub-gz-gridline" x1={toX(-LINE_RANGE)} y1={toY(t)} x2={toX(LINE_RANGE)} y2={toY(t)} />
            </g>
          ))}
          <line className="bub-gz-axis" x1={toX(-LINE_RANGE) - 6} y1={toY(0)} x2={toX(LINE_RANGE) + 10} y2={toY(0)} aria-hidden="true" />
          <line className="bub-gz-axis" x1={toX(0)} y1={toY(-LINE_RANGE) + 6} x2={toX(0)} y2={toY(LINE_RANGE) - 10} aria-hidden="true" />
          <path className="bub-gz-arrow" d={`M${toX(LINE_RANGE) + 14} ${toY(0)} l-8 -4 v8 z M${toX(0)} ${toY(LINE_RANGE) - 14} l-4 8 h8 z`} aria-hidden="true" />
          <text className="bub-gz-axis-name" x={toX(LINE_RANGE) + 10} y={toY(0) - 8} textAnchor="middle" aria-hidden="true">
            x
          </text>
          <text className="bub-gz-axis-name" x={toX(0) + 9} y={toY(LINE_RANGE) - 10} aria-hidden="true">
            y
          </text>
          {TICKS.filter((t) => t !== 0).map((t) => (
            <g key={`n${t}`} aria-hidden="true">
              <text className="bub-gz-num" x={toX(t)} y={toY(0) + 14} textAnchor="middle">
                {t < 0 ? `−${-t}` : t}
              </text>
              <text className="bub-gz-num" x={toX(0) - 6} y={toY(t) + 3.5} textAnchor="end">
                {t < 0 ? `−${-t}` : t}
              </text>
            </g>
          ))}
          {curve && (
            <g clipPath={`url(#bub-gz-clip-p-${task.a}-${task.d}-${task.e})`} aria-hidden="true">
              <path className="bub-gz-line" d={curve} fill="none" />
            </g>
          )}
          <g className="bub-gz-cursor" data-on={here || undefined} aria-hidden="true">
            <circle cx={toX(cursor.x)} cy={toY(cursor.y)} r={GRID_CELL * 0.42} />
          </g>
          {points.map((pt, i) => (
            <g key={`${pt.x}|${pt.y}`} className="bub-gz-point" data-state={pointOk(task, pt, i) ? 'ok' : 'bad'} aria-hidden="true">
              <circle cx={toX(pt.x)} cy={toY(pt.y)} r={7} />
              <text x={toX(pt.x) + 10} y={toY(pt.y) - 9}>
                {i === 0 ? 'A' : 'B'}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div className="bub-gz-pad" role="group" aria-label="Zeiger bewegen">
        <button type="button" className="bub-game-button bub-gz-btn bub-gz-up" disabled={disabled || cursor.y >= LINE_RANGE} onClick={() => move(0, 1)} aria-label="Zeiger nach oben">
          ▲
        </button>
        <button type="button" className="bub-game-button bub-gz-btn bub-gz-left" disabled={disabled || cursor.x <= -LINE_RANGE} onClick={() => move(-1, 0)} aria-label="Zeiger nach links">
          ◀
        </button>
        <button type="button" className="bub-game-button bub-game-primary bub-gz-btn bub-gz-set" disabled={disabled} onClick={() => place(cursor)} aria-label={here ? `Punkt ${gridPointText(cursor)} entfernen` : `Punkt ${gridPointText(cursor)} setzen`}>
          {here ? 'Punkt weg' : 'Punkt setzen'}
          <span className="bub-gz-pos">{gridPointText(cursor)}</span>
        </button>
        <button type="button" className="bub-game-button bub-gz-btn bub-gz-right" disabled={disabled || cursor.x >= LINE_RANGE} onClick={() => move(1, 0)} aria-label="Zeiger nach rechts">
          ▶
        </button>
        <button type="button" className="bub-game-button bub-gz-btn bub-gz-down" disabled={disabled || cursor.y <= -LINE_RANGE} onClick={() => move(0, -1)} aria-label="Zeiger nach unten">
          ▼
        </button>
      </div>
      <p className="bub-gz-message" role="status" aria-live="polite" data-kind={points.some((pt, i) => !pointOk(task, pt, i)) ? 'hint' : 'info'}>
        {message}
      </p>
      <div className="bub-gz-actions">
        <button type="button" className="bub-game-button" disabled={disabled || points.length === 0} onClick={() => setPoints([])} aria-label="Alle Punkte entfernen">
          Zurücksetzen
        </button>
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !canSubmit} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
