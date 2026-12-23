/** Karten, Andenken und Vorräte als Knöpfe mit Großansicht; das Deck als Fenster. */
import { cardDef, cardText, isUpgraded, keepsakeDef, snackDef, snackText, TYPE_NAMES, UPGRADE_MARK, type RunPlayer } from '@brett-und-blatt/abenteuer';
import { useInputIntent, useInspect, type InspectContent } from '@brett-und-blatt/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { cardPicture } from './art';

export function cardContent(id: string): InspectContent {
  const card = cardDef(id);
  const better = isUpgraded(id) ? null : cardDef(`${id}${UPGRADE_MARK}`);
  return {
    title: card.name,
    ...(cardPicture(id) ? { image: { src: cardPicture(id)! } } : {}),
    subtitle: `${TYPE_NAMES[card.type]}${card.rarity ? ' · selten' : ''}`,
    lines: [cardText(card), ...(better ? [`Verbessert (${better.cost} Tatendrang): ${cardText(better)}`] : [])],
    stats: [{ label: 'Tatendrang', value: String(card.cost), tone: 'cost' }],
  };
}

interface TileProps {
  /** Fehlt er, ist die Kachel nur zum Ansehen. */
  onPick?: () => void;
  blocked?: boolean;
  hinted?: boolean;
  price?: number;
  sold?: boolean;
  /** Kleiner Zusatz, z. B. „2×“. */
  badge?: string;
}

function Tile({ title, text, kind, tone, cost, art, content, onPick, blocked, hinted, price, sold, badge }: TileProps & { title: string; text: string; kind: string; tone: string; cost?: number; art?: string; content: () => InspectContent }) {
  const inspect = useInspect();
  const label = `${title}${cost === undefined ? '' : `, ${cost} Tatendrang`}. ${text}${price === undefined ? '' : ` Preis ${price} Knappen.`}${sold ? ' Verkauft.' : ''}`;
  return (
    <button
      type="button"
      className="degg-tile"
      data-tone={tone}
      data-hint={hinted || undefined}
      aria-disabled={blocked || sold || undefined}
      aria-label={label}
      {...inspect.props(content, { onClick: () => !blocked && !sold && onPick?.() })}
    >
      {cost !== undefined && <span className="degg-tile-cost">{cost}</span>}
      {badge && <span className="degg-tile-badge">{badge}</span>}
      {art ? <img className="degg-tile-art" src={art} alt="" draggable={false} /> : null}
      <span className="degg-tile-kind">{kind}</span>
      <span className="degg-tile-title">{title}</span>
      <span className="degg-tile-text">{text}</span>
      {price !== undefined && <span className="degg-tile-price">{sold ? 'verkauft' : `${price} Knappen`}</span>}
    </button>
  );
}

export function CardTile({ id, ...props }: TileProps & { id: string }) {
  const card = cardDef(id);
  return <Tile {...props} title={card.name} text={cardText(card)} kind={TYPE_NAMES[card.type]} tone={card.type} cost={card.cost} art={cardPicture(id)} content={() => cardContent(id)} />;
}

export function KeepsakeTile({ id, ...props }: TileProps & { id: string }) {
  const keepsake = keepsakeDef(id);
  return <Tile {...props} title={keepsake.name} text={keepsake.text} kind="Andenken" tone="keepsake" content={() => ({ title: keepsake.name, subtitle: 'Andenken', lines: [keepsake.text] })} />;
}

export function SnackTile({ id, ...props }: TileProps & { id: string }) {
  const snack = snackDef(id);
  return <Tile {...props} title={snack.name} text={snackText(id)} kind="Vorrat" tone="snack" content={() => ({ title: snack.name, subtitle: 'Vorrat zum Vernaschen', lines: [snackText(id)] })} />;
}

/** Fenster über dem Spiel; Escape bzw. B schließt, danach liegt der Fokus wieder dort, wo er war. */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
    // Nur beim Öffnen und Schließen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useInputIntent((intent) => {
    if (intent !== 'cancel') return false;
    onClose();
    return true;
  }, 5);
  return (
    <div className="degg-panel bub-game-panel" role="dialog" aria-modal="true" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button ref={close} type="button" className="bub-game-button" onClick={onClose}>
          Schließen
        </button>
      </header>
      <div className="degg-panel-body">{children}</div>
    </div>
  );
}

/** Deck, Andenken und Vorräte einer Person; gleiche Karten nur einmal. */
export function DeckPanel({ player, name, onClose }: { player: Pick<RunPlayer, 'deck' | 'keepsakes' | 'snacks'>; name: string; onClose: () => void }) {
  const counts = new Map<string, number>();
  for (const id of player.deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  const cards = [...counts].sort(([a], [b]) => cardDef(a).name.localeCompare(cardDef(b).name, 'de'));
  return (
    <Panel title={`Deck von ${name} (${player.deck.length})`} onClose={onClose}>
      <div className="degg-grid">
        {cards.map(([id, count]) => (
          <CardTile key={id} id={id} badge={count > 1 ? `${count}×` : undefined} />
        ))}
        {player.keepsakes.map((id) => (
          <KeepsakeTile key={id} id={id} />
        ))}
        {player.snacks.map((id, i) => (
          <SnackTile key={`${id}-${i}`} id={id} />
        ))}
      </div>
    </Panel>
  );
}
