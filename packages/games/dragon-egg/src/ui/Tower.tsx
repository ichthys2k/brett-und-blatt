/**
 * „Der Turm der Eule“: Oberfläche des Mathe-Wegs. Karte antippen, Gegenüber wählen, Ergebnis selbst tippen.
 * Was die Karte ergibt, zeigt die Oberfläche erst nach der Antwort.
 */
import {
  featherOp,
  featherText,
  foeCheered,
  hasEquations,
  standText,
  standValue,
  stepFor,
  TOWER_FLOORS,
  TOWER_FOES,
  TOWER_ENERGY,
  towerCard,
  towerNumber,
  type TowerCard,
  type TowerMove,
  type TowerView,
} from '@brett-und-blatt/abenteuer';
import { DimensionToggle, Hand, Stage, StyleSelect, useReducedMotion, useStageDimension, type HandCard, type StageUnit } from '@brett-und-blatt/buehne2d/react';
import type { FigureId } from '@brett-und-blatt/buehne2d';
import type { SeatId } from '@brett-und-blatt/engine';
import { SpeakButton, TypedAnswer, useSpokenParts, type BoardProps } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { useEndRound } from './turnEnd';

const PARTY: readonly FigureId[] = ['bear', 'fox', 'hare', 'beaver'];

/** Was gerade gerechnet wird: eine Karte oder die Eulenfeder, dazu das Gegenüber. */
type Pick = { seat: number; round: number; uid?: number; amount?: string; feather?: true; foe?: number };

const cardKind: Record<TowerCard['op'], { kind: string; text: string; tone: HandCard['tone'] }> = {
  sub: { kind: 'Abziehen', text: 'Zieh von der Grummelzahl ab.', tone: 'deed' },
  div: { kind: 'Teilen', text: 'Teile die Grummelzahl.', tone: 'habit' },
  calm: { kind: 'Schutz', text: 'Gibt Gelassenheit gegen den Lärm.', tone: 'stance' },
  add: { kind: 'Umformen', text: 'Auf beiden Seiten der Gleichung.', tone: 'deed' },
  addx: { kind: 'x sammeln', text: 'Auf beiden Seiten der Gleichung.', tone: 'habit' },
  square: { kind: 'Ergänzen', text: 'Mach links ein Quadrat.', tone: 'habit' },
  root: { kind: 'Wurzel', text: 'Zieh auf beiden Seiten die Wurzel.', tone: 'deed' },
  log: { kind: 'Logarithmus', text: 'Hol den Exponenten herunter.', tone: 'deed' },
  derive: { kind: 'Ableiten', text: 'Bilde die erste Ableitung.', tone: 'deed' },
  integrate: { kind: 'Aufleiten', text: 'Finde die Stammfunktion.', tone: 'deed' },
  upper: { kind: 'Grenzen', text: 'Setz die obere Grenze ein.', tone: 'habit' },
  lower: { kind: 'Grenzen', text: 'Zieh den unteren Wert ab.', tone: 'habit' },
  squares: { kind: 'Betrag', text: 'Addiere die Quadrate.', tone: 'deed' },
  times: { kind: 'Vielfaches', text: 'Vervielfache die Länge.', tone: 'habit' },
};

/** Eigene Komponente: Der Vorlese-Hook darf nicht hinter den frühen Rückgaben von `TowerBoard` stehen. */
function Question({ question, onAnswer, onBack }: { question: string; onAnswer: (text: string) => void; onBack: () => void }) {
  const speech = useSpokenParts([question], question);
  return (
    <div className="degg-calc">
      <SpeakButton speak={speech.speak} label="Aufgabe vorlesen" />
      <TypedAnswer numeric label={question} maxLength={12} onSubmit={onAnswer} />
      <button type="button" className="bub-game-button degg-end" onClick={onBack}>
        Zurück
      </button>
    </div>
  );
}

export function TowerBoard({ view, legalMoves, onMove, hint, viewer, seatNames, humanSeats }: BoardProps<TowerView, TowerMove>) {
  const count = view.players.length;
  const reduced = useReducedMotion();
  const [dimension, setDimension] = useStageDimension();
  const [no3d, setNo3d] = useState(false);
  const [chosenSeat, setChosenSeat] = useState<SeatId | null>(null);
  const [picked, setPicked] = useState<Pick | null>(null);

  // An einem Gerät darf man zwischen allen wechseln, die noch etwas tun können.
  const active = humanSeats?.filter((h) => h.legalMoves.length > 0) ?? [];
  const own = active.find((h) => h.seat === chosenSeat) ?? active.find((h) => h.seat === viewer) ?? active[0];
  const seat: number | null = own ? own.seat : typeof viewer === 'number' && viewer >= 0 ? viewer : null;
  const moves = own ? own.legalMoves : legalMoves;
  const act = own ? own.onMove : onMove;
  const name = (i: number) => (count === 1 ? 'Du' : (seatNames[i] ?? `Platz ${i + 1}`));
  const me = seat === null ? undefined : view.players[seat];
  const round = view.phase.kind === 'fight' ? view.phase.fight.round : 0;
  const endRound = useEndRound(`${seat}-${view.floor}-${round}`, moves, () => act({ type: 'ready' }), count > 1 ? 'Fertig' : 'Runde beenden');

  const switcher = count > 1 && active.length > 1 && (
    <div className="degg-tools" role="group" aria-label="Wer rechnet">
      {view.players.map((_, i) => (
        <button key={i} type="button" className="bub-game-button degg-switch" aria-pressed={i === seat} disabled={!active.some((h) => h.seat === i)} onClick={() => (setPicked(null), setChosenSeat(i))}>
          {name(i)}
        </button>
      ))}
    </div>
  );

  const { phase } = view;
  if (phase.kind === 'grade')
    return (
      <div className="degg-root degg-run">
        {switcher}
        <div className="degg-station">
          <h2>Der Turm der Eule</h2>
          <p>Jedes Gegenüber trägt für dich eine Grummelzahl. Rechne sie mit deinen Karten auf 0, dann lacht es mit. Ab Klasse 7 ist es eine Gleichung: Forme sie um, bis x gefunden ist. Ab Klasse 11 ist es eine Aufgabe aus Analysis oder Vektorrechnung, die du Schritt für Schritt löst.</p>
          {seat !== null && !phase.done[seat] ? (
            <>
              <p>
                <b>{count > 1 ? `${name(seat)}, in` : 'In'} welcher Klasse bist du?</b>
              </p>
              <div className="degg-grades">
                {moves.map((m) => m.type === 'grade' && (
                  <button key={m.grade} type="button" className="bub-game-button degg-choice" onClick={() => act(m)}>
                    Klasse {m.grade}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p role="status">Gewählt. Die anderen wählen noch.</p>
          )}
        </div>
      </div>
    );

  if (phase.kind === 'reward')
    return (
      <div className="degg-root degg-run">
        {switcher}
        <div className="degg-station">
          <h2>
            Stockwerk {view.floor + 1} von {TOWER_FLOORS.length} geschafft
          </h2>
          {seat !== null && !phase.done[seat] ? (
            <>
              <p>{count > 1 ? `${name(seat)}, nimm` : 'Nimm'} eine neue Karte ins Deck.</p>
              {moves.map((m) => {
                if (m.type === 'skip')
                  return (
                    <button key="skip" type="button" className="bub-game-button degg-choice" onClick={() => act(m)}>
                      Keine Karte
                    </button>
                  );
                if (m.type !== 'take-card') return null;
                const card = towerCard(phase.cards[seat]![m.index]!);
                return (
                  <button key={m.index} type="button" className="bub-game-button degg-choice" data-hint={(hint?.type === 'take-card' && hint.index === m.index) || undefined} onClick={() => act(m)}>
                    {card.text} · {cardKind[card.op].kind}
                  </button>
                );
              })}
            </>
          ) : (
            <p role="status">Gewählt. Die anderen wählen noch.</p>
          )}
        </div>
      </div>
    );

  if (phase.kind === 'over')
    return (
      <div className="degg-root degg-run">
        <div className="degg-station" role="status">
          <h2>{view.outcome === 'won' ? 'Die Eule lacht mit!' : 'Der Mut ist aufgebraucht'}</h2>
          <p>{view.outcome === 'won' ? 'Du hast dich bis zur Turmspitze gerechnet.' : `Ihr seid bis Stockwerk ${view.floor + 1} gekommen. Beim nächsten Mal geht es höher.`}</p>
        </div>
      </div>
    );

  const { fight } = phase;
  const fighter = seat === null ? undefined : fight.fighters[seat];
  const busy = !fighter || fighter.out || fighter.ready;
  // Eine Wahl gilt nur für den Platz und die Runde, in der sie getroffen wurde.
  const pick = picked && picked.seat === seat && picked.round === fight.round && !busy ? picked : null;
  const instance = pick?.uid === undefined ? undefined : fighter!.hand.find((c) => c.uid === pick.uid);
  const card = instance ? towerCard(instance.card) : undefined;

  const targetsOf = (uid: number) => {
    const id = fighter?.hand.find((c) => c.uid === uid)?.card;
    return moves.flatMap((m) => (m.type === 'calc' && m.foe !== undefined && fighter!.hand.find((c) => c.uid === m.uid)?.card === id ? [m.foe] : []));
  };
  const playable = (uid: number) => {
    const id = fighter?.hand.find((c) => c.uid === uid)?.card;
    return moves.some((m) => m.type === 'calc' && fighter!.hand.find((c) => c.uid === m.uid)?.card === id);
  };
  const featherMoves = moves.flatMap((m) => (m.type === 'feather' ? [m] : []));

  const choose = (uid: number) => {
    if (busy || seat === null || !playable(uid)) return;
    if (pick?.uid === uid) return setPicked(null);
    const targets = targetsOf(uid);
    setPicked({ seat, round: fight.round, uid, foe: targets.length === 1 ? targets[0] : undefined });
  };

  // Welche Gegenüber gerade angetippt werden können.
  const aiming =
    pick && pick.foe === undefined
      ? pick.feather
        ? pick.amount === undefined
          ? []
          : featherMoves.filter((m) => m.amount === pick.amount).map((m) => m.foe)
        : card && card.op !== 'calm'
          ? targetsOf(pick.uid!)
          : []
      : [];

  const question = (() => {
    if (!pick) return null;
    if (card?.op === 'calm') return `${card.text} = ?`;
    const rule = pick.feather ? (pick.amount === undefined ? undefined : featherOp(pick.amount)) : card;
    if (!rule || pick.foe === undefined) return null;
    const step = stepFor(fight.foes[pick.foe]!.numbers[seat!]!, rule.op, rule.value, me!.grade);
    if (!step) return null;
    return hasEquations(me!.grade) ? step.question : `${step.question} = ?`;
  })();

  const answer = (text: string) => {
    if (!pick) return;
    if (pick.feather) act({ type: 'feather', foe: pick.foe!, amount: pick.amount!, answer: text });
    else act({ type: 'calc', uid: pick.uid!, foe: pick.foe, answer: text });
    setPicked(null);
  };

  const units: StageUnit[] = [
    ...view.players.map((player, i): StageUnit => {
      const state = fight.fighters[i]!;
      return {
        id: `player-${i}`,
        side: 'party',
        figure: PARTY[i % PARTY.length]!,
        name: name(i),
        mood: state.out ? 'down' : 'normal',
        action: 'idle',
        actionKey: 0,
        bar: { value: player.courage, max: player.maxCourage, label: `Mut ${player.courage}/${player.maxCourage}`, tone: 'courage' },
        tags: [...(state.calm > 0 ? [`Gelassen ${towerNumber(String(state.calm))}`] : []), ...(state.out ? ['setzt aus'] : count > 1 && state.ready ? ['fertig'] : [])],
        mine: count > 1 && i === seat,
        faded: state.out,
      };
    }),
    ...fight.foes.map((foe, i): StageUnit => {
      const mine = foe.numbers[seat ?? 0]!;
      const grade = view.players[seat ?? 0]!.grade;
      const done = foeCheered(fight, i);
      return {
        id: `foe-${i}`,
        side: 'foe',
        figure: foe.id,
        name: TOWER_FOES[foe.id].name,
        mood: done ? 'won' : 'normal',
        action: 'idle',
        actionKey: 0,
        bar: {
          value: standValue(mine, grade),
          max: standValue(foe.starts[seat ?? 0]!, grade),
          label: mine === '0' ? (done ? 'lacht mit' : 'bei dir gelöst') : hasEquations(grade) ? standText(mine, grade) : `Grummelzahl ${towerNumber(mine)}`,
          tone: 'grumble',
        },
        tags: count > 1 ? foe.numbers.flatMap((n, s) => (s === seat ? [] : [`${name(s)}: ${standText(n, view.players[s]!.grade)}`])) : [],
        note: done ? null : (
          <span title={TOWER_FOES[foe.id].trait}>
            Lärm {foe.noise}
            {count > 1 ? ` → ${foe.seat === seat ? 'du' : name(foe.seat)}` : ''}
          </span>
        ),
        ...(aiming.includes(i) ? { onTarget: () => setPicked({ ...pick!, foe: i }), targetLabel: `Auf ${TOWER_FOES[foe.id].name} rechnen` } : {}),
      };
    }),
  ];

  const hinted = hint?.type === 'calc' ? fighter?.hand.find((c) => c.uid === hint.uid)?.card : undefined;
  const hand: HandCard[] = (fighter?.hand ?? []).map(({ uid, card: id }) => {
    const def = towerCard(id);
    return {
      key: `c${uid}`,
      cost: def.cost,
      title: def.text,
      text: cardKind[def.op].text,
      kind: cardKind[def.op].kind,
      tone: cardKind[def.op].tone,
      blocked: busy || !playable(uid),
      selected: pick?.uid === uid,
      hinted: hinted === id,
    };
  });

  const last = fighter?.last;
  const message = fighter?.out
    ? 'Dein Mut ist aufgebraucht. Du setzt aus, bis das Stockwerk geschafft ist.'
    : fighter?.ready
      ? 'Du bist fertig. Die anderen rechnen noch.'
      : pick
        ? aiming.length > 0
          ? 'Tippe das Gegenüber an, auf das du rechnen willst.'
          : pick.feather && pick.amount === undefined
            ? (me && hasEquations(me.grade) ? 'Was soll die Eulenfeder auf beiden Seiten tun?' : 'Wie viel soll die Eulenfeder abziehen?')
            : 'Rechne aus und tippe das Ergebnis ein.'
        : hint?.type === 'ready'
          ? 'Tipp: Runde beenden.'
          : hint?.type === 'feather'
            ? `Tipp: Eulenfeder mit ${featherText(hint.amount)}.`
            : hinted
              ? `Tipp: die Karte ${towerCard(hinted).text}.`
              : last
                ? last.ok
                  ? `Richtig: ${last.solution}`
                  : `Verrechnet. Richtig ist ${last.solution}.`
                : `Stockwerk ${view.floor + 1} von ${TOWER_FLOORS.length}, Runde ${fight.round}. ${me && me.grade >= 11 ? 'Löse die Aufgabe Schritt für Schritt.' : me && hasEquations(me.grade) ? 'Forme um, bis x allein steht.' : 'Rechne die Grummelzahl auf 0.'}`;

  const amounts = [...new Set(featherMoves.map((m) => m.amount))];

  return (
    <div className="degg-root">
      <Stage units={units} dimension={no3d ? '2d' : dimension} still={reduced} label="Stockwerk im Turm" onUnavailable={() => setNo3d(true)}>
        <DimensionToggle value={no3d ? '2d' : dimension} onChange={(next) => (setNo3d(false), setDimension(next))} />
        <StyleSelect />
      </Stage>
      <p className="degg-message" role="status" data-wrong={(!pick && last && !last.ok) || undefined}>
        {message}
      </p>
      {switcher}
      {question !== null ? (
        <Question key={question} question={question} onAnswer={answer} onBack={() => setPicked(null)} />
      ) : (
        fighter && (
          <>
            {pick?.feather && (
              <div className="degg-feather" role="group" aria-label="Eulenfeder">
                {amounts.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    className="bub-game-button"
                    aria-pressed={pick.amount === amount}
                    onClick={() => {
                      const targets = featherMoves.filter((m) => m.amount === amount).map((m) => m.foe);
                      setPicked({ ...pick, amount, foe: targets.length === 1 ? targets[0] : undefined });
                    }}
                  >
                    {featherText(amount)}
                  </button>
                ))}
              </div>
            )}
            <div className="degg-bar">
              <span className="degg-energy" role="img" aria-label={`Tatendrang ${fighter.energy} von ${TOWER_ENERGY}`}>
                {fighter.energy}/{TOWER_ENERGY}
              </span>
              <span className="degg-stock">
                <b>Klasse {me!.grade}</b>
                <span>
                  Nachziehen {fighter.draw.length} · Ablage {fighter.discard.length}
                </span>
              </span>
              <button
                type="button"
                className="bub-game-button degg-end"
                aria-pressed={!!pick?.feather}
                aria-disabled={busy || featherMoves.length === 0 || undefined}
                onClick={() => !busy && featherMoves.length > 0 && setPicked(pick?.feather ? null : { seat: seat!, round: fight.round, feather: true })}
              >
                Eulenfeder
              </button>
              <button
                type="button"
                className="bub-game-button bub-game-primary degg-end"
                aria-disabled={busy || undefined}
                data-hint={hint?.type === 'ready' || undefined}
                onClick={() => !busy && endRound()}
              >
                {count > 1 ? 'Fertig' : 'Runde beenden'}
              </button>
            </div>
            <Hand cards={hand} onPick={(key) => choose(Number(key.slice(1)))} label="Deine Hand" />
          </>
        )
      )}
    </div>
  );
}
