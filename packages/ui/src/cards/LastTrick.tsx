import type { CardId } from '@brett-und-blatt/engine';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { KnsDialog } from '../konsole/KnsDialog';
import { type DeckStyle, PlayingCard } from './PlayingCard.js';

export interface LastTrickPlay {
  seat: number;
  /** Eine Karte im Stichspiel, mehrere gleiche beim Präsidenten. */
  cards: CardId[];
}

export interface LastTrickButtonProps {
  /** Die Legungen des letzten fertigen Stichs in Spielreihenfolge; leer oder `null` blendet den Knopf aus. */
  plays: LastTrickPlay[] | null | undefined;
  winner: number | null | undefined;
  nameOf: (seat: number) => string;
  deckStyle?: DeckStyle;
  className?: string;
}

/**
 * „Letzter Stich“ (#2313): Knopf, der den zuletzt abgeräumten Stich noch einmal zeigt – wer was gelegt und wer ihn
 * bekommen hat. Es ist immer nur dieser eine Stich, wie am echten Tisch.
 */
export function LastTrickButton({ plays, winner, nameOf, deckStyle = 'four-color', className = '' }: LastTrickButtonProps) {
  const [open, setOpen] = useState(false);
  const available = !!plays && plays.length > 0;
  // Neue Runde: Den Stich gibt es nicht mehr, das Fenster soll später nicht von selbst wieder aufgehen.
  if (open && !available) setOpen(false);
  if (!available) return null;
  // Hervorgehoben wird nur die Legung, die den Stich geholt hat (beim Präsidenten legt ein Platz mehrmals).
  const winning = plays.findLastIndex((play) => play.seat === winner);
  return (
    <>
      <button
        type="button"
        className={`bub-lasttrick-button whitespace-nowrap rounded-lg border border-stone-300 dark:border-stone-600 px-3 py-1 text-xs font-semibold bub-game-button ${className}`.trim()}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Letzter Stich
      </button>
      {open &&
        createPortal(
          // Am Sitzring ist die Tischmitte ein Größen-Container: Das Fenster hängt deshalb direkt am Dokument.
          <KnsDialog title="Letzter Stich" size="s" onClose={() => setOpen(false)}>
            <ol className="bub-lasttrick-plays flex flex-wrap items-start justify-center gap-3">
              {plays.map((play, index) => (
                <li key={`${play.seat}-${play.cards.join()}`} className="flex flex-col items-center gap-1">
                  <div className={`flex gap-0.5 rounded-lg p-0.5 ${index === winning ? 'ring-4 ring-amber-400' : ''}`}>
                    {play.cards.map((card) => (
                      <div key={card} style={{ width: play.cards.length > 1 ? 48 : 64 }}>
                        <PlayingCard card={card} deckStyle={deckStyle} />
                      </div>
                    ))}
                  </div>
                  <span className={`max-w-[90px] break-words text-center text-xs ${index === winning ? 'font-bold' : ''}`}>{nameOf(play.seat)}</span>
                </li>
              ))}
            </ol>
            {winner !== null && winner !== undefined && <p className="mt-3 text-center text-sm">Den Stich bekam {nameOf(winner)}.</p>}
          </KnsDialog>,
          document.body,
        )}
    </>
  );
}
