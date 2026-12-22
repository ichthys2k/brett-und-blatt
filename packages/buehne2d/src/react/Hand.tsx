/** Die Hand als Fächer. Gewählt wird mit Tipp oder A; das Ziel wählt man auf der Bühne. */
import type { CSSProperties } from 'react';
import './stage.css';

export interface HandCard {
  key: string;
  cost: number;
  title: string;
  text: string;
  kind: string;
  tone: 'deed' | 'stance' | 'habit';
  /** Gerade nicht spielbar (bleibt anwählbar, damit man sie lesen kann). */
  blocked?: boolean;
  selected?: boolean;
  hinted?: boolean;
}

export function Hand({ cards, onPick, label }: { cards: HandCard[]; onPick: (key: string) => void; label: string }) {
  const middle = (cards.length - 1) / 2;
  return (
    <div className="bn2-hand" role="group" aria-label={label}>
      {cards.map((card, i) => (
        <button
          key={card.key}
          type="button"
          className="bn2-card"
          data-tone={card.tone}
          data-key={card.key}
          data-hint={card.hinted || undefined}
          aria-pressed={card.selected ?? false}
          aria-disabled={card.blocked || undefined}
          aria-label={`${card.title}, ${card.cost} Tatendrang. ${card.text}`}
          style={{ '--bn2-i': i - middle } as CSSProperties}
          onClick={() => onPick(card.key)}
        >
          <span className="bn2-cost">{card.cost}</span>
          <span className="bn2-kind">{card.kind}</span>
          <span className="bn2-title">{card.title}</span>
          <span className="bn2-text">{card.text}</span>
        </button>
      ))}
    </div>
  );
}
