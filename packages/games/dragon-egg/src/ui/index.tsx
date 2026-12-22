/**
 * Oberfläche von „Der Weg zum Drachenei“ (#2184, E2): Bühne mit Figuren, Ankündigungen und Balken, darunter
 * Meldung, Vorräte, Mitspielende und die Hand. Regeln und erlaubte Züge kommen allein aus dem Regelwerk;
 * die Wiedergabe der Ereignisse ist nur Anzeige und lässt sich jederzeit überspringen.
 */
import {
  cardDef, cardText, foeMove, foeName, HEROES, intentEffects, stageActions, STATUS_NAMES, TYPE_NAMES,
  type EncounterEvent, type EncounterView, type Move, type OpponentId, type Statuses,
} from '@brett-und-blatt/abenteuer';
import {
  DimensionToggle, Hand, Stage, useEventPlayback, useReducedMotion, useStageDimension,
  type Burst, type HandCard, type Played, type StageUnit,
} from '@brett-und-blatt/buehne2d/react';
import { FIGURE_IDS, type FigureId } from '@brett-und-blatt/buehne2d';
import type { SeatId } from '@brett-und-blatt/engine';
import { useInputIntent, useInputSource, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyEvent, eventDuration, eventText } from './playback';
import './styles.css';

/** Noch nicht gezeichnete Gegenüber borgen sich bis dahin die Figur des Pilzes. */
const figureOf = (id: OpponentId): FigureId => (FIGURE_IDS as readonly string[]).includes(id) ? (id as FigureId) : 'mushroom';

const statusTags = (statuses: Statuses) => Object.entries(statuses).map(([id, n]) => `${STATUS_NAMES[id as keyof typeof STATUS_NAMES]} ${n}`);

function burstOf({ seq, event }: Played<EncounterEvent>): (Burst & { unit: string }) | null {
  const key = (side: 'player' | 'foe', index: number) => `${side}-${index}`;
  switch (event.type) {
    case 'loss':
      return { id: seq, unit: key(event.who.side, event.who.index), tone: event.amount > 0 ? 'loss' : 'calm', text: event.amount > 0 ? `−${event.amount}` : 'abgefangen' };
    case 'calm':
      return { id: seq, unit: key(event.who.side, event.who.index), tone: 'calm', text: `+${event.amount} Gelassenheit` };
    case 'courage':
      return { id: seq, unit: key('player', event.seat), tone: 'courage', text: `+${event.amount} Mut` };
    case 'status':
      return { id: seq, unit: key(event.who.side, event.who.index), tone: 'status', text: STATUS_NAMES[event.status] };
    default:
      return null;
  }
}

function Board({ view, legalMoves, onMove, events, hint, viewer, seatNames, humanSeats }: BoardProps<EncounterView, Move>) {
  const count = view.players.length;
  const reduced = useReducedMotion();
  const [dimension, setDimension] = useStageDimension();
  const [no3d, setNo3d] = useState(false);
  const unavailable = useCallback(() => setNo3d(true), []);
  const { inputSource } = useInputSource();

  // An einem Gerät darf man zwischen allen wechseln, die noch etwas tun können.
  const [chosenSeat, setChosenSeat] = useState<SeatId | null>(null);
  const chosen = humanSeats?.find((h) => h.seat === chosenSeat && h.legalMoves.length > 0);
  const seat: number | null = chosen ? chosen.seat : typeof viewer === 'number' ? viewer : null;
  const own = humanSeats?.find((h) => h.seat === seat);
  const moves = own ? own.legalMoves : legalMoves;
  const act = own ? own.onMove : onMove;
  const me = seat === null ? undefined : view.players[seat];

  // Allein heißt man wie die Figur.
  const name = (index: number) => (count === 1 ? HEROES[view.players[index]!.hero].name : (seatNames[index] ?? `Platz ${index + 1}`));

  const playback = useEventPlayback<EncounterView, EncounterEvent>({
    events: events as unknown as EncounterEvent[],
    view,
    reduce: applyEvent,
    duration: eventDuration,
    reduced,
  });
  const { shown, current } = playback;

  // Gewählte Karte, die noch ein Ziel braucht.
  const [selection, setSelection] = useState<{ seat: number; uid: number; round: number } | null>(null);
  const movesFor = (uid: number) => {
    const id = me?.hand.find((c) => c.uid === uid)?.card;
    return moves.filter((m): m is Extract<Move, { type: 'play' }> => m.type === 'play' && me?.hand.find((c) => c.uid === m.uid)?.card === id);
  };
  const selected = selection && selection.seat === seat && selection.round === view.round && movesFor(selection.uid).length > 0 ? selection.uid : null;
  const targets = selected === null ? [] : movesFor(selected);
  const selectedCard = selected === null ? null : cardDef(me!.hand.find((c) => c.uid === selected)!.card);
  const ready = moves.find((m) => m.type === 'ready');
  const [notice, setNotice] = useState<{ text: string; round: number; seat: number } | null>(null);

  useInputIntent((intent) => {
    if (intent !== 'cancel' || selected === null) return false;
    const uid = selected;
    setSelection(null);
    root.current?.querySelector<HTMLElement>(`[data-key="${uid}"]`)?.focus({ preventScroll: true });
    return true;
  });

  // Mit Tasten oder Controller springt der Fokus nach der Kartenwahl auf das erste Ziel.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected !== null && inputSource !== 'pointer') root.current?.querySelector<HTMLElement>('[data-target]')?.focus({ preventScroll: true });
  }, [selected, inputSource]);

  const submit = (move: Move) => {
    setSelection(null);
    setNotice(null);
    playback.skip();
    act(move);
  };

  const pick = (key: string) => {
    const uid = Number(key);
    const instance = me?.hand.find((c) => c.uid === uid);
    if (!instance || seat === null) return;
    const options = movesFor(uid);
    if (options.length === 0) {
      const card = cardDef(instance.card);
      const why = !ready ? 'Du bist gerade nicht am Zug.' : card.cost > me!.energy ? 'Nicht genug Tatendrang.' : card.honey !== undefined ? 'Nicht genug Honig.' : 'Gerade ohne Ziel.';
      setNotice({ text: `${card.name}: ${why}`, round: view.round, seat });
      return;
    }
    if (selected === uid) setSelection(null);
    else if (options.length === 1) submit(options[0]!);
    else {
      setNotice(null);
      setSelection({ seat, uid, round: view.round });
    }
  };

  // Bewegungen und Zahlen aus der Wiedergabe.
  const actions = new Map(current ? stageActions(current.event, count).map((a) => [`${a.who.side}-${a.who.index}`, a.action]) : []);
  const bursts = playback.recent.map(burstOf).filter((b) => b !== null);
  const burstsFor = (unit: string) => bursts.filter((b) => b.unit === unit);
  const shake = playback.recent.reduce((last, p) => (p.event.type === 'loss' && p.event.amount > 0 ? p.seq : last), 0);

  const units: StageUnit[] = [
    ...shown.players.map((player, i): StageUnit => {
      const id = `player-${i}`;
      const target = targets.find((m) => selectedCard?.target === 'player' && m.target === i);
      const who = name(i);
      return {
        id,
        side: 'party',
        figure: player.hero,
        name: who,
        mood: player.out ? 'down' : shown.outcome === 'won' ? 'won' : shown.outcome === 'lost' ? 'down' : 'normal',
        action: actions.get(id) ?? 'idle',
        actionKey: current?.seq ?? 0,
        bar: { value: player.courage, max: player.maxCourage, label: `Mut ${player.courage}/${player.maxCourage}`, tone: 'courage' },
        tags: [
          ...(player.calm > 0 ? [`Gelassen ${player.calm}`] : []),
          ...statusTags(player.statuses),
          ...(player.out ? ['setzt aus'] : count > 1 && player.ready ? ['fertig'] : []),
        ],
        bursts: burstsFor(id),
        mine: count > 1 && i === seat,
        faded: player.out,
        ...(target ? { onTarget: () => submit(target), targetLabel: `${selectedCard!.name} für ${i === seat ? 'dich' : who}` } : {}),
      };
    }),
    ...shown.foes.map((foe, i): StageUnit => {
      const id = `foe-${i}`;
      const target = targets.find((m) => selectedCard?.target === 'opponent' && m.target === i);
      const calm = foe.grummel <= 0;
      const aimed = foe.intent.target;
      return {
        id,
        side: 'foe',
        figure: figureOf(foe.id),
        name: foeName(shown.foes, i),
        mood: calm ? 'won' : 'normal',
        action: actions.get(id) ?? 'idle',
        actionKey: current?.seq ?? 0,
        bar: { value: foe.grummel, max: foe.maxGrummel, label: calm ? 'lacht mit' : `Grummel ${foe.grummel}`, tone: 'grumble' },
        tags: [...(foe.calm > 0 ? [`Gelassen ${foe.calm}`] : []), ...statusTags(foe.statuses)],
        note: calm || shown.outcome ? null : (
          <span title={`${foeMove(foe).name}: ${intentEffects(foe)}`}>
            {intentEffects(foe).replace(/(\d+) Gelassenheit/, 'gelassen $1')}
            {aimed !== null && ` → ${aimed === seat ? 'du' : name(aimed)}`}
          </span>
        ),
        bursts: burstsFor(id),
        faded: false,
        ...(target ? { onTarget: () => submit(target), targetLabel: `${selectedCard!.name} bei ${foeName(shown.foes, i)}` } : {}),
      };
    }),
  ];

  const hintCard = hint?.type === 'play' ? me?.hand.find((c) => c.uid === hint.uid)?.card : undefined;
  const hand: HandCard[] = (me?.hand ?? []).map(({ uid, card }) => {
    const def = cardDef(card);
    return {
      key: String(uid),
      cost: def.cost,
      title: def.name,
      text: cardText(def),
      kind: TYPE_NAMES[def.type],
      tone: def.type,
      blocked: movesFor(uid).length === 0,
      selected: selected === uid,
      hinted: hintCard === card,
    };
  });

  // Ohne Bewegung steht nach dem Zug der Gegenüber in Worten da, was geschehen ist.
  const summary = useMemo(() => {
    const list = events as unknown as EncounterEvent[];
    if (!list.some((e) => e.type === 'round' || e.type === 'end')) return null;
    return list.filter((e) => e.type === 'intent' || e.type === 'loss' || e.type === 'out' || e.type === 'end');
  }, [events]);

  let message = '';
  if (current) message = eventText(current.event, view, name);
  else if (view.outcome) message = view.outcome === 'won' ? 'Alle lachen und ziehen mit. Geschafft!' : 'Der Mut ist aufgebraucht. Der Lauf endet hier.';
  else if (selectedCard) message = `${selectedCard.name}: Für ${selectedCard.target === 'opponent' ? 'welches Gegenüber' : 'wen'}?`;
  else if (notice && notice.round === view.round && notice.seat === seat) message = notice.text;
  else if (me?.out) message = 'Dein Mut ist aufgebraucht. Du setzt aus, bis die Begegnung vorbei ist.';
  else if (me?.ready) message = 'Du bist fertig. Die anderen überlegen noch.';
  else if (hint?.type === 'ready') message = 'Tipp: Runde beenden.';
  else if (hintCard) message = `Tipp: ${cardDef(hintCard).name}.`;
  else if (reduced && summary) message = summary.map((e) => eventText(e, view, name)).join(' ');
  else message = `Runde ${view.round}.`;

  const others = view.players.map((player, i) => ({ player, i })).filter(({ i }) => i !== seat);

  return (
    <div className="degg-root" ref={root}>
      <Stage
        units={units}
        dimension={no3d ? '2d' : dimension}
        still={reduced}
        shake={shake}
        label="Begegnung"
        onSkip={playback.playing ? playback.skip : undefined}
        onUnavailable={unavailable}
      >
        <DimensionToggle value={no3d ? '2d' : dimension} onChange={(next) => (setNo3d(false), setDimension(next))} />
      </Stage>
      <p className="degg-message" role="status">
        {no3d && dimension === '3d' ? '3D geht auf diesem Gerät nicht. ' : ''}
        {message}
      </p>

      {count > 1 && (
        <ul className="degg-allies" aria-label="Mitspielende">
          {others.map(({ player, i }) => {
            const switchable = humanSeats?.some((h) => h.seat === i && h.legalMoves.length > 0);
            const state = player.out ? 'setzt aus' : player.ready ? 'fertig' : 'überlegt';
            return (
              <li key={i} className="degg-ally">
                {switchable ? (
                  <button type="button" className="degg-switch bub-game-button" onClick={() => (setSelection(null), setChosenSeat(i))} aria-label={`Zu ${name(i)} wechseln`}>
                    {name(i)}
                  </button>
                ) : (
                  <b className="degg-ally-name">{name(i)}</b>
                )}
                <span className="degg-ally-facts">
                  Mut {player.courage} · {state}
                  {!player.out && ` · Tatendrang ${player.energy} · Honig ${player.honey}`}
                </span>
                <span className="degg-ally-hand">
                  {player.hand.map(({ uid, card }) => (
                    <span key={uid} className="degg-chip" title={`${cardDef(card).name} (${cardDef(card).cost}): ${cardText(cardDef(card))}`}>
                      {cardDef(card).name}
                    </span>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {me && (
        <div className="degg-bar">
          <span className="degg-energy" role="img" aria-label={`Tatendrang ${me.energy} von ${HEROES[me.hero].energy}`}>
            {me.energy}/{HEROES[me.hero].energy}
          </span>
          <span className="degg-stock">
            <b>{count > 1 ? name(seat!) : `${HEROES[me.hero].reserve.name} ${me.honey}/${HEROES[me.hero].reserve.cap}`}</b>
            <span>
              {count > 1 ? `Honig ${me.honey}/${HEROES[me.hero].reserve.cap} · ` : ''}Nachziehen {me.drawCount} · Ablage {me.discard.length}
            </span>
          </span>
          <button
            type="button"
            className="degg-end bub-game-button bub-game-primary"
            aria-disabled={!ready || undefined}
            data-hint={hint?.type === 'ready' || undefined}
            onClick={() => ready && submit(ready)}
          >
            {count > 1 ? 'Fertig' : 'Runde beenden'}
          </button>
        </div>
      )}
      {me && <Hand cards={hand} onPick={pick} label="Deine Hand" />}
    </div>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return <span className={`degg-seat ${className}`}>{seat + 1}</span>;
}

export const gameUi: GameUi<EncounterView, Move> = {
  Board,
  SeatSymbol,
  fullBleed: true,
  seatLabel: (seat) => `Bär ${seat + 1}`,
  seatDetail: (view, seat) => (view.players[seat] ? `Mut ${view.players[seat].courage}` : null),
};
