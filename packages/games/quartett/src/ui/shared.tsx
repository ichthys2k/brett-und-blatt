/** Bausteine der Quartett-Oberfläche, die sich das flache Brett und die Leiste am 3D-Tisch teilen. */
import { BUB_QUARTETT_CARD_NOTETYPE, renderCardSide, type GameEvent, type SeatId } from '@brett-und-blatt/engine';
import { GameCard, getNoteField, useCardCosmetics, useCardOverride, useInspect, type InspectContent } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Ask, Trick } from '../rules';
import { CARD_SETS, cardOf, formatWithUnit, groupOf, valueOf, type CardId, type CardSet } from '../sets';

export const SEAT_COLORS = ['#d6336c', '#1c7ed6', '#2f9e44', '#f08c00', '#7048e8', '#0c8599'];
export const GROUP_COLORS: Record<string, string> = { A: '#e03131', B: '#1971c2', C: '#2f9e44', D: '#f08c00', E: '#7048e8', F: '#0c8599', G: '#c2255c', H: '#5c940d' };

export const nameOf = (names: string[], seat: SeatId) => names[seat] ?? `Platz ${seat + 1}`;

/** Eine Quartettkarte: Kopf mit Gruppe, Bild, Name und die Werte – über <GameCard> gerendert. */
export function QCard({
  set,
  card,
  size = 'large',
  highlight,
  onPick,
  hint,
  winner,
}: {
  set: CardSet;
  card: CardId;
  size?: 'large' | 'small';
  /** Hervorgehobene Eigenschaft (die gewählte). */
  highlight?: string | null;
  onPick?: (property: string) => void;
  hint?: string | null;
  winner?: boolean;
}) {
  const data = cardOf(set.id, card, set);
  const group = groupOf(card);
  const groupName = set.groups.find((g) => g.id === group)?.name ?? '';
  const [info, setInfo] = useState(false);
  useEffect(() => setInfo(false), [card]);
  const sources = [...new Set([data.source, ...Object.values(data.sources ?? {})].filter(Boolean))];

  const cosmetics = useCardCosmetics();
  const overrideNote =
    useCardOverride(`${set.id}:${card}`) ??
    useCardOverride(`${set.id}-${card}`) ??
    useCardOverride(card);

  // Bild der Karte (#319): aus einem Anki-Kartenset (Medium) oder bei den Inhalten; Rückfall Emoji.
  const [brokenImage, setBrokenImage] = useState(false);
  const imageUrl = data.image ? (cosmetics.mediaUrlMap?.[data.image] ?? (set.id in CARD_SETS ? `quartett/bilder/${set.id}/${data.image}` : undefined)) : undefined;
  const showImage = Boolean(imageUrl) && !brokenImage;
  useEffect(() => setBrokenImage(false), [imageUrl]);
  // Großfassung (#419) liegt neben der kleinen im Unterordner gross/ und wird erst in der Großansicht geladen.
  // Gibt es sie nicht, verwirft die Großansicht den Fehler still und behält die kleine Fassung.
  const largeUrl = data.image && imageUrl === `quartett/bilder/${set.id}/${data.image}` ? `quartett/bilder/${set.id}/gross/${data.image}` : undefined;
  const effectiveName = getNoteField(overrideNote, 4) || data.name;
  const effectiveEmoji = getNoteField(overrideNote, 5) || data.emoji;
  const effectiveInfo = getNoteField(overrideNote, 29) || set.note;
  const frameAsset = getNoteField(overrideNote, 30);

  const ankiFront = useMemo(() => {
    if (!overrideNote) return undefined;
    return renderCardSide(BUB_QUARTETT_CARD_NOTETYPE, overrideNote, 0, 'front', {
      mediaUrlMap: cosmetics.mediaUrlMap,
    });
  }, [overrideNote, cosmetics.mediaUrlMap]);

  // Großansicht (#418/#419): nur Bild, Name, Gruppe und Werte der offen liegenden Karte.
  const inspect = useInspect();
  const inspectContent = (): InspectContent => ({
    title: effectiveName,
    subtitle: `${card}${groupName ? ` · ${groupName}` : ''}`,
    image: showImage && imageUrl ? { src: imageUrl, largeSrc: largeUrl, aspect: 4 / 3 } : undefined,
    emoji: effectiveEmoji,
    stats: set.properties.map((p) => ({ label: p.label, value: formatWithUnit(p, valueOf(set.id, card, p.id, set)) })),
  });

  const handleCardClick = (e: React.MouseEvent) => {
    if (!onPick || !ankiFront) return;
    const target = (e.target as HTMLElement).closest('.bub-quartett-row');
    if (target) {
      const rows = Array.from(target.parentElement?.querySelectorAll('.bub-quartett-row') ?? []);
      const idx = rows.indexOf(target);
      if (idx >= 0 && set.properties[idx]) {
        onPick(set.properties[idx].id);
      }
    }
  };

  return (
    <GameCard
      ankiFront={ankiFront}
      frameAsset={frameAsset}
      className={`qt-card qt-${size} ${winner ? 'qt-winner' : ''} qt-gamecard`}
      style={{ '--qt-group': GROUP_COLORS[group] } as CSSProperties}
      label={`${card} ${effectiveName}`}
      onClick={handleCardClick}
      extraProps={inspect.props(inspectContent)}
    >
      {!ankiFront && (
        <>
          <header className="qt-card-head">
            <span className="qt-card-id">{card}</span>
            <span className="qt-card-group">{groupName}</span>
            {size === 'large' && (
              <button
                type="button"
                className="qt-info"
                aria-expanded={info}
                aria-label="Quellen der Werte"
                onClick={() => setInfo((open) => !open)}
              >
                ⓘ
              </button>
            )}
          </header>
          <div className={`qt-card-face${showImage ? ' qt-has-image' : ''}`}>
            {showImage && <img className="qt-image" src={imageUrl} alt="" loading="lazy" decoding="async" onError={() => setBrokenImage(true)} />}
            <span className="qt-emoji" aria-hidden="true">
              {effectiveEmoji}
            </span>
            <span className="qt-name">{effectiveName}</span>
          </div>
          {info ? (
            <div className="qt-sources">
              <p>{effectiveInfo}</p>
              <p>Quelle{sources.length > 1 ? 'n' : ''}:</p>
              <ul>
                {sources.map((source) => (
                  <li key={source}>
                    {source!.startsWith('http') ? (
                      <a href={source} target="_blank" rel="noreferrer">
                        {source}
                      </a>
                    ) : (
                      source
                    )}
                  </li>
                ))}
              </ul>
              {set.status && <p className="qt-status">Stand: {set.status}</p>}
            </div>
          ) : (
            <ul className="qt-values">
              {set.properties
                .filter((p) => size === 'large' || !highlight || p.id === highlight)
                .map((p) => {
                  const text = formatWithUnit(p, valueOf(set.id, card, p.id, set));
                  const classes = `qt-value ${highlight === p.id ? 'qt-chosen' : ''} ${hint === p.id ? 'qt-hint' : ''}`;
                  const content = (
                    <>
                      <span className="qt-label">
                        {p.label}
                        {!p.higherWins && (
                          <span className="qt-lower" title="Hier gewinnt der kleinere Wert">
                            {' '}
                            ▼
                          </span>
                        )}
                      </span>
                      <span className="qt-number">{text}</span>
                    </>
                  );
                  return (
                    <li key={p.id}>
                      {onPick ? (
                        <button
                          type="button"
                          className={classes}
                          onClick={() => onPick(p.id)}
                          aria-label={`${p.label}: ${text}${p.higherWins ? '' : ' (kleiner gewinnt)'}`}
                        >
                          {content}
                        </button>
                      ) : (
                        <span className={classes}>{content}</span>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
        </>
      )}
    </GameCard>
  );
}

export function CardBack({ count, label }: { count: number; label: string }) {
  const cosmetics = useCardCosmetics();
  return (
    <GameCard
      faceDown
      size="xs"
      cardBackProps={{ design: cosmetics.cardBack }}
      className="qt-back qt-back-gamecard"
      label={label}
    >
      <span className="qt-back-count">{count}</span>
    </GameCard>
  );
}

/**
 * Aufgedeckte Runden: Jede bleibt `revealMs` stehen, auch wenn Bots inzwischen weiterspielen.
 * Folgen viele Runden schnell aufeinander, wird die Anzeige kürzer, damit sie nicht zurückfällt.
 */
export function useTrickQueue(events: GameEvent[], revealMs: number): Trick | null {
  const [queue, setQueue] = useState<Trick[]>([]);
  const seen = useRef<GameEvent[] | null>(null);
  useEffect(() => {
    if (seen.current === events) return;
    seen.current = events;
    const tricks = events.filter((e) => e.type === 'trick') as unknown as Trick[];
    if (tricks.length > 0) setQueue((q) => [...q, ...tricks]);
  }, [events]);
  const current = queue[0] ?? null;
  useEffect(() => {
    if (!current) return;
    const ms = queue.length > 3 ? Math.min(revealMs, 700) : revealMs;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), ms);
    return () => clearTimeout(timer);
  }, [current, queue.length, revealMs]);
  return current;
}

export function TrickText({ trick, set, names, viewer }: { trick: Trick; set: CardSet; names: string[]; /** Eigener Platz: „du gewinnst“ statt des Namens (Leiste am 3D-Tisch). */ viewer?: SeatId | 'spectator' }) {
  const property = set.properties.find((p) => p.id === trick.property);
  const label = property?.label ?? trick.property;
  if (trick.winner === null) return <>{label}: Gleichstand – die Karten kommen in die Mitte.</>;
  if (trick.winner === viewer)
    return (
      <>
        {label}: Du gewinnst {trick.cards} Karten.
      </>
    );
  return (
    <>
      {label}: {nameOf(names, trick.winner)} gewinnt {trick.cards} Karten.
    </>
  );
}

export function AskText({ ask, set, names }: { ask: Ask; set: CardSet; names: string[] }) {
  return (
    <>
      {nameOf(names, ask.asker)} fragt {nameOf(names, ask.target)} nach {ask.card} {cardOf(set.id, ask.card, set).name} – {ask.got ? 'Treffer!' : 'leider nicht.'}
      {ask.drew.includes(ask.asker) && !ask.got ? ` ${nameOf(names, ask.asker)} zieht eine Karte.` : ''}
    </>
  );
}
