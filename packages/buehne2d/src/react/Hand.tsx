/** Die Hand als Fächer. Gewählt wird mit Tipp oder A; das Ziel wählt man auf der Bühne. */
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import './stage.css';

export interface HandCard {
  key: string;
  cost: number;
  title: string;
  text: string;
  kind: string;
  /** Adresse eines Kartenbilds; ohne Bild bleibt die Karte reine Schrift. */
  art?: string;
  tone: 'deed' | 'stance' | 'habit';
  /** Gerade nicht spielbar (bleibt anwählbar, damit man sie lesen kann). */
  blocked?: boolean;
  selected?: boolean;
  hinted?: boolean;
  /** Eigene Kartenoptik des Spiels; ersetzt den schlichten Aufbau aus Zahl, Bild und Text. */
  face?: ReactNode;
}

export interface HandProps {
  cards: HandCard[];
  onPick: (key: string) => void;
  label: string;
  /** Ergänzt die Eigenschaften eines Kartenknopfs, z. B. um eine Großansicht. */
  extend?: (key: string, props: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>;
}

export function Hand({ cards, onPick, label, extend = (_key, props) => props }: HandProps) {
  const middle = (cards.length - 1) / 2;
  return (
    <div className="bn2-hand" role="group" aria-label={label}>
      {cards.map((card, i) => (
        <button
          key={card.key}
          type="button"
          className={card.face ? 'bn2-card bn2-card-face' : 'bn2-card'}
          data-tone={card.tone}
          data-key={card.key}
          data-hint={card.hinted || undefined}
          data-art={card.art ? '' : undefined}
          aria-pressed={card.selected ?? false}
          aria-disabled={card.blocked || undefined}
          aria-label={`${card.title}, ${card.cost} Tatendrang. ${card.text}`}
          style={{ '--bn2-i': i - middle } as CSSProperties}
          {...extend(card.key, { onClick: () => onPick(card.key) })}
        >
          {card.face ?? (
            <>
              <span className="bn2-cost">{card.cost}</span>
              <span className="bn2-kind">{card.kind}</span>
              {card.art && <img className="bn2-art" src={card.art} alt="" draggable={false} />}
              <span className="bn2-title">{card.title}</span>
              <span className="bn2-text">{card.text}</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}
