/** Das Sammelbuch als Fenster: Gegenüber, Karten je Held, Andenken. */
import { HEROES, keepsakeDef, KEEPSAKES, OPPONENTS, type OpponentId } from '@brett-und-blatt/abenteuer';
import { Figure } from '@brett-und-blatt/buehne2d/react';
import { useState } from 'react';
import { bookByHero, readBook } from './bookStore';
import { CardTile, KeepsakeTile, Panel } from './cards';

function Book({ onClose }: { onClose: () => void }) {
  const [book] = useState(readBook);
  const foes = Object.keys(OPPONENTS) as OpponentId[];
  const keepsakes = Object.keys(KEEPSAKES);
  return (
    <Panel title="Sammelbuch" onClose={onClose}>
      <h3>
        Gegenüber ({book.cheered.length} von {foes.length} lachen mit)
      </h3>
      <ul className="degg-book-foes">
        {foes.map((id) => {
          const met = book.met.includes(id);
          const cheered = book.cheered.includes(id);
          return (
            <li key={id} data-met={met || undefined}>
              <span className="degg-book-figure" aria-hidden="true">
                {met ? <Figure figure={id} mood={cheered ? 'won' : 'normal'} action="idle" actionKey={0} dimension="2d" still /> : '?'}
              </span>
              <b>{met ? OPPONENTS[id].name : 'Noch unbekannt'}</b>
              <span>{cheered ? 'lacht mit' : met ? 'grummelt noch' : ''}</span>
            </li>
          );
        })}
      </ul>
      {bookByHero(book).map(({ hero, cards, found, wins }) => (
        <details key={hero}>
          <summary>
            {HEROES[hero].name}: {found.length} von {cards.length} Karten{wins > 0 ? ` · ${wins}-mal am Ziel` : ''}
          </summary>
          <div className="degg-grid">
            {found.map((id) => (
              <CardTile key={id} id={id} />
            ))}
          </div>
        </details>
      ))}
      <details>
        <summary>
          Andenken: {book.keepsakes.length} von {keepsakes.length}
        </summary>
        <div className="degg-grid">
          {book.keepsakes.map((id) => (
            <KeepsakeTile key={keepsakeDef(id).id} id={id} />
          ))}
        </div>
      </details>
    </Panel>
  );
}

export function BookButton({ className = 'degg-choice', label = 'Sammelbuch' }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${className} bub-game-button`} onClick={() => setOpen(true)} aria-label="Sammelbuch">
        {label}
      </button>
      {open && <Book onClose={() => setOpen(false)} />}
    </>
  );
}
