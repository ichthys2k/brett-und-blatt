/**
 * Oberfläche der Tafelrunde. Sie zeigt die Sicht (`view`) und meldet Züge über `onMove`; ob etwas erlaubt ist, sagt
 * `actionProblem` aus dem Regelwerk (die eigene Hand in der Sicht genügt dafür), hier wird keine Regel nachgebaut.
 */
import { type SeatId } from '@brett-und-blatt/engine';
import { answerSpeechParts, CardInspectProvider, GridBoard, LearnPicker, math, QuestionMedia, questionSpeechParts, SpeakButton, useElementSize, useInputSource, useInspect, usePointerDrag, useSpokenParts, type BoardProps, type GameUi, type InspectContent } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { LEARN_MIN, AUGMENTS, BENCH_SIZE, BONDS, COACHES, FIELD_COLS, FIELD_ROWS, FIGURES, ITEMS, RANK_MIN_ROUND, SHOP_SIZE, abilityText, type ItemId } from '../data';
import { GUIDE_STEPS, restartGuide, useGuide } from './guide';
import { lessonSets } from '../lessons';
import { describeMove, spotName } from '../describe';
import { actionProblem, takeTarget, type PlanAction, type Spot, type TafelrundeMove } from '../rules';
import type { FightView, Offer, OwnUnit, TafelrundeView } from '../view';
import { Arena, useArena3d } from './Arena';
import { useFilmClock } from './Film';
import { AugmentIcon, BondIcon, CoachArt, Coin, FigureArt, ItemIcon, Stars } from './figures';
import { COST_COLOR, SEAT_COLOR, SEAT_NAME } from './look';
import { BondStrip, Ranking, Scout, SeatBadge, Standings } from './Panels';
import { bondLines, reasons } from './report';
import { announce } from '@brett-und-blatt/ui/announcer';
import './styles.css';

type Props = BoardProps<TafelrundeView, TafelrundeMove>;
type Picked = { kind: 'unit'; at: Spot } | { kind: 'item'; item: number } | null;
/** Was gerade gezogen wird. */
type Drag = { kind: 'unit'; unit: OwnUnit } | { kind: 'item'; item: number; id: ItemId };

const key = (spot: Spot): string => `${spot.zone}:${spot.index}`;
const parseSpot = (value: string): Spot | null => {
  const [zone, index] = value.split(':');
  return zone === 'field' || zone === 'bench' ? { zone, index: Number(index) } : null;
};
const sameSpot = (a: Spot, b: Spot): boolean => a.zone === b.zone && a.index === b.index;

function unitInfo(unit: { figure: OwnUnit['figure']; stars: OwnUnit['stars']; item: ItemId | null }, sellFor?: number): InspectContent {
  const def = FIGURES[unit.figure];
  return {
    title: def.name,
    subtitle: `${def.species ? BONDS[def.species].name : ''} · ${def.guild ? BONDS[def.guild].name : ''} · Kosten ${def.cost}${unit.stars > 1 ? ` · ${unit.stars} Sterne` : ''}`,
    lines: [
      `${def.ability?.name ?? 'Ohne Fähigkeit'}: ${abilityText(unit.figure, unit.stars)}`,
      `Wurfweite ${def.range} ${def.range === 1 ? 'Feld' : 'Felder'}, am besten ${def.role === 'front' ? 'vorn' : def.role === 'middle' ? 'in der Mitte' : 'hinten'}.`,
      ...(unit.item ? [`Trägt ${ITEMS[unit.item].name}: ${ITEMS[unit.item].text}`] : []),
      ...(sellFor !== undefined ? [`Verkauf bringt ${sellFor}.`] : []),
    ],
    keywords: [def.species, def.guild].flatMap((b) => (b ? [{ name: BONDS[b].name, text: `${BONDS[b].text(BONDS[b].values[0])} (ab 4: ${BONDS[b].text(BONDS[b].values[1])})` }] : [])),
  };
}

/**
 * Restzeit der Planung bis zur Frist der Spielleitung. Ohne Frist (älterer Server) zählt sie ab dem Moment, in dem
 * diese Runde zuerst zu sehen war.
 */
function useCountdown(ms: number | null, id: string, dueAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const start = useMemo(() => Date.now(), [id]);
  useEffect(() => {
    if (ms === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [ms, id]);
  return ms === null ? null : Math.max(0, Math.ceil(Math.min(ms, dueAt !== null ? dueAt - Date.now() : ms - (now - start)) / 1000));
}

// ---------------------------------------------------------------- Spielleiter

function Pick({ view, legalMoves, onMove, hint, seatNames }: Props) {
  // Im Kurzmodus gleich sagen, was fehlt.
  const missing = view.short && `Kurzmodus: heute ohne ${BONDS[view.short.out].name} und ${BONDS.juggler.name}.`;
  const mine = view.seat === null ? null : view.players[view.seat]!.coach;
  const open = legalMoves.some((m) => m.type === 'coach');
  return (
    <div className="tr-pick">
      <h2 className="tr-title">Wer leitet deine Tafel?</h2>
      <p className="tr-muted">{open ? 'Die Kraft gilt die ganze Partie.' : mine ? `Du hast ${COACHES[mine].name} gewählt. Die anderen überlegen noch.` : 'Die Spielleiter werden gewählt.'}</p>
      <div className="tr-coaches">
        {(Object.keys(COACHES) as (keyof typeof COACHES)[]).map((id) => (
          <button
            key={id}
            type="button"
            className={`tr-coach${mine === id ? ' tr-coach-chosen' : ''}${hint?.type === 'coach' && hint.coach === id ? ' tr-hinted' : ''}`}
            disabled={!open}
            onClick={() => onMove({ type: 'coach', coach: id })}
            aria-label={`${describeMove(view, { type: 'coach', coach: id })}: ${COACHES[id].power}. ${COACHES[id].text}`}
          >
            <CoachArt coach={id} />
            <strong>{COACHES[id].name}</strong>
            <em>{COACHES[id].power}</em>
            <span>{COACHES[id].text}</span>
          </button>
        ))}
      </div>
      {missing && <p className="tr-muted tr-small">{missing}</p>}
      <p className="tr-muted tr-small">Am Tisch: {seatNames.join(', ')}</p>
    </div>
  );
}

// ---------------------------------------------------------------- Verstärkungen

function AugmentPick({ view, legalMoves, onMove, hint, systemDueAt }: Props) {
  const own = view.own;
  const open = legalMoves.some((m) => m.type === 'augment');
  const countdown = useCountdown(view.planMs === null || systemDueAt == null ? null : view.planMs, `verstaerkung:${view.round}`, systemDueAt ?? null);
  return (
    <div className="tr-augments">
      <div className="tr-head">
        <span className="tr-round">Verstärkung vor Runde {view.round + 1}</span>
        {countdown !== null && (
          <span className={`tr-timer${countdown <= 5 ? ' tr-timer-low' : ''}`} aria-label={`Noch ${countdown} Sekunden`}>
            {countdown} s
          </span>
        )}
      </div>
      <p className="tr-muted" role="status">
        {open ? (hint?.type === 'augment' ? `Tipp: ${describeMove(view, hint)}` : 'Wähle eine. Sie gilt den Rest der Partie.') : 'Gewählt. Die anderen überlegen noch.'}
      </p>
      <div className="tr-augment-list">
        {own?.augmentOffers.map((id, slot) => (
          <button
            key={id}
            type="button"
            className={`tr-augment${hint?.type === 'augment' && hint.slot === slot ? ' tr-hinted' : ''}`}
            disabled={!open}
            onClick={() => onMove({ type: 'augment', slot })}
            aria-label={`${describeMove(view, { type: 'augment', slot })}: ${AUGMENTS[id].text}`}
            {...(open && slot === 0 ? { 'data-bub-autofocus': `tr-augment-${view.round}` } : {})}
          >
            <span className="tr-augment-art" aria-hidden="true">
              <AugmentIcon augment={id} />
            </span>
            <strong>{AUGMENTS[id].name}</strong>
            <span>{AUGMENTS[id].text}</span>
          </button>
        ))}
      </div>
      {own && own.augments.length > 0 && <p className="tr-muted tr-small">Schon gewählt: {own.augments.map((id) => AUGMENTS[id].name).join(', ')}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Karussell

function CarouselTable({ view, legalMoves, onMove, hint, seatNames, systemDueAt }: Props) {
  const inspect = useInspect();
  const carousel = view.carousel!;
  const own = view.own;
  const picker = carousel.order[carousel.turn]!;
  const myTurn = legalMoves.some((m) => m.type === 'take');
  const countdown = useCountdown(view.planMs === null || systemDueAt == null ? null : view.planMs, `karussell:${view.round}:${carousel.turn}`, systemDueAt ?? null);
  const [message, setMessage] = useState<string | null>(null);
  const owned = (figure: OwnUnit['figure']): number => own?.units.reduce((n, u) => n + (u.figure === figure ? (u.stars === 1 ? 1 : u.stars === 2 ? 3 : 9) : 0), 0) ?? 0;
  const firstOpen = carousel.offers.findIndex((o) => o.takenBy === null);
  const name = (seat: SeatId): string => (seat === view.seat ? 'Du' : (seatNames[seat] ?? `Platz ${seat + 1}`));
  const place = view.seat === null ? -1 : carousel.order.indexOf(view.seat);
  return (
    <div className="tr-carousel">
      <div className="tr-head">
        <span className="tr-round">Karussell vor Runde {view.round + 1}</span>
        {countdown !== null && (
          <span className={`tr-timer${countdown <= 5 ? ' tr-timer-low' : ''}`} aria-label={`Noch ${countdown} Sekunden`}>
            {countdown} s
          </span>
        )}
      </div>
      <p className="tr-carousel-turn" role="status">
        <SeatBadge seat={picker} />
        {myTurn ? <strong>Du bist dran: Nimm eine Figur.</strong> : <span>{name(picker)} wählt{place > carousel.turn ? ` – du bist in ${place - carousel.turn === 1 ? 'der nächsten Wahl' : `${place - carousel.turn} Wahlen`} dran` : ''}.</span>}
      </p>
      <ol className="tr-order" aria-label="Reihenfolge der Wahl, wer am wenigsten Mut hat, zuerst">
        {carousel.order.map((seat, i) => (
          <li key={seat} className={i < carousel.turn ? 'tr-order-done' : i === carousel.turn ? 'tr-order-now' : undefined}>
            <SeatBadge seat={seat} />
            <span>{name(seat)}</span>
          </li>
        ))}
      </ol>
      <div className="tr-offers">
        {carousel.offers.map((offer, slot) => {
          const def = FIGURES[offer.figure];
          const taken = offer.takenBy !== null;
          const have = owned(offer.figure);
          const sold = !!own && !taken && takeTarget(own, offer.figure) === 'sold';
          const label = `${describeMove(view, { type: 'take', slot })}: ${def.species ? BONDS[def.species].name : ''}, ${def.guild ? BONDS[def.guild].name : ''}. ${ITEMS[offer.item].name}: ${ITEMS[offer.item].text}${have > 0 ? ` Du hast schon ${have}.` : ''}${sold ? ' Bank und Feld sind voll: Du bekommst Mutscheln und die Ausrüstung.' : ''}${taken ? ` Schon genommen von ${name(offer.takenBy!)}.` : ''}`;
          return (
            <button
              key={slot}
              type="button"
              {...inspect.props(() => unitInfo({ figure: offer.figure, stars: 1, item: offer.item }), {
                className: ['tr-offer', taken && 'tr-offer-taken', hint?.type === 'take' && hint.slot === slot && 'tr-hinted'].filter(Boolean).join(' '),
                style: { ['--tr-cost' as string]: COST_COLOR[def.cost - 1] } as CSSProperties,
                onClick: () => {
                  if (taken) return;
                  if (myTurn) onMove({ type: 'take', slot });
                  else setMessage(`${ITEMS[offer.item].name}: ${ITEMS[offer.item].text}`);
                },
              })}
              aria-label={label}
              aria-disabled={taken || !myTurn ? true : undefined}
              {...(myTurn && slot === firstOpen ? { 'data-bub-autofocus': `tr-take-${view.round}` } : {})}
            >
              <span className="tr-offer-art">
                <FigureArt figure={offer.figure} />
                <ItemIcon item={offer.item} className="tr-worn" />
              </span>
              <span className="tr-card-name">{def.name}</span>
              <span className="tr-card-bonds">
                {def.species && <BondIcon bond={def.species} />}
                {def.guild && <BondIcon bond={def.guild} />}
              </span>
              <span className="tr-offer-item">{taken ? name(offer.takenBy!) : ITEMS[offer.item].name}</span>
              {!taken && have > 0 && <span className="tr-card-have">{have}×</span>}
            </button>
          );
        })}
      </div>
      <p className="tr-message" role="status">
        {message ?? (hint?.type === 'take' ? `Tipp: ${describeMove(view, hint)}` : myTurn && own && own.benchFree === 0 && own.fieldCount >= own.fieldMax ? 'Bank und Feld sind voll: Passt die Figur nicht, bekommst du Mutscheln und die Ausrüstung.' : 'Lang drücken zeigt die Figur groß.')}
      </p>
      {own && <BondStrip view={view} onPick={setMessage} />}
    </div>
  );
}

// ---------------------------------------------------------------- Planen

/** Die Lernfrage dieser Runde bzw. ihre Auflösung; liegt anstelle der Planung da. */
function LearnPanel({ view, legalMoves, onMove, countdown, onClose }: Pick<Props, 'view' | 'legalMoves' | 'onMove'> & { countdown: number | null; onClose: () => void }) {
  const own = view.own!;
  const answered = own.answer;
  const question = answered?.question ?? own.question!;
  const right = answered ? (answered.question.options[answered.question.correct] ?? '') : '';
  const box = useRef<HTMLDivElement>(null);
  const { inputSource } = useInputSource();
  // Steuerkreuz und Tastatur: Die Frage holt sich den Fokus selbst, sonst bleibt er in der Rangfolge darüber.
  useEffect(() => {
    if (inputSource === 'pointer') return undefined;
    const frame = requestAnimationFrame(() => {
      // Nach der Antwort ist der gedrückte Knopf gesperrt: dann weiter zu „Weiter planen“.
      const active = document.activeElement;
      if (box.current?.contains(active) && !active?.matches(':disabled')) return;
      box.current?.querySelector<HTMLElement>('[data-bub-autofocus]')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [inputSource, view.round, !!answered]);
  const speech = useSpokenParts(answered ? answerSpeechParts(answered.right, right) : questionSpeechParts(question.question, question.options), `${view.round}:${answered ? 'a' : 'q'}`);
  return (
    <div className="tr-learn" ref={box}>
      <h3 className="tr-head">
        Lernfrage, Runde {view.round}
        {countdown !== null && <span className="tr-muted"> · {countdown} s</span>}
      </h3>
      <p className="tr-learn-prompt">{math(question.question)}</p>
      <QuestionMedia image={question.image} alt={question.question} compact figureClassName="tr-learn-figure" emojiClassName="tr-learn-emoji" />
      <div className="tr-learn-answers">
        {question.options.map((text, option) => (
          <button
            key={option}
            type="button"
            className="tr-learn-answer bub-game-button"
            data-state={!answered ? undefined : option === answered.question.correct ? 'right' : option === answered.chosen ? 'wrong' : undefined}
            disabled={!!answered || !legalMoves.some((m) => m.type === 'answer' && m.option === option)}
            onClick={() => onMove({ type: 'answer', option })}
            {...(!answered && option === 0 ? { 'data-bub-autofocus': `tr-learn-${view.round}` } : {})}
          >
            <span className="tr-learn-letter">{'ABCD'[option]}</span>
            <span>{math(text)}</span>
          </button>
        ))}
      </div>
      <p className="tr-learn-result" role="status">
        {answered ? answered.right ? '✔ Richtig! 1 Mutschel dazu.' : <>✘ Leider falsch. Richtig ist: {math(right)}</> : 'Richtig bringt 1 Mutschel, falsch kostet nichts.'}
      </p>
      <div className="tr-learn-foot">
        <SpeakButton speak={speech.speak} label="Vorlesen" />
        <button type="button" className="tr-button bub-game-button bub-game-primary" onClick={onClose} {...(answered ? { 'data-bub-autofocus': `tr-learn-weiter-${view.round}` } : {})}>
          {answered ? 'Weiter planen' : 'Erst planen'}
        </button>
      </div>
    </div>
  );
}

function ShopCard({ view, offer, slot, onBuy, hinted }: { view: TafelrundeView; offer: Offer | undefined; slot: number; onBuy: (offer: Offer) => void; hinted: boolean }) {
  const inspect = useInspect();
  if (!offer) return <span className="tr-card tr-card-empty" aria-hidden="true" />;
  const def = FIGURES[offer.figure];
  const label = `${describeMove(view, { type: 'buy', slot })}: ${def.species ? BONDS[def.species].name : ''}, ${def.guild ? BONDS[def.guild].name : ''}${offer.owned > 0 ? `, du hast schon ${offer.owned}` : ''}${offer.completes ? `, ergibt ${offer.completes} Sterne` : ''}${offer.problem ? `. ${offer.problem}` : ''}`;
  return (
    <button
      type="button"
      {...inspect.props(() => unitInfo({ figure: offer.figure, stars: 1, item: null }), {
        className: ['tr-card', offer.problem && 'tr-card-blocked', offer.completes && 'tr-card-completes', offer.owned > 0 && 'tr-card-owned', hinted && 'tr-hinted'].filter(Boolean).join(' '),
        style: { ['--tr-cost' as string]: COST_COLOR[offer.cost - 1] } as CSSProperties,
        onClick: () => onBuy(offer),
      })}
      aria-label={label}
      aria-disabled={offer.problem ? true : undefined}
    >
      <FigureArt figure={offer.figure} />
      <span className="tr-card-name">{def.name}</span>
      <span className="tr-card-bonds">
        {def.species && <BondIcon bond={def.species} />}
        {def.guild && <BondIcon bond={def.guild} />}
      </span>
      <span className="tr-card-cost">
        <Coin />
        {offer.cost}
      </span>
      {offer.completes ? <Stars count={offer.completes} /> : offer.owned > 0 ? <span className="tr-card-have">{offer.owned}×</span> : null}
    </button>
  );
}

function Plan({ view, legalMoves, onMove, hint, events, seatNames, size, onScout, systemDueAt, practice }: Props & { size: { width: number; height: number }; onScout: (seat: SeatId) => void }) {
  const own = view.own!;
  const inspect = useInspect();
  const open = legalMoves.length > 0;
  const [picked, setPicked] = useState<Picked>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  /** Die Frage ist vertagt bzw. die Auflösung gelesen. */
  const [learnClosed, setLearnClosed] = useState<string | null>(null);
  const countdown = useCountdown(view.planMs, `${view.round}`, systemDueAt ?? null);
  const ownGuide = useGuide();
  // Im Einstieg (#2384) erklärt die Lektion; die Führung der ersten Runde bleibt für die echte Partie.
  const guide = practice ? { ...ownGuide, step: null } : ownGuide;
  const guideBox = useRef<HTMLElement>(null);
  const { inputSource } = useInputSource();
  // Steuerkreuz und Tastatur: Jeder neue Hinweis holt sich den Fokus auf „Weiter“.
  useEffect(() => {
    if (inputSource === 'pointer') return undefined;
    const frame = requestAnimationFrame(() => guideBox.current?.querySelector<HTMLElement>('[data-bub-autofocus]')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [inputSource, guide.index]);
  useEffect(() => {
    setPicked(null);
    setMessage(null);
  }, [view.round]);

  const unitAt = (spot: Spot): OwnUnit | undefined => own.units.find((u) => sameSpot(u.at, spot));
  /** Schickt eine Handlung, wenn das Regelwerk nichts dagegen hat; sonst steht der Grund in der Meldezeile. */
  const act = (action: PlanAction): boolean => {
    if (!open) return false;
    const problem = actionProblem(own, action);
    if (problem) {
      setMessage(problem);
      return false;
    }
    setMessage(null);
    onMove(action);
    return true;
  };

  const tap = (spot: Spot) => {
    if (!open) return;
    const unit = unitAt(spot);
    if (picked?.kind === 'item') {
      if (act({ type: 'equip', item: picked.item, at: spot })) setPicked(null);
    } else if (picked?.kind === 'unit') {
      if (sameSpot(picked.at, spot)) setPicked(null);
      else if (act({ type: 'move', from: picked.at, to: spot })) setPicked(null);
    } else if (unit) {
      setMessage(null);
      setPicked({ kind: 'unit', at: spot });
    }
  };

  const drag = usePointerDrag<Drag>({
    onDragStart: () => setPicked(null),
    onDrop: (item, target) => {
      if (!target) return false;
      if (target === 'sell') return item.kind === 'unit' && act({ type: 'sell', at: item.unit.at });
      const spot = parseSpot(target);
      if (!spot) return false;
      if (item.kind === 'item') return act({ type: 'equip', item: item.item, at: spot });
      return sameSpot(item.unit.at, spot) ? false : act({ type: 'move', from: item.unit.at, to: spot });
    },
    disabled: !open,
  });
  const dragged = drag.dragState.isDragging ? drag.dragState.item : null;

  const merged = new Set(events.filter((e) => e.type === 'merged' && e.seat === view.seat).map((e) => e.uid));
  const hinted: TafelrundeMove | null = hint?.type === 'batch' ? (hint.actions[0] ?? null) : hint;

  const wide = size.width >= 820 && size.height >= 430;
  const short = !wide && size.width > size.height;
  const center = wide ? size.width - 500 : short ? size.width * 0.55 : size.width - 8;
  const fieldRoom = size.height - (wide ? 285 : short ? 110 : 370);
  const cell = Math.max(30, Math.floor(Math.min(center / FIELD_COLS, fieldRoom / (FIELD_ROWS + 0.95), 104)));
  const benchCell = Math.max(30, Math.floor(Math.min(cell, center / BENCH_SIZE)));

  const spotLabel = (spot: Spot): string => {
    const u = unitAt(spot);
    if (picked?.kind === 'unit' && !sameSpot(picked.at, spot)) return describeMove(view, { type: 'move', from: picked.at, to: spot });
    if (picked?.kind === 'item' && u) return describeMove(view, { type: 'equip', item: picked.item, at: spot });
    return u ? `${spotName(spot)}: ${FIGURES[u.figure].name}, ${u.stars} ${u.stars === 1 ? 'Stern' : 'Sterne'}${u.item ? `, trägt ${ITEMS[u.item].name}` : ''}` : `${spotName(spot)}: frei`;
  };
  const cellClass = (spot: Spot): string => {
    const u = unitAt(spot);
    const target = (picked?.kind === 'unit' && !sameSpot(picked.at, spot) && actionProblem(own, { type: 'move', from: picked.at, to: spot }) === null) || (picked?.kind === 'item' && !!u);
    const isHint = hinted && ((hinted.type === 'move' && (sameSpot(hinted.from, spot) || sameSpot(hinted.to, spot))) || ((hinted.type === 'sell' || hinted.type === 'equip') && sameSpot(hinted.at, spot)));
    return ['tr-spot', u && 'tr-spot-full', picked?.kind === 'unit' && sameSpot(picked.at, spot) && 'tr-spot-picked', target && 'tr-spot-target', drag.dragState.targetId === key(spot) && 'tr-spot-over', isHint && 'tr-hinted'].filter(Boolean).join(' ');
  };
  const cellProps = (spot: Spot): Record<string, unknown> => {
    const u = unitAt(spot);
    if (!u) return { 'data-tr-drop': key(spot), 'data-drop-target': key(spot) };
    const bound = drag.bindDrag({ kind: 'unit', unit: u });
    return { ...inspect.props(() => unitInfo(u, u.sellFor), { onPointerDown: bound.onPointerDown, style: bound.style }, { hover: !picked && !dragged }), 'data-drop-target': key(spot), 'data-tr-uid': u.uid };
  };
  const piece = (spot: Spot) => {
    const u = unitAt(spot);
    if (!u) return null;
    return (
      <span className={`tr-piece${merged.has(u.uid) ? ' tr-merged' : ''}${dragged?.kind === 'unit' && dragged.unit.uid === u.uid ? ' tr-lifted' : ''}`}>
        <FigureArt figure={u.figure} base={COST_COLOR[FIGURES[u.figure].cost - 1]} />
        <Stars count={u.stars} />
        {u.item && <ItemIcon item={u.item} className="tr-worn" />}
      </span>
    );
  };

  const pickedUnit = picked?.kind === 'unit' ? unitAt(picked.at) : undefined;
  const opponent = view.opponent;
  const last = view.fight;

  const info = (
    <div className="tr-head">
      <span className="tr-round">Runde {view.round}</span>
      <span className="tr-next">
        {view.neutral ? (
          'gegen Schneefiguren'
        ) : opponent ? (
          <button type="button" className="tr-link" onClick={() => onScout(opponent.seat)}>
            gegen {seatNames[opponent.seat]}
            {opponent.ghost ? ' (Abbild)' : ''}
          </button>
        ) : null}
      </span>
      {countdown !== null && (
        <span className={`tr-timer${countdown <= 10 ? ' tr-timer-low' : ''}`} aria-label={`Noch ${countdown} Sekunden`}>
          {countdown} s
        </span>
      )}
      <button type="button" className="tr-money" aria-label={`${own.gold} Mutscheln, nächste Runde plus ${own.nextIncome.total}`} onClick={() => setMessage(`Nächste Runde sicher ${own.nextIncome.total}: ${own.nextIncome.base} Grundlohn, ${own.nextIncome.interest} Zinsen, ${own.nextIncome.streak} Serie, ${own.nextIncome.orchard} Obstbauern.${own.nextIncome.augment ? ` ${own.nextIncome.augment} Taschengeld.` : ''}${own.income?.coach ? ` Diese Runde ${own.income.coach} vom Spielleiter.` : ''} Ein Sieg bringt 1 dazu.`)}>
        <Coin />
        <strong>{own.gold}</strong>
        <small>+{own.nextIncome.total}</small>
      </button>
    </div>
  );

  const banner = last && !view.neutral ? (
    <button type="button" className={`tr-last tr-last-${last.outcome}`} onClick={() => setReport(true)}>
      {last.outcome === 'win' ? 'Gewonnen' : last.outcome === 'loss' ? `Verloren, ${last.courageLoss} Mut weniger` : 'Unentschieden'} – woran lag es?
    </button>
  ) : last?.loot ? (
    <span className="tr-last tr-last-win">
      Beute: <ItemIcon item={last.loot} /> {ITEMS[last.loot].name}
    </span>
  ) : null;

  const field = (
    <div className="tr-field" style={{ width: cell * FIELD_COLS }}>
      <GridBoard
        cols={FIELD_COLS}
        rows={FIELD_ROWS}
        label="Dein Feld, die obere Reihe steht vorn"
        className="tr-grid tr-grid-field"
        renderCell={(col, row) => piece({ zone: 'field', index: row * FIELD_COLS + col })}
        isActive={(col, row) => open && (picked !== null || !!unitAt({ zone: 'field', index: row * FIELD_COLS + col }))}
        onActivate={(col, row) => tap({ zone: 'field', index: row * FIELD_COLS + col })}
        cellLabel={(col, row) => spotLabel({ zone: 'field', index: row * FIELD_COLS + col })}
        cellClassName={(col, row) => cellClass({ zone: 'field', index: row * FIELD_COLS + col })}
        cellProps={(col, row) => cellProps({ zone: 'field', index: row * FIELD_COLS + col })}
      />
    </div>
  );
  const bench = (
    <div className="tr-bench" style={{ width: benchCell * BENCH_SIZE }}>
      <GridBoard
        cols={BENCH_SIZE}
        rows={1}
        label="Bank"
        className="tr-grid tr-grid-bench"
        renderCell={(col) => piece({ zone: 'bench', index: col })}
        isActive={(col) => open && (picked?.kind === 'unit' || !!unitAt({ zone: 'bench', index: col }))}
        onActivate={(col) => tap({ zone: 'bench', index: col })}
        cellLabel={(col) => spotLabel({ zone: 'bench', index: col })}
        cellClassName={(col) => cellClass({ zone: 'bench', index: col })}
        cellProps={(col) => cellProps({ zone: 'bench', index: col })}
      />
    </div>
  );

  const items = own.items.length > 0 && (
    <div className="tr-items" aria-label="Ausrüstung im Vorrat">
      {own.items.map((id, i) => {
        const bound = drag.bindDrag({ kind: 'item', item: i, id });
        return (
          <button
            key={`${id}-${i}`}
            type="button"
            {...inspect.props(() => ({ title: ITEMS[id].name, lines: [ITEMS[id].text] }), {
              onPointerDown: bound.onPointerDown,
              style: bound.style,
              className: `tr-item${picked?.kind === 'item' && picked.item === i ? ' tr-item-picked' : ''}`,
              onClick: () => {
                if (!open) return;
                const next: Picked = picked?.kind === 'item' && picked.item === i ? null : { kind: 'item', item: i };
                setPicked(next);
                setMessage(next ? `${ITEMS[id].name}: ${ITEMS[id].text} Tippe auf eine Figur.` : null);
              },
            })}
            aria-label={`Ausrüstung ${ITEMS[id].name}: ${ITEMS[id].text}`}
            aria-pressed={picked?.kind === 'item' && picked.item === i}
          >
            <ItemIcon item={id} />
          </button>
        );
      })}
    </div>
  );

  const selection = pickedUnit ? (
    <div className="tr-selection" data-drop-target="sell">
      <span className="tr-selection-name">
        {FIGURES[pickedUnit.figure].name} – Ziel antippen
      </span>
      <button type="button" className="tr-button bub-game-button" onClick={() => inspect.open(unitInfo(pickedUnit, pickedUnit.sellFor))}>
        Ansehen
      </button>
      <button type="button" className="tr-button bub-game-button bub-game-danger" onClick={() => act({ type: 'sell', at: pickedUnit.at }) && setPicked(null)} aria-label={describeMove(view, { type: 'sell', at: pickedUnit.at })}>
        Verkaufen +{pickedUnit.sellFor}
      </button>
      <button type="button" className="tr-button bub-game-button" onClick={() => setPicked(null)}>
        Abbrechen
      </button>
    </div>
  ) : null;

  const odds = (
    <p className="tr-odds" aria-label={`Ladenchancen auf Stufe ${own.level}: ${own.odds.map((o, i) => `Kosten ${i + 1}: ${o} Prozent`).join(', ')}`}>
      <span>Chancen:</span>
      {own.odds.map((chance, i) => (
        <span key={i} className={`tr-odd${chance === 0 ? ' tr-odd-none' : ''}`} style={{ ['--tr-cost' as string]: COST_COLOR[i] } as CSSProperties}>
          {chance} %
        </span>
      ))}
      {own.nextOdds && (
        <button type="button" className="tr-link" onClick={() => setMessage(`Auf Stufe ${own.level + 1}: ${own.nextOdds!.map((o, i) => `${i + 1}er ${o} %`).join(' · ')}`)}>
          nächste Stufe
        </button>
      )}
    </p>
  );

  const shop = (
    <div className={`tr-shop${own.frozen ? ' tr-shop-frozen' : ''}`} role="group" aria-label="Laden" data-drop-target="sell">
      {Array.from({ length: SHOP_SIZE }, (_, slot) => (
        <ShopCard key={slot} view={view} slot={slot} offer={own.offers.find((o) => o.slot === slot)} onBuy={(offer) => (offer.problem ? setMessage(offer.problem) : act({ type: 'buy', slot }))} hinted={hinted?.type === 'buy' && hinted.slot === slot} />
      ))}
      {dragged?.kind === 'unit' && <span className={`tr-sellzone${drag.dragState.targetId === 'sell' ? ' tr-sellzone-over' : ''}`}>Hier ablegen: verkaufen für {dragged.unit.sellFor}</span>}
    </div>
  );

  const button = (action: PlanAction, text: ReactNode, problem: string | null, extra = '') => (
    <button type="button" className={`tr-button bub-game-button ${extra}${hinted?.type === action.type ? ' tr-hinted' : ''}`} onClick={() => act(action)} disabled={!open} aria-disabled={problem ? true : undefined} aria-label={describeMove(view, action)} title={problem ?? undefined}>
      {text}
    </button>
  );
  const actions = (
    <div className="tr-actions">
      {button(
        { type: 'xp' },
        <>
          <span>
            Stufe {own.level} <small>{own.xpNext > 0 ? `${own.xp}/${own.xpNext}` : 'höchste'}</small>
          </span>
          <span className="tr-price">
            Lernen <Coin />
            {own.xpCost}
          </span>
        </>,
        own.problems.xp,
      )}
      {button(
        { type: 'reroll' },
        <>
          <span>Neu</span>
          <span className="tr-price">
            <Coin />
            {own.rerollCost}
          </span>
        </>,
        own.problems.reroll,
      )}
      {button({ type: 'freeze' }, <span>{own.frozen ? 'Lösen' : 'Halten'}</span>, own.problems.freeze, own.frozen ? 'tr-pressed ' : '')}
      {button(
        { type: 'ready' },
        <>
          <span>{open ? 'Fertig' : 'Warten …'}</span>
          <small>
            Feld {own.fieldCount}/{own.fieldMax}
            {own.autoFill > 0 && open ? ` · +${own.autoFill}` : ''}
          </small>
        </>,
        null,
        'bub-game-primary tr-ready ',
      )}
    </div>
  );

  const status = own.question && open && !message && !hint ? (
    <p className="tr-message" role="status">
      <button type="button" className="tr-link" onClick={() => setLearnClosed(null)}>
        Lernfrage beantworten (+1 Mutschel)
      </button>
    </p>
  ) : (
    <p className="tr-message" role="status">
      {message ?? (hint ? `Tipp: ${describeMove(view, hinted ?? hint)}` : open ? (own.autoFill > 0 ? `${own.autoFill} von der Bank ${own.autoFill === 1 ? 'rückt' : 'rücken'} bei „Fertig“ nach.` : '') : 'Die anderen planen noch.')}
    </p>
  );

  const learnKey = own.answer ? `a${view.round}` : `q${view.round}`;
  if (open && (own.question || own.answer) && learnClosed !== learnKey) {
    return <LearnPanel view={view} legalMoves={legalMoves} onMove={onMove} countdown={countdown} onClose={() => setLearnClosed(learnKey)} />;
  }

  const mark = open ? guide.step?.mark : undefined;

  return (
    <>
      {wide ? (
        <div className="tr-plan tr-plan-wide" data-tr-guide={mark}>
          <div className="tr-center">
            {info}
            {field}
            {bench}
            {status}
            {selection ?? odds}
            {shop}
            {actions}
          </div>
          <aside className="tr-aside" aria-label="Bündnisse und Ausrüstung">
            {banner}
            <h3>Bündnisse</h3>
            <BondStrip view={view} onPick={setMessage} />
            <h3>Ausrüstung</h3>
            {items || <p className="tr-muted tr-small">Beute aus den ersten {view.short ? 'zwei' : 'drei'} Runden.</p>}
          </aside>
        </div>
      ) : (
        <div className={`tr-plan${short ? ' tr-plan-short' : ''}`} data-tr-guide={mark}>
          <div className="tr-board-part">
            {info}
            <BondStrip view={view} onPick={setMessage} />
            {field}
            {bench}
          </div>
          <div className="tr-shop-part">
            <div className="tr-between">
              {items}
              {banner}
              {status}
            </div>
            {selection ?? odds}
            {shop}
            {actions}
          </div>
        </div>
      )}
      {open && guide.step && (
        <aside ref={guideBox} className={`tr-guide bub-game-panel${guide.step.mark === 'shop' || guide.step.mark === 'ready' ? ' tr-guide-top' : ''}`} aria-label="Geführte erste Runde">
          <p className="tr-guide-text" role="status">
            <strong>
              {guide.index + 1}/{GUIDE_STEPS.length} · {guide.step.title}
            </strong>
            {guide.step.text}
          </p>
          <div className="tr-guide-foot">
            {guide.index < GUIDE_STEPS.length - 1 && (
              <button type="button" className="tr-button bub-game-button" onClick={guide.skip}>
                Überspringen
              </button>
            )}
            <button type="button" className="tr-button bub-game-button bub-game-primary" onClick={guide.next} data-bub-autofocus="tr-guide">
              {guide.index < GUIDE_STEPS.length - 1 ? 'Weiter' : 'Verstanden'}
            </button>
          </div>
        </aside>
      )}
      {report && last && <ReportSheet view={view} fight={last} names={seatNames} onClose={() => setReport(false)} />}
      {dragged && (
        <span className="tr-ghost" style={{ left: drag.dragState.currentPoint.x, top: drag.dragState.currentPoint.y, width: cell, height: cell }} aria-hidden="true">
          {dragged.kind === 'unit' ? <FigureArt figure={dragged.unit.figure} /> : <ItemIcon item={dragged.id} />}
        </span>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Wettstreit

const opponentName = (fight: FightView, names: string[]): string => (fight.opponent === null ? 'die Schneefiguren' : `${names[fight.opponent]}${fight.ghost ? ' (Abbild)' : ''}`);

function Report({ view, fight, names }: { view: TafelrundeView; fight: FightView; names: string[] }) {
  const player = view.players[fight.seat]!;
  const spectating = fight.seat !== view.seat;
  const title = spectating ? (fight.outcome === 'win' ? `${names[fight.seat]} gewinnt` : fight.outcome === 'loss' ? `${names[fight.seat]} verliert` : 'Unentschieden') : fight.outcome === 'win' ? 'Gewonnen!' : fight.outcome === 'loss' ? 'Verloren' : 'Unentschieden';
  const before = player.courage;
  // Solange der Wettstreit läuft, ist der Mut noch nicht verbucht.
  const after = view.phase === 'fight' ? Math.max(0, before - fight.courageLoss) : before;
  return (
    <div className="tr-report">
      <p className={`tr-outcome tr-outcome-${fight.outcome}`}>
        <strong>{title}</strong>
        <span>
          gegen {opponentName(fight, names)} · {fight.courageLoss > 0 ? (view.phase === 'fight' ? `Mut ${before} → ${after}` : `${fight.courageLoss} Mut verloren`) : 'kein Mut verloren'}
        </span>
      </p>
      {fight.loot && (
        <p className="tr-loot">
          <ItemIcon item={fight.loot} /> Beute: {ITEMS[fight.loot].name}
        </p>
      )}
      <h3>Woran es lag</h3>
      <ul>
        {reasons(fight).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {fight.report.bonds.length > 0 && (
        <>
          <h3>Bündnisse</h3>
          <ul>
            {bondLines(fight).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {view.results.length > 1 && view.results.some((r) => r.away !== null) && (
        <>
          <h3>Alle Wettstreite</h3>
          <ul>
            {view.results.map((r) => (
              <li key={`${r.home}-${r.away}`}>
                {names[r.home]} – {r.away === null ? 'Schneefiguren' : names[r.away]}
                {r.ghost ? ' (Abbild)' : ''}: {r.winner === null ? 'unentschieden' : r.winner === 0 ? `${names[r.home]} gewinnt` : r.away === null ? 'Schneefiguren gewinnen' : `${names[r.away]} gewinnt`}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ReportSheet({ view, fight, names, onClose }: { view: TafelrundeView; fight: FightView; names: string[]; onClose: () => void }) {
  return (
    <section className="tr-sheet bub-game-panel" aria-label="Letzter Wettstreit">
      <header className="tr-sheet-head">
        <strong>Letzter Wettstreit</strong>
        <button type="button" className="tr-button bub-game-button" onClick={onClose} data-bub-autofocus="tr-report">
          Schließen
        </button>
      </header>
      <Report view={view} fight={fight} names={names} />
    </section>
  );
}

function Fight({ view, legalMoves, onMove, seatNames, size }: Props & { size: { width: number; height: number } }) {
  const fight = view.fight;
  const film = fight?.film ?? null;
  const [speed, setSpeed] = useState(1);
  const [time, skip] = useFilmClock(film, `${view.round}:${fight?.seat}`, speed);
  const depth = useArena3d();
  const done = !film || time >= film.ticks;
  const wide = size.width >= 760;
  // Handy quer: Überschrift und Knöpfe rücken an die Seite, damit das Feld die ganze Höhe bekommt.
  const flat = wide && size.height < 420;
  const cell = Math.max(24, Math.floor(Math.min((wide ? size.width - 380 : size.width - 8) / FIELD_COLS, (size.height - (flat ? 8 : wide ? 100 : done ? 390 : 130)) / 8, 92)));
  const waiting = !legalMoves.some((m) => m.type === 'next');
  if (!fight || !film) return <p className="tr-muted tr-center">Die Wettstreite laufen.</p>;
  const versus = (
    <p className="tr-versus">
      <span>
        <SeatBadge seat={fight.seat} /> {fight.seat === view.seat ? 'Du' : seatNames[fight.seat]} (unten)
      </span>
      <span>
        Runde {view.round} · {(Math.min(time, film.ticks) / 10).toFixed(0)} s
      </span>
      <span>
        {fight.opponent !== null && <SeatBadge seat={fight.opponent} />} {opponentName(fight, seatNames)}
      </span>
    </p>
  );
  const controls = (
    <div className="tr-controls">
      {depth.possible && (
        <button type="button" className={`tr-button bub-game-button${depth.on ? ' tr-pressed' : ''}`} aria-pressed={depth.on} onClick={depth.toggle}>
          3D
        </button>
      )}
      {!done ? (
        <>
          {[1, 2].map((s) => (
            <button key={s} type="button" className={`tr-button bub-game-button${speed === s ? ' tr-pressed' : ''}`} aria-pressed={speed === s} onClick={() => setSpeed(s)}>
              {s}×
            </button>
          ))}
          <button type="button" className="tr-button bub-game-button bub-game-primary" onClick={skip} data-bub-autofocus="tr-skip">
            Überspringen
          </button>
        </>
      ) : (
        <button type="button" className="tr-button bub-game-button bub-game-primary tr-ready" onClick={() => onMove({ type: 'next' })} disabled={waiting} data-bub-autofocus="tr-next">
          {waiting ? 'Warten auf die anderen …' : 'Weiter'}
        </button>
      )}
    </div>
  );
  return (
    <div className={`tr-fight${wide ? ' tr-fight-wide' : ''}${flat ? ' tr-fight-flat' : ''}${done ? ' tr-fight-done' : ''}`}>
      <div className="tr-stage">
        {!flat && versus}
        <Arena film={film} time={time} cell={cell} maxWidth={wide ? size.width - 384 : size.width - 28} three={depth.on} onFail={depth.fail} />
        {!flat && controls}
      </div>
      <div className={`tr-side${flat ? ' tr-side-flat' : ''}`}>
        {flat && versus}
        {flat && controls}
        <div aria-live="polite">{done ? <Report view={view} fight={fight} names={seatNames} /> : wide && !flat ? <p className="tr-muted">Unten steht deine Seite. Das Ergebnis erscheint nach dem Wettstreit.</p> : null}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Rahmen

/** Was der Ansager zu den Ereignissen eines Zugs sagt (für den eigenen Platz). */
function announceEvents(events: Props['events'], view: TafelrundeView): void {
  if (view.seat === null) return;
  for (const event of events) {
    const mine = event.seat === view.seat;
    if (event.type === 'fightStart') announce('kampf');
    else if (event.type === 'fightEnd' && mine) announce(event.won ? 'rundeGewonnen' : 'rundeVerloren');
    else if (event.type === 'eliminated' && mine && view.phase !== 'finished') announce('ausgeschieden');
    else if (event.type === 'gameOver') announce(view.players[view.seat]!.place === 1 ? 'gewonnen' : 'verloren');
  }
}

function Table(props: Props) {
  const { view, seatNames } = props;
  const [ref, size] = useElementSize<HTMLDivElement>();
  const [scout, setScout] = useState<SeatId | null>(null);
  useEffect(() => setScout(null), [view.phase, view.round]);
  const wide = size.width >= 820 && size.height >= 430;
  const out = view.seat !== null && view.players[view.seat]!.place !== null;
  const toggle = (seat: SeatId) => setScout((s) => (s === seat ? null : seat));
  const { events } = props;
  useEffect(() => announceEvents(events, view), [events]); // eslint-disable-line react-hooks/exhaustive-deps
  // Der Platz für die Rangfolge geht von der Höhe ab.
  const inner = { width: size.width - (wide && view.phase !== 'pick' ? 220 : 0), height: size.height - (wide || view.phase === 'pick' ? 0 : 52) };
  return (
    <div ref={ref} className={`tr-root${wide ? ' tr-root-wide' : ''}`} data-phase={view.phase}>
      {view.phase !== 'pick' && view.phase !== 'finished' && <Ranking view={view} names={seatNames} onPick={toggle} picked={scout} />}
      <div className="tr-main">
        {size.width === 0 ? null : view.phase === 'pick' ? (
          <Pick {...props} />
        ) : view.phase === 'finished' ? (
          <Standings view={view} names={seatNames} />
        ) : view.phase === 'fight' ? (
          <>
            {out && <p className="tr-out-note">Du bist auf Platz {view.players[view.seat!]!.place}. Die Tafelrunde spielt weiter.</p>}
            <Fight {...props} size={wide ? { ...inner } : inner} />
          </>
        ) : view.phase === 'augment' ? (
          <>
            {out && <p className="tr-out-note">Du bist auf Platz {view.players[view.seat!]!.place}. Die Tafelrunde spielt weiter.</p>}
            <AugmentPick {...props} />
          </>
        ) : view.phase === 'carousel' && view.carousel ? (
          <>
            {out && <p className="tr-out-note">Du bist auf Platz {view.players[view.seat!]!.place}. Die Tafelrunde spielt weiter.</p>}
            <CarouselTable {...props} />
          </>
        ) : view.own ? (
          <Plan {...props} size={inner} onScout={toggle} />
        ) : (
          <p className="tr-muted tr-center">{out ? `Du bist auf Platz ${view.players[view.seat!]!.place}. Die anderen planen.` : 'Alle planen.'}</p>
        )}
      </div>
      {scout !== null && <Scout view={view} names={seatNames} seat={scout} onClose={() => setScout(null)} />}
    </div>
  );
}

function Board(props: Props) {
  return (
    <CardInspectProvider>
      <Table {...props} />
    </CardInspectProvider>
  );
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`tr-symbol ${className}`} aria-hidden="true">
      <path d="M3 3h18v9c0 6-5 9-9 10-4-1-9-4-9-10Z" fill={SEAT_COLOR[seat % SEAT_COLOR.length]} />
      <path d="M7 14V9l3 2 2-4 2 4 3-2v5Z" fill="#fff" />
    </svg>
  );
}

export const gameUi: GameUi<TafelrundeView, TafelrundeMove> = {
  // Die Lektionen bauen volle Spielstände; die App zeigt davon die Sicht (#2384).
  lessons: lessonSets,
  Board,
  SeatSymbol,
  helpActions: [{ label: 'Führung erneut zeigen', run: restartGuide }],
  seatLabel: (seat) => SEAT_NAME[seat] ?? `Platz ${seat + 1}`,
  seatScore: (view, seat) => view.players[seat]?.courage ?? null,
  seatDetail: (view, seat) => {
    const p = view.players[seat];
    return p ? (p.place !== null ? `Platz ${p.place}` : `Mut ${p.courage} · Stufe ${p.level}`) : null;
  },
  SetupExtra: ({ options, setOption }) => <LearnPicker options={options} setOption={setOption} kind="choice" min={LEARN_MIN} images="files" />,
  learning: { report: (view, seat) => (view.learn?.results ?? []).filter((r) => r.seat === seat).map((r) => ({ row: r.row, sure: r.right, ...(r.trap ? { trap: r.trap } : {}) })) },
  seatPlace: (view, seat) => (view.phase === 'finished' && !view.short && view.round >= RANK_MIN_ROUND ? (view.players[seat]?.place ?? null) : null),
  fullBleed: true,
  ownSoundsOnly: true,
  sounds: {
    bought: 'fs-kauf',
    sold: 'fs-verkauf',
    merged: 'kenney-jingle-stern',
    taken: 'fs-kauf',
    rerolled: 'mischen',
    moved: 'stein-setzen',
    equipped: 'plaettchen-setzen',
    levelUp: 'punkte-sammeln',
    fightStart: 'los-pfiff',
  },
};
