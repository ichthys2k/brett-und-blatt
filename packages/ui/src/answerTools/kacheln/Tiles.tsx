import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  addBoth,
  addTile,
  boardTerm,
  canDivide,
  cancelAll,
  cancelPair,
  divideGroups,
  fillCell,
  flipAll,
  flipTile,
  isZeroPair,
  mathToPlain,
  rectLayout,
  removeTile,
  segmentLabel,
  tileAt,
  tileName,
  tileStart,
  tileStatus,
  tileSubmitText,
  tileTaskText,
  TILE_KINDS,
  zeroPairs,
  zeroPairCount,
  type Tile,
  type TileBoard,
  type TileKind,
  type TilesAnswerTool,
} from '@brett-und-blatt/engine';
import { MathText } from '../../math/MathText';
import type { AnswerToolProps } from '../types';

/*
 * Algebra-Kacheln (#1972): das Antwort-Werkzeug `kacheln`. Eine Ablage mit x²-Quadraten, x-Streifen und Einsen, jeweils positiv (Farbe, ohne
 * Muster) oder negativ (rot, schräg gestreift und mit Minuszeichen – nie nur Farbe). Kacheln legen, antippen (auswählen), umdrehen, entfernen;
 * tippt man nacheinander eine positive und eine negative Kachel gleicher Art an, heben sie sich als Nullpaar auf (Animation). Beim Ausmultiplizieren
 * füllt man ein Rechteck, dessen Seiten die Faktoren sind; bei der Gleichung liegen zwei Seiten auf der Ablage. „Abgeben“ gibt die abgelesene Zahl
 * ab; geprüft wird sie von der Aufgabe wie jede getippte Antwort.
 */

export interface TilesProps extends AnswerToolProps {
  autoFocus?: boolean;
}

export function Tiles(props: TilesProps) {
  return props.tool.kind === 'kacheln' ? <TileWorkspace {...props} tool={props.tool} /> : null;
}

const KIND_LABEL: Readonly<Record<TileKind, string>> = { xx: 'x²', x: 'x', one: '1' };
const VANISH_MS = 380;

function TileFace({ kind, neg }: { kind: TileKind; neg: boolean }) {
  return (
    <span className="bub-ak-face" data-kind={kind} data-neg={neg || undefined} aria-hidden="true">
      {neg ? '−' : ''}
      {KIND_LABEL[kind]}
    </span>
  );
}

const sorted = (tiles: readonly Tile[]): Tile[] => [...tiles].sort((a, b) => TILE_KINDS.indexOf(a.kind) - TILE_KINDS.indexOf(b.kind) || Number(a.neg) - Number(b.neg) || a.id - b.id);

function TileWorkspace({ tool, onSubmit, disabled = false, autoFocus = true }: Omit<TilesProps, 'tool'> & { tool: TilesAnswerTool }) {
  const task = tool.task;
  const [board, setBoard] = useState<TileBoard>(() => tileStart(task));
  const [history, setHistory] = useState<TileBoard[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [pick, setPick] = useState<{ kind: TileKind; neg: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [vanishing, setVanishing] = useState<ReadonlySet<number>>(new Set());
  const rootRef = useRef<HTMLDivElement>(null);
  const sent = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = vanishing.size > 0;
  const status = tileStatus(task, board);

  useEffect(() => {
    if (autoFocus) rootRef.current?.focus({ preventScroll: true });
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [autoFocus]);

  const commit = useCallback(
    (next: TileBoard) => {
      setHistory((h) => [...h, board]);
      setBoard(next);
      setNote('');
    },
    [board],
  );

  /** Löst Nullpaare mit kurzer Animation auf. */
  const vanish = (ids: number[], next: TileBoard) => {
    setSelected(null);
    setVanishing(new Set(ids));
    timer.current = setTimeout(() => {
      setVanishing(new Set());
      commit(next);
    }, VANISH_MS);
  };

  const lay = (kind: TileKind, neg: boolean) => {
    if (disabled || busy) return;
    if (task.mode === 'ausmultiplizieren') {
      setPick((p) => (p && p.kind === kind && p.neg === neg ? null : { kind, neg }));
      setNote('');
      return;
    }
    const next = task.mode === 'gleichung' ? addBoth(board, kind, neg) : addTile(board, kind, neg);
    if (!next) setNote('Die Ablage ist voll. Nimm eine Kachel weg.');
    else commit(next);
  };

  const tapTile = (t: Tile) => {
    if (disabled || busy) return;
    if (selected === t.id) return setSelected(null);
    if (selected !== null && isZeroPair(board, selected, t.id)) return vanish([selected, t.id], cancelPair(board, selected, t.id)!);
    setSelected(t.id);
    setNote('');
  };

  const tapCell = (row: number, col: number) => {
    if (disabled || busy) return;
    if (!pick) return setNote('Wähle zuerst unten eine Kachel.');
    const result = fillCell(task, board, row, col, pick.kind, pick.neg);
    if (typeof result === 'string') setNote(result);
    else commit(result);
  };

  const allPairs = () => {
    const pairs = zeroPairs(board);
    if (pairs.length) vanish(pairs.flat(), cancelAll(board));
  };
  const undo = () => {
    if (disabled || busy || !history.length) return;
    setBoard(history[history.length - 1]!);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
    setNote('');
  };
  const flipSelected = () => selected !== null && commit(flipTile(board, selected));
  const dropSelected = () => {
    if (selected === null) return;
    commit(removeTile(board, selected));
    setSelected(null);
  };
  const divide = () => {
    const next = divideGroups(board);
    if (next) commit(next);
    else setNote(canDivide(board).reason ?? '');
  };
  const submit = () => {
    if (disabled || sent.current || !status.ready) return;
    sent.current = true;
    onSubmit(tileSubmitText(task, board));
  };

  const selectedTile = board.tiles.find((t) => t.id === selected);
  const pairs = zeroPairCount(board);

  const tileButton = (t: Tile, cellClass?: string) => (
    <button
      key={t.id}
      type="button"
      className={`bub-ak-tile${cellClass ? ` ${cellClass}` : ''}`}
      data-kind={t.kind}
      data-selected={selected === t.id || undefined}
      data-vanish={vanishing.has(t.id) || undefined}
      aria-pressed={selected === t.id}
      aria-label={`${tileName(t.kind, t.neg)}${selected === t.id ? ', ausgewählt' : ''}`}
      disabled={disabled}
      onClick={() => tapTile(t)}
    >
      <TileFace kind={t.kind} neg={t.neg} />
    </button>
  );

  const layout = task.mode === 'ausmultiplizieren' ? rectLayout(task) : null;
  const seg = (u: boolean) => (u ? 'var(--ak-u)' : 'var(--ak-l)');
  // Viele x-Streifen im Rechteck: Streifen kürzer (aber nie unter 44 px), damit es auf das Handy passt
  const stripLen = layout
    ? Math.max(44, Math.min(76, ...[layout.cols, layout.rows].map((side, i) => Math.floor(((i === 0 ? 250 : 340) - side.filter((v) => v.unit).length * 44) / Math.max(1, side.filter((v) => !v.unit).length)))))
    : 76;

  return (
    <div ref={rootRef} className="bub-ak" tabIndex={-1} aria-label="Algebra-Kacheln">
      <p className="bub-ak-task">
        {task.mode === 'gleichung' ? 'Löse mit Kacheln: ' : task.mode === 'ausmultiplizieren' ? 'Multipliziere aus: ' : 'Lege und fasse zusammen: '}
        <strong>
          <MathText text={tileTaskText(task)} />
        </strong>
      </p>

      {layout ? (
        <div className="bub-ak-rect-wrap">
          <div className="bub-ak-rect" role="group" aria-label={`Rechteck mit den Seiten ${mathToPlain(tileTaskText(task))}`} style={{ '--ak-l': `${stripLen}px`, gridTemplateColumns: `var(--ak-u) ${layout.cols.map((c) => seg(c.unit)).join(' ')}`, gridTemplateRows: `1.7rem ${layout.rows.map((r) => seg(r.unit)).join(' ')}` } as CSSProperties}>
            <span />
            {layout.cols.map((c, i) => (
              <span key={`c${i}`} className="bub-ak-side" data-neg={c.neg || undefined} aria-hidden="true">
                {segmentLabel(c)}
              </span>
            ))}
            {layout.rows.map((r, ri) => [
              <span key={`r${ri}`} className="bub-ak-side" data-neg={r.neg || undefined} aria-hidden="true">
                {segmentLabel(r)}
              </span>,
              ...layout.cols.map((_, ci) => {
                const t = tileAt(board, ri, ci);
                if (t) return tileButton(t, 'bub-ak-cell');
                const done = board.done?.includes(`${ri},${ci}`);
                return (
                  <button key={`f${ri}-${ci}`} type="button" className="bub-ak-slot" data-done={done || undefined} disabled={disabled || !!done} aria-label={done ? `Feld ${ri + 1}, ${ci + 1}: Nullpaar aufgelöst` : `Feld Zeile ${ri + 1}, Spalte ${ci + 1}: leer, Kachel hinlegen`} onClick={() => tapCell(ri, ci)}>
                    {done ? '·' : ''}
                  </button>
                );
              }),
            ])}
          </div>
        </div>
      ) : (
        <div className="bub-ak-sides" data-two={task.mode === 'gleichung' || undefined}>
          {(task.mode === 'gleichung' ? ([0, 1] as const) : ([0] as const)).map((side) => (
            <div key={side} className="bub-ak-side-wrap">
              {task.mode === 'gleichung' && <span className="bub-ak-cap">{side === 0 ? 'Links' : 'Rechts'}</span>}
              <div className="bub-ak-area" role="group" aria-label={task.mode === 'gleichung' ? (side === 0 ? 'Linke Seite' : 'Rechte Seite') : 'Ablage'} data-empty={!board.tiles.some((t) => t.side === side) || undefined}>
                {sorted(board.tiles.filter((t) => t.side === side)).map((t) => tileButton(t))}
                {!board.tiles.some((t) => t.side === side) && <span className="bub-ak-hint">leer</span>}
              </div>
              {task.mode === 'gleichung' && side === 0 && (
                <span className="bub-ak-eq" aria-hidden="true">
                  =
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="bub-ak-term" aria-live="polite">
        {task.mode === 'gleichung' ? (
          <>
            Links: <strong>{boardTerm(board, 0)}</strong> · Rechts: <strong>{boardTerm(board, 1)}</strong>
            {board.quotient && <> · x = <strong>{tileSubmitText(task, board)}</strong></>}
          </>
        ) : (
          <>
            Auf der Ablage: <strong>{boardTerm(board)}</strong>
          </>
        )}
      </p>
      <p className="bub-ak-message" role="status" aria-live="polite" data-ready={status.ready || undefined}>
        {note || status.message}
      </p>

      {!board.quotient && (
        <div className="bub-ak-tray" role="group" aria-label={task.mode === 'gleichung' ? 'Auf beiden Seiten dazulegen' : task.mode === 'ausmultiplizieren' ? 'Kachel wählen' : 'Kacheln legen'}>
          {([false, true] as const).flatMap((neg) => [
            neg ? <span key="break" className="bub-ak-break" aria-hidden="true" /> : null,
            ...TILE_KINDS.map((kind) => (
              <button
                key={`${kind}${neg}`}
                type="button"
                className="bub-ak-tile bub-ak-supply"
                data-kind={kind}
                aria-pressed={task.mode === 'ausmultiplizieren' ? pick?.kind === kind && pick.neg === neg : undefined}
                data-selected={(task.mode === 'ausmultiplizieren' && pick?.kind === kind && pick.neg === neg) || undefined}
                disabled={disabled}
                aria-label={`${tileName(kind, neg)} ${task.mode === 'ausmultiplizieren' ? 'wählen' : task.mode === 'gleichung' ? 'auf beiden Seiten dazulegen' : 'dazulegen'}`}
                onClick={() => lay(kind, neg)}
              >
                <TileFace kind={kind} neg={neg} />
              </button>
            )),
          ])}
        </div>
      )}

      <div className="bub-ak-actions">
        <button type="button" className="bub-game-button" disabled={disabled || busy || !history.length} aria-label="Zurück" onClick={undo}>
          Zurück
        </button>
        {(task.mode === 'zusammenfassen' || task.mode === 'quadratisch') && (
          <button type="button" className="bub-game-button" disabled={disabled || busy || !selectedTile || !!selectedTile.cell} aria-label="Umdrehen" onClick={flipSelected}>
            Umdrehen
          </button>
        )}
        <button type="button" className="bub-game-button" disabled={disabled || busy || selected === null || task.mode === 'gleichung'} aria-label="Wegnehmen" onClick={dropSelected}>
          Wegnehmen
        </button>
        <button type="button" className="bub-game-button" disabled={disabled || busy || pairs === 0} aria-label="Nullpaare entfernen" onClick={allPairs}>
          Nullpaare entfernen
        </button>
        {task.mode === 'gleichung' && (
          <>
            <button type="button" className="bub-game-button" disabled={disabled || busy || board.tiles.length === 0 || !!board.quotient} aria-label="Beide Seiten umdrehen" onClick={() => commit(flipAll(board))}>
              Beide Seiten umdrehen
            </button>
            <button type="button" className="bub-game-button" disabled={disabled || busy || !canDivide(board).ok} aria-label="In Gruppen teilen" onClick={divide}>
              In Gruppen teilen
            </button>
          </>
        )}
        <button type="button" className="bub-game-button bub-game-primary" disabled={disabled || busy || !status.ready} onClick={submit}>
          Abgeben
        </button>
      </div>
    </div>
  );
}
