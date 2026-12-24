import { BOARD_STYLE_IDS, BOARD_STYLE_LABELS, setBoardStyle, useBoardStyle, BOARD_3D_GAMES, KnsChoiceRow, KnsToggleRow, setBoard3D, useBoard3D, PIECE_SET_IDS, PIECE_SET_LABELS, setPieceSet, useInspect, usePieceSet, type PieceSetId } from '@brett-und-blatt/ui';
import type { PieceGame } from '../lib/pieceGames';
import { t } from '../i18n';

/**
 * Figurensätze (#640): je Spiel Auswahlkacheln (Rolle `radio`), A wählt; Großansicht der Figur über `CardInspect`
 * (Überfahren, i, langes Drücken). Zu sehen beim Aufbau der Partie; am Spieltisch gibt es dafür „Brett und Figuren“ (`PieceSetQuick`).
 */

/** Stil der flachen Spielbretter: eine Wahl für alle Brettspiele. */
export function BoardStyleRow() {
  const style = useBoardStyle();
  return (
    <KnsChoiceRow
      label={t('pieces.boardStyle')}
      hint={t('pieces.boardStyleHint')}
      value={style}
      choices={BOARD_STYLE_IDS.map((id) => ({ value: id, label: BOARD_STYLE_LABELS[id] }))}
      onChange={setBoardStyle}
    />
  );
}

/** Auswahl für ein einzelnes Spiel (Spielseite). */
export function PieceSetChoice({ game }: { game: PieceGame }) {
  const current = usePieceSet(game.id);
  const inspect = useInspect();
  const visible = PIECE_SET_IDS.filter((id) => id === 'classic' || Boolean(game.previews[id]));
  return (
    <>
    <div className="kns-row kns-row-wide kns-pieces-row">
      <span className="kns-row-text">
        <span className="kns-row-label">{game.name}</span>
      </span>
      <div className="kns-pieces" role="radiogroup" aria-label={game.name}>
        {visible.map((id: PieceSetId) => {
          const preview = game.previews[id];
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={current === id}
              className="kns-piece"
              {...inspect.props(preview ? () => ({ title: PIECE_SET_LABELS[id], subtitle: game.name, image: { src: preview, aspect: 1 } }) : undefined)}
              onClick={() => setPieceSet(game.id, id)}
            >
              <span className="kns-piece-art" aria-hidden="true">
                {preview ? <img src={preview} alt="" draggable={false} /> : game.classicGlyph}
              </span>
              <span className="kns-piece-label">{PIECE_SET_LABELS[id]}</span>
            </button>
          );
        })}
      </div>
    </div>
    {BOARD_3D_GAMES.includes(game.id) && <Board3DRow gameId={game.id} name={game.name} />}
    </>
  );
}

/** Schalter für das 3D-Brett mit animierten Figuren (#710) – auf Handy, Tablet und Desktop. */
function Board3DRow({ gameId, name }: { gameId: string; name: string }) {
  const on = useBoard3D(gameId);
  return <KnsToggleRow label={t('pieces.board3d', { game: name })} hint={t('pieces.board3dHint')} checked={on} onChange={(value) => setBoard3D(gameId, value)} />;
}
