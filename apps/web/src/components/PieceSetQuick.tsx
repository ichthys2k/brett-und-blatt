import { baseGameId } from '@brett-und-blatt/engine';
import { BOARD_STYLE_GAMES, BOARD_STYLE_IDS, BOARD_STYLE_LABELS, Icon, setBoardStyle, useBoardStyle } from '@brett-und-blatt/ui';
import { PIECE_GAMES } from '../lib/pieceGames';
import { t } from '../i18n';
import { PieceSetPicker } from './PieceSetPicker';

/** Brettstil und Figurensatz mitten in der Partie wechseln (#325): ein Aufklappfeld; nur bei Brettspielen. */
export function PieceSetQuick({ gameId }: { gameId: string }) {
  const id = baseGameId(gameId);
  const game = PIECE_GAMES.find((g) => g.id === id);
  const styled = BOARD_STYLE_GAMES.includes(id);
  const style = useBoardStyle();
  if (!game && !styled) return null;
  return (
    <details className="bub-pieceset-quick rounded-xl border border-line bg-surface-2 open:w-full">
      <summary className="min-h-9 cursor-pointer list-none px-3 py-1.5 text-sm font-medium"><Icon name="stift" size={18} /> {t('pieces.quick')}</summary>
      <div className="flex flex-col gap-2 p-2">
        {styled && (
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t('pieces.boardStyle')}>
            {BOARD_STYLE_IDS.map((choice) => (
              <button
                key={choice}
                type="button"
                role="radio"
                aria-checked={style === choice}
                className={`min-h-11 rounded-lg border px-3 text-sm ${style === choice ? 'border-accent bg-surface font-semibold' : 'border-line'}`}
                onClick={() => setBoardStyle(choice)}
              >
                {BOARD_STYLE_LABELS[choice]}
              </button>
            ))}
          </div>
        )}
        {game && <PieceSetPicker game={game} compact />}
      </div>
    </details>
  );
}
