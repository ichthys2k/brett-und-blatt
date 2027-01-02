/**
 * Quartettkarte im Aufbau der Drachenspiel-Karten (Rahmen, Edelstein oben links, Bild, Namensband, Pergamentfeld):
 * das ganze Motiv und alle Werte auf einer Karte. Eigene Kartenvorlagen aus Anki zeigt weiter `QCard`.
 */
import { getNoteField, useCardCosmetics, useCardOverride, useInspect } from '@brett-und-blatt/ui';
import { useEffect, useState, type CSSProperties } from 'react';
import { CARD_SETS, cardOf, formatWithUnit, groupOf, valueOf, type CardId, type CardSet } from '../sets';
import { GROUP_COLORS, QCard } from './shared';
import './framecard.css';

export function FrameCard({ set, card, highlight, hint, onPick, winner, wide }: { set: CardSet; card: CardId; highlight?: string | null; hint?: string | null; onPick?: (property: string) => void; winner?: boolean; /** Auf flachen Bildschirmen quer (die eigene Karte). */ wide?: boolean }) {
  const data = cardOf(set.id, card, set);
  const group = groupOf(card);
  const groupName = set.groups.find((g) => g.id === group)?.name ?? '';
  const cosmetics = useCardCosmetics();
  const byColon = useCardOverride(`${set.id}:${card}`);
  const byDash = useCardOverride(`${set.id}-${card}`);
  const byId = useCardOverride(card);
  const note = byColon ?? byDash ?? byId;
  const url = data.image ? (cosmetics.mediaUrlMap?.[data.image] ?? (set.id in CARD_SETS ? `quartett/bilder/${set.id}/${data.image}` : undefined)) : undefined;
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  const name = getNoteField(note, 4) || data.name;
  const emoji = getNoteField(note, 5) || data.emoji;
  const inspect = useInspect();
  if (note) return <QCard set={set} card={card} highlight={highlight} hint={hint} onPick={onPick} winner={winner} />;
  const props = inspect.props(() => ({
    title: name,
    subtitle: `${card}${groupName ? ` · ${groupName}` : ''}`,
    image: url && !broken ? { src: url, aspect: 4 / 3 } : undefined,
    emoji,
    stats: set.properties.map((p) => ({ label: p.label, value: formatWithUnit(p, valueOf(set.id, card, p.id, set)) })),
  }));
  return (
    <article {...props} className={`qt-fc ${wide ? 'qt-fc-wide' : ''} ${winner ? 'qt-fc-winner' : ''}`} style={{ '--qt-group': GROUP_COLORS[group] } as CSSProperties} aria-label={`${card} ${name}`}>
      <div className="qt-fc-face">
        <div className="qt-fc-picture">
          {url && !broken ? <img src={url} alt="" draggable={false} onError={() => setBroken(true)} /> : <span>{emoji}</span>}
          <span className="qt-fc-gem">{card}</span>
        </div>
        <div className="qt-fc-name">
          <strong>{name}</strong>
          <small>{groupName}</small>
        </div>
        <ul className="qt-fc-values">
          {set.properties.map((p) => {
            const text = formatWithUnit(p, valueOf(set.id, card, p.id, set));
            const className = `qt-fc-value ${highlight === p.id ? 'qt-fc-chosen' : ''} ${hint === p.id ? 'qt-hint' : ''}`;
            const content = (
              <>
                <span>
                  {p.label}
                  {!p.higherWins && <span title="Hier gewinnt der kleinere Wert"> ▼</span>}
                </span>
                <b>{text}</b>
              </>
            );
            return (
              <li key={p.id}>
                {onPick ? (
                  <button type="button" className={className} onClick={() => onPick(p.id)} aria-label={`${p.label}: ${text}${p.higherWins ? '' : ' (kleiner gewinnt)'}`}>
                    {content}
                  </button>
                ) : (
                  <span className={className}>{content}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
}
