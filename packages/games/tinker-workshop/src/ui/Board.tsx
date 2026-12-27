/**
 * Das Brett. Ein Finger zieht Bahnen, ein zweiter bricht ab. Wer nicht ziehen will, tippt Anfang und
 * Ziel an. Mit dem Steuerkreuz setzt A den Anfang, die Richtungen ziehen, A baut.
 */
import { BUILDING, BUILDINGS, defaultRecipe, laneDir, neighbour, RECIPES, WARES, type BuildingKey, type Dir } from '@brett-und-blatt/fabrik';
import { askConfirm, FitBox, GridBoard, useElementSize, useInputIntent, useInputSource, type BoardProps } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { diagnose, missingInputs } from '../bottleneck';
import { CHAPTERS, markFail, markSkipped, maySkip, nextStep, stepNumber, stepText } from '../course';
import { cellName, describeMove, DIRECTIONS } from '../describe';
import { dragPath, extendPath, placeAt, planBelt, shortestPath } from '../path';
import { currentCounts } from '../playback';
import { HEIGHT, PUZZLES, puzzleOf, WIDTH } from '../puzzles';
import { createRunSite, usedCells, type TinkerMove, type TinkerState } from '../rules';
import { courseDone, onward, puzzlePath } from './course';
import { cellOf, Finger, geometry, Ghost, Mark, Missing, Scene, spotOf, turnDir } from './Scene';
import { RouterIcon, WareIcon } from './icons';
import { countText, ResultCard, useRunning, Wares } from './run';
import { addTry, readCourse, writeCourse } from './tries';

/** `sorter:<Ware>`: Sortierweiche, die diese Ware geradeaus fahren lässt. */
type Tool = 'belt' | 'remove' | BuildingKey | `sorter:${number}`;
const partOf = (tool: Exclude<Tool, 'belt' | 'remove'>): BuildingKey => (tool.startsWith('sorter:') ? 'sorter' : tool as BuildingKey);
const sortOf = (tool: Tool): number | undefined => (tool.startsWith('sorter:') ? Number(tool.slice(7)) : undefined);
interface Drag { id: number; moved: boolean; path: readonly number[]; cells: Set<number> }
interface Loupe { cell: number; x: number; y: number }

const LOUPE = 112;
const BUILD_HOW = {
  pointer: 'So bauen? Tippe noch einmal auf das Ende.', gamepad: 'Mit A bauen, mit B verwerfen.', keyboard: 'Mit Enter bauen, mit Esc verwerfen.',
} as const;
const INTENT_DIR: Partial<Record<string, Dir>> = { right: 0, down: 1, left: 2, up: 3 };

/** Woran es nach einem Lauf noch fehlt, aus der letzten gerechneten Minute. */
function runText(view: TinkerState): string | null {
  if (!view.run) return null;
  if (view.run.solved) return `Geschafft mit ${usedCells(view)} Feldern! Tippe auf „Weiter“ oder baue noch sparsamer.`;
  return `Noch nicht geschafft. Je Minute kommt an: ${countText(view, view.run.minutes[view.run.minutes.length - 1]!)}.`;
}

export function Board({ view, legalMoves, onMove, hint, practice }: BoardProps<TinkerState, TinkerMove>) {
  const puzzle = puzzleOf(view.puzzle);
  const [sizeRef, size] = useElementSize<HTMLDivElement>();
  const wide = size.width > size.height;
  const g = geometry(wide && size.height < 520);
  const site = useMemo(() => createRunSite(view), [view]);
  const playable = legalMoves.length > 0;
  const { inputSource } = useInputSource();

  const [tool, setTool] = useState<Tool>('belt');
  /** Überstrichene Felder einer Bahn, die noch nicht gebaut ist. */
  const [draft, setDraft] = useState<readonly number[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [sweep, setSweep] = useState<readonly number[]>([]);
  const [loupe, setLoupe] = useState<Loupe | null>(null);
  const [dragging, setDragging] = useState(false);
  const board = useRef<HTMLDivElement | null>(null);
  const source = useRef(inputSource);
  source.current = inputSource;
  /**
   * Mit Controller oder Tastatur beginnt jeder Auftrag mit dem Fokus auf der Quelle: Bei nur einem Platz setzt der
   * Spieltisch keinen. Als Ref-Rückruf, weil `FitBox` das Brett erst nach dem Messen zeichnet.
   */
  const boardRef = useCallback((node: HTMLDivElement | null) => {
    board.current = node;
    if (!node) return;
    requestAnimationFrame(() => {
      const focused = document.activeElement;
      if (source.current === 'pointer' || (focused && focused !== document.body)) return;
      node.querySelector<HTMLElement>('[data-source]:not([disabled])')?.focus({ preventScroll: true });
    });
  }, []);
  const drag = useRef<Drag | null>(null);
  /** Nach dem Ziehen kommt noch ein Klick, der nichts auslösen darf. */
  const skipClick = useRef(false);
  const sceneId = useId();

  // ---------------------------------------------------------------- Lauf und Ergebnis
  const [phase, setPhase] = useState<'build' | 'run' | 'result'>('build');
  const active = playable && phase === 'build';
  const [showProblem, setShowProblem] = useState(false);
  const [help, setHelp] = useState(false);
  /** Nach „Laufen lassen“ kommt das Ergebnis mit der nächsten Sicht. */
  const wanted = useRef(false);
  const problem = useMemo(() => diagnose(view), [view]);
  const running = useRunning(view, phase === 'run', () => {
    // Im Einstieg bleibt das Brett frei, die Rückmeldung steht darüber.
    setPhase(practice ? 'build' : 'result');
    if (view.run?.solved && !practice) addTry(view.puzzle, { cells: usedCells(view), minutes: view.run.minutes.length });
  }, () => setPhase('build'));
  useEffect(() => {
    setShowProblem(false);
    if (!view.run) setPhase('build');
    else if (wanted.current) {
      wanted.current = false;
      setPhase('run');
      if (!view.run.solved && !practice) writeCourse(markFail(readCourse(), view.puzzle));
    }
  }, [view]);
  /** Nach „Weiter“ kommt der nächste Auftrag, sobald diese Partie beendet ist. */
  const goOn = useRef(false);
  useEffect(() => {
    if (!view.done || !goOn.current) return;
    goOn.current = false;
    window.location.hash = onward(view.puzzle).path;
  }, [view]);
  const next = (): void => {
    goOn.current = true;
    setPhase('build');
    send({ type: 'finish' });
  };
  const skip = (): void => {
    writeCourse(markSkipped(readCourse(), view.puzzle));
    const to = nextStep(readCourse(), courseDone(), view.puzzle);
    window.location.hash = to ? puzzlePath(to) : '#/neu/tinker-workshop';
  };
  const startRun = (): void => {
    reset();
    setShowProblem(false);
    if (view.run) setPhase('run');
    else {
      wanted.current = true;
      onMove({ type: 'run' });
    }
  };

  const plan = useMemo(() => (draft && draft.length > 1 ? planBelt(view, draft) : null), [view, draft]);
  const placing = tool !== 'belt' && tool !== 'remove';
  const shownMove = plan?.move ?? (placing && cursor !== null && active ? placeAt(view, partOf(tool), cursor, sortOf(tool)) : null);
  const buildHint = hint && (hint.type === 'belt' || hint.type === 'place' || hint.type === 'remove') ? hint : null;

  const missing = useMemo(() => missingInputs(site).filter(({ at }) => site.owner[at]! > puzzle.fixed.length), [site, puzzle]);
  /** Nur beim allerersten Auftrag und bis zum ersten Zug. */
  const finger = active && !practice && !draft && puzzle.id === 'first-belt' && view.moves === 0 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? puzzle.solutions[0]![0]!
    : null;
  const reset = (): void => {
    setDraft(null);
    setMessage(null);
    setSweep([]);
  };
  const stopDrag = (): void => {
    drag.current = null;
    setLoupe(null);
    setDragging(false);
    setSweep([]);
  };
  const send = (move: TinkerMove): void => {
    reset();
    onMove(move);
  };
  const isFixed = (cell: number): boolean => site.owner[cell]! > 0 && site.owner[cell]! <= puzzle.fixed.length;
  const removable = (cell: number): boolean => !isFixed(cell) && Boolean(site.owner[cell] || site.lanes[cell * 2] || site.lanes[cell * 2 + 1]);
  const sameSpot = (a: number, b: number): boolean => a === b || (site.owner[a] !== 0 && site.owner[a] === site.owner[b]);

  const build = (path: readonly number[]): void => {
    const next = planBelt(view, path);
    if (next.move && !next.reason) return send(next.move);
    // Der gültige Teil bleibt als Geisterbild stehen.
    setDraft(next.move ? path.slice(0, next.valid) : null);
    setMessage(next.reason);
  };
  const remove = (cell: number): void => {
    if (removable(cell)) send({ type: 'remove', cells: [cell] });
    else setMessage(isFixed(cell) ? 'Das gehört zum Auftrag und bleibt stehen.' : 'Hier ist nichts zum Abreißen.');
  };

  const activate = (cell: number): void => {
    if (!active) return;
    if (tool === 'remove') return remove(cell);
    if (placing) {
      const move = placeAt(view, partOf(tool), cell, sortOf(tool));
      if (move) send(move);
      else setMessage(`Hier ist kein Platz: ${BUILDINGS[BUILDING[partOf(tool)]]!.name}.`);
      return;
    }
    if (!draft) {
      const problem = planBelt(view, [cell]).reason;
      setMessage(problem);
      if (!problem) setDraft([cell]);
      return;
    }
    if (sameSpot(cell, draft[draft.length - 1]!)) {
      if (draft.length > 1) build(draft);
      else reset();
      return;
    }
    const path = shortestPath(view, draft[0]!, cell);
    if (path) setDraft(path);
    setMessage(path ? null : 'Da führt kein freier Weg hin.');
  };

  // ---------------------------------------------------------------- Finger und Maus

  /** Lage des Zeigers in Feldern des Bretts. */
  const pointAt = (event: PointerEvent): { x: number; y: number; cell: number; left: number; top: number } => {
    const box = board.current!.getBoundingClientRect();
    const left = event.clientX - box.left;
    const top = event.clientY - box.top;
    const u = Math.min(g.cols - 0.01, Math.max(0, (left / box.width) * g.cols));
    const v = Math.min(g.rows - 0.01, Math.max(0, (top / box.height) * g.rows));
    const [x, y] = g.turned ? [v, u] : [u, v];
    return { x, y, cell: Math.floor(y) * WIDTH + Math.floor(x), left, top };
  };
  const down = (event: PointerEvent): void => {
    skipClick.current = false;
    if (!active || event.button !== 0) return;
    if (drag.current) {
      // Zweiter Finger: abbrechen.
      stopDrag();
      reset();
      skipClick.current = true;
      return;
    }
    const { cell } = pointAt(event);
    const goOn = tool === 'belt' && draft && draft.length > 1 && draft[draft.length - 1] === cell;
    drag.current = { id: event.pointerId, moved: false, path: goOn ? draft : [cell], cells: new Set([cell]) };
  };
  const move = (event: PointerEvent): void => {
    const point = pointAt(event);
    const now = drag.current;
    if (!now) {
      if (event.pointerType === 'mouse' && cursor !== point.cell) setCursor(point.cell);
      return;
    }
    if (now.id !== event.pointerId) return;
    if (!now.moved) {
      if (now.cells.has(point.cell)) return;
      now.moved = true;
      skipClick.current = true;
      setDragging(true);
      setMessage(null);
      board.current!.setPointerCapture(event.pointerId);
    }
    if (tool === 'belt') {
      const path = dragPath(now.path, point.x, point.y);
      if (path !== now.path || !draft) {
        now.path = path;
        setDraft(path);
      }
    } else if (tool === 'remove') {
      now.cells.add(point.cell);
      setSweep([...now.cells].filter(removable));
    } else setCursor(point.cell);
    if (event.pointerType !== 'mouse') {
      const cell = tool === 'belt' ? now.path[now.path.length - 1]! : point.cell;
      setLoupe({ cell, x: point.left, y: point.top });
    }
  };
  const up = (event: PointerEvent): void => {
    const now = drag.current;
    if (!now || now.id !== event.pointerId) return;
    stopDrag();
    if (!now.moved) return;
    if (tool === 'belt') {
      if (now.path.length > 1) build(now.path);
      else reset();
    } else if (tool === 'remove') {
      const cells = [...now.cells].filter(removable);
      if (cells.length > 0) send({ type: 'remove', cells });
    } else activate(pointAt(event).cell);
  };

  // ---------------------------------------------------------------- Steuerkreuz und Tasten

  useInputIntent((intent) => {
    if (intent === 'cancel' && phase !== 'build') {
      setPhase('build');
      return true;
    }
    const focused = document.activeElement;
    if (!active || !board.current?.contains(focused)) return false;
    if (intent === 'cancel' && (draft || drag.current)) {
      stopDrag();
      reset();
      return true;
    }
    const shown = INTENT_DIR[intent];
    if (shown === undefined || !draft) return false;
    const next = neighbour(draft[draft.length - 1]!, turnDir(g, shown), WIDTH, HEIGHT);
    if (next < 0) return true;
    const [col, row] = spotOf(g, next);
    board.current.querySelector<HTMLButtonElement>(`[data-grid-col="${col}"][data-grid-row="${row}"]`)?.focus();
    setDraft(extendPath(draft, next));
    setMessage(null);
    return true;
  }, 6);
  const keyDown = (event: KeyboardEvent): void => {
    if (!active) return;
    if (event.key === 'Delete' && cursor !== null) remove(cursor);
    else if (event.key === 'z' && (event.ctrlKey || event.metaKey) && view.history.length > 0) send({ type: 'undo' });
    else return;
    event.preventDefault();
  };

  // ---------------------------------------------------------------- Texte

  const cellLabel = (cell: number): string => {
    const building = site.buildings.get(site.owner[cell]!);
    const lane = site.lanes[cell * 2]!;
    const what = building
      ? building.type.name + (building.filter >= 0 ? ` für ${WARES[building.filter]!.name}` : '')
      : site.blocked[cell] ? 'gesperrt'
        : site.lanes[cell * 2 + 1] ? `Brücke ${DIRECTIONS[laneDir(site.lanes[cell * 2 + 1]!)]}, darunter Bahn ${DIRECTIONS[laneDir(lane || 1)]}`
          : lane ? `Bahn ${DIRECTIONS[laneDir(lane)]}` : 'leer';
    return `${cellName(cell)}: ${what}${draft?.includes(cell) ? ', auf dem neuen Weg' : ''}`;
  };
  const draftText = draft
    ? draft.length === 1
      ? 'Der Anfang steht. Wohin soll die Bahn?'
      : plan?.reason ?? (dragging ? 'Loslassen baut.' : BUILD_HOW[inputSource])
    : null;
  const text = running
    ? `Minute ${Math.min(view.run!.minutes.length, running.play.minutes.length + 1)}: ${countText(view, currentCounts(running.play))}`
    : message ?? draftText ?? (hint ? `Tipp: ${describeMove(view, hint)}.` : null)
      ?? (help ? puzzle.help : null) ?? (showProblem ? problem?.text : null) ?? runText(view) ?? puzzle.task;

  const finish = async (): Promise<void> => {
    if (view.run?.solved) {
      if (practice) return send({ type: 'finish' });
      addTry(view.puzzle, { cells: usedCells(view), minutes: view.run.minutes.length });
      return next();
    }
    if (await askConfirm({ title: 'Schon aufhören?', text: 'Der Auftrag ist noch nicht geschafft.', action: 'Aufhören', cancel: 'Weiter tüfteln' })) send({ type: 'finish' });
  };
  const tools: { id: Tool; label: string; name?: string }[] = [
    { id: 'belt', label: 'Bahn' },
    ...puzzle.parts.flatMap((part): { id: Tool; label: string; name?: string }[] => {
      if (part === 'sorter') return puzzle.sorts!.map((ware) => ({ id: `sorter:${ware}`, label: `${WARES[ware]!.name} →`, name: `Sortierweiche: ${WARES[ware]!.name} fährt geradeaus` }));
      return [part === 'merger' ? { id: part, label: 'Zusammen', name: 'Zusammenführung' } : { id: part, label: BUILDINGS[BUILDING[part]]!.name }];
    }),
    // Im Einstieg wird nichts abgerissen.
    ...(practice ? [] : [{ id: 'remove' as const, label: 'Abreißen' }]),
  ];
  const wrong = draft && plan?.reason ? draft.slice(plan.valid) : [];
  const [loupeCol, loupeRow] = loupe ? spotOf(g, loupe.cell) : [0, 0];

  return (
    <div className="tuw-wrap" ref={sizeRef} data-wide={wide || undefined} data-practice={practice || undefined}>
      <div className="tuw-info">
        {!practice && (
          <span className="tuw-step" role="img" aria-label={`${stepText(puzzle.id)}, Kapitel ${puzzle.chapter}: ${CHAPTERS[puzzle.chapter - 1]}`}>
            <span>Auftrag</span>
            <b>{stepNumber(puzzle.id)}/{PUZZLES.length}</b>
            <span>Kapitel {puzzle.chapter}</span>
          </span>
        )}
        <p role={running ? undefined : 'status'}>{text}</p>
        {draft && draft.length > 1 && !dragging && plan?.move && (
          <button type="button" className="bub-game-button bub-game-button-primary" onClick={() => (plan.reason ? send(plan.move!) : build(draft))}>Bauen</button>
        )}
        {draft && !dragging && (
          <button type="button" className="bub-game-button bub-game-button-icon" aria-label="Bahn verwerfen" onClick={reset}>✕</button>
        )}
        {!running && !draft && !practice && (
          <button type="button" className="bub-game-button bub-game-button-icon" aria-label="Hilfe" aria-pressed={help} onClick={() => setHelp(!help)}>?</button>
        )}
        {!draft && buildHint && (
          <button type="button" className="bub-game-button" onClick={() => send(buildHint)}>Tipp bauen</button>
        )}
      </div>
      <div className="tuw-stage">
        <FitBox ratio={g.cols / g.rows}>
          <div
            ref={boardRef}
            className="tuw-board"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => { stopDrag(); reset(); }}
            onPointerLeave={() => { if (!drag.current) setCursor(null); }}
            onFocus={(event) => {
              const { gridCol, gridRow } = (event.target as HTMLElement).dataset;
              if (gridCol) setCursor(cellOf(g, Number(gridCol), Number(gridRow)));
            }}
            onBlur={() => setCursor(null)}
            onClickCapture={(event) => {
              // Tastatur und Controller klicken ohne Zeiger (`detail` 0), das gilt immer.
              if (!skipClick.current || event.detail === 0) return;
              skipClick.current = false;
              event.stopPropagation();
            }}
            onKeyDown={keyDown}
            onContextMenu={(event) => event.preventDefault()}
          >
            <svg className="tuw-scene" viewBox={`0 0 ${g.cols * 10} ${g.rows * 10}`} aria-hidden="true">
              <g id={sceneId}>
                <Scene g={g} site={site} view={view} puzzle={puzzle} />
                {!draft && buildHint && <Ghost g={g} move={buildHint} />}
                {shownMove && <Ghost g={g} move={shownMove} />}
                {!running && missing.map((m) => <Missing key={m.at} g={g} {...m} />)}
                {finger && <Finger g={g} move={finger} />}
                {draft && <Mark g={g} cell={draft[0]!} kind="anchor" />}
                {showProblem && problem && <Mark g={g} cell={problem.at} kind="wrong" />}
                {wrong.map((cell) => <Mark key={cell} g={g} cell={cell} kind="wrong" />)}
                {sweep.map((cell) => <Mark key={cell} g={g} cell={cell} kind="remove" />)}
              </g>
            </svg>
            {running && <Wares g={g} running={running} />}
            <GridBoard
              cols={g.cols}
              rows={g.rows}
              label={`${puzzle.name}, ${usedCells(view)} Felder belegt`}
              renderCell={() => null}
              isActive={() => active}
              onActivate={(col, row) => activate(cellOf(g, col, row))}
              cellLabel={(col, row) => cellLabel(cellOf(g, col, row))}
              cellClassName={() => 'tuw-cell'}
              cellProps={(col, row) => (site.owner[cellOf(g, col, row)] === 1 ? { 'data-source': true } : {})}
            />
            {loupe && (
              <svg
                className="tuw-loupe"
                aria-hidden="true"
                viewBox={`${loupeCol * 10 - 3} ${loupeRow * 10 - 3} 16 16`}
                width={LOUPE}
                height={LOUPE}
                style={loupePlace(loupe, board.current!.clientWidth)}
              >
                <use href={`#${sceneId}`} />
              </svg>
            )}
          </div>
        </FitBox>
      </div>
      {running ? (
        <>
          <div className="tuw-tools" role="group" aria-label="Tempo">
            {([1, 4] as const).map((speed) => (
              <button key={speed} type="button" className="bub-game-button" aria-pressed={running.speed === speed} onClick={() => running.setSpeed(speed)}>{speed}×</button>
            ))}
            <button type="button" className="bub-game-button" onClick={running.skip}>Sofort</button>
          </div>
          <div className="tuw-actions">
            <button type="button" className="bub-game-button" onClick={running.stop}>Weiter bauen</button>
          </div>
        </>
      ) : (
        <>
        <div className="tuw-tools" role="group" aria-label="Werkzeuge" data-many={tools.length > 6 || undefined}>
          {tools.map(({ id, label, name }) => (
            <button
              key={id}
              type="button"
              className="bub-game-button tuw-tool"
              aria-pressed={tool === id}
              aria-label={name ?? label}
              disabled={!active}
              onClick={() => { reset(); setTool(id); }}
            >
              <ToolIcon tool={id} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="tuw-actions">
          {!practice && <button type="button" className="bub-game-button" disabled={!active || view.history.length === 0} onClick={() => send({ type: 'undo' })}>Zurück</button>}
          <button type="button" className="bub-game-button bub-game-button-primary" disabled={!active} onClick={startRun}>Laufen lassen</button>
          {!practice && <button type="button" className="bub-game-button" disabled={!active} onClick={() => void finish()}>{view.run?.solved ? 'Weiter' : 'Fertig'}</button>}
        </div>
        </>
      )}
      {phase === 'result' && view.run && (
        <ResultCard
          state={view}
          problem={problem?.text ?? null}
          canFinish={playable}
          onFinish={next}
          onSkip={maySkip(readCourse(), courseDone(), view.puzzle) ? skip : undefined}
          onClose={() => setPhase('build')}
          onReplay={() => setPhase('run')}
          onShow={problem ? () => { setShowProblem(true); setPhase('build'); } : undefined}
        />
      )}
    </div>
  );
}

/** Die Lupe steht über dem Finger, ganz oben am Brett daneben. */
function loupePlace({ x, y }: Loupe, width: number): { left: number; top: number } {
  if (y >= LOUPE + 40) return { left: Math.min(width - LOUPE, Math.max(0, x - LOUPE / 2)), top: y - LOUPE - 40 };
  return { left: x < width / 2 ? x + 48 : x - LOUPE - 48, top: Math.max(0, y - LOUPE / 2) };
}

function ToolIcon({ tool }: { tool: Tool }) {
  const output = tool === 'belt' || tool === 'remove' ? undefined : sortOf(tool) ?? RECIPES[defaultRecipe(BUILDING[partOf(tool)])]?.outputs[0]?.[0];
  return (
    <svg viewBox="-5 -5 10 10" width={20} height={20} aria-hidden="true">
      {tool === 'belt' && <path className="tuw-tool-line" d="M-4 0H4M1.4-2.6 4 0 1.4 2.6" />}
      {tool === 'remove' && <path className="tuw-tool-line" d="M-3-3 3 3M3-3-3 3" />}
      {(tool === 'splitter' || tool === 'merger') && <><circle r={4.8} className="tuw-tool-disc" /><RouterIcon merge={tool === 'merger'} /></>}
      {output !== undefined && <WareIcon ware={output} x={0} y={0} size={10} />}
    </svg>
  );
}
