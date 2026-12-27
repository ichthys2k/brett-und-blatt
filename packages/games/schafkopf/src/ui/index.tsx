import { cardId, type CardId, type SeatId, type Suit } from '@brett-und-blatt/engine';
import {
  CardFan,
  arrangeLabel,
  TrickHandSortBar,
  useTrickHand,
  PlayingCard,
  resolveSharedCardBack,
  RoundSummary,
  type RoundSummaryPlayer,
  TRICK_HAND_MIN_STEP,
  SeatRing,
  LastScoreButton,
  ScoreSheet,
  LastTrickButton,
  TrickTable,
  trickHandCardWidth,
  useTrickDisplay,
  type BoardProps,
  type GameUi,
  type TrickTableSlot,
} from '@brett-und-blatt/ui';
import { schafkopfCardDescription } from '../cardDescription.js';
import { useState } from 'react';
import { schafkopfBreakdown } from '../breakdown';
import './styles.css';
import {
  getContract,
  type SchafkopfContract,
  type SchafkopfGameType,
  type SchafkopfMove,
  type SchafkopfState,
} from '../rules.js';

/** Handkarten in der Hand-Ansicht (#100): Es gibt nur die Hand, also dürfen sie größer sein. */
const HAND_VIEW_CARD_WIDTH = 72;

export function SchafkopfBoard({
  view,
  legalMoves,
  onMove,
  viewer,
  seatNames,
  table,
  handOnly,
  display,
  hint,
}: BoardProps<SchafkopfState, SchafkopfMove>) {
  // Tipp: vorgeschlagener Knopf bzw. vorgeschlagene Karte.
  const tip = (type: SchafkopfMove['type']) => (hint?.type === type ? ' schafkopf-hint' : '');
  const tipMove = (move: SchafkopfMove) => (hint && JSON.stringify(hint) === JSON.stringify(move) ? ' schafkopf-hint' : '');
  const mySeat: number = typeof viewer === 'number' ? viewer : 0;
  // Sortiert nach dem laufenden Spiel (vor der Ansage nach dem üblichen Standardspiel).
  const handOrder = useTrickHand({ game: 'schafkopf', cards: view.hands[mySeat] || [], contract: getContract(view), seat: typeof viewer === 'number' ? viewer : null, round: view.gameNumber });
  const myHand: CardId[] = handOrder.hand;
  const isDeclarer = mySeat === view.declarerSeat;
  const isPartner = mySeat === view.partnerSeat;

  const [selectedGameType, setSelectedGameType] = useState<SchafkopfGameType>('sauspiel');
  const [selectedSuit, setSelectedSuit] = useState<Suit>('C');

  const displayTrick = useTrickDisplay(view.currentTrick, view.completedTricks);

  // 4 TrickTable Slots
  const trickSlots: TrickTableSlot[] = [0, 1, 2, 3].map((seat) => {
    const played = displayTrick.cards.find((p) => p.player === seat);
    const isLead = displayTrick.cards[0]?.player === seat;
    const isWin = displayTrick.winner === seat;
    let label = seatNames[seat] ?? `Spieler ${seat + 1}`;
    if (seat === view.declarerSeat) label += ' (Solist)';
    else if (seat === view.partnerSeat && (view.partnerRevealed || mySeat === view.partnerSeat)) {
      label += ' (Partner)';
    }

    return {
      seat,
      name: label,
      card: played ? played.card : null,
      isLeader: isLead,
      isWinner: isWin,
    };
  });

  // Erlaubte Karten heben sich ab; unerlaubte Klicks lehnt die Spielleitung ohnehin ab.
  const canDouble = legalMoves.some((m) => m.type === 'double');
  const playableCards = new Set(legalMoves.flatMap((m) => (m.type === 'play' ? [m.card] : [])));

  // Kopfzeile
  const header = (
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 flat:py-1 bg-stone-100 dark:bg-stone-800 rounded-xl text-sm">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            Spiel {view.gameNumber} von {view.totalGames}
          </span>
          {view.contract && (
            <span className="text-stone-700 dark:text-stone-300 font-medium">
              {formatContract(view.contract)}
            </span>
          )}
          {view.multiplier > 1 && (
            <span className="px-2 py-0.5 bg-rose-600 text-white rounded text-xs font-bold">
              {view.multiplier}x (Gestoßen)
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs sm:text-sm">
          <span>Geber: {seatNames[view.dealerSeat] ?? `Spieler ${view.dealerSeat + 1}`}</span>
          <LastTrickButton
            plays={view.completedTricks.at(-1)?.cards.map((p) => ({ seat: p.player, cards: [p.card] }))}
            winner={view.completedTricks.at(-1)?.winner}
            nameOf={(seat) => seatNames[seat] ?? `Spieler ${seat + 1}`}
            deckStyle={view.deckStyle}
          />
          {view.phase !== 'roundOver' && view.history.length > 0 && <LastScoreButton sections={schafkopfBreakdown(view.history[view.history.length - 1]!, (s) => seatNames[s] ?? `Spieler ${s + 1}`)} />}
        </div>
      </div>

  );

  const dialogs = (
    <>
      {/* Rufsau-Hinweis am Tisch */}
      {view.contract?.gameType === 'sauspiel' && view.contract.calledSuit && (
        <div className="flex items-center justify-center gap-2 p-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl text-sm text-amber-900 dark:text-amber-200">
          <span>Gerufen:</span>
          <strong className="flex items-center gap-1">
            {formatSuitName(view.contract.calledSuit)}-Sau
          </strong>
          {view.partnerRevealed ? (
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              (Gefallen! Partner ist {seatNames[view.partnerSeat!] ?? `Spieler ${view.partnerSeat! + 1}`})
            </span>
          ) : isPartner ? (
            <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
              (Du bist der geheimer Partner!)
            </span>
          ) : (
            <span className="text-stone-500 text-xs">
              (Partner noch geheim)
            </span>
          )}
        </div>
      )}

      {/* Bidding Phase */}
      {view.phase === 'bidding' && (
        <div className="schafkopf-ask p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl">
          <h3 className="font-semibold text-amber-900 dark:text-amber-200 mb-1">Spielansage</h3>
          <p className="text-sm mb-3 text-stone-700 dark:text-stone-300">
            {legalMoves.length > 0 ? (
              <strong>Du bist am Zug: Spielst du oder sagst du weiter?</strong>
            ) : (
              <span>Warten auf die anderen Spieler...</span>
            )}
          </p>
          {legalMoves.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={`px-4 py-2 bg-stone-200 hover:bg-stone-300 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg text-sm font-medium bub-game-button${tip('pass')}`}
                onClick={() => onMove({ type: 'pass' })}
              >
                Weiter
              </button>
              {legalMoves
                .filter((m) => m.type === 'wantToPlay')
                .map((m) => (
                  <button
                    key={(m as { type: 'wantToPlay'; contractType: SchafkopfGameType }).contractType}
                    type="button"
                    className={`px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary${tipMove(m)}`}
                    onClick={() => onMove(m)}
                  >
                    Ich spiele ({formatGameTypeName((m as { type: 'wantToPlay'; contractType: SchafkopfGameType }).contractType)})
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Declare Phase */}
      {view.phase === 'declare' && isDeclarer && (
        <div className="schafkopf-ask p-4 bg-stone-50 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-700 rounded-xl">
          <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-2">Spielart festlegen</h3>
          <div className="flex flex-wrap gap-2">
            {legalMoves
              .filter((m) => m.type === 'declare')
              .map((m, idx) => {
                const decl = (m as { type: 'declare'; contract: SchafkopfContract }).contract;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary${tipMove(m)}`}
                    onClick={() => onMove(m)}
                  >
                    {formatContract(decl)}
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Sichere Reststiche (#2394) */}
      {legalMoves.some((m) => m.type === 'claimRest') && (
        <div className="flex justify-center">
          <button type="button" className={`px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary${tip('claimRest')}`} onClick={() => onMove({ type: 'claimRest' })}>
            Rest beanspruchen
          </button>
        </div>
      )}

      {/* Doubling Phase */}
      {view.phase === 'doubling' && legalMoves.length > 0 && (
        <div className="schafkopf-ask p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 rounded-xl flex items-center justify-between">
          <span className="text-sm font-medium text-rose-900 dark:text-rose-200">
            {!canDouble
              ? 'Stoßen darf nur die Gegenpartei. Du spielst mit dem Spieler zusammen.'
              : view.retour
                ? 'Retour: Möchtest du zurückstoßen (Wert noch einmal verdoppeln)?'
                : 'Möchtest du stoßen (Wert verdoppeln)?'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className={`px-3 py-1.5 bg-stone-200 hover:bg-stone-300 dark:bg-stone-700 rounded-lg text-xs font-semibold bub-game-button${tip('skipDoubling')}`}
              onClick={() => onMove({ type: 'skipDoubling' })}
            >
              {canDouble ? 'Nein' : 'Weiter'}
            </button>
            {canDouble && (
              <button
                type="button"
                className={`px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold shadow bub-game-button${tip('double')}`}
                onClick={() => onMove({ type: 'double' })}
              >
                Stoßen!
              </button>
            )}
          </div>
        </div>
      )}

    </>
  );

  // Stich-Tisch in der Mitte
  const trick = (
      <div className="schafkopf-trick flex min-h-[90px] flex-1 flex-col">
        <TrickTable
          slots={trickSlots}
          bottomSeat={mySeat}
          deckStyle={view.deckStyle}
          cardWidth={80}
          collecting={displayTrick.collecting}
        />
      </div>

  );

  // Eigene Handkarten
  const hand = (
      <div ref={handOrder.container} className="schafkopf-hand flex w-full flex-col items-center gap-2 mt-auto">
        <div className="text-xs font-medium text-stone-500 dark:text-stone-400 flat:hidden">
          Deine Hand ({myHand.filter((c: CardId) => c !== 'back').length} Karten)
        </div>
        <TrickHandSortBar order={handOrder} />
        <CardFan
          className="w-full pb-1"
          count={myHand.length}
          label="Deine Handkarten"
          cardWidth={handOnly ? HAND_VIEW_CARD_WIDTH : trickHandCardWidth}
          minStep={TRICK_HAND_MIN_STEP}
          maxRows={2}
          keyOf={(idx) => (myHand[idx] === 'back' ? `back-${idx}` : myHand[idx]!)}
          renderCard={(idx) => {
            const card = myHand[idx]!;
            
            return (
              <div data-hand-id={card}>
              <PlayingCard
                card={card === 'back' ? null : card}
                deckStyle={view.deckStyle}
                description={card === 'back' ? undefined : schafkopfCardDescription(card, view)}
                highlight={handOrder.arranging ? null : hint?.type === 'play' && hint.card === card ? 'hint' : playableCards.has(card) ? 'target' : null}
                selected={handOrder.picked === card}
                label={arrangeLabel(handOrder, card, schafkopfCardDescription(card, view))}
                onClick={() => {
                  if (handOrder.arranging) return handOrder.tap(card);
                  if (view.phase === 'play' && card !== 'back') {
                    onMove({ type: 'play', card });
                  }
                }}
              />
              </div>
            );
          }}
        />
      </div>

  );

  // Runden-Auswertung
  const lastSummary =
    view.history.length > 0 && view.phase === 'roundOver'
      ? view.history[view.history.length - 1]
      : null;

  const roundPlayers: RoundSummaryPlayer[] = Array.from({ length: 4 }, (_, s) => {
    const currentScore = view.scores[s] ?? 0;
    const roundChange = lastSummary ? (lastSummary.scorePerPlayer[s] ?? 0) : 0;
    let detail: string | null = null;

    if (lastSummary) {
      if (s === lastSummary.declarerSeat) {
        detail = lastSummary.contract.gameType === 'sauspiel' ? 'Spieler (Rufspiel)' : 'Alleinspieler';
      } else if (s === lastSummary.partnerSeat && lastSummary.contract.gameType === 'sauspiel') {
        detail = 'Mitspieler (Rufkarte)';
      } else {
        detail = 'Gegenspieler';
      }
    }

    return {
      seat: s,
      name: seatNames[s] ?? `Spieler ${s + 1}`,
      previousScore: currentScore - roundChange,
      roundChange,
      currentScore,
      detail,
      isMe: s === mySeat,
    };
  });

  const roundEnd = (
    <>
      {(view.phase === 'roundOver' || view.phase === 'passedOut') && (
        <RoundSummary
          modal={Boolean(table)}
          title={view.phase === 'passedOut' ? 'Alle weiter – neu geben' : `Spiel ${view.gameNumber} beendet`}
          subtitle={
            lastSummary ? (
              lastSummary.won ? (
                <span className="text-emerald-400">Spielende Partei hat gewonnen!</span>
              ) : (
                <span className="text-rose-400">Spielende Partei hat verloren!</span>
              )
            ) : (
              'Kein Spiel angesagt.'
            )
          }
          roundDetail={
            lastSummary ? (
              <>
                <p>{roundDetail(view)}</p>
                <ScoreSheet
                  sections={schafkopfBreakdown(
                    lastSummary,
                    (s) => seatNames[s] ?? `Spieler ${s + 1}`,
                    Object.fromEntries([0, 1, 2, 3].map((s) => [s, view.completedTricks.filter((t) => t.winner === s).reduce((sum, t) => sum + t.points, 0)])),
                  )}
                />
              </>
            ) : null
          }
          players={roundPlayers}
          actions={
            <button
              type="button"
              className={`bub-round-summary-btn bg-emerald-500 hover:bg-emerald-400 text-stone-950${tip('nextGame')}`}
              onClick={() => onMove({ type: 'nextGame' })}
            >
              Nächstes Spiel
            </button>
          }
        />
      )}
    </>
  );


  return (
    <div className={`schafkopf-root flex h-full flex-col w-full mx-auto p-1 gap-2 sm:p-2 flat:p-0 ${table ? '' : 'max-w-4xl'}`}>
      {header}
      {table ? (
        <SeatRing
          seats={seatNames.length}
          bottomSeat={mySeat}
          status={table.status}
          bottom={display ? undefined : hand}
          renderSeat={(seat) => (
            <>
              {(display || seat !== mySeat) && (view.hands[seat]?.length ?? 0) > 0 && (
                <div className="w-20" aria-hidden="true">
                  <CardFan
                    count={view.hands[seat]!.length}
                    label=""
                    cardWidth={16}
                    renderCard={() => (
                      <PlayingCard
                        card={null}
                        deckStyle={view.deckStyle}
                        cardBackProps={resolveSharedCardBack({ deckStyle: view.deckStyle })}
                      />
                    )}
                  />
                </div>
              )}
              {table.seatChip(seat)}
            </>
          )}
        >
          {dialogs}
          {roundEnd}
          {trick}
        </SeatRing>
      ) : handOnly ? (
        // Hand-Ansicht (#100): der Stich klein als Zusammenfassung des Tisches, darunter die eigene Hand.
        <>
          {dialogs}
          <div className="flex min-h-[170px] flex-col">
            <TrickTable slots={trickSlots} bottomSeat={mySeat} deckStyle={view.deckStyle} cardWidth={44} collecting={displayTrick.collecting} />
          </div>
          {hand}
          {roundEnd}
        </>
      ) : (
        <>
          {dialogs}
          {trick}
          {!display && hand}
          {roundEnd}
        </>
      )}
    </div>
  );
}

/** Kleingedrucktes zur Abrechnung: bei Bettel und Tout zählen Stiche, sonst Augen. */
function roundDetail(view: SchafkopfState): string {
  const last = view.history[view.history.length - 1]!;
  const played = view.completedTricks.length;
  const total = view.sheet === 'short' ? 6 : 8;
  const early = played < total ? ` – entschieden nach ${played} von ${total} Stichen` : '';
  if (last.contract.gameType === 'bettel') return last.won ? 'Kein einziger Stich – Bettel gewonnen.' : `Der Spieler hat einen Stich gemacht${early}.`;
  if (last.contract.tout) return last.won ? 'Alle Stiche – Tout gewonnen.' : `Die Gegner haben einen Stich gemacht${early}.`;
  const extras = [
    last.schwarz ? 'Schwarz' : last.schneider ? 'Schneider' : null,
    last.laufende ? `${last.laufende} Laufende` : null,
    last.gamePoints ? `${last.gamePoints} Punkte` : null,
  ].filter(Boolean);
  return `Augen: ${last.declarerEyes} : ${last.opponentEyes}${extras.length > 0 ? ` • ${extras.join(' • ')}` : ''}`;
}

function formatSuitName(suit: Suit): string {
  switch (suit) {
    case 'C':
      return 'Eichel';
    case 'S':
      return 'Gras';
    case 'H':
      return 'Herz';
    case 'D':
      return 'Schellen';
  }
}

function formatGameTypeName(type: SchafkopfGameType): string {
  switch (type) {
    case 'sauspiel':
      return 'Sauspiel';
    case 'wenz':
      return 'Wenz';
    case 'solo':
      return 'Farbsolo';
    case 'geier':
      return 'Geier';
    case 'farbwenz':
      return 'Farbwenz';
    case 'bettel':
      return 'Bettel';
    case 'ramsch':
      return 'Ramsch';
  }
}

function formatContract(contract: SchafkopfContract): string {
  let text = formatGameTypeName(contract.gameType);
  if (contract.calledSuit) {
    text += ` auf die ${formatSuitName(contract.calledSuit)}-Sau`;
  }
  if (contract.trumpSuit) {
    text += ` (${formatSuitName(contract.trumpSuit)})`;
  }
  if (contract.tout) text += ' Tout';
  return text;
}

export const gameUi: GameUi<SchafkopfState, SchafkopfMove> = {
  handView: true,
  Board: SchafkopfBoard,
  seatsAround: true,
  sounds: {
    cardPlayed: 'karte-legen',
    trickTaken: 'stich-einsammeln',
    announced: (event) => {
      const contract = (event.detail as { contract?: { gameType?: string; tout?: boolean } } | undefined)?.contract;
      if (event.call === 'double') return 'klopfen-stoss';
      if (contract?.tout) return 'ruf-tout';
      if (contract?.gameType === 'sauspiel') return 'ruf-sauspiel';
      if (contract?.gameType === 'wenz' || contract?.gameType === 'farbwenz') return 'ruf-wenz';
      if (contract?.gameType === 'solo') return 'ruf-solo';
      return 'ansage';
    },
    newDeal: 'karten-austeilen',
  },
  SeatSymbol: ({ className }) => <span className={className}>🎴</span>,
  seatLabel: (seat: SeatId) => `Spieler ${seat + 1}`,
  seatDetail: (view: SchafkopfState, seat: SeatId) => {
    const score = view.scores[seat] ?? 0;
    return `${score} Pkt`;
  },
};
