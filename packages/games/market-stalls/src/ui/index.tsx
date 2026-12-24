import { Fragment, useRef, type CSSProperties } from 'react';
import type { SeatId } from '@brett-und-blatt/engine';
import { arrangeLabel, SeatRing, CardFan, HandSortBar, useHandOrder, useInspectProps, useMovedFocus, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import {
  STAND_CAPACITY,
  WARES,
  placeCard,
  scores,
  starsOf,
  tally,
  wareOf,
  type MarketStallsMove,
  type MarketStallsState,
} from '../rules';
import { standImage, wareImage } from './bilder';
import './styles.css';

const WARE_NAMES = ['Brot', 'Käse', 'Äpfel', 'Fisch'];
const WARE_ICONS = ['🥖', '🧀', '🍎', '🐟'];
const SEAT_SYMBOLS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

const handCardWidth = (containerWidth: number) => Math.round(Math.min(76, Math.max(50, containerWidth * 0.16), Math.max(44, window.innerHeight * 0.12)));

function cardLabel(card: number): string {
  const stars = starsOf(card);
  return `${card}, ${WARE_NAMES[wareOf(card)]}, ${stars} ${stars === 1 ? 'Stern' : 'Sterne'}`;
}

function WareCard({ card }: { card: number }) {
  const image = wareImage(wareOf(card));
  // Großansicht (#422): Ware als Bild, dazu Zahl und Sterne.
  const inspect = useInspectProps(() => ({
    title: WARE_NAMES[wareOf(card)]!,
    image: image ? { src: image, aspect: 1, round: true } : undefined,
    emoji: WARE_ICONS[wareOf(card)],
    stats: [
      { label: 'Zahl', value: String(card) },
      { label: 'Sterne', value: '★'.repeat(starsOf(card)) },
    ],
  }));
  return (
    <div className={`mst-card mst-w-${wareOf(card)}`} aria-label={cardLabel(card)} {...inspect}>
      <span className="mst-card-number">{card}</span>
      <span className="mst-card-icon" aria-hidden="true">
        {image && <img className="mst-ware-img" src={image} alt="" draggable={false} />}
        <span className="mst-ware-emoji">{WARE_ICONS[wareOf(card)]}</span>
      </span>
      <span className="mst-card-stars" aria-hidden="true">
        {'★'.repeat(starsOf(card))}
      </span>
    </div>
  );
}

/** Sortierungen der Hand: nach Zahl (wie ausgeteilt) oder nach Ware. */
const SORT_MODES = ['number', 'color'] as const;
const SORT_LABELS = { color: 'Ware' };
const sortCards = (cards: readonly number[], mode: (typeof SORT_MODES)[number]) =>
  [...cards].sort((a, b) => (mode === 'color' ? wareOf(a) - wareOf(b) : 0) || a - b);

/** Die Wertung als Tabelle: je Platz Karten und Sterne je Ware, die stärkste Ware markiert. */
function Pantries({ view, seatNames, order }: { view: MarketStallsState; seatNames: string[]; order: SeatId[] }) {
  const tallies = tally(view.pantries);
  const points = scores(view.pantries);
  return (
    <table className="mst-table">
      <thead>
        <tr>
          <th scope="col">Kammer</th>
          {WARES.map((_, ware) => (
            <th key={ware} scope="col" title={WARE_NAMES[ware]} aria-label={WARE_NAMES[ware]}>
              {WARE_ICONS[ware]}
            </th>
          ))}
          <th scope="col">Punkte</th>
        </tr>
      </thead>
      <tbody>
        {order.map((seat) => (
          <tr key={seat}>
            <th scope="row">{seatNames[seat] ?? `Platz ${seat + 1}`}</th>
            {tallies[seat]!.map((entry, ware) => (
              <td
                key={ware}
                className={entry.count === 0 ? 'mst-cell-empty' : entry.points >= 0 && entry.stars > 0 ? 'mst-cell-plus' : entry.best ? 'mst-cell-best' : ''}
                aria-label={`${WARE_NAMES[ware]}: ${entry.count} Karten, ${entry.points} Punkte${entry.best ? ', stärkste Ware' : ''}`}
              >
                {entry.count === 0 ? '·' : `${entry.count}/${entry.stars}★`}
              </td>
            ))}
            <td className="mst-cell-points">{points[seat]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Board({ view, legalMoves, onMove, viewer, seatNames, hint, table }: BoardProps<MarketStallsState, MarketStallsMove>) {
  const mySeat = typeof viewer === 'number' ? viewer : null;
  const handOrder = useHandOrder<number, (typeof SORT_MODES)[number]>({
    storageKey: 'brett-und-blatt:market-stalls-sortierung',
    hand: mySeat !== null ? (view.hands[mySeat] ?? []) : [],
    seat: mySeat,
    modes: SORT_MODES,
    sortBy: sortCards,
    round: view.day,
  });
  const hand = handOrder.hand;
  const handRef = useRef<HTMLDivElement>(null);
  useMovedFocus(handOrder.moved, handRef);
  const selectable = new Set(legalMoves.flatMap((m) => (m.type === 'choose' ? [m.card] : [])));
  const targets = new Set(legalMoves.flatMap((m) => (m.type === 'place' ? [m.stand] : [])));
  const backTargets = new Set(legalMoves.flatMap((m) => (m.type === 'place' && !m.end ? [m.stand] : [])));
  const frontTargets = new Set(legalMoves.flatMap((m) => (m.type === 'place' && m.end === 'front' ? [m.stand] : [])));
  const takeable = new Set(legalMoves.flatMap((m) => (m.type === 'take' ? [m.card] : [])));
  const hintTake = hint?.type === 'take' ? hint.card : null;
  const hintCard = hint?.type === 'choose' ? hint.card : null;
  const hintStand = hint?.type === 'place' ? hint.stand : null;
  const hintFront = hint?.type === 'place' && hint.end === 'front';
  const nameOf = (seat: SeatId) => seatNames[seat] ?? `Platz ${seat + 1}`;
  const current = view.queue[0];
  const mine = mySeat !== null ? view.chosen[mySeat] : null;
  const waiting = view.chosen.filter((card) => card === null).length;

  let status: string;
  if (view.phase === 'over') status = 'Der Markt ist geschlossen.';
  else if (view.phase === 'draft') status = takeable.size > 0 ? 'Such dir eine Karte aus der Auslage aus.' : 'Die anderen suchen ihre Karten aus.';
  else if (view.phase === 'place') {
    if (targets.size === 0) status = `${nameOf(current!.seat)} legt die ${current!.card}.`;
    else {
      const taking = frontTargets.size === 0 && [...targets].every((stand) => placeCard(view.stands, stand, current!.card).forced);
      status = taking ? `Die ${current!.card} passt nirgends: Wähle den Stand, den du nimmst.` : `Wohin mit deiner ${current!.card}?`;
    }
  } else if (selectable.size > 0) status = 'Wähle eine Karte.';
  else status = `Deine Wahl steht. Noch ${waiting} ${waiting === 1 ? 'Wahl' : 'Wahlen'} offen.`;

  const order = mySeat !== null ? [mySeat, ...view.pantries.map((_, seat) => seat).filter((seat) => seat !== mySeat)] : view.pantries.map((_, seat) => seat);

  const center = (
    <>
      <div className="mst-head">
        <span>
          Markttag {view.day} von {view.days}
        </span>
        <span aria-hidden="true">🧺</span>
      </div>

      <div className="mst-stands" aria-label="Die vier Stände">
        {view.stands.map((stand, index) => {
          const target = backTargets.has(index);
          const front = frontTargets.has(index) && current ? placeCard(view.stands, index, current.card, 'front').taken.length : null;
          const outcome = target && current ? placeCard(view.stands, index, current.card) : null;
          const takes = outcome ? outcome.taken.length : 0;
          const stallButton = (
            <button
              type="button"
              disabled={!target}
              onClick={target ? () => onMove({ type: 'place', stand: index }) : undefined}
              className={`mst-stand ${target ? 'mst-stand-target' : ''} ${takes > 0 ? 'mst-stand-take' : ''} ${hintStand === index && !hintFront ? 'mst-stand-hint' : ''}`}
              aria-label={`Stand ${index + 1}: ${stand.length === 0 ? 'leer' : stand.map(cardLabel).join('; ')}${takes > 0 ? `. Du nimmst ${takes} Karten` : target ? '. Hier anlegen' : ''}`}
            >
              {standImage(index) && <img className="mst-stand-art" src={standImage(index)} alt="" aria-hidden="true" draggable={false} />}
              {Array.from({ length: STAND_CAPACITY }, (_, slot) => {
                const card = stand[slot];
                return card !== undefined ? (
                  <WareCard key={card} card={card} />
                ) : (
                  <div key={`leer-${slot}`} className={`mst-slot ${slot === STAND_CAPACITY - 1 ? 'mst-slot-last' : ''}`} aria-hidden="true" />
                );
              })}
              {takes > 0 && <span className="mst-take-note">nimmst {takes}</span>}
            </button>
          );
          if (view.variant !== 'pro') return <Fragment key={index}>{stallButton}</Fragment>;
          return (
            <div key={index} className="mst-stall-pro">
              <button
                type="button"
                className={`mst-front bub-game-button ${hintStand === index && hintFront ? 'mst-stand-hint' : ''}`}
                disabled={front === null}
                onClick={() => onMove({ type: 'place', stand: index, end: 'front' })}
                aria-label={`Vorn an Stand ${index + 1} anlegen${front ? `. Du nimmst ${front} Karten` : ''}`}
              >
                Vorn{front ? ` (nimmst ${front})` : ''}
              </button>
              {stallButton}
            </div>
          );
        })}
      </div>

      {view.phase === 'draft' && (
        <div className="mst-draft" aria-label="Offene Auslage">
          {view.stock.map((card) => (
            <button
              key={card}
              type="button"
              className={`mst-draft-card ${takeable.has(card) ? 'mst-hand-playable' : ''} ${hintTake === card ? 'mst-hand-hint' : ''}`}
              disabled={!takeable.has(card)}
              onClick={() => onMove({ type: 'take', card })}
              aria-label={`${cardLabel(card)}${takeable.has(card) ? ', nehmen' : ''}`}
            >
              <WareCard card={card} />
            </button>
          ))}
        </div>
      )}

      {view.queue.length > 0 && (
        <ol className="mst-queue" aria-label="Aufgedeckte Karten in Legereihenfolge">
          {view.queue.map((play, index) => (
            <li key={play.card} className={index === 0 ? 'mst-queue-now' : ''}>
              <WareCard card={play.card} />
              <span>{nameOf(play.seat)}</span>
            </li>
          ))}
        </ol>
      )}

      <p className="mst-status" aria-live="polite">
        {status}
      </p>

      {mine !== null && mine > 0 && (
        <div className="mst-mine">
          Gewählt: <WareCard card={mine} />
        </div>
      )}

      <div className="mst-pantries">
        <Pantries view={view} seatNames={seatNames} order={order} />
      </div>

    </>
  );

  const own = (
    <>
      {mySeat !== null && hand.length > 0 && (
        <div ref={handRef} className="mst-hand">
          {hand.length > 1 && (
            <HandSortBar
              className="mst-sort"
              sort={handOrder.sort}
              modes={handOrder.modes}
              labels={SORT_LABELS}
              draggable={false}
              onChoose={handOrder.choose}
              arrange={{ active: handOrder.arranging, picked: handOrder.picked !== null, onToggle: handOrder.toggleArranging }}
            />
          )}
          <CardFan
            count={hand.length}
            label="Deine Handkarten"
            cardWidth={handCardWidth}
            minStep={(width) => width * 0.5}
            cardAspect={4 / 3}
            maxRows={2}
            keyOf={(index) => hand[index]!}
            renderCard={(index) => {
              const card = hand[index]!;
              const can = selectable.has(card);
              return (
                <button
                  type="button"
                  data-hand-id={card}
                  className={`mst-hand-card ${can || handOrder.arranging ? 'mst-hand-playable' : ''} ${hintCard === card ? 'mst-hand-hint' : ''} ${handOrder.picked === String(card) ? 'mst-hand-picked' : ''}`}
                  aria-disabled={!can && !handOrder.arranging}
                  aria-pressed={handOrder.arranging ? handOrder.picked === String(card) : undefined}
                  onClick={handOrder.arranging ? () => handOrder.tap(card) : can ? () => onMove({ type: 'choose', card }) : undefined}
                  aria-label={arrangeLabel(handOrder, card, cardLabel(card)) ?? `${cardLabel(card)}${can ? ', wählen' : ''}`}
                >
                  <WareCard card={card} />
                </button>
              );
            }}
          />
        </div>
      )}
    </>
  );

  return (
    <div
      className="mst-board"
      data-phase={view.phase}
      data-around={table ? '' : undefined}
      style={table ? ({ '--mst-seats': view.seats } as CSSProperties) : undefined}
    >
      {table ? (
        <SeatRing
          seats={view.seats}
          bottomSeat={mySeat ?? 0}
          status={table.status}
          bottom={own}
          renderSeat={(seat) => table.seatChip(seat)}
        >
          {center}
        </SeatRing>
      ) : (
        <>{center}{own}</>
      )}
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; seats?: number; className?: string }) {
  // Feste Farbe: Der Ring um das Zeichen ist in jedem Aussehen hell.
  return (
    <span className={className} style={{ color: '#1f2328' }}>
      {SEAT_SYMBOLS[Number(seat) % SEAT_SYMBOLS.length]}
    </span>
  );
}

export const gameUi: GameUi<MarketStallsState, MarketStallsMove> = {
  Board,
  seatsAround: true,
  SeatSymbol,
  seatLabel: (seat) => `Platz ${Number(seat) + 1}`,
  seatDetail: (view, seat) => {
    const count = view.pantries[Number(seat)]?.length ?? 0;
    return `${count} ${count === 1 ? 'Karte' : 'Karten'} in der Kammer`;
  },
  seatScore: (view, seat) => scores(view.pantries)[Number(seat)] ?? null,
  sounds: {
    revealed: 'karten-faecher',
    cardPlayed: 'karte-legen',
    standTaken: 'karten-kaskade',
    newDeal: 'karten-austeilen',
    cardTaken: 'karte-legen',
  },
};
