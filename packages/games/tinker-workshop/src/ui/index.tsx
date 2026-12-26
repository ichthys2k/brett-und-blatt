/**
 * Schlichter Platzhalter bis zum Brett (C2): zeigt Auftrag und Bau als Raster und kann nur laufen
 * lassen, zurücknehmen und beenden. Gebaut wird hier noch nicht, außer über den Tipp-Zug.
 */
import { BUILDINGS, laneDir, WARES } from '@brett-und-blatt/fabrik';
import { FitBox, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { describeMove } from '../describe';
import { HEIGHT, puzzleOf, WIDTH } from '../puzzles';
import { usedCells, type TinkerMove, type TinkerState } from '../rules';
import './styles.css';

const ARROWS = ['→', '↓', '←', '↑'];
const BUTTONS = ['run', 'undo', 'finish'] as const;

function Board({ view, legalMoves, onMove, hint }: BoardProps<TinkerState, TinkerMove>) {
  const puzzle = puzzleOf(view.puzzle);
  const texts = new Array<string>(WIDTH * HEIGHT).fill('');
  for (const cell of puzzle.blocked) texts[cell] = '▦';
  for (const [lane, value] of view.belts) texts[lane >> 1] += ARROWS[laneDir(value)];
  for (const [, type, at, , filter] of view.buildings) {
    const { name, width, height } = BUILDINGS[type]!;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) texts[at + y * WIDTH + x] = '■';
    texts[at] = filter >= 0 ? `${name} ${WARES[filter]!.name}` : name;
  }
  const status = view.run ? (view.run.solved ? 'Auftrag geschafft!' : 'Noch nicht geschafft.') : 'Noch nicht gerechnet.';

  return (
    <div className="tuw-wrap">
      <p className="tuw-task">{puzzle.task}</p>
      <FitBox ratio={WIDTH / HEIGHT}>
        <div className="tuw-grid" role="img" aria-label={`${puzzle.name}: ${usedCells(view)} Felder belegt`}>
          {texts.map((text, cell) => (
            <span key={cell} className="tuw-cell">{text}</span>
          ))}
        </div>
      </FitBox>
      <p className="tuw-status" role="status">
        {status} {usedCells(view)} Felder belegt.
        {hint && ` Tipp: ${describeMove(view, hint)}.`}
      </p>
      <div className="tuw-buttons">
        {BUTTONS.map((type) => (
          <button
            key={type}
            type="button"
            className="bub-game-button"
            disabled={!legalMoves.some((move) => move.type === type)}
            onClick={() => onMove({ type })}
          >
            {describeMove(view, { type })}
          </button>
        ))}
        {hint && hint.type !== 'run' && hint.type !== 'undo' && hint.type !== 'finish' && (
          <button type="button" className="bub-game-button" onClick={() => onMove(hint)}>
            Tipp bauen
          </button>
        )}
      </div>
    </div>
  );
}

export const gameUi: GameUi<TinkerState, TinkerMove> = {
  Board,
  SeatSymbol: ({ className = '' }) => <span className={className} aria-hidden="true">⚙️</span>,
  seatLabel: () => 'Werkmeister',
};
