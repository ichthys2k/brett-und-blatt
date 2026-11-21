import { CardInspectProvider, KnsSection, PIECE_SET_IDS, PIECE_SET_LABELS, setPieceSet, useInspect, usePieceSet, type PieceSetId } from '@brett-und-blatt/ui';
import { PIECE_GAMES, type PieceGame } from '../lib/pieceGames';

/**
 * Figurensätze in den Optionen der Konsole (#640, Nachbau nach „kompletter Neubau“): je Spiel ein Abschnitt mit
 * Auswahlkacheln (Rolle `radio`), A wählt. Großansicht der Figur über `CardInspect` (Überfahren, i, langes Drücken).
 */
export function ConsolePieceSets({ title, hint }: { title: string; hint: string }) {
  return (
    <CardInspectProvider>
      <KnsSection title={title} hint={hint}>
        {PIECE_GAMES.map((game) => (
          <PieceSetChoice key={game.id} game={game} />
        ))}
      </KnsSection>
    </CardInspectProvider>
  );
}

/** Auswahl für ein einzelnes Spiel (Optionen und Spielseite). */
export function PieceSetChoice({ game }: { game: PieceGame }) {
  const current = usePieceSet(game.id);
  const inspect = useInspect();
  const visible = PIECE_SET_IDS.filter((id) => id === 'classic' || Boolean(game.previews[id]));
  return (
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
  );
}
