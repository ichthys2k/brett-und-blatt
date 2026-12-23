import { baseGameId } from '@brett-und-blatt/engine';
import { BOARD_STYLE_GAMES, BOARD_STYLE_IDS, BOARD_STYLE_LABELS, Icon, setBoardStyle, useBoardStyle, type BoardStyleId } from '@brett-und-blatt/ui';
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
          <label className="flex flex-wrap items-center gap-2 text-sm">
            {t('pieces.boardStyle')}
            <select className="min-h-11 rounded-lg border border-line bg-surface px-3" value={style} onChange={(e) => setBoardStyle(e.target.value as BoardStyleId)}>
              {BOARD_STYLE_IDS.map((choice) => (
                <option key={choice} value={choice}>
                  {BOARD_STYLE_LABELS[choice]}
                </option>
              ))}
            </select>
          </label>
        )}
        {game && <PieceSetPicker game={game} compact />}
      </div>
    </details>
  );
}
