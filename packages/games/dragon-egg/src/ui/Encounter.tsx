/**
 * Die Begegnung: Bühne mit Figuren, Ankündigungen und Balken, darunter Meldung, Mitspielende, Vorräte und die Hand.
 * Regeln und erlaubte Züge kommen allein aus dem Regelwerk; die Wiedergabe der Ereignisse ist nur Anzeige.
 */
import {
  cardDef, cardText, type CardDef, foeMove, foeName, HEROES, intentEffects, reserveCap, snackDef, snackText, stageActions, STATUS_NAMES, TYPE_NAMES,
  type EncounterEvent, type EncounterView, type Move, type Statuses,
} from '@brett-und-blatt/abenteuer';
import {
  DimensionToggle, Hand, Stage, StyleSelect, useEventPlayback, useStageDimension,
  type Burst, type HandCard, type Played, type StageUnit,
} from '@brett-und-blatt/buehne2d/react';
import { isChargeMove, type GameEvent, type RechargeView, type SeatId } from '@brett-und-blatt/engine';
import { useInputIntent, useInputSource, useInspect, type InspectExtraProps } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlainHandCard } from '@brett-und-blatt/game-drachenspiel/karte';
import { cardContent, cardFace } from './cards';
import { ChargePanel } from './Charge';
import { applyEvent, eventDuration, eventText } from './playback';
import { useEndRound } from './turnEnd';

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

export interface EncounterProps {
  /** Tisch des Landes, in dem die Begegnung spielt. */
  backdrop?: { tall: string; wide: string };
  view: EncounterView;
  /** Der Platz, für den gerade gespielt wird. */
  seat: number | null;
  moves: Move[];
  act: (move: Move) => void;
  events: GameEvent[];
  hint: Move | null;
  name: (seat: number) => string;
  /** Plätze an diesem Gerät, zu denen man wechseln kann. */
  switchable: (seat: number) => boolean;
  onSwitch: (seat: SeatId) => void;
  onDeck: () => void;
  reduced: boolean;
  /** Die Begegnung ist vorbei und wird nur noch zu Ende gezeigt. */
  onDone?: () => void;
  /** Aufladen durch Aufgaben, falls der Lauf so gespielt wird. */
  charge?: RechargeView;
}

export function Encounter({ view, seat, moves, act, events, hint, name, switchable, onSwitch, onDeck, reduced, onDone, backdrop, charge }: EncounterProps) {
  // Offenes Aufgabenfenster, je Platz.
  const [charging, setCharging] = useState<number | null>(null);
  const load = seat === null ? undefined : charge?.seats[seat];
  const mayCharge = moves.some((m) => isChargeMove(m));
  const count = view.players.length;
  const [dimension, setDimension] = useStageDimension();
  const [no3d, setNo3d] = useState(false);
  const unavailable = useCallback(() => setNo3d(true), []);
  const { inputSource } = useInputSource();
  const inspect = useInspect();
  const me = seat === null ? undefined : view.players[seat];

  const playback = useEventPlayback<EncounterView, EncounterEvent>({
    events: events as unknown as EncounterEvent[],
    view,
    reduce: applyEvent,
    duration: eventDuration,
    reduced,
  });
  const { shown, current } = playback;

  useEffect(() => {
    if (onDone && !playback.playing) onDone();
  }, [onDone, playback.playing]);

  // Gewählte Karte („c“ + Nummer) oder gewählter Vorrat („s“ + Platz), die noch ein Ziel brauchen.
  const [selection, setSelection] = useState<{ seat: number; key: string; round: number } | null>(null);
  const movesFor = (key: string) => {
    const nr = Number(key.slice(1));
    if (key.startsWith('s')) return moves.filter((m): m is Extract<Move, { type: 'snack' }> => m.type === 'snack' && m.slot === nr);
    const id = me?.hand.find((c) => c.uid === nr)?.card;
    return moves.filter((m): m is Extract<Move, { type: 'play' }> => m.type === 'play' && me?.hand.find((c) => c.uid === m.uid)?.card === id);
  };
  const definition = (key: string) => {
    const nr = Number(key.slice(1));
    if (key.startsWith('s')) return me?.snacks[nr] === undefined ? undefined : snackDef(me.snacks[nr]!);
    const id = me?.hand.find((c) => c.uid === nr)?.card;
    return id === undefined ? undefined : cardDef(id);
  };
  const selected = selection && selection.seat === seat && selection.round === view.round && movesFor(selection.key).length > 0 ? selection.key : null;
  const targets = selected === null ? [] : movesFor(selected);
  const selectedCard = selected === null ? null : definition(selected)!;
  const ready = moves.find((m) => m.type === 'ready');
  const [notice, setNotice] = useState<{ text: string; round: number; seat: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useInputIntent((intent) => {
    if (intent !== 'cancel' || selected === null) return false;
    const key = selected;
    setSelection(null);
    root.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
    return true;
  });

  // Mit Tasten oder Controller springt der Fokus nach der Wahl auf das erste Ziel.
  useEffect(() => {
    if (selected !== null && inputSource !== 'pointer') root.current?.querySelector<HTMLElement>('[data-target]')?.focus({ preventScroll: true });
  }, [selected, inputSource]);

  const submit = (move: Move) => {
    setSelection(null);
    setNotice(null);
    playback.skip();
    act(move);
  };

  const endRound = useEndRound(`${seat}-${view.round}`, moves, () => ready && submit(ready), count > 1 ? 'Fertig' : 'Runde beenden');

  const pick = (key: string) => {
    const card = definition(key);
    if (!card || seat === null) return;
    const options = movesFor(key);
    if (options.length === 0) {
      const cost = 'cost' in card ? (card as CardDef).cost : 0;
      const why = !ready ? 'Du bist gerade nicht am Zug.' : cost > me!.energy ? 'Nicht genug Tatendrang.' : 'honey' in card && card.honey !== undefined ? `Nicht genug ${HEROES[me!.hero].reserve.unit}.` : 'Gerade ohne Ziel.';
      setNotice({ text: `${card.name}: ${why}`, round: view.round, seat });
      return;
    }
    if (selected === key) setSelection(null);
    else if (options.length === 1) submit(options[0]!);
    else {
      setNotice(null);
      setSelection({ seat, key, round: view.round });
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
        figure: foe.id,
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
  const hintSnack = hint?.type === 'snack' ? me?.snacks[hint.slot] : undefined;
  const hand: HandCard[] = (me?.hand ?? []).map(({ uid, card }) => {
    const def = cardDef(card);
    return {
      key: `c${uid}`,
      cost: def.cost,
      title: def.name,
      text: cardText(def),
      kind: TYPE_NAMES[def.type],
      face: <PlainHandCard card={cardFace(card)} />,
      tone: def.type,
      blocked: movesFor(`c${uid}`).length === 0,
      selected: selected === `c${uid}`,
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
  else if (hintSnack) message = `Tipp: ${snackDef(hintSnack).name} naschen.`;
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
        backdrop={backdrop}
        onSkip={playback.playing ? playback.skip : undefined}
        onUnavailable={unavailable}
      >
        <DimensionToggle value={no3d ? '2d' : dimension} onChange={(next) => (setNo3d(false), setDimension(next))} />
        <StyleSelect />
      </Stage>
      <div className="degg-line">
        <p className="degg-message" role="status">
          {no3d && dimension === '3d' ? '3D geht auf diesem Gerät nicht. ' : ''}
          {message}
        </p>
          {load && (
            <button type="button" className="degg-charge bub-game-button" aria-disabled={!mayCharge || undefined} onClick={() => mayCharge && setCharging(seat)}>
              Aufladen{load.left > 0 || load.current ? ` (${load.left + (load.current ? 1 : 0)})` : ''}
            </button>
          )}
      </div>

      {count > 1 && (
        <ul className="degg-allies" aria-label="Mitspielende">
          {others.map(({ player, i }) => {
            const state = player.out ? 'setzt aus' : player.ready ? 'fertig' : 'überlegt';
            return (
              <li key={i} className="degg-ally">
                {switchable(i) ? (
                  <button type="button" className="degg-switch bub-game-button" onClick={() => (setSelection(null), onSwitch(i))} aria-label={`Zu ${name(i)} wechseln`}>
                    {name(i)}
                  </button>
                ) : (
                  <b className="degg-ally-name">{name(i)}</b>
                )}
                <span className="degg-ally-facts">
                  Mut {player.courage} · {state}
                  {!player.out && ` · Tatendrang ${player.energy} · ${HEROES[player.hero].reserve.unit} ${player.honey}`}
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

      {me && me.snacks.length > 0 && (
        <div className="degg-snacks" role="group" aria-label="Vorräte">
          {me.snacks.map((id, slot) => (
            <button
              key={`${id}-${slot}`}
              type="button"
              className="degg-snack bub-game-button"
              data-key={`s${slot}`}
              data-hint={hintSnack === id || undefined}
              aria-pressed={selected === `s${slot}`}
              aria-disabled={movesFor(`s${slot}`).length === 0 || undefined}
              aria-label={`${snackDef(id).name} naschen`}
              {...inspect.props(() => ({ title: snackDef(id).name, subtitle: 'Vorrat zum Vernaschen', lines: [snackText(id)] }), { onClick: () => pick(`s${slot}`) })}
            >
              {snackDef(id).name}
            </button>
          ))}
        </div>
      )}
      {me && (
        <div className="degg-bar">
          <span className="degg-energy" role="img" aria-label={`Tatendrang ${me.energy} von ${HEROES[me.hero].energy - (view.recharge ? 1 : 0)}`}>
            {me.energy}/{HEROES[me.hero].energy - (view.recharge ? 1 : 0)}
          </span>
          <span className="degg-stock">
            <b>{count > 1 ? name(seat!) : `${HEROES[me.hero].reserve.name} ${me.honey}/${reserveCap(me)}`}</b>
            <span>
              {count > 1 ? `${HEROES[me.hero].reserve.unit} ${me.honey}/${reserveCap(me)} · ` : ''}Nachziehen {me.drawCount} · Ablage {me.discard.length}
            </span>
          </span>
          <button type="button" className="degg-end bub-game-button" onClick={onDeck}>
            Deck
          </button>
          <button
            type="button"
            className="degg-end bub-game-button bub-game-primary"
            aria-disabled={!ready || undefined}
            data-hint={hint?.type === 'ready' || undefined}
            onClick={() => ready && endRound()}
          >
            {count > 1 ? 'Fertig' : 'Runde beenden'}
          </button>
        </div>
      )}
      {charge && load && charging === seat && seat !== null && (
        <ChargePanel charge={charge} seat={seat} onMove={(move) => act(move as unknown as Move)} onClose={() => setCharging(null)} />
      )}
      {me && (
        <Hand
          cards={hand}
          onPick={pick}
          label="Deine Hand"
          extend={(key, props) => {
            const id = me.hand.find((c) => `c${c.uid}` === key)?.card;
            return id ? inspect.props(() => cardContent(id), props as InspectExtraProps) : props;
          }}
        />
      )}
    </div>
  );
}
