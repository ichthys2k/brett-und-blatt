import type { SeatId } from '@brett-und-blatt/engine';
import { arrangeLabel, GridBoard, HandSortBar, ScorePop, useElementSize, useHandOrder, useLatestEvent, useMovedFocus, usePointerDrag, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { boardMap, checkPlacement, colorOf, shapeOf, type ColorShapeMove, type ColorShapeState, type Placed, type TileId } from '../rules';
import './styles.css';

/** Farben, die sich auch bei Farbschwäche unterscheiden lassen (Okabe-Ito), zusätzlich durch die Form. */
export const COLOR_NAMES = ['Rot', 'Orange', 'Gelb', 'Grün', 'Blau', 'Lila'];
const COLOR_VALUES = ['#e8483b', '#f39b1f', '#f4e04d', '#2fb67a', '#3a8ee6', '#c06fd8'];
export const SHAPE_NAMES = ['Kreis', 'Quadrat', 'Raute', 'Stern', 'Kreuz', 'Kleeblatt'];

const SHAPE_PATHS = [
  <circle key="c" cx="50" cy="50" r="30" />,
  <rect key="q" x="22" y="22" width="56" height="56" rx="4" />,
  <path key="r" d="M50 14 L86 50 L50 86 L14 50 Z" />,
  <path key="s" d="M50 12 L60 38 L88 38 L65 55 L74 84 L50 66 L26 84 L35 55 L12 38 L40 38 Z" />,
  <path key="k" d="M38 14 H62 V38 H86 V62 H62 V86 H38 V62 H14 V38 H38 Z" />,
  <g key="b">
    <circle cx="50" cy="30" r="17" />
    <circle cx="30" cy="54" r="17" />
    <circle cx="70" cy="54" r="17" />
    <path d="M45 60 L55 60 L58 88 L42 88 Z" />
  </g>,
];

export const tileName = (tile: TileId) => `${COLOR_NAMES[colorOf(tile)]}er ${SHAPE_NAMES[shapeOf(tile)]}`;

export function Tile({ tile, className = '' }: { tile: TileId; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={`ff-tile ${className}`} aria-hidden="true">
      <rect x="2" y="2" width="96" height="96" rx="14" className="ff-tile-bg" />
      <g fill={COLOR_VALUES[colorOf(tile)]}>{SHAPE_PATHS[shapeOf(tile)]}</g>
    </svg>
  );
}

/** Sortierungen des Bänkchens: die Kennung eines Steins zählt erst nach Farbe, dann nach Form. */
const SORT_MODES = ['color', 'number'] as const;
const SORT_LABELS = { number: 'Form' };
const sortTiles = (tiles: readonly TileId[], mode: (typeof SORT_MODES)[number]) =>
  [...tiles].sort((a, b) => (mode === 'number' ? shapeOf(a) - shapeOf(b) : 0) || a - b);

/** Kleinste Feldgröße auf dem Tisch; darunter wird verschoben statt verkleinert. */
const MIN_CELL = 34;

function Board({ view, legalMoves, onMove, viewer, hint, events }: BoardProps<ColorShapeState, ColorShapeMove>) {
  // Punkte-Fähnchen über dem zuletzt gelegten Stein; volle Sechserreihen glänzen golden.
  const placedPop = useLatestEvent(events, (e) => e.type === 'placed');
  const seat = typeof viewer === 'number' ? viewer : null;
  const hand = (seat !== null ? view.hands[seat] : [])?.filter((t): t is TileId => t !== null) ?? [];
  const myTurn = legalMoves.length > 0;
  /** Planen im Vorfeld ist erlaubt, sobald es der eigene Platz ist und das Spiel läuft – auch wenn man noch nicht am Zug ist. */
  const canPlan = seat !== null && !view.over;
  const handOrder = useHandOrder<TileId, (typeof SORT_MODES)[number]>({
    storageKey: 'brett-und-blatt:color-and-shape-sortierung',
    hand,
    seat,
    modes: SORT_MODES,
    sortBy: sortTiles,
  });
  const rackRef = useRef<HTMLDivElement>(null);
  useMovedFocus(handOrder.moved, rackRef);
  const [pending, setPending] = useState<Placed[]>([]);
  const [selected, setSelected] = useState<TileId | null>(null);
  const [swapMode, setSwapMode] = useState(false);
  const [swapTiles, setSwapTiles] = useState<TileId[]>([]);
  const [lastBoard, setLastBoard] = useState(view.board);
  const [lastTurn, setLastTurn] = useState(view.turn);
  const [lastViewer, setLastViewer] = useState(viewer);
  if (lastViewer !== viewer) {
    setLastViewer(viewer);
    setLastBoard(view.board);
    setLastTurn(view.turn);
    setPending([]);
    setSelected(null);
    setSwapMode(false);
    setSwapTiles([]);
  } else if (lastBoard !== view.board || lastTurn !== view.turn) {
    setLastBoard(view.board);
    setLastTurn(view.turn);
    // Beim Zugwechsel (oder wenn der Gegner Steine gelegt hat) überlebt ein gültiger Entwurf; ein ungültiger wird verworfen.
    if (pending.length > 0) {
      const check = checkPlacement(view.board, hand, pending, boardMap(view.board));
      if (!check.ok) {
        setPending([]);
        setSelected(null);
      }
    }
    if (swapMode) {
      const validSwap = swapTiles.length > 0 && swapTiles.every((t) => hand.includes(t));
      if (!validSwap) {
        setSwapMode(false);
        setSwapTiles([]);
      }
    }
  }

  const map = useMemo(() => boardMap(view.board), [view.board]);
  const hintTiles = hint?.type === 'place' ? hint.tiles : [];
  const shown = [...view.board, ...pending, ...(pending.length === 0 ? hintTiles : [])];
  const xs = shown.map((p) => p.x);
  const ys = shown.map((p) => p.y);
  // Ein Feld Rand rundherum zum Anlegen, mindestens 7 × 7 Felder.
  let minX = Math.min(0, ...xs) - 1;
  let maxX = Math.max(0, ...xs) + 1;
  let minY = Math.min(0, ...ys) - 1;
  let maxY = Math.max(0, ...ys) + 1;
  while (maxX - minX + 1 < 7) {
    minX--;
    if (maxX - minX + 1 < 7) maxX++;
  }
  while (maxY - minY + 1 < 7) {
    minY--;
    if (maxY - minY + 1 < 7) maxY++;
  }
  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;

  const [areaRef, area] = useElementSize<HTMLDivElement>();
  const cell = Math.max(MIN_CELL, Math.min(area.width / cols, area.height / rows) || MIN_CELL);
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  }, [view.board.length]);

  const { dragState, bindDrag } = usePointerDrag<TileId>({
    threshold: 6,
    onDrop: (tile, targetId) => {
      if (!targetId || !targetId.startsWith('cell-')) return false;
      const [xStr, yStr] = targetId.slice('cell-'.length).split(',');
      const x = Number(xStr);
      const y = Number(yStr);
      if (isNaN(x) || isNaN(y)) return false;
      if (checkPlacement(view.board, hand, [...pending, { x, y, tile }], map).ok) {
        setPending([...pending, { x, y, tile }]);
        setSelected(null);
        return true;
      }
      return false;
    },
  });

  const draggedTile = dragState.isDragging && dragState.item !== null ? dragState.item : null;
  const activeTile = draggedTile ?? selected;

  const pendingAt = (x: number, y: number) => pending.find((p) => p.x === x && p.y === y);
  const check = pending.length > 0 ? checkPlacement(view.board, hand, pending, map) : null;
  const canPlaceAt = (x: number, y: number) => {
    if (!canPlan || activeTile === null || swapMode || map.has(`${x},${y}`) || pendingAt(x, y)) return false;
    return checkPlacement(view.board, hand, [...pending, { x, y, tile: activeTile }], map).ok;
  };
  const targets = new Set<string>();
  if (activeTile !== null) for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (canPlaceAt(x, y)) targets.add(`${x},${y}`);

  const tapCell = (x: number, y: number) => {
    const own = pendingAt(x, y);
    if (own) {
      setPending(pending.filter((p) => p !== own));
      return;
    }
    if (selected === null || !targets.has(`${x},${y}`)) return;
    setPending([...pending, { x, y, tile: selected }]);
    setSelected(null);
  };

  const tapRack = (tile: TileId) => {
    if (handOrder.arranging) return handOrder.tap(tile);
    if (!canPlan) return;
    if (swapMode) {
      setSwapTiles(swapTiles.includes(tile) ? swapTiles.filter((t) => t !== tile) : [...swapTiles, tile]);
      return;
    }
    setSelected(selected === tile ? null : tile);
  };

  const canSwap = legalMoves.some((m) => m.type === 'swap');
  const swapAllowed = swapTiles.length > 0 && legalMoves.some((m) => m.type === 'swap' && m.tiles.length === swapTiles.length);
  const pass = legalMoves.find((m) => m.type === 'pass');
  const lastPlaced = new Set(view.lastPlaced.map((p) => `${p.x},${p.y}`));
  const rack = handOrder.hand.filter((t) => !pending.some((p) => p.tile === t));
  const hintRack = new Set(hint?.type === 'swap' ? hint.tiles : hintTiles.map((p) => p.tile));

  return (
    <div className="ff-layout">
      <div className="ff-area" ref={areaRef}>
        <div className="ff-scroll" ref={scrollRef}>
          <div className="ff-table" style={{ width: cols * cell, height: rows * cell }}>
            <GridBoard
              cols={cols}
              rows={rows}
              label="Tisch"
              className="ff-board"
              renderCell={(c, r) => {
                const x = c + minX;
                const y = r + minY;
                const tile = map.get(`${x},${y}`);
                if (tile !== undefined) {
                  const key = `${x},${y}`;
                  if (!lastPlaced.has(key) || !placedPop.count) return <Tile tile={tile} />;
                  const tip = view.lastPlaced[view.lastPlaced.length - 1];
                  const event = placedPop.event;
                  return (
                    <>
                      <Tile key={`plop-${placedPop.count}`} tile={tile} className="bub-plop" />
                      {tip && tip.x === x && tip.y === y && event && (
                        <ScorePop value={Number(event.points)} trigger={placedPop.count} big={Number(event.fullLines) > 0} />
                      )}
                    </>
                  );
                }
                const own = pendingAt(x, y);
                if (own) return <Tile tile={own.tile} className="ff-pending" />;
                const ghost = pending.length === 0 ? hintTiles.find((p) => p.x === x && p.y === y) : undefined;
                if (ghost) return <Tile tile={ghost.tile} className="ff-ghost" />;
                return targets.has(`${x},${y}`) ? <span className="ff-dot" /> : null;
              }}
              isActive={(c, r) => {
                const x = c + minX;
                const y = r + minY;
                return pendingAt(x, y) !== undefined || targets.has(`${x},${y}`);
              }}
              onActivate={(c, r) => tapCell(c + minX, r + minY)}
              cellProps={(c, r) => {
                const x = c + minX;
                const y = r + minY;
                const key = `${x},${y}`;
                const isTarget = targets.has(key);
                const isDropActive = isTarget && dragState.isDragging && dragState.targetId === `cell-${key}`;
                return {
                  'data-drop-target': `cell-${key}`,
                  'data-drop-active': isDropActive ? 'true' : undefined,
                };
              }}
              cellClassName={(c, r) => (lastPlaced.has(`${c + minX},${r + minY}`) ? 'ff-last' : '')}
              cellLabel={(c, r) => {
                const x = c + minX;
                const y = r + minY;
                const tile = map.get(`${x},${y}`) ?? pendingAt(x, y)?.tile;
                return `Feld ${x}, ${y}: ${tile !== undefined ? tileName(tile) : 'frei'}`;
              }}
            />
          </div>
        </div>
      </div>

      {seat !== null && (
        <div ref={rackRef} className="ff-rack" role="group" aria-label="Dein Bänkchen">
          {rack.map((tile) => {
            const isDragged = (dragState.isDragging || dragState.snapping) && dragState.item === tile;
            // Die CSS-Vergrößerung (scale 1.15) wird als äußere Transformation angewandt und würde
            // die Verschiebung mit skalieren – daher den Versatz durch den Faktor teilen, damit der
            // Stein exakt dem Mauszeiger folgt.
            const dragTransform = isDragged ? `translate3d(${(dragState.delta.x / 1.15).toFixed(1)}px, ${(dragState.delta.y / 1.15).toFixed(1)}px, 0)` : undefined;
            const dragBind = canPlan && !swapMode && !handOrder.arranging ? bindDrag(tile) : undefined;
            const marked = handOrder.arranging ? handOrder.picked === String(tile) : selected === tile || swapTiles.includes(tile);
            return (
              <button
                key={tile}
                type="button"
                className={`ff-rack-tile ${isDragged ? 'bub-dragging' : ''} ${dragState.snapping && isDragged ? 'bub-snapping' : ''}`}
                data-hand-id={tile}
                data-selected={marked || undefined}
                data-hint={hintRack.has(tile) || undefined}
                disabled={!canPlan && !handOrder.arranging}
                aria-pressed={marked}
                aria-label={arrangeLabel(handOrder, tile, tileName(tile)) ?? tileName(tile)}
                onClick={() => tapRack(tile)}
                onPointerDown={dragBind?.onPointerDown}
                style={{
                  transform: dragTransform,
                  position: isDragged ? 'relative' : undefined,
                  zIndex: isDragged ? 1000 : undefined,
                  touchAction: dragBind ? 'none' : undefined,
                }}
              >
                <Tile tile={tile} />
              </button>
            );
          })}
        </div>
      )}

      {seat !== null && hand.length > 1 && (
        <HandSortBar
          className="ff-sort"
          sort={handOrder.sort}
          modes={handOrder.modes}
          labels={SORT_LABELS}
          draggable={false}
          onChoose={handOrder.choose}
          arrange={{ active: handOrder.arranging, picked: handOrder.picked !== null, onToggle: handOrder.toggleArranging }}
        />
      )}

      <div className="ff-bar" aria-live="polite">
        <span className="ff-info">
          {swapMode ? 'Steine zum Tauschen wählen' : check ? (check.ok ? `${check.points} Punkte` : check.reason) : canPlan ? (selected !== null ? 'Feld antippen' : (myTurn ? 'Stein wählen' : (pending.length > 0 ? '⏳ Vorgemerkt' : 'Stein wählen'))) : ''}
          <small>Beutel: {view.bag.length}</small>
        </span>
        {myTurn && !swapMode && pending.length > 0 && (
          <>
            <button type="button" className="ff-button bub-game-button" onClick={() => setPending([])}>
              Zurück
            </button>
            <button type="button" className="ff-button ff-primary bub-game-button bub-game-primary" disabled={!check?.ok} onClick={() => { onMove({ type: 'place', tiles: pending }); setPending([]); }}>
              Legen
            </button>
          </>
        )}
        {!myTurn && canPlan && pending.length > 0 && (
          <button type="button" className="ff-button bub-game-button" onClick={() => setPending([])}>
            Entwurf verwerfen
          </button>
        )}
        {canPlan && pending.length === 0 && canSwap && !swapMode && (
          <button type="button" className={`ff-button ${hint?.type === 'swap' ? 'ff-primary' : ''} bub-game-button`} onClick={() => (setSwapMode(true), setSelected(null))}>
            Tauschen
          </button>
        )}
        {swapMode && (
          <>
            <button type="button" className="ff-button bub-game-button" onClick={() => (setSwapMode(false), setSwapTiles([]))}>
              Abbrechen
            </button>
            <button type="button" className="ff-button ff-primary bub-game-button bub-game-primary" disabled={!swapAllowed} onClick={() => { onMove({ type: 'swap', tiles: swapTiles }); setSwapTiles([]); setSwapMode(false); }}>
              {swapTiles.length || ''} tauschen
            </button>
          </>
        )}
        {pass && (
          <button type="button" className="ff-button ff-primary bub-game-button bub-game-primary" onClick={() => onMove(pass)}>
            Passen
          </button>
        )}
      </div>
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  // Jeder Platz bekommt einen eigenen Stein als Zeichen.
  const tiles = [3 * 6 * 4 + 0, 0 * 18 + 3 * 3, 3 * 18 + 2 * 3, 2 * 18 + 5 * 3];
  return <Tile tile={tiles[seat % tiles.length]!} className={`ff-symbol ${className}`} />;
}

export const gameUi: GameUi<ColorShapeState, ColorShapeMove> = {
  Board,
  SeatSymbol,
  sounds: { placed: 'plaettchen-setzen' },
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => `${view.scores[seat]} Punkte`,
};
