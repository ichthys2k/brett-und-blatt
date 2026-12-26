/**
 * Oberfläche von „5 gewinnt“: Gezeigt wird der Ausschnitt rund um die liegenden Plättchen.
 * Legen: freies Feld antippen. Versetzen: eigenes Plättchen antippen, dann das neue Feld.
 */
import type { SeatId } from '@brett-und-blatt/engine';
import { FitBox, GridBoard, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { cellName, COLOR_NAMES, describeMove } from '../describe';
import { key, viewWindow, type FiveWinsMove, type FiveWinsState } from '../rules';
import './styles.css';

/** Jede Farbe trägt zusätzlich ein Zeichen, damit man sie auch ohne Farbsehen unterscheidet. */
const MARKS = ['●', '▲', '■', '★'];

function Piece({ seat, extra = '' }: { seat: SeatId; extra?: string }) {
  return (
    <span className={`fgw-tile fgw-seat-${seat} ${extra}`} aria-hidden="true">
      {MARKS[seat]}
    </span>
  );
}

function Board({ view, legalMoves, onMove, hint }: BoardProps<FiveWinsState, FiveWinsMove>) {
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [view.tiles]);

  const { x0, y0, size } = viewWindow(view);
  const tiles = new Map(view.tiles.map((t) => [key(t.x, t.y), t]));
  const winning = new Set((view.winLine ?? []).map(([x, y]) => key(x, y)));
  const movable = new Set(legalMoves.flatMap((m) => (m.type === 'shift' ? [key(m.fromX, m.fromY)] : [])));
  const targets = new Map(
    legalMoves.filter((m) => m.type === 'place' || key(m.fromX, m.fromY) === picked).map((m) => [key(m.x, m.y), m]),
  );
  const hintFrom = hint?.type === 'shift' ? key(hint.fromX, hint.fromY) : null;
  const at = (col: number, row: number) => key(x0 + col, y0 + row);
  const shifting = movable.size > 0;

  return (
    <div className="fgw-wrap">
      {shifting && (
        <p className="fgw-status" role="status">
          {picked === null ? 'Wähle eines deiner Plättchen.' : 'Wähle das neue Feld.'}
        </p>
      )}
      <FitBox ratio={1}>
        <GridBoard
          cols={size}
          rows={size}
          label="Spielfeld"
          className="fgw-board"
          renderCell={(col, row) => {
            const tile = tiles.get(at(col, row));
            return tile ? <Piece seat={tile.seat} extra={view.last === tile.id ? 'fgw-last' : ''} /> : null;
          }}
          isActive={(col, row) => targets.has(at(col, row)) || movable.has(at(col, row))}
          onActivate={(col, row) => {
            const here = at(col, row);
            const move = targets.get(here);
            if (move) onMove(move);
            else setPicked(here === picked ? null : here);
          }}
          cellClassName={(col, row) => {
            const here = at(col, row);
            const tile = tiles.get(here);
            return [
              targets.has(here) ? 'fgw-target' : '',
              movable.has(here) ? 'fgw-movable' : '',
              here === picked ? 'fgw-picked' : '',
              tile && winning.has(here) ? 'fgw-win' : '',
              (hint && key(hint.x, hint.y) === here) || hintFrom === here ? 'fgw-hint' : '',
            ].join(' ');
          }}
          cellLabel={(col, row) => {
            const here = at(col, row);
            const move = targets.get(here);
            if (move) return describeMove(view, move);
            const tile = tiles.get(here);
            const name = cellName(view, x0 + col, y0 + row);
            if (!tile) return `${name}: frei`;
            return `${name}: ${COLOR_NAMES[tile.seat]}${movable.has(here) ? (here === picked ? ', gewählt' : ', versetzen') : ''}`;
          }}
        />
      </FitBox>
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return (
    <span className={className}>
      <Piece seat={seat} extra="fgw-symbol" />
    </span>
  );
}

export const gameUi: GameUi<FiveWinsState, FiveWinsMove> = {
  Board,
  SeatSymbol,
  sounds: { placed: 'stein-setzen', moved: 'stein-ziehen', win: 'gomoku-fuenf' },
  seatLabel: (seat) => COLOR_NAMES[seat] ?? `Platz ${seat + 1}`,
  seatDetail: (view, seat) => {
    const left = view.supply[seat] ?? 0;
    return left > 0 ? `noch ${left} Plättchen` : 'versetzt';
  },
};
