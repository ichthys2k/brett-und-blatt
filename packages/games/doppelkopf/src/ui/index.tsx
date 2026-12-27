import { cardSuit, type CardId, type SeatId, type Suit } from '@brett-und-blatt/engine';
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
import { doppelkopfCardDescription } from '../cardDescription.js';
import {
  getContract,
  owingSolo,
  partiesPublic,
  type DokoAnnouncement,
  type DokoContract,
  type DokoContractType,
  type DokoMove,
  type DokoState,
} from '../rules.js';
import { doppelkopfBreakdown } from '../breakdown';
import './styles.css';

/** Handkarten in der Hand-Ansicht (#100): Es gibt nur die Hand, also dürfen sie größer sein. */
const HAND_VIEW_CARD_WIDTH = 72;

export function DokoBoard({
  view,
  legalMoves,
  onMove,
  viewer,
  seatNames,
  table,
  handOnly,
  display,
  hint,
}: BoardProps<DokoState, DokoMove>) {
  // Tipp: vorgeschlagener Knopf bzw. vorgeschlagene Karte.
  const tip = (type: DokoMove['type']) => (hint?.type === type ? ' doko-hint' : '');
  const tipMove = (move: DokoMove) => (hint && JSON.stringify(hint) === JSON.stringify(move) ? ' doko-hint' : '');
  const mySeat: number = typeof viewer === 'number' ? viewer : view.activeSeats[0];
  // Sortiert nach dem laufenden Spiel (vor der Ansage nach dem üblichen Standardspiel).
  const handOrder = useTrickHand({ game: 'doppelkopf', cards: view.hands[mySeat] || [], contract: getContract(view), seat: typeof viewer === 'number' ? viewer : null, round: view.gameNumber });
  const myHand: CardId[] = handOrder.hand;
  const isMyRe = view.reTeam.includes(mySeat);

  const displayTrick = useTrickDisplay(view.currentTrick, view.completedTricks);

  // TrickTable Slots
  const trickSlots: TrickTableSlot[] = view.activeSeats.map((seat: number) => {
    const played = displayTrick.cards.find((p) => p.player === seat);
    const isLead = displayTrick.cards[0]?.player === seat;
    const isWin = displayTrick.winner === seat;
    let name = seatNames[seat] ?? `Spieler ${seat + 1}`;

    const isSeatRe = view.reTeam.includes(seat);
    const isRevealed = view.revealedRe.includes(seat) || view.phase === 'roundOver' || seat === mySeat;

    if (isRevealed) {
      name += isSeatRe ? ' (Re)' : ' (Kontra)';
    }

    return {
      seat,
      name,
      card: played ? played.card : null,
      isLeader: isLead,
      isWinner: isWin,
    };
  });

  const announcementMoves = legalMoves.filter((m) => m.type === 'announce') as {
    type: 'announce';
    call: DokoAnnouncement;
  }[];

  // Erlaubte Karten heben sich ab; unerlaubte Klicks lehnt die Spielleitung ohnehin ab.
  const playableCards = new Set(legalMoves.flatMap((m) => (m.type === 'play' ? [m.card] : [])));

  // Kopfzeile
  const header = (
      <div className="doko-head flex flex-wrap items-center justify-between gap-2 p-2 flat:py-1 bg-stone-100 dark:bg-stone-800 rounded-xl text-sm">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
            {view.gameNumber > view.totalGames ? `Nachspiel (${view.totalGames} Spiele gespielt)` : `Spiel ${view.gameNumber} von ${view.totalGames}`}
          </span>
          <span className="text-stone-700 dark:text-stone-300 font-medium">
            {formatContract(view.contract)}
          </span>
          {view.contract.mandatory && (
            <span className="px-2 py-0.5 bg-rose-500/20 text-rose-800 dark:text-rose-300 rounded text-xs font-semibold">
              Pflichtsolo{view.forcedSeat != null ? ' (Vorführung)' : ''}
            </span>
          )}
          {view.hochzeitSeat !== null && view.reTeam.length === 1 && (
            <span className="px-2 py-0.5 bg-amber-500/20 text-amber-800 dark:text-amber-300 rounded text-xs font-semibold">
              Hochzeit sucht Partner ({view.hochzeitTrickCount}/3)
            </span>
          )}
        </div>
        {view.announcements.length > 0 && (
          <span className="px-2 py-0.5 bg-amber-500/20 text-amber-900 dark:text-amber-200 rounded text-xs font-semibold">
            {formatCalls(view.announcements)}
          </span>
        )}
        <div className="flex items-center gap-4 text-xs sm:text-sm">
          {partiesPublic(view) ? (
            <span>
              Augen: {view.reEyes} (Re) : {view.kontraEyes} (Kontra)
            </span>
          ) : (
            typeof viewer === 'number' && <span>Deine Stiche: {view.completedTricks.reduce((sum, t) => sum + (t.winner === mySeat ? t.points : 0), 0)} Augen</span>
          )}
          <span>Geber: {seatNames[view.dealerSeat] ?? `Spieler ${view.dealerSeat + 1}`}</span>
          <LastTrickButton
            plays={view.completedTricks.at(-1)?.cards.map((p) => ({ seat: p.player, cards: [p.card] }))}
            winner={view.completedTricks.at(-1)?.winner}
            nameOf={(seat) => seatNames[seat] ?? `Spieler ${seat + 1}`}
            deckStyle={view.deckStyle}
          />
          {view.phase !== 'roundOver' && view.history.length > 0 && <LastScoreButton sections={doppelkopfBreakdown(view.history[view.history.length - 1]!, (s) => seatNames[s] ?? `Spieler ${s + 1}`)} />}
        </div>
      </div>

  );

  const dialogs = (
    <>
      {/* Vorbehaltsphase */}
      {view.phase === 'reservations' && (
        <div className="doko-ask p-4 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-300 dark:border-indigo-800 rounded-xl">
          <h3 className="font-semibold text-indigo-900 dark:text-indigo-200 mb-1">Vorbehaltsabfrage</h3>
          <p className="text-sm mb-3 text-stone-700 dark:text-stone-300">
            {legalMoves.length > 0 ? (
              <strong>Bist du gesund oder hast du einen Vorbehalt (Hochzeit / Solo)?</strong>
            ) : (
              <span>Warten auf die anderen Spieler...</span>
            )}
          </p>
          {legalMoves.length > 0 && (
            <div className="flex gap-2">
              <button
                type="button"
                className={`px-4 py-2 bg-stone-200 hover:bg-stone-300 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg text-sm font-medium bub-game-button${tip('healthy')}`}
                onClick={() => onMove({ type: 'healthy' })}
              >
                Gesund
              </button>
              <button
                type="button"
                className={`px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary${tip('reservation')}`}
                onClick={() => onMove({ type: 'reservation' })}
              >
                Vorbehalt anmelden
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pflichtsolo-Stand */}
      {view.mandatorySolo && view.phase !== 'play' && (
        <div className="px-3 py-2 bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-700 dark:text-stone-300 flex flex-wrap gap-x-3 gap-y-1">
          <span className="font-semibold">Pflichtsolo:</span>
          {Array.from({ length: view.playerCount }, (_, s) => (
            <span key={s}>
              {owingSolo(view).includes(s) ? '○' : '✓'} {seatNames[s] ?? `Spieler ${s + 1}`}
            </span>
          ))}
        </div>
      )}

      {/* Vorführung */}
      {view.phase === 'chooseSolo' && view.forcedSeat != null && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 rounded-xl text-sm text-rose-900 dark:text-rose-200">
          <strong>Vorführung:</strong> {view.forcedSeat === mySeat ? 'Du musst' : `${seatNames[view.forcedSeat] ?? `Spieler ${view.forcedSeat + 1}`} muss`} jetzt das
          Pflichtsolo spielen, weil sonst nicht mehr genug Spiele übrig sind.
        </div>
      )}

      {/* Solo-Wahl */}
      {view.phase === 'chooseSolo' && legalMoves.length > 0 && (
        <div className="doko-ask p-4 bg-stone-50 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-700 rounded-xl">
          <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-2">
            {owingSolo(view).includes(mySeat) ? 'Pflichtsolo wählen' : 'Vorbehalt festlegen'}
          </h3>
          <div className="flex flex-wrap gap-2">
            {legalMoves
              .filter((m) => m.type === 'chooseContract')
              .map((m, idx) => {
                const c = (m as { type: 'chooseContract'; contract: DokoContract }).contract;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium shadow bub-game-button bub-game-primary${tipMove(m)}`}
                    onClick={() => onMove(m)}
                  >
                    {formatContract(c)}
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

      {/* Ansage-Knöpfe im Kartenspiel */}
      {view.phase === 'play' && announcementMoves.length > 0 && (
        <div className="doko-calls p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl flex items-center justify-between">
          <span className="text-sm font-medium text-amber-900 dark:text-amber-200">
            Mögliche Ansage für dein Team:
          </span>
          <div className="flex gap-2">
            {announcementMoves.map((m) => (
              <button
                key={m.call}
                type="button"
                className={`px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold shadow uppercase bub-game-button bub-game-primary${tipMove(m)}`}
                onClick={() => onMove(m)}
              >
                {formatAnnouncement(m.call)}
              </button>
            ))}
          </div>
        </div>
      )}

    </>
  );

  // Stich-Tisch in der Mitte
  const trick = (
      <div className="doko-trick flex min-h-[90px] flex-1 flex-col">
        <TrickTable
          slots={trickSlots}
          bottomSeat={mySeat}
          deckStyle={view.deckStyle}
          cardWidth={80}
          collecting={displayTrick.collecting}
        />
      </div>

  );

  // Eigene Handkarten (12 Karten)
  const hand = (
      <div ref={handOrder.container} className="doko-hand flex w-full flex-col items-center gap-2 mt-auto">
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
                description={card === 'back' ? undefined : doppelkopfCardDescription(card, view)}
                highlight={handOrder.arranging ? null : hint?.type === 'play' && hint.card === card ? 'hint' : playableCards.has(card) ? 'target' : null}
                selected={handOrder.picked === card}
                label={arrangeLabel(handOrder, card, doppelkopfCardDescription(card, view))}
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

  const roundPlayers: RoundSummaryPlayer[] = Array.from({ length: view.playerCount }, (_, s) => {
    const currentScore = view.scores[s] ?? 0;
    const roundChange = lastSummary ? (lastSummary.scorePerPlayer[s] ?? 0) : 0;
    let detail: string | null = null;

    if (lastSummary) {
      const isRe = lastSummary.reTeam.includes(s);
      const isSolo = lastSummary.contract.type !== 'normal';
      detail = `${isSolo ? 'Solo · ' : ''}${isRe ? 'Team Re' : 'Team Kontra'}`;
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
      {view.phase === 'roundOver' && (
        <RoundSummary
          modal={Boolean(table)}
          title={lastSummary?.mandatory ? 'Pflichtsolo beendet' : `Spiel ${view.gameNumber} beendet`}
          subtitle={
            lastSummary ? (
              lastSummary.noWinner ? (
                <span className="text-amber-400">Keine Partei hat ihr Ziel erreicht.</span>
              ) : lastSummary.won ? (
                <span className="text-emerald-400">Team Re hat gewonnen!</span>
              ) : (
                <span className="text-rose-400">Team Kontra hat gewonnen!</span>
              )
            ) : (
              'Runde beendet'
            )
          }
          roundDetail={lastSummary ? <ScoreSheet sections={doppelkopfBreakdown(lastSummary, (s) => seatNames[s] ?? `Spieler ${s + 1}`)} /> : null}
          note={
            lastSummary?.mandatory
              ? 'Pflichtsolo – zählt nicht als Spiel der Serie, der Geber gibt noch einmal.'
              : null
          }
          players={roundPlayers}
          actions={
            <button
              type="button"
              className={`bub-round-summary-btn bg-indigo-500 hover:bg-indigo-400 text-white${tip('nextGame')}`}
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
    <div className={`doko-root flex h-full flex-col w-full mx-auto p-1 gap-2 sm:p-2 flat:p-0 ${table ? '' : 'max-w-4xl'}`}>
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

function formatContract(c: DokoContract): string {
  switch (c.type) {
    case 'normal':
      return 'Normalspiel';
    case 'hochzeit':
      return 'Hochzeit';
    case 'damensolo':
      return 'Damensolo';
    case 'bubensolo':
      return 'Bubensolo';
    case 'fleischlos':
      return 'Fleischloser';
    case 'farbsolo':
      return `Farbsolo ${formatSuit(c.trumpSuit ?? 'D')}`;
  }
}

function formatSuit(suit: Suit): string {
  switch (suit) {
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

/** Ansagen je Partei, z. B. „Re: Re!, Keine 90! · Kontra: Kontra!“. */
function formatCalls(calls: readonly { team: 're' | 'kontra'; call: DokoAnnouncement }[]): string {
  return (['re', 'kontra'] as const)
    .map((team) => {
      const own = calls.filter((c) => c.team === team).map((c) => formatAnnouncement(c.call));
      return own.length > 0 ? `${team === 're' ? 'Re' : 'Kontra'}: ${own.join(', ')}` : null;
    })
    .filter(Boolean)
    .join(' · ');
}

function formatAnnouncement(call: DokoAnnouncement): string {
  switch (call) {
    case 're':
      return 'Re!';
    case 'kontra':
      return 'Kontra!';
    case 'no90':
      return 'Keine 90!';
    case 'no60':
      return 'Keine 60!';
    case 'no30':
      return 'Keine 30!';
    case 'schwarz':
      return 'Schwarz!';
  }
}

export const gameUi: GameUi<DokoState, DokoMove> = {
  handView: true,
  Board: DokoBoard,
  seatsAround: true,
  sounds: {
    cardPlayed: 'karte-legen',
    trickTaken: 'stich-einsammeln',
    announced: (event) => {
      const call = (event.detail as { call?: string } | undefined)?.call;
      if (call === 're') return 'ruf-re';
      if (call === 'kontra') return 'ruf-kontra';
      if (call === 'no90') return 'ruf-keine-neunzig';
      return 'ansage';
    },
    newDeal: 'karten-austeilen',
  },
  SeatSymbol: ({ className }) => <span className={className}>🎴</span>,
  seatLabel: (seat: SeatId) => `Spieler ${seat + 1}`,
  seatDetail: (view: DokoState, seat: SeatId) => {
    const score = view.scores[seat] ?? 0;
    const isRe = view.reTeam.includes(seat);
    const isRevealed = view.revealedRe.includes(seat) || view.phase === 'roundOver';
    const solo = view.mandatorySolo ? (owingSolo(view).includes(seat) ? ' · Solo offen' : ' · Solo ✓') : '';
    return `${score} Pkt${isRevealed ? (isRe ? ' · Re' : ' · Kontra') : ''}${solo}`;
  },
};
