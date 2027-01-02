/**
 * Leiste über dem 3D-Tisch: Der Tisch zeigt Stapel, Vergleich und Quartette, hier liegen die große eigene Karte,
 * die Plätze mit Namen, die aufgedeckte Runde und beim Sammeln Hand und Frage.
 */
import type { SeatId } from '@brett-und-blatt/engine';
import { CardInspectProvider, useCardCosmetics, useInspect, type BoardProps } from '@brett-und-blatt/ui';
import { useEffect, useState, type CSSProperties } from 'react';
import { setOf, type QuartettMove, type QuartettState } from '../rules';
import { CARD_SETS, cardOf, formatWithUnit, groupOf, valueOf, type CardId, type CardSet } from '../sets';
import { AskText, GROUP_COLORS, SEAT_COLORS, TrickText, nameOf, useTrickQueue } from './shared';
import { FrameCard } from './framecard';
import './styles.css';
import './hud3d.css';

type Props = BoardProps<QuartettState, QuartettMove>;

/** Ein Platz oben in der Leiste: Name, Kartenzahl, Quartette; beim Fragen antippbar. */
function SeatPill({ seat, view, names, viewer, selected, hinted, onPick }: { seat: SeatId; view: QuartettState; names: string[]; viewer: Props['viewer']; selected?: boolean; hinted?: boolean; onPick?: () => void }) {
  const cards = view.mode === 'trump' ? (view.stacks[seat]?.length ?? 0) : (view.hands[seat]?.length ?? 0);
  const quartets = view.quartets.filter((q) => q.seat === seat);
  const className = `qt-hud-seat ${seat === view.turn ? 'qt-hud-turn' : ''} ${selected ? 'qt-selected' : ''} ${hinted ? 'qt-hint' : ''} ${cards === 0 ? 'qt-out' : ''}`;
  const content = (
    <>
      <span className="qt-hud-dot" style={{ background: SEAT_COLORS[seat % SEAT_COLORS.length] }} />
      <span className="qt-hud-name">{seat === viewer ? 'Du' : nameOf(names, seat)}</span>
      <span className="qt-hud-count">
        {cards} {cards === 1 ? 'Karte' : 'Karten'}
      </span>
      {quartets.map((q) => (
        <span key={q.group} className="qt-q" style={{ background: GROUP_COLORS[q.group] }}>
          {q.group}
        </span>
      ))}
    </>
  );
  return onPick ? (
    <button type="button" className={className} aria-pressed={selected} onClick={onPick}>
      {content}
    </button>
  ) : (
    <span className={className}>{content}</span>
  );
}

function TrumpHud({ view, legalMoves, onMove, viewer, seatNames, events, hint }: Props) {
  const set = setOf(view);
  const shown = useTrickQueue(events, view.revealMs);
  const own = viewer === 'spectator' ? null : (view.stacks[viewer]?.[0]?.card ?? null);
  const canChoose = legalMoves.length > 0 && shown === null;
  return (
    <div className="qt-hud qt-hud-trump">
      <div className="qt-hud-seats">
        {view.stacks.map((_, seat) => (
          <SeatPill key={seat} seat={seat} view={view} names={seatNames} viewer={viewer} />
        ))}
        <span className="qt-hud-info">
          Runde {view.round}
          {view.roundLimit > 0 ? ` von ${view.roundLimit}` : ''}
          {view.middle.length > 0 ? ` · Mitte: ${view.middle.length}` : ''}
        </span>
      </div>
      {shown ? (
        <div className="qt-hud-reveal" aria-live="polite">
          <p className="qt-hud-said">
            <TrickText trick={shown} set={set} names={seatNames} viewer={viewer} />
          </p>
          <div className="qt-hud-plays" style={{ '--qt-plays': shown.plays.length } as CSSProperties}>
            {shown.plays.map((play) => (
              <div key={play.seat} className="qt-play">
                <span className="qt-hud-who">{play.seat === viewer ? 'Du' : nameOf(seatNames, play.seat)}</span>
                <FrameCard wide={shown.plays.length <= 2} set={set} card={play.card} highlight={shown.property} winner={play.seat === shown.winner} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="qt-hud-own">
          <p className="qt-hud-said">
            {canChoose ? 'Wähle einen Wert auf deiner Karte.' : own ? `${nameOf(seatNames, view.turn)} wählt …` : viewer === 'spectator' ? `${nameOf(seatNames, view.turn)} wählt …` : 'Du hast keine Karten mehr.'}
          </p>
          {own && <FrameCard wide set={set} card={own} onPick={canChoose ? (property) => onMove({ type: 'chooseProperty', property }) : undefined} hint={hint?.type === 'chooseProperty' ? hint.property : null} />}
        </div>
      )}
    </div>
  );
}

/** Kleine Karte der Handreihe: das ganze Motiv mit Name; fehlende Karten grau. Antippen fragt danach bzw. zeigt sie groß. */
function Thumb({ set, card, missing, selected, hinted, onPick }: { set: CardSet; card: CardId; missing?: boolean; selected?: boolean; hinted?: boolean; onPick?: () => void }) {
  const data = cardOf(set.id, card, set);
  const cosmetics = useCardCosmetics();
  const [broken, setBroken] = useState(false);
  const url = data.image ? (cosmetics.mediaUrlMap?.[data.image] ?? (set.id in CARD_SETS ? `quartett/bilder/${set.id}/${data.image}` : undefined)) : undefined;
  useEffect(() => setBroken(false), [url]);
  const inspect = useInspect();
  const props = inspect.props(
    () => ({
      title: data.name,
      subtitle: card,
      image: url && !broken ? { src: url, aspect: 4 / 3 } : undefined,
      emoji: data.emoji,
      stats: set.properties.map((p) => ({ label: p.label, value: formatWithUnit(p, valueOf(set.id, card, p.id, set)) })),
    }),
  );
  return (
    <button
      type="button"
      {...props}
      className={`qt-hud-thumb ${missing ? 'qt-hud-missing' : ''} ${selected ? 'qt-selected' : ''} ${hinted ? 'qt-hint' : ''}`}
      aria-pressed={missing ? selected : undefined}
      disabled={missing && !onPick}
      onClick={missing ? onPick : props.onClick}
    >
      {url && !broken ? <img src={url} alt="" draggable={false} onError={() => setBroken(true)} /> : <span className="qt-hud-emoji">{data.emoji}</span>}
      <span className="qt-hud-thumbname">
        {card} {data.name}
      </span>
    </button>
  );
}

function CollectHud({ view, legalMoves, onMove, viewer, seatNames, hint }: Props) {
  const set = setOf(view);
  const hand = viewer === 'spectator' ? [] : (view.hands[viewer] ?? []).filter((c): c is CardId => c !== null);
  const targets = [...new Set(legalMoves.flatMap((m) => (m.type === 'ask' ? [m.target] : [])))];
  const askable = new Set(legalMoves.flatMap((m) => (m.type === 'ask' ? [m.card] : [])));
  const only = targets.length === 1 ? targets[0]! : null;
  const [target, setTarget] = useState<SeatId | null>(only);
  const [card, setCard] = useState<CardId | null>(null);
  useEffect(() => {
    setCard(null);
    setTarget(only);
  }, [view.asks.length, only]);
  const hintMove = hint?.type === 'ask' ? hint : null;
  const groups = set.groups.filter((g) => hand.some((c) => groupOf(c) === g.id));
  const last = view.asks.at(-1);
  const ready = target !== null && card !== null && askable.has(card) && targets.includes(target);
  return (
    <div className="qt-hud qt-hud-collect">
      <div className="qt-hud-seats">
        {view.hands.map((_, seat) => (
          <SeatPill key={seat} seat={seat} view={view} names={seatNames} viewer={viewer} selected={target === seat} hinted={hintMove?.target === seat} onPick={targets.includes(seat) ? () => setTarget(seat) : undefined} />
        ))}
        {view.talon.length > 0 && <span className="qt-hud-info">Stapel: {view.talon.length}</span>}
      </div>
      <div className="qt-hud-bottom">
        {last && (
          <p key={view.asks.length} className={`qt-hud-said ${last.got ? 'qt-got' : ''}`} aria-live="polite">
            <AskText ask={last} set={set} names={seatNames} />
          </p>
        )}
        <div className="qt-hud-ask">
          {legalMoves.length > 0 ? (
            <>
              <span>{target === null ? 'Wen fragst du? Tippe oben einen Mitspieler an.' : card === null ? 'Tippe die graue Karte an, die dir fehlt.' : ''}</span>
              {ready && (
                <button type="button" className="qt-button qt-primary bub-game-button bub-game-primary" onClick={() => onMove({ type: 'ask', target: target!, card: card! })}>
                  {nameOf(seatNames, target!)}, hast du {card} {cardOf(set.id, card!, set).name}?
                </button>
              )}
            </>
          ) : (
            viewer !== 'spectator' && <span>{hand.length === 0 ? 'Du hast keine Karten mehr.' : `${nameOf(seatNames, view.turn)} fragt …`}</span>
          )}
        </div>
        <div className="qt-hud-hand" aria-label="Deine Karten">
          {groups.map((group) => (
            <div key={group.id} className="qt-hud-group" style={{ '--qt-group': GROUP_COLORS[group.id] } as CSSProperties}>
              <span className="qt-hud-groupname">
                {group.id} · {group.name}
              </span>
              <div className="qt-hud-cards">
                {[1, 2, 3, 4].map((n) => {
                  const id = `${group.id}${n}`;
                  if (hand.includes(id)) return <Thumb key={id} set={set} card={id} />;
                  return <Thumb key={id} set={set} card={id} missing selected={card === id} hinted={hintMove?.card === id} onPick={askable.has(id) ? () => setCard(id) : undefined} />;
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Hud3D(props: Props) {
  return <CardInspectProvider>{props.view.mode === 'trump' ? <TrumpHud {...props} /> : <CollectHud {...props} />}</CardInspectProvider>;
}
