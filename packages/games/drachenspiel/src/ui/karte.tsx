/**
 * Karten im Aussehen des Drachenspiels für andere Spiele (#2184): dieselbe Anki-Vorlage, dieselben Rahmen und
 * Edelsteine wie die Handkarte (#436) und die Zoomkarte (#437), aber ohne Angriff und Leben.
 */
import type { ReactNode } from 'react';
import { GameCard } from '@brett-und-blatt/ui';
import type { CardDefinition } from '../types';
import { cardArtFile } from './cardArt';
import { renderCombatCardAnki, useFitText, type HandKind } from './parts';
import { StatGem } from './symbole';
import './handkarte.css';
import './zoomkarte.css';
import './karte.css';

export type { HandKind };

export interface PlainCard {
  /** Eigene Kennung des fremden Spiels, z. B. `degg:claw`. */
  id: string;
  name: string;
  /** Zahl im Edelstein oben links; ohne sie bleibt er weg. */
  cost?: number;
  text: string;
  /** Karten-id des Drachenspiels, deren gemaltes Bild gezeigt wird. */
  picture?: string;
  emoji: string;
  /** Art bestimmt Rahmen, Fläche und Bildfenster. */
  kind: HandKind;
}

const faces = new Map<string, ReturnType<typeof renderCombatCardAnki>>();

function front(card: PlainCard) {
  const key = JSON.stringify(card);
  let face = faces.get(key);
  if (!face) {
    const def = {
      id: key, name: card.name, cost: card.cost ?? 0, attack: 0, health: 0, emoji: card.emoji, quote: '', isSpell: true, text: card.text,
      ...(card.picture ? { image: cardArtFile(card.picture) } : {}),
    } as CardDefinition;
    face = renderCombatCardAnki(def);
    faces.set(key, face);
  }
  return face;
}

function Face({ card, className = '', children }: { card: PlainCard; className?: string; children?: ReactNode }) {
  return (
    <GameCard ankiFront={front(card)} className={`ds-combat-card-game ds-hand-card ds-hand-${card.kind} ds-hand-plain ${className}`} label={card.name}>
      {card.cost !== undefined && <StatGem kind="cost" value={card.cost} size="hand" className="ds-hand-cost" />}
      {children}
    </GameCard>
  );
}

/** Die Karte in Handgröße; die Breite bestimmt die Umgebung, das Format ist 5:7. Rein optisch, ohne eigene Vorlesezeile. */
export function PlainHandCard({ card }: { card: PlainCard }) {
  return (
    <span className="ds-plain" aria-hidden="true">
      <Face card={card} />
    </span>
  );
}

/** Die Karte groß mit vollem Text, für die Großansicht. */
export function PlainZoomCard({ card, lines }: { card: PlainCard; lines: string[] }) {
  const textRef = useFitText<HTMLDivElement>();
  return (
    <div className="ds-zoom-card">
      <Face card={card} className="ds-zoom-face">
        <div ref={textRef} className="ds-zoom-text">
          {lines.map((line) => (
            <p key={line} className="ds-zoom-rules">
              {line}
            </p>
          ))}
        </div>
      </Face>
    </div>
  );
}
