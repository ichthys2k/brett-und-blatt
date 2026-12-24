/**
 * Oberfläche von „Der Weg zum Drachenei“ (#2184): Wegkarte, Begegnung und die übrigen Stationen eines Laufs.
 * Im Koop an einem Gerät wählt man über den Namen, für wen man gerade entscheidet.
 */
import {
  cardDef, HEROES, keepsakeDef, NODE_NAMES, snackDef,
  isTower, type EncounterEvent, type EncounterView, type Move, type RunEvent, type RunMove, type RunView, type TowerMove, type TowerView,
} from '@brett-und-blatt/abenteuer';
import { useReducedMotion } from '@brett-und-blatt/buehne2d/react';
import type { GameEvent, SeatId } from '@brett-und-blatt/engine';
import { CardInspectProvider, type BoardProps, type GameUi } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState } from 'react';
import type { DragonEggMove, DragonEggRunView, DragonEggView } from '../rules';
import { landBackdrop, landOf, lordPicture } from './art';
import { addToBook, bookOf } from './bookStore';
import { BookButton } from './BookView';
import { DeckPanel, Panel } from './cards';
import { Encounter } from './Encounter';
import { MapLegend, MapView } from './MapView';
import { applyEvent } from './playback';
import { lessonSets } from '../lessons';
import { keepRun } from './runStore';
import { Ending, Station } from './Screens';
import { resumeOptions, RunSetup, weekNumber } from './Setup';
import { TowerBoard } from './Tower';
import './styles.css';

interface Scene {
  events: GameEvent[];
  encounter: EncounterView | null;
  /** Die gerade beendete Begegnung, bis ihre Wiedergabe durch ist. */
  outro: { view: EncounterView; events: GameEvent[]; act: number } | null;
  /** Akt beim letzten Stand: Nach dem Wächter ist der Lauf schon im nächsten Land. */
  act: number;
  /** Was der letzte Zug gebracht hat, für die Zeile der neuen Station. */
  news: RunEvent[];
  kind: string;
}

const encounterOf = (view: RunView) => (view.phase.kind === 'encounter' ? view.phase.encounter : null);

/** Merkt sich die Begegnung, damit ihr Ende noch zu sehen ist, obwohl der Lauf schon weiter ist. */
function useScene(view: RunView, events: GameEvent[], reduced: boolean): [Scene, () => void] {
  const [scene, setScene] = useState<Scene>(() => ({ events, encounter: encounterOf(view), outro: null, news: [], kind: view.phase.kind, act: view.act ?? 1 }));
  let next = scene;
  if (scene.events !== events) {
    const list = events as unknown as RunEvent[];
    const encounter = encounterOf(view);
    const ended = scene.encounter && !encounter && !reduced && list.some((e) => e.type === 'end');
    const outro = ended
      ? {
          view: list.reduce((shown, event) => applyEvent(shown, event as EncounterEvent, scene.encounter!), scene.encounter!),
          events,
          act: scene.act,
        }
      : encounter
        ? null
        : scene.outro;
    next = { events, encounter, outro, news: view.phase.kind === scene.kind ? scene.news : list, kind: view.phase.kind, act: view.act ?? 1 };
    setScene(next);
  }
  const done = useCallback(() => setScene((s) => (s.outro ? { ...s, outro: null } : s)), []);
  return [next, done];
}

function newsText(news: RunEvent[], seat: number): string {
  const parts = news.flatMap((e) => {
    if (!('seat' in e) || e.seat !== seat) return [];
    if (e.type === 'coins') return [`${e.amount > 0 ? '+' : '−'}${Math.abs(e.amount)} Knappen`];
    if (e.type === 'healed') return [`${e.amount > 0 ? '+' : '−'}${Math.abs(e.amount)} Mut`];
    if (e.type === 'gained') return [`neu: ${e.what === 'card' ? cardDef(e.id).name : e.what === 'keepsake' ? keepsakeDef(e.id).name : snackDef(e.id).name}`];
    if (e.type === 'removed') return [`abgelegt: ${cardDef(e.card).name}`];
    if (e.type === 'upgraded') return [`verbessert: ${cardDef(e.card).name}`];
    return [];
  });
  return parts.join(' · ');
}

function RunBoard({ view, legalMoves, onMove, events, hint, viewer, seatNames, humanSeats, invite, practice }: BoardProps<RunView, RunMove>) {
  const count = view.players.length;
  const reduced = useReducedMotion();
  const [scene, done] = useScene(view, events, reduced);
  const [chosenSeat, setChosenSeat] = useState<SeatId | null>(null);
  const [deck, setDeck] = useState<number | null>(null);
  const [showMap, setShowMap] = useState(false);

  // An einem Gerät darf man zwischen allen wechseln, die noch etwas tun können.
  const active = humanSeats?.filter((h) => h.legalMoves.length > 0) ?? [];
  const own =
    active.find((h) => h.seat === chosenSeat) ??
    active.find((h) => h.seat === viewer) ??
    active[0];
  const seat: number | null = own ? own.seat : typeof viewer === 'number' && viewer >= 0 ? viewer : null;
  const moves = own ? own.legalMoves : legalMoves;
  const act = own ? own.onMove : onMove;
  const switchable = (i: number) => active.some((h) => h.seat === i);

  // Allein heißt man wie die Figur.
  const choosing = view.phase.kind === 'heroes' ? view.phase.done : null;
  const name = (i: number) => (count === 1 ? HEROES[view.players[i]!.hero].name : (seatNames[i] ?? `Platz ${i + 1}`));

  // Speichern nur, wenn hier wirklich gespielt wird (nicht beim Zuschauen oder Nachspielen) oder der Lauf vorbei ist.
  const playable = !practice && !invite && typeof viewer === 'number' && (legalMoves.length > 0 || active.length > 0 || view.outcome !== null);
  useEffect(() => {
    if (playable) keepRun(view);
  }, [playable, view]);

  // Ins Sammelbuch kommt, was die Menschen an diesem Gerät selbst erlebt haben.
  const mine = !practice && !invite && typeof viewer === 'number' && viewer >= 0 ? (humanSeats?.map((h) => h.seat as number) ?? [viewer]).join() : '';
  useEffect(() => {
    if (mine) addToBook(bookOf(view, mine.split(',').map(Number)));
  }, [mine, view]);

  const deckPanel = deck !== null && view.players[deck] ? <DeckPanel player={view.players[deck]!} name={name(deck)} onClose={() => setDeck(null)} /> : null;
  const encounter = view.phase.kind === 'encounter' ? view.phase.encounter : scene.outro?.view;

  if (encounter) {
    const outro = view.phase.kind !== 'encounter';
    return (
      <CardInspectProvider>
        {/* Je Begegnung eine eigene Wiedergabe: Folgt die nächste, bevor die alte zu Ende gezeigt ist
            (Bots, Zeitablauf), dürfen deren Ereignisse nicht auf die neuen Gegenüber angewandt werden. */}
        <Encounter
          key={view.position}
          view={encounter}
          seat={seat}
          moves={outro ? [] : (moves as Move[])}
          act={act as (move: Move) => void}
          events={outro ? scene.outro!.events : events}
          hint={outro ? null : (hint as Move | null)}
          name={name}
          switchable={switchable}
          onSwitch={setChosenSeat}
          onDeck={() => setDeck(seat)}
          reduced={reduced}
          onDone={outro ? done : undefined}
          charge={outro ? undefined : (view as DragonEggRunView).charge}
          backdrop={landBackdrop(landOf(outro ? scene.outro!.act : view.act))}
        />
        {/* Vorräte und Deck stehen im Lauf beim Platz; in der Begegnung zählt, was dort übrig ist. */}
        {deck !== null && view.players[deck] && (
          <DeckPanel player={{ ...view.players[deck]!, snacks: encounter.players[deck]!.snacks }} name={name(deck)} onClose={() => setDeck(null)} />
        )}
      </CardInspectProvider>
    );
  }

  const { phase } = view;
  const votes = phase.kind === 'map' ? phase.votes : view.players.map(() => null);
  const here = view.position === null ? null : view.map.flat().find((n) => n.id === view.position)!;
  const news = seat === null ? '' : newsText(scene.news, seat);
  const me = seat === null ? undefined : view.players[seat];
  const land = landOf(view.act);

  return (
    <CardInspectProvider>
      <div className="degg-root degg-run">
        {(!choosing || count > 1) && (
        <ul className="degg-party" aria-label="Eure Gruppe">
          {view.players.map((player, i) => (
            <li key={i} data-mine={(count > 1 && i === seat) || undefined}>
              {count > 1 && switchable(i) && i !== seat ? (
                <button type="button" className="degg-switch bub-game-button" onClick={() => setChosenSeat(i)} aria-label={`Zu ${name(i)} wechseln`}>
                  {name(i)}
                </button>
              ) : (
                <b>{name(i)}</b>
              )}
              <span>
                {choosing && !choosing[i]
                  ? 'wählt noch'
                  : `${choosing ? `${HEROES[player.hero].name} · ` : ''}Mut ${player.courage}/${player.maxCourage} · ${player.coins} Knappen`}
              </span>
            </li>
          ))}
        </ul>
        )}
        {!choosing && (
        <div className="degg-tools">
          <span className="degg-where">
            {view.week ? `Wochenweg ${weekNumber(view.week)} · ` : ''}
            {(view.acts ?? 1) > 1 ? `Akt ${view.act} · ${land.name} · ` : ''}
            {here ? `Reihe ${here.row + 1} von ${view.map.length}: ${NODE_NAMES[here.type]}` : 'Am Anfang des Weges'}
          </span>
          {phase.kind !== 'map' && phase.kind !== 'over' && (
            <button type="button" className="bub-game-button" onClick={() => setShowMap(true)}>
              Weg
            </button>
          )}
          {me && phase.kind !== 'over' && (
            <button type="button" className="bub-game-button" onClick={() => setDeck(seat)}>
              Deck ({me.deck.length})
            </button>
          )}
          <BookButton className="" label="Buch" />
        </div>
        )}
        {news && phase.kind !== 'over' && (
          <p className="degg-news" role="status">
            {news}
          </p>
        )}
        {phase.kind === 'map' && (
          <>
            {view.position === null && (
              <p className="degg-land">
                <img src={lordPicture(land)} alt="" />
                <span>
                  Willkommen in <b>{land.name}</b>, sagt {land.lord}.
                </span>
              </p>
            )}
            <p className="degg-message" role="status">
              {seat !== null && votes[seat] !== null
                ? 'Gewählt. Die anderen überlegen noch.'
                : hint?.type === 'vote'
                  ? 'Tipp: das blau umrandete Feld.'
                  : count > 1
                    ? `${seat === null ? '' : `${name(seat)}: `}Wohin? Die Mehrheit entscheidet.`
                    : 'Wohin geht es weiter?'}
            </p>
            <MapView
              map={view.map}
              position={view.position}
              votes={count > 1 ? votes : []}
              choices={moves.flatMap((m) => (m.type === 'vote' ? [m.node] : []))}
              onVote={(node) => act({ type: 'vote', node })}
              hint={hint?.type === 'vote' ? hint.node : undefined}
            />
            <MapLegend />
          </>
        )}
        {phase.kind === 'over' ? (
          <Ending view={view} name={name} reduced={reduced} onDeck={setDeck} />
        ) : (
          phase.kind !== 'map' &&
          seat !== null && (
            <div className="degg-station" key={`${view.position}-${seat}`}>
              <Station view={view} seat={seat} moves={moves} act={act} hint={hint} />
            </div>
          )
        )}
        {showMap && (
          <Panel title="Der Weg" onClose={() => setShowMap(false)}>
            <MapView map={view.map} position={view.position} votes={[]} choices={[]} />
            <MapLegend />
          </Panel>
        )}
        {deckPanel}
      </div>
    </CardInspectProvider>
  );
}

/** Der Weg wird in der Einrichtung gewählt: Lauf zum Drachenei oder Turm der Eule. */
function Board(props: BoardProps<DragonEggView, DragonEggMove>) {
  return isTower(props.view) ? <TowerBoard {...(props as unknown as BoardProps<TowerView, TowerMove>)} /> : <RunBoard {...(props as unknown as BoardProps<RunView, RunMove>)} />;
}

function SeatSymbol({ seat, className = '' }: { seat: SeatId; className?: string }) {
  return <span className={`degg-seat ${className}`}>{seat + 1}</span>;
}

export const gameUi: GameUi<DragonEggView, DragonEggMove> = {
  lessons: lessonSets,
  keys: [{ keys: 'Esc', label: 'Fenster schließen oder Zielwahl abbrechen' }],
  Board,
  SeatSymbol,
  // Vorhandene Klänge aus dem Katalog; je Zug erklingt jeder höchstens einmal.
  sounds: {
    card: 'kenney-karte-legen',
    snack: 'punkte-sammeln',
    loss: (event) => ((event as { amount?: number }).amount ? 'kenney-aufprall-weich' : 'kenney-aufprall-holz'),
    calm: 'kenney-aufprall-holz',
    courage: 'punkte-sammeln',
    cheered: 'nh-lachen-leise',
    out: 'runde-verloren',
    round: 'karten-austeilen',
    coins: 'poker-chips-call',
    gained: 'kenney-jingle-stern',
    upgraded: 'basteln-fertig',
  },
  SetupExtra: RunSetup,
  learning: {
    report: (view, seat) =>
      (isTower(view) ? [] : ((view as DragonEggRunView).charge?.results ?? []))
        .filter((r) => r.seat === seat)
        .map((r) => ({ row: r.row, sure: r.right, ...(r.trap ? { trap: r.trap } : {}) })),
  },
  prepareOptions: resumeOptions,
  fullBleed: true,
  seatLabel: (seat) => `Platz ${seat + 1}`,
  seatDetail: (view, seat) => {
    if (isTower(view)) return `Mut ${view.players[seat]?.courage ?? 0}`;
    if (view.phase.kind === 'heroes' && !view.phase.done[seat]) return null;
    const player = view.phase.kind === 'encounter' ? view.phase.encounter.players[seat] : view.players[seat];
    return player ? `Mut ${player.courage}` : null;
  },
  endAction: (view) => (view.outcome ? { label: 'Neuer Lauf', path: '#/neu/dragon-egg' } : null),
};
