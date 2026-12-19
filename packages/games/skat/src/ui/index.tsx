import { sortHand, cardEyePoints, cardSuit, type CardId, type SeatId } from '@brett-und-blatt/engine';
import {
  CardFan,
  PlayingCard,
  resolveSharedCardBack,
  RoundSummary,
  type RoundSummaryPlayer,
  SeatRing,
  TRICK_HAND_MIN_STEP,
  TrickTable,
  trickHandCardWidth,
  useTrickDisplay,
  QuietStage,
  type BoardProps,
  type GameUi,
  type QuietTable,
  type TrickTableSlot,
} from '@brett-und-blatt/ui';
import { biddingStrength } from '../bots.js';
import './styles.css';
import { skatCardDescription } from '../cardDescription.js';
import { useState, type ReactNode } from 'react';
import {
  getContract,
  plainDeclaration,
  ALL_BID_VALUES,
  SKAT_BASE_VALUES,
  calculateGameValue,
  countSpitzen,
  nextPossibleBid,
  type SkatDeclaration,
  type SkatGameType,
  type SkatMove,
  type SkatState,
} from '../rules.js';

/** Handkarten in der Hand-Ansicht (#100): Es gibt nur die Hand, also dürfen sie größer sein. */
const HAND_VIEW_CARD_WIDTH = 72;

export function SkatBoard({
  view,
  legalMoves,
  onMove,
  viewer,
  seatNames,
  table,
  handOnly,
  display,
}: BoardProps<SkatState, SkatMove>) {
  const mySeat: number = typeof viewer === 'number' ? viewer : view.activeSeats[0];
  const isDeclarer = mySeat === view.declarerSeat;
  // Sortiert nach dem laufenden Spiel (vor der Ansage nach dem üblichen Standardspiel).
  const myHand: CardId[] = sortHand(view.hands[mySeat] || [], getContract(view));

  const [selectedToDiscard, setSelectedToDiscard] = useState<CardId[]>([]);
  const [selectedGameType, setSelectedGameType] = useState<SkatGameType>('grand');

  const displayTrick = useTrickDisplay(view.currentTrick, view.completedTricks);

  const trickSlots: TrickTableSlot[] = view.activeSeats.map((seat: number) => {
    const played = displayTrick.cards.find((p) => p.player === seat);
    const isLead = displayTrick.cards[0]?.player === seat;
    const isWin = displayTrick.winner === seat;
    const name = seatNames[seat] ?? `Spieler ${seat + 1}${seat === view.declarerSeat ? ' (Alleinspieler)' : ''}`;
    return {
      seat,
      name,
      card: played ? played.card : null,
      isLeader: isLead,
      isWinner: isWin,
    };
  });

  // Erlaubte Karten heben sich ab; unerlaubte Klicks lehnt die Spielleitung ohnehin ab.
  const playableCards = new Set(legalMoves.flatMap((m) => (m.type === 'play' ? [m.card] : [])));

  // Kopfzeile mit Status und Spielstand
  const header = (
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 flat:py-1 bg-stone-100 dark:bg-stone-800 rounded-xl text-sm">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            Spiel {view.gameNumber} von {view.totalGames}
          </span>
          {view.declarerSeat !== null && (
            <span className="text-stone-600 dark:text-stone-300">
              Alleinspieler: <strong>{seatNames[view.declarerSeat] ?? `Spieler ${view.declarerSeat + 1}`}</strong> ({view.declaration ? formatDeclaration(view.declaration) : 'Ansage offen'})
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 text-xs sm:text-sm">
          {view.countEyes && (
            <span>
              Augen: {view.declarerEyes} (Allein) : {view.opponentEyes} (Gegner)
            </span>
          )}
          <span>
            Geber: {seatNames[view.dealerSeat] ?? `Spieler ${view.dealerSeat + 1}`}
          </span>
        </div>
      </div>
  );

  const dialogs = (
    <>
      {/* Runden-Ablauf & Dialoge */}
      {view.phase === 'bidding' && (
        <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl">
          <h3 className="font-semibold text-amber-900 dark:text-amber-200 mb-2">Reizen</h3>
          <p className="text-sm mb-3 text-stone-700 dark:text-stone-300">
            {view.biddingSpeaker === mySeat ? (
              <strong>Du bist am Zug zu sprechen!</strong>
            ) : (
              <span>{seatNames[view.biddingSpeaker] ?? `Spieler ${view.biddingSpeaker + 1}`} ist am Zug.</span>
            )}
            {' '}(Aktuelles Gebot: {view.currentBidValue > 0 ? view.currentBidValue : 'Noch kein Gebot'})
          </p>

          {view.biddingSpeaker === mySeat && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="px-4 py-2 bg-stone-200 hover:bg-stone-300 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg text-sm font-medium bub-game-button"
                onClick={() => onMove({ type: 'pass' })}
              >
                Passe
              </button>
              {view.currentBidValue === 0 && !view.biddingAwaitingAnswer ? (
                <button
                  type="button"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary"
                  onClick={() => onMove({ type: 'bid', value: 18 })}
                >
                  18 sagen
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary"
                    onClick={() => onMove({ type: 'hold' })}
                  >
                    {view.currentBidValue === 0 ? 'Spielen (18)' : `Halten (${view.currentBidValue})`}
                  </button>
                  {view.currentBidValue > 0 && (
                    <button
                      type="button"
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary"
                      onClick={() => onMove({ type: 'bid', value: nextPossibleBid(view.currentBidValue) })}
                    >
                      {nextPossibleBid(view.currentBidValue)} sagen
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {view.phase === 'skatDecision' && isDeclarer && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-xl">
          <h3 className="font-semibold text-emerald-900 dark:text-emerald-200 mb-2">Skat aufnehmen?</h3>
          <p className="text-sm mb-3 text-stone-700 dark:text-stone-300">
            Du hast das Reizen mit {view.highestBid} gewonnen. Möchtest du den Skat aufnehmen oder verdeckt Hand spielen?
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary"
              onClick={() => onMove({ type: 'takeSkat' })}
            >
              Skat aufnehmen
            </button>
            <button
              type="button"
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary"
              onClick={() => onMove({ type: 'playHand' })}
            >
              Hand spielen (+1 Gewinnstufe)
            </button>
          </div>
        </div>
      )}

      {view.phase === 'discard' && isDeclarer && (
        <div className="p-4 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-300 dark:border-indigo-800 rounded-xl">
          <h3 className="font-semibold text-indigo-900 dark:text-indigo-200 mb-1">2 Karten drücken</h3>
          <p className="text-sm mb-3 text-stone-700 dark:text-stone-300">
            Wähle zwei Karten aus deiner Hand, die verdeckt in den Skat gelegt werden ({selectedToDiscard.length}/2 gewählt).
          </p>
          <button
            type="button"
            disabled={selectedToDiscard.length !== 2}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary"
            onClick={() => {
              if (selectedToDiscard.length === 2) {
                onMove({ type: 'discard', cards: [selectedToDiscard[0], selectedToDiscard[1]] });
                setSelectedToDiscard([]);
              }
            }}
          >
            Ausgewählte 2 Karten drücken
          </button>
        </div>
      )}

      {view.phase === 'declare' && isDeclarer && (
        <div className="p-4 bg-stone-50 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-700 rounded-xl">
          <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-2">Spiel ansagen</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
            {(['grand', 'C', 'S', 'H', 'D', 'null'] as SkatGameType[]).map((g) => (
              <button
                key={g}
                type="button"
                className={`p-3 rounded-lg border text-left transition-all ${
                  selectedGameType === g
                    ? 'border-amber-500 bg-amber-100 dark:bg-amber-900/40 font-bold'
                    : 'border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'
                }`}
                onClick={() => setSelectedGameType(g)}
              >
                <div className="text-sm">{formatGameTypeName(g)}</div>
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  Grundwert {SKAT_BASE_VALUES[g]}
                </div>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary"
            onClick={() => {
              onMove(plainDeclaration(view, selectedGameType));
            }}
          >
            {formatGameTypeName(selectedGameType)} ansagen
          </button>
        </div>
      )}

    </>
  );

  // Stich-Tisch in der Mitte
  const trick = (
      <div className="flex min-h-[90px] flex-1 flex-col">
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
      <div className="flex w-full flex-col items-center gap-2 mt-auto">
        <div className="text-xs font-medium text-stone-500 dark:text-stone-400 flat:hidden">
          Deine Hand ({myHand.filter((c: CardId) => c !== 'back').length} Karten)
        </div>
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
            const isSelected = selectedToDiscard.includes(card);
            return (
              <PlayingCard
                card={card === 'back' ? null : card}
                deckStyle={view.deckStyle}
                description={card === 'back' ? undefined : skatCardDescription(card, view)}
                highlight={playableCards.has(card) ? 'target' : null}
                selected={isSelected}
                onClick={() => {
                  if (view.phase === 'discard' && isDeclarer) {
                    if (selectedToDiscard.includes(card)) {
                      setSelectedToDiscard(selectedToDiscard.filter((c) => c !== card));
                    } else if (selectedToDiscard.length < 2) {
                      setSelectedToDiscard([...selectedToDiscard, card]);
                    }
                  } else if (view.phase === 'play' && card !== 'back') {
                    onMove({ type: 'play', card });
                  }
                }}
              />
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

  const roundPlayers: RoundSummaryPlayer[] = Array.from({ length: view.playerCount }, (_, s) => {
    const currentScore = view.scores[s] ?? 0;
    let roundChange = 0;
    let detail: string | null = null;

    if (lastSummary) {
      if (s === lastSummary.declarerSeat) {
        roundChange = lastSummary.declarerScoreDiff;
        detail = `Alleinspieler · ${lastSummary.declarerEyes} Augen`;
      } else if (view.activeSeats.includes(s)) {
        roundChange = lastSummary.opponentScoreDiff;
        detail = `Gegenspieler · ${120 - lastSummary.declarerEyes} Augen`;
      } else {
        roundChange = 0;
        detail = 'Aussetzer (Geber)';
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
          title={view.phase === 'passedOut' ? 'Spiel eingepasst' : `Spiel ${view.gameNumber} beendet`}
          subtitle={
            lastSummary ? (
              lastSummary.won ? (
                <span className="text-emerald-400">
                  Alleinspieler ({seatNames[lastSummary.declarerSeat] ?? `Spieler ${lastSummary.declarerSeat + 1}`}) gewinnt!
                </span>
              ) : (
                <span className="text-rose-400">
                  Alleinspieler ({seatNames[lastSummary.declarerSeat] ?? `Spieler ${lastSummary.declarerSeat + 1}`}) verliert!
                </span>
              )
            ) : (
              'Alle haben gepasst – neu geben.'
            )
          }
          roundDetail={
            lastSummary ? (
              <span>
                Spielwert: {lastSummary.gameValue} (Reizwert: {lastSummary.highestBid})
                {' • '}Augen: {lastSummary.declarerEyes} : {120 - lastSummary.declarerEyes}
              </span>
            ) : null
          }
          players={roundPlayers}
          actions={
            <button
              type="button"
              className="bub-round-summary-btn bg-amber-500 hover:bg-amber-400 text-stone-950"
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
    <div className={`flex h-full flex-col w-full mx-auto p-1 gap-2 sm:p-2 flat:p-0 ${table ? '' : 'max-w-4xl'}`}>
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

function formatGameTypeName(type: SkatGameType): string {
  switch (type) {
    case 'grand':
      return 'Grand';
    case 'null':
      return 'Null';
    case 'C':
      return 'Kreuz';
    case 'S':
      return 'Pik';
    case 'H':
      return 'Herz';
    case 'D':
      return 'Karo';
  }
}

function formatDeclaration(decl: SkatDeclaration): string {
  let text = formatGameTypeName(decl.gameType);
  if (decl.hand) text += ' Hand';
  if (decl.ouvert) text += ' Ouvert';
  if (decl.schneider) text += ' Schneider';
  if (decl.schwarz) text += ' Schwarz';
  return text;
}

/**
 * Ruhiger Tisch des Märchenstammtischs beim Skat (#1069, F4b): zwei (bei vier Spielern drei) Figuren im Halbkreis, in
 * der Mitte der Stich und das laufende Spiel, unten die eigene Hand und die Knöpfe fürs Reizen, Drücken und Ansagen.
 * Rahmen, Sprechblasen und Menü kommen aus `QuietStage`.
 */
function QuietSkat({ view, legalMoves, onMove, viewer, seatNames, activeSeat, chatter, quiet: table }: BoardProps<SkatState, SkatMove> & { quiet: QuietTable }) {
  const mySeat: number = typeof viewer === 'number' ? viewer : view.activeSeats[0]!;
  const isDeclarer = mySeat === view.declarerSeat;
  const myHand: CardId[] = sortHand(view.hands[mySeat] || [], getContract(view));
  const [discard, setDiscard] = useState<CardId[]>([]);
  const [gameType, setGameType] = useState<SkatGameType>('grand');
  const displayTrick = useTrickDisplay(view.currentTrick, view.completedTricks);
  const playable = new Set(legalMoves.flatMap((m) => (m.type === 'play' ? [m.card] : [])));
  const nameOf = (seat: number) => (seat === mySeat ? 'Du' : (table.figures[seat as SeatId]?.name ?? seatNames[seat] ?? `Spieler ${seat + 1}`));
  const others = view.activeSeats
    .map((_, i) => view.activeSeats[(view.activeSeats.indexOf(mySeat) + 1 + i) % view.activeSeats.length]!)
    .filter((seat) => seat !== mySeat)
    .map((seat) => ({
      seat: seat as SeatId,
      status: `${view.scores[seat] ?? 0} Pkt${seat === view.declarerSeat ? ' · Allein' : ''}`,
      turn: activeSeat === seat && !table.dealPending && view.phase !== 'roundOver' && view.phase !== 'passedOut',
    }));
  const slots: TrickTableSlot[] = view.activeSeats.map((seat) => {
    const played = displayTrick.cards.find((p) => p.player === seat);
    return { seat, name: nameOf(seat), card: played ? played.card : null, isLeader: displayTrick.cards[0]?.player === seat, isWinner: displayTrick.winner === seat };
  });
  const last = view.history.length > 0 ? view.history[view.history.length - 1] : null;
  const dealResult =
    view.phase === 'passedOut'
      ? 'Alle haben gepasst – neu geben.'
      : last && view.phase === 'roundOver'
        ? `${nameOf(last.declarerSeat)} ${last.declarerSeat === mySeat ? (last.won ? 'gewinnst' : 'verlierst') : last.won ? 'gewinnt' : 'verliert'} ${last.declaration ? formatDeclaration(last.declaration) : ''} mit ${last.declarerEyes} Augen · ${last.declarerScoreDiff > 0 ? '+' : ''}${last.declarerScoreDiff}`
        : undefined;
  const speaking = view.phase === 'bidding' ? `${nameOf(view.biddingSpeaker)} ${view.biddingSpeaker === mySeat ? 'bist' : 'ist'} dran · Gebot ${view.currentBidValue > 0 ? view.currentBidValue : '–'}` : null;

  const center = (
    <div className="skat-quiet-center">
      {view.declaration && view.declarerSeat !== null ? (
        <p className="skat-quiet-game">
          {nameOf(view.declarerSeat)} {view.declarerSeat === mySeat ? 'spielst' : 'spielt'} <b>{formatDeclaration(view.declaration)}</b>
          {view.countEyes ? ` · Augen ${view.declarerEyes} : ${view.opponentEyes}` : ''}
        </p>
      ) : (
        <p className="skat-quiet-game">{speaking ?? (view.declarerSeat !== null ? `${nameOf(view.declarerSeat)} ${view.declarerSeat === mySeat ? 'hast' : 'hat'} das Reizen gewonnen (${view.highestBid})` : ' ')}</p>
      )}
      <div className="skat-quiet-trick">
        <TrickTable slots={slots} bottomSeat={mySeat} deckStyle={view.deckStyle} cardWidth={60} collecting={displayTrick.collecting} />
      </div>
    </div>
  );

  const mine = (
    <div className="skat-quiet-hand">
      <CardFan
        className="w-full"
        count={myHand.length}
        label="Deine Handkarten"
        cardWidth={trickHandCardWidth}
        minStep={TRICK_HAND_MIN_STEP}
        maxRows={2}
        keyOf={(idx) => (myHand[idx] === 'back' ? `back-${idx}` : myHand[idx]!)}
        renderCard={(idx) => {
          const card = myHand[idx]!;
          return (
            <PlayingCard
              card={card === 'back' ? null : card}
              deckStyle={view.deckStyle}
              description={card === 'back' ? undefined : skatCardDescription(card, view)}
              highlight={playable.has(card) ? 'target' : null}
              selected={discard.includes(card)}
              onClick={() => {
                if (view.phase === 'discard' && isDeclarer) setDiscard((now) => (now.includes(card) ? now.filter((c) => c !== card) : now.length < 2 ? [...now, card] : now));
                else if (view.phase === 'play' && card !== 'back') onMove({ type: 'play', card });
              }}
            />
          );
        }}
      />
    </div>
  );

  const can = (type: SkatMove['type']) => legalMoves.some((m) => m.type === type);
  let actions: ReactNode = <span className="skat-quiet-wait">{activeSeat !== null && activeSeat !== undefined && activeSeat !== mySeat && !table.dealPending ? `${nameOf(activeSeat)} ist dran …` : ' '}</span>;
  if (can('nextGame') && !table.dealPending) {
    actions = (
      <button type="button" className="skat-quiet-btn skat-quiet-primary bub-game-button bub-game-primary" data-bub-autofocus="quiet-next" onClick={() => onMove({ type: 'nextGame' })}>
        Nächstes Spiel
      </button>
    );
  } else if (view.phase === 'bidding' && view.biddingSpeaker === mySeat) {
    actions = (
      <div className="skat-quiet-row">
        <button type="button" className="skat-quiet-btn bub-game-button" onClick={() => onMove({ type: 'pass' })}>
          {view.biddingAwaitingAnswer ? 'Weg' : 'Passe'}
        </button>
        {view.biddingAwaitingAnswer ? (
          <button type="button" className="skat-quiet-btn skat-quiet-primary bub-game-button bub-game-primary" data-bub-autofocus="quiet-hold" onClick={() => onMove({ type: 'hold' })}>
            Hab ich ({Math.max(18, view.currentBidValue)})
          </button>
        ) : (
          <button type="button" className="skat-quiet-btn skat-quiet-primary bub-game-button bub-game-primary" data-bub-autofocus="quiet-bid" onClick={() => onMove({ type: 'bid', value: view.currentBidValue === 0 ? 18 : nextPossibleBid(view.currentBidValue) })}>
            {view.currentBidValue === 0 ? 18 : nextPossibleBid(view.currentBidValue)} sagen
          </button>
        )}
      </div>
    );
  } else if (view.phase === 'skatDecision' && isDeclarer) {
    actions = (
      <div className="skat-quiet-row">
        <button type="button" className="skat-quiet-btn skat-quiet-primary bub-game-button bub-game-primary" data-bub-autofocus="quiet-skat" onClick={() => onMove({ type: 'takeSkat' })}>
          Skat aufnehmen
        </button>
        <button type="button" className="skat-quiet-btn bub-game-button" onClick={() => onMove({ type: 'playHand' })}>
          Hand spielen
        </button>
      </div>
    );
  } else if (view.phase === 'discard' && isDeclarer) {
    actions = (
      <div className="skat-quiet-row">
        <span className="skat-quiet-wait">Zwei Karten drücken ({discard.length}/2)</span>
        <button
          type="button"
          className="skat-quiet-btn skat-quiet-primary bub-game-button bub-game-primary"
          disabled={discard.length !== 2}
          onClick={() => {
            if (discard.length === 2) onMove({ type: 'discard', cards: [discard[0]!, discard[1]!] });
            setDiscard([]);
          }}
        >
          Drücken
        </button>
      </div>
    );
  } else if (view.phase === 'declare' && isDeclarer) {
    actions = (
      <div className="skat-quiet-declare">
        <div className="skat-quiet-row">
          {(['grand', 'C', 'S', 'H', 'D', 'null'] as SkatGameType[]).map((g) => (
            <button key={g} type="button" className="skat-quiet-chip bub-game-button" aria-pressed={gameType === g} onClick={() => setGameType(g)}>
              {formatGameTypeName(g)}
            </button>
          ))}
        </div>
        <button type="button" className="skat-quiet-btn skat-quiet-primary bub-game-button bub-game-primary" data-bub-autofocus="quiet-declare" onClick={() => onMove(plainDeclaration(view, gameType))}>
          {formatGameTypeName(gameType)} ansagen
        </button>
      </div>
    );
  }

  return (
    <QuietStage
      label="Märchenstammtisch: Skat"
      top={
        <>
          Spiel <b>{view.gameNumber}</b>/{view.totalGames} · Du {view.scores[mySeat] ?? 0} Pkt
        </>
      }
      seats={others}
      seatNames={seatNames}
      chatter={chatter}
      table={table}
      center={center}
      mine={mine}
      actions={actions}
      dealResult={dealResult}
      dealLabel="Tippen zum Weiterspielen"
    />
  );
}

function Board(props: BoardProps<SkatState, SkatMove>) {
  // Märchenstammtisch (#1069, F4b): ein Mensch allein mit Figuren bekommt den ruhigen Tisch.
  if (props.chatter?.table) return <QuietSkat {...props} quiet={props.chatter.table} />;
  return <SkatBoard {...props} />;
}

export const gameUi: GameUi<SkatState, SkatMove> = {
  handView: true,
  quietTable: true,
  // Marotten (#1069, F4b): beim Reizen verrät die Figur ab und zu, wie gut ihr Blatt ist.
  figureStrength: (view, seat) => biddingStrength(view, seat),
  Board,
  seatsAround: true,
  // Serie (#560): Aufgeben vor Ende der ersten Runde zählt im Partiebuch nicht.
  seriesRoundsDone: (view) => {
    const finished = view.phase === 'roundOver' || view.phase === 'passedOut' ? 1 : 0;
    return Math.max(0, Math.min(view.totalGames, view.gameNumber - 1 + finished));
  },
  sounds: {
    cardPlayed: 'karte-legen',
    trickTaken: 'stich-einsammeln',
    announced: (event) => {
      const detail = event.detail as { declaration?: { schwarz?: boolean; schneider?: boolean; ouvert?: boolean; hand?: boolean } } | undefined;
      const d = detail?.declaration;
      if (event.call === 'bid') return 'reizen-klopfen';
      if (event.call === 'playHand') return 'ruf-hand';
      if (d?.ouvert) return 'ruf-ouvert';
      if (d?.schwarz) return 'ruf-schwarz';
      if (d?.schneider) return 'ruf-schneider';
      return 'ansage';
    },
    newDeal: 'karten-austeilen',
  },
  SeatSymbol: ({ className }) => <span className={className}>🃏</span>,
  seatLabel: (seat: SeatId) => `Spieler ${seat + 1}`,
  seatDetail: (view: SkatState, seat: SeatId) => {
    const isDeclarer = seat === view.declarerSeat;
    const score = view.scores[seat] ?? 0;
    return `${score} Pkt${isDeclarer ? ' · Allein' : ''}`;
  },
};
