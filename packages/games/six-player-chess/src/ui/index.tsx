/**
 * Die Oberfläche von Sechser-Schach: Sternbrett aus Sechsecken als SVG, so gedreht, dass die eigene Armee möglichst
 * unten steht. Figur antippen, dann ein markiertes Ziel. Die Figurenbilder sind die des Vierer-Schachs (und folgen
 * dessen Figurenwahl), je Platz getönt; ein Formzeichen macht die Farben auch ohne Farbsehen unterscheidbar.
 */
import type { SeatId } from '@brett-und-blatt/engine';
import { pieceImage } from '@brett-und-blatt/game-four-player-chess/figuren';
import { paperChess, paperSvg, paperUri, type PaperChessType, FitBox, TintFilter, tintFilter, useElementSize, useLatestEvent, usePieceSet, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CELLS, ROTATED, SEATS, cellName } from '../board';
import { describeMove } from '../describe';
import { COLOR_NAMES, PIECE_NAMES, inCheck, teamOf, type OutReason, type PieceType, type SixChessMove, type SixChessState } from '../rules';
import './styles.css';

/** Farbe und Formzeichen je Platz (wie bei Sternhalma). */
const PLAYERS = [
  { fill: '#DC2626', mark: '●' },
  { fill: '#2563EB', mark: '▲' },
  { fill: '#16A34A', mark: '■' },
  { fill: '#EAB308', mark: '★' },
  { fill: '#9333EA', mark: '◆' },
  { fill: '#0D9488', mark: '✚' },
] as const;

/** Schachfiguren als Textzeichen; U+FE0E verhindert, dass Handys sie als bunte Emojis zeigen. */
const GLYPHS: Record<PieceType, string> = { K: '♚︎', Q: '♛︎', R: '♜︎', B: '♝︎', N: '♞︎', P: '♟︎' };
const OUT_REASONS: Record<OutReason, string> = { mate: 'matt', stalemate: 'patt', king: 'König geschlagen', resign: 'aufgegeben', time: 'Zeit abgelaufen' };
const TEAM_NAMES = ['Rot-Grün-Lila', 'Blau-Gelb-Türkis'];

const R = 10;
const POINTS = CELLS.map(({ q, r }) => ({ x: R * Math.sqrt(3) * (q + r / 2), y: R * 1.5 * r }));
const MAX_X = Math.ceil(Math.max(...POINTS.map((p) => Math.abs(p.x))) + R);
const MAX_Y = Math.ceil(Math.max(...POINTS.map((p) => Math.abs(p.y))) + R + 1);
const hexPoints = (radius: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = ((60 * i - 30) * Math.PI) / 180;
    return `${(radius * Math.cos(a)).toFixed(2)},${(radius * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
const HEX = hexPoints(R - 0.25);
const HEX_INNER = hexPoints(R - 1.3);
/** Unter dieser Feldbreite (in Pixeln) wird die Lupe angeboten. */
const ZOOM_BELOW = 36;

type BoardMove = Extract<SixChessMove, { t: 'm' }>;

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function Board({ view, legalMoves, onMove, events, viewer, activeSeat, hint, seatNames }: BoardProps<SixChessState, SixChessMove>) {
  const pieceSet = usePieceSet('four-player-chess');
  const [selected, setSelected] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [lastView, setLastView] = useState(view);
  if (lastView !== view) {
    setLastView(view);
    setSelected(null);
  }
  const [sizeRef, size] = useElementSize<HTMLDivElement>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const pieceRefs = useRef(new Map<number, SVGGElement>());

  // Die eigene Armee möglichst unten: Der Arm von Platz s steht nach (1 − s) Drehungen um 60° fast unten.
  const seat = typeof viewer === 'number' ? viewer : (activeSeat ?? 0);
  const rotation = (((1 - seat) % SEATS) + SEATS) % SEATS;
  const point = (i: number) => POINTS[ROTATED[rotation]![i]!]!;

  const moves = legalMoves.filter((m): m is BoardMove => m.t === 'm');
  const movable = new Set(moves.map((m) => m.f));
  const targets = new Map(moves.filter((m) => m.f === selected).map((m) => [m.to, m]));
  const hintMove = hint?.t === 'm' ? hint : null;
  const checked = new Set<number>();
  for (let s = 0; s < SEATS; s++) {
    if (view.out[s] || !inCheck(view, s)) continue;
    checked.add(view.board.findIndex((p) => p?.s === s && p.t === 'K'));
  }

  // Die gezogene Figur gleitet vom Start- zum Zielfeld.
  const lastEvent = useLatestEvent(events, (e) => e.type === 'moved');
  useEffect(() => {
    const event = lastEvent.event as { from?: number; to?: number } | null;
    if (event?.from === undefined || event.to === undefined || prefersReducedMotion()) return;
    const element = pieceRefs.current.get(event.to);
    if (!element?.animate) return;
    const from = point(event.from);
    const to = point(event.to);
    element.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'translate(0, 0)' }], { duration: 260, easing: 'ease-in-out' });
  }, [lastEvent.count]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lupe: beim Öffnen unten in der Mitte anfangen, dort steht die eigene Armee.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!zoomed || !el) return;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = el.scrollHeight - el.clientHeight;
  }, [zoomed]);

  const cellPixels = (size.width * Math.sqrt(3) * R) / (2 * MAX_X);
  const showLens = zoomed || (cellPixels > 0 && cellPixels < ZOOM_BELOW);

  const tap = (i: number) => {
    const move = targets.get(i);
    if (move) {
      setSelected(null);
      onMove(move);
    } else setSelected(movable.has(i) && i !== selected ? i : null);
  };

  const nameOf = (s: SeatId) => seatNames[s] ?? COLOR_NAMES[s]!;
  const out = events.filter((e) => e.type === 'out').map((e) => `${COLOR_NAMES[e.seat as number]}: ${OUT_REASONS[e.reason as OutReason]}`);
  const round = view.roundLimit ? `Runde ${view.round} von ${view.roundLimit}` : `Runde ${view.round}`;
  let status: string;
  if (view.winners) {
    if (view.winners.length === 0) status = 'Partie vorbei: unentschieden.';
    else if (view.mode === 'teams') status = `Team ${TEAM_NAMES[teamOf(view.winners[0]!)]} gewinnt!`;
    else status = view.winners.length === 1 ? `${nameOf(view.winners[0]!)} gewinnt!` : `Gleichstand: ${view.winners.map(nameOf).join(', ')}`;
  } else {
    const mine = viewer === view.turn && moves.length > 0;
    const king = view.board.findIndex((p) => p?.s === view.turn && p.t === 'K');
    const turn = mine ? 'Du bist am Zug' : `${nameOf(view.turn)} ist am Zug`;
    status = `${checked.has(king) ? 'Schach! ' : ''}${turn} · ${round}`;
  }
  if (out.length) status = `${out.join(', ')} – ${status}`;

  return (
    <FitBox ratio={MAX_X / (MAX_Y * 1.08)}>
      <div className="sxc-wrap">
        <div className="sxc-area" ref={sizeRef}>
          <div className={`sxc-scroll${zoomed ? ' sxc-zoomed' : ''}`} ref={scrollRef}>
            <div className="sxc-zoom">
              <svg className="sxc-board" viewBox={`${-MAX_X} ${-MAX_Y} ${2 * MAX_X} ${2 * MAX_Y}`} role="group" aria-label="Sechser-Schachbrett">
                <defs>
                  {PLAYERS.map((p) => (
                    <TintFilter key={p.fill} color={p.fill} />
                  ))}
                </defs>
                {CELLS.map((cell, i) => {
                  const p = point(i);
                  const piece = view.board[i];
                  const target = targets.get(i);
                  const active = movable.has(i) || target !== undefined;
                  const classes = ['sxc-cell', `sxc-shade-${(((cell.q - cell.r) % 3) + 3) % 3}`];
                  if (view.lastMove && (view.lastMove.f === i || view.lastMove.to === i)) classes.push('sxc-last');
                  if (checked.has(i)) classes.push('sxc-check');
                  if (i === selected) classes.push('sxc-selected');
                  if (target && piece) classes.push('sxc-capture');
                  if (hintMove && (hintMove.f === i || hintMove.to === i)) classes.push('sxc-hint');
                  if (active) classes.push('sxc-active');
                  const where = `${cellName(i)}: ${piece ? `${COLOR_NAMES[piece.s]} ${PIECE_NAMES[piece.t]}` : 'frei'}${checked.has(i) ? ' – steht im Schach' : ''}`;
                  return (
                    <g
                      key={i}
                      className={classes.join(' ')}
                      transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`}
                      role={active ? 'button' : undefined}
                      tabIndex={active ? 0 : undefined}
                      aria-label={active ? (target ? `${where} – ${describeMove(view, target)}` : where) : undefined}
                      onClick={() => tap(i)}
                      onKeyDown={active ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), tap(i)) : undefined}
                    >
                      <polygon className="sxc-hex" points={HEX} />
                      {cell.arm >= 0 && <polygon className="sxc-arm" points={HEX_INNER} stroke={PLAYERS[cell.arm]!.fill} />}
                      <polygon className="sxc-overlay" points={HEX_INNER} />
                      {target && !piece && <circle className="sxc-dot" r={R * 0.3} />}
                    </g>
                  );
                })}
                <g className="sxc-pieces">
                  {view.board.map((piece, i) => {
                    if (!piece) return null;
                    const p = point(i);
                    const style = PLAYERS[piece.s]!;
                    const paper = pieceSet === 'paper';
                    const url = paper ? paperUri(paperSvg(paperChess(piece.t.toLowerCase() as PaperChessType, style.fill), 100, 100, 9)) : pieceImage(pieceSet, piece.t);
                    // Die gemalten Sätze bringen mehr Rand mit als die gezeichneten.
                    const width = R * (pieceSet === 'classic' ? 1.75 : 2.5);
                    return (
                      <g
                        key={i}
                        ref={(el) => {
                          if (el) pieceRefs.current.set(i, el);
                          else pieceRefs.current.delete(i);
                        }}
                      >
                        <g transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`}>
                          {url ? (
                            <image href={url} x={-width / 2} y={-width * (pieceSet === 'classic' ? 0.52 : 0.58)} width={width} height={width} filter={paper ? undefined : tintFilter(style.fill)} />
                          ) : (
                            <text className="sxc-glyph" y={R * 0.45} fill={style.fill}>
                              {GLYPHS[piece.t]}
                            </text>
                          )}
                          <circle className="sxc-badge" cx={R * 0.5} cy={R * 0.48} r={R * 0.31} fill={style.fill} />
                          <text className="sxc-mark" x={R * 0.5} y={R * 0.48}>
                            {style.mark}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          </div>
        </div>
        <div className="sxc-bar">
          <span className="sxc-status" aria-live="polite">
            {status}
          </span>
          {showLens && (
            <button
              type="button"
              className="sxc-tool bub-game-button bub-game-icon"
              aria-pressed={zoomed}
              aria-label={zoomed ? 'Brett verkleinern' : 'Brett vergrößern'}
              title={zoomed ? 'Brett verkleinern' : 'Brett vergrößern'}
              onClick={() => setZoomed(!zoomed)}
            >
              {zoomed ? '⊖' : '🔍'}
            </button>
          )}
        </div>
      </div>
    </FitBox>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; seats?: number; className?: string }) {
  const style = PLAYERS[Number(seat) % PLAYERS.length]!;
  return (
    <span className={`sxc-symbol ${className}`} style={{ background: style.fill }} aria-hidden="true">
      {style.mark}
    </span>
  );
}

export const gameUi: GameUi<SixChessState, SixChessMove> = {
  Board,
  SeatSymbol,
  sounds: { moved: (event) => (event.captured ? 'stein-schlagen' : 'stein-ziehen') },
  seatLabel: (seat) => COLOR_NAMES[Number(seat) % SEATS]!,
  seatScore: (view, seat) => view.scores[seat] ?? null,
  seatDetail: (view, seat) => {
    const name = COLOR_NAMES[seat]!;
    const reason = view.out[seat];
    if (reason) return `${name} · ${OUT_REASONS[reason]}`;
    if (inCheck(view, seat)) return `${name} · Schach!`;
    if (view.mode === 'teams') return `${name} · Team ${TEAM_NAMES[teamOf(seat)]}`;
    return name;
  },
};
