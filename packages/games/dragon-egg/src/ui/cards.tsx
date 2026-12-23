/** Karten, Andenken und Vorräte als Knöpfe mit Großansicht; das Deck als Fenster. */
import { cardDef, cardText, isUpgraded, keepsakeDef, snackDef, snackText, TYPE_NAMES, UPGRADE_MARK, type CardType, type RunPlayer } from '@brett-und-blatt/abenteuer';
import { PlainHandCard, PlainZoomCard, type HandKind, type PlainCard } from '@brett-und-blatt/game-drachenspiel/karte';
import { useInputIntent, useInspect, type InspectContent } from '@brett-und-blatt/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { cardPictureId } from './art';

/** Rahmen wie im Drachenspiel: Taten als Kniff, Haltungen als Tier, Gewohnheiten als Aufgabe. */
const FRAMES: Record<CardType, HandKind> = { deed: 'spell', stance: 'minion', habit: 'quest' };
const EMOJI: Record<CardType, string> = { deed: '✨', stance: '🛡️', habit: '🔁' };

export function cardFace(id: string): PlainCard {
  const card = cardDef(id);
  return { id: `degg:${id}`, name: card.name, cost: card.cost, text: cardText(card), picture: cardPictureId(id), emoji: EMOJI[card.type], kind: FRAMES[card.type] };
}

const zoom = (face: PlainCard, subtitle: string, lines: string[]): InspectContent => ({
  title: face.name,
  subtitle,
  lines,
  ...(face.cost === undefined ? {} : { stats: [{ label: 'Tatendrang', value: String(face.cost), tone: 'cost' as const }] }),
  bare: true,
  body: <PlainZoomCard card={face} lines={lines} />,
});

export function cardContent(id: string): InspectContent {
  const card = cardDef(id);
  const better = isUpgraded(id) ? null : cardDef(`${id}${UPGRADE_MARK}`);
  return zoom(cardFace(id), `${TYPE_NAMES[card.type]}${card.rarity ? ' · selten' : ''}`, [
    cardText(card),
    ...(better ? [`Verbessert (${better.cost} Tatendrang): ${cardText(better)}`] : []),
  ]);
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

function Tile({ face, content, onPick, blocked, hinted, price, sold, badge }: TileProps & { face: PlainCard; content: () => InspectContent }) {
  const inspect = useInspect();
  const label = `${face.name}${face.cost === undefined ? '' : `, ${face.cost} Tatendrang`}. ${face.text}${price === undefined ? '' : ` Preis ${price} Knappen.`}${sold ? ' Verkauft.' : ''}`;
  return (
    <button
      type="button"
      className="degg-tile"
      data-hint={hinted || undefined}
      aria-disabled={blocked || sold || undefined}
      aria-label={label}
      {...inspect.props(content, { onClick: () => !blocked && !sold && onPick?.() })}
    >
      <PlainHandCard card={face} />
      {badge && <span className="degg-tile-badge">{badge}</span>}
      {price !== undefined && <span className="degg-tile-price">{sold ? 'verkauft' : `${price} Knappen`}</span>}
    </button>
  );
}

export function CardTile({ id, ...props }: TileProps & { id: string }) {
  return <Tile {...props} face={cardFace(id)} content={() => cardContent(id)} />;
}

export function KeepsakeTile({ id, ...props }: TileProps & { id: string }) {
  const keepsake = keepsakeDef(id);
  const face: PlainCard = { id: `degg:${id}`, name: keepsake.name, text: keepsake.text, emoji: '🎁', kind: 'building' };
  return <Tile {...props} face={face} content={() => zoom(face, 'Andenken', [keepsake.text])} />;
}

export function SnackTile({ id, ...props }: TileProps & { id: string }) {
  const snack = snackDef(id);
  const face: PlainCard = { id: `degg:${id}`, name: snack.name, text: snackText(id), emoji: '🍯', kind: 'trap' };
  return <Tile {...props} face={face} content={() => zoom(face, 'Vorrat zum Vernaschen', [snackText(id)])} />;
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
