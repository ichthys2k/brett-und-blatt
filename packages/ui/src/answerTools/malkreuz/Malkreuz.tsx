import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { checkCrossCell, readCrossNumber, type CrossAnswerTool } from '@brett-und-blatt/engine';
import { useInputIntent } from '../../input/InputContext';
import type { AnswerToolProps } from '../types';
import { allCellsOk, cleanCellInput, crossMessage, emptyGrid, neighbourCell, nextOpenCell, type CrossGrid } from './crossModel';

/*
 * Malkreuz (#1779): das Antwort-Werkzeug `malkreuz`. Die Faktoren stehen in Stellenwerte zerlegt oben (Spalten) und links (Zeilen); das Kind
 * trägt in jedem Feld das Teilprodukt ein. Enter oder „Felder prüfen“ prüft die Felder: Richtige werden gesperrt, bei falschen steht ein
 * Hinweis auf den wahrscheinlichen Denkfehler da (ohne die Lösung). Erst wenn alle Felder stimmen, öffnet sich die Summe; die Summe ist die
 * Antwort und mit „Abgeben“ endgültig. Steuerkreuz und Pfeiltasten wechseln zwischen den Feldern.
 */

export interface MalkreuzProps extends AnswerToolProps {
  /** Beim Einbau den Fokus aufs erste Feld setzen (Standard: ja). */
  autoFocus?: boolean;
}

export function Malkreuz(props: MalkreuzProps) {
  // Nur für Aufgaben dieses Werkzeugs (das Register ruft es nur dafür).
  return props.tool.kind === 'malkreuz' ? <Cross {...props} tool={props.tool} /> : null;
}

function Cross({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<MalkreuzProps, 'tool'> & { tool: CrossAnswerTool }) {
  const task = tool.task;
  const [grid, setGrid] = useState<CrossGrid>(() => emptyGrid(task));
  const [sum, setSum] = useState('');
  const cellRefs = useRef(new Map<string, HTMLInputElement>());
  const sumRef = useRef<HTMLInputElement>(null);
  const sent = useRef(false);
  const sumPhase = allCellsOk(grid);
  // Sobald alle Felder stimmen, geht der Fokus in die Summe.
  useEffect(() => {
    if (sumPhase) sumRef.current?.focus({ preventScroll: true });
  }, [sumPhase]);

  const focusCell = (r: number, c: number) => cellRefs.current.get(`${r}-${c}`)?.focus({ preventScroll: true });
  useEffect(() => {
    if (autoFocus) focusCell(0, 0);
  }, [autoFocus]);

  const setText = (r: number, c: number, text: string) => {
    if (disabled) return;
    setGrid((g) => g.map((row, i) => row.map((cell, j) => (i === r && j === c && cell.status !== 'ok' ? { text: cleanCellInput(text), status: 'open' as const, hint: '' } : cell))));
  };

  /** Prüft ein Feld (oder alle ausgefüllten) und springt bei Erfolg zum nächsten offenen. */
  const check = (only?: [number, number]) => {
    if (disabled) return;
    const next = grid.map((row, r) =>
      row.map((cell, c) => {
        if (cell.status === 'ok' || cell.text === '' || (only && (only[0] !== r || only[1] !== c))) return cell;
        const res = checkCrossCell(task, r, c, cell.text);
        return res.ok ? { ...cell, status: 'ok' as const, hint: '' } : { ...cell, status: 'bad' as const, hint: res.hint };
      }),
    );
    setGrid(next);
    if (!allCellsOk(next) && only && next[only[0]]![only[1]]!.status === 'ok') {
      const target = nextOpenCell(next, only[0], only[1]);
      if (target) setTimeout(() => focusCell(target[0], target[1]), 0);
    }
  };

  const submit = () => {
    if (disabled || sent.current || !sumPhase || readCrossNumber(sum) === null) return;
    sent.current = true;
    onSubmit(String(readCrossNumber(sum)));
  };

  const onCellKey = (e: KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      check([r, c]);
    }
  };

  // Steuerkreuz: von Feld zu Feld, solange ein Feld den Fokus hat.
  useInputIntent((intent) => {
    if (intent !== 'up' && intent !== 'down' && intent !== 'left' && intent !== 'right') return false;
    const active = document.activeElement;
    for (const [key, el] of cellRefs.current) {
      if (el !== active) continue;
      const [r, c] = key.split('-').map(Number) as [number, number];
      const target = neighbourCell(grid, r, c, intent);
      if (!target) return false;
      focusCell(target[0], target[1]);
      return true;
    }
    return false;
  });

  const hasText = grid.some((row) => row.some((cell) => cell.status !== 'ok' && cell.text !== ''));
  const message = crossMessage(task, grid, sumPhase);
  return (
    <div className="bub-mk" aria-label={`Malkreuz für ${task.a} mal ${task.b}`}>
      <div className="bub-mk-board" style={{ gridTemplateColumns: `3.4rem repeat(${task.cols.length}, minmax(0, 1fr))` }} role="group" aria-label="Malkreuz">
        <span className="bub-mk-corner" aria-hidden="true">
          ·
        </span>
        {task.cols.map((q, c) => (
          <span key={`h${c}`} className="bub-mk-head bub-mk-top" aria-label={`Spalte ${q}`}>
            {q}
          </span>
        ))}
        {task.rows.map((p, r) => [
          <span key={`l${r}`} className="bub-mk-head bub-mk-left" aria-label={`Zeile ${p}`}>
            {p}
          </span>,
          ...task.cols.map((q, c) => {
            const cell = grid[r]![c]!;
            return (
              <input
                key={`c${r}-${c}`}
                ref={(el) => {
                  if (el) cellRefs.current.set(`${r}-${c}`, el);
                  else cellRefs.current.delete(`${r}-${c}`);
                }}
                className="bub-mk-cell"
                data-status={cell.status}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                value={cell.text}
                readOnly={cell.status === 'ok'}
                disabled={disabled}
                aria-label={`Teilprodukt ${p} mal ${q}`}
                aria-invalid={cell.status === 'bad' || undefined}
                onChange={(e) => setText(r, c, e.target.value)}
                onKeyDown={(e) => onCellKey(e, r, c)}
              />
            );
          }),
        ])}
      </div>
      <div className="bub-mk-sum" data-ready={sumPhase || undefined}>
        <label htmlFor="bub-mk-sum-input">Summe aller Felder</label>
        <input
          id="bub-mk-sum-input"
          ref={sumRef}
          className="bub-mk-cell bub-mk-sum-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={sum}
          disabled={disabled || !sumPhase}
          aria-label={`Summe: ${task.a} mal ${task.b}`}
          onChange={(e) => {
            setSum(cleanCellInput(e.target.value));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              submit();
            }
          }}
        />
      </div>
      <p className="bub-mk-message" role="status" aria-live="polite" data-kind={grid.flat().some((c) => c.status === 'bad') ? 'hint' : 'info'}>
        {message}
      </p>
      <div className="bub-mk-actions">
        {!sumPhase && (
          <button type="button" className="bub-game-button" disabled={disabled || !hasText} onClick={() => check()}>
            Felder prüfen
          </button>
        )}
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || !sumPhase || readCrossNumber(sum) === null} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
