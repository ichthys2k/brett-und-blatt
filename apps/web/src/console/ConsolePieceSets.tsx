import { BOARD_STYLE_IDS, BOARD_STYLE_LABELS, setBoardStyle, useBoardStyle, BOARD_3D_FIGURES, BOARD_3D_GAMES, CardInspectProvider, KnsChoiceRow, KnsSection, KnsToggleRow, setBoard3D, setBoard3DFigures, useBoard3D, useBoard3DFigures, PIECE_SET_IDS, PIECE_SET_LABELS, setPieceSet, useInspect, usePieceSet, type PieceSetId } from '@brett-und-blatt/ui';
import { PIECE_GAMES, type PieceGame } from '../lib/pieceGames';
import { t } from '../i18n';

/**
 * Figurensätze in den Optionen der Konsole (#640, Nachbau nach „kompletter Neubau“): je Spiel ein Abschnitt mit
 * Auswahlkacheln (Rolle `radio`), A wählt. Großansicht der Figur über `CardInspect` (Überfahren, i, langes Drücken).
 */
export function ConsolePieceSets({ title, hint }: { title: string; hint: string }) {
  return (
    <CardInspectProvider>
      <KnsSection title={title} hint={hint}>
        <BoardStyleRow />
        {PIECE_GAMES.map((game) => (
          <PieceSetChoice key={game.id} game={game} />
        ))}
      </KnsSection>
    </CardInspectProvider>
  );
}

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

/** Auswahl für ein einzelnes Spiel (Optionen und Spielseite). */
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
  const figures = useBoard3DFigures(gameId);
  return (
    <>
      <KnsToggleRow label={t('pieces.board3d', { game: name })} hint={t('pieces.board3dHint')} checked={on} onChange={(value) => setBoard3D(gameId, value)} />
      {on && (
        <KnsChoiceRow
          label={t('pieces.board3dFigures', { game: name })}
          value={figures}
          choices={BOARD_3D_FIGURES.map((id) => ({ value: id, label: t(`pieces.board3dFigures.${id}` as Parameters<typeof t>[0]) }))}
          onChange={(value) => setBoard3DFigures(gameId, value)}
        />
      )}
    </>
  );
}
