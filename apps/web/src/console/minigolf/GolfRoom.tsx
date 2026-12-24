import { useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { PeopleBand, WorldMenu, type WorldMenuSection } from '@brett-und-blatt/hud';
import { AVATARS } from '@brett-und-blatt/online';
import { KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GAME_SERVER, useRoomConnection } from '../../lib/online';
import { navigate, pageAddress, paths } from '../../lib/router';
import { useBringParty } from '../../lib/partyBring';
import { storage, type Profile } from '../../lib/storage';
import { ConsoleFrame } from '../ConsoleFrame';
import { useWorldPeople } from '../welten/worldPeople';
import '../spielwiese/spielwiese.css';
import './minigolf.css';
import { GOLF_LEVELS, scoreWord } from './golfCourse';
import {
  GOLF_BALL_COLORS,
  addGolfEvent,
  decodeGolfEvent,
  deriveGolfMatch,
  encodeGolfEvent,
  golfTeamPar,
  golfTeamTotal,
  type GolfEvent,
  type GolfLogEvent,
} from './golfMatch';
import type { GolfHud, GolfMatchView, GolfRestReport } from './GolfStage';

/*
 * Minigolf zu mehreren (B1b, #2112) in einem privaten Raum `#/minigolf/<Code>`: Warteraum, dann reihum ein Schlag je
 * Person auf derselben Bahn. Keine Rangliste: Namen stehen alphabetisch, gezählt werden Schläge je Person und
 * zusammen. Der Stand entsteht aus dem Ereignisprotokoll (`golfMatch.ts`) über die Welt-Ereignisse des Raums.
 */

const LazyStage = lazy(() => import('./GolfStage').then((m) => ({ default: m.GolfStage })));

const INITIAL_HUD: GolfHud = { strokes: 0, phase: 'aim', splashed: false, power: 0 };

export function GolfRoom({ code, extraMenu }: { code: string; extraMenu: WorldMenuSection[] }) {
  const shell = useRef<HTMLDivElement>(null);
  useVollbildMaus(shell, { fangErlaubt: false });
  const profile = useMemo<Profile>(() => {
    const saved = storage.loadProfile();
    return saved && saved.name.trim() ? saved : { name: 'Gast', avatar: AVATARS[0]! };
  }, []);
  const [roomState, connection] = useRoomConnection(code, profile);
  const people = useWorldPeople({ roomState, connection });
  useBringParty(code, roomState, 'minigolf');
  const you = roomState?.you ?? null;
  const onLeave = useCallback(() => {
    connection?.leave();
    navigate(paths.minigolf);
  }, [connection]);
  const room = roomState?.status === 'open' ? roomState.room : null;
  const [hud, setHud] = useState<GolfHud>(INITIAL_HUD);
  const [copied, setCopied] = useState(false);

  // Protokoll: Referenz plus Zähler, der die Anzeige neu rechnen lässt.
  const logRef = useRef<GolfLogEvent[]>([]);
  const [, setVersion] = useState(0);
  const send = useCallback(
    (event: GolfEvent, to?: string) => {
      connection?.send({ type: 'worldEvent', payload: encodeGolfEvent(event), ...(to ? { to } : {}) });
    },
    [connection],
  );
  const record = useCallback(
    (event: GolfEvent) => {
      if (addGolfEvent(logRef.current, event)) setVersion((v) => v + 1);
      send(event);
    },
    [send],
  );

  useEffect(() => {
    if (!connection || !you) return;
    connection.send({ type: 'world', on: true });
    const off = connection.onWorldEvent((m) => {
      const event = decodeGolfEvent(m.payload);
      if (!event) return;
      if (event.e === 'sync') {
        if (logRef.current.length > 0) send({ e: 'log', log: logRef.current }, m.from);
        return;
      }
      if (addGolfEvent(logRef.current, event)) setVersion((v) => v + 1);
    });
    // Wer neu dazukommt, fragt alle nach dem bisherigen Protokoll.
    send({ e: 'sync' });
    return () => {
      off();
      connection.send({ type: 'world', on: false });
    };
  }, [connection, you, send]);

  const members = room?.members ?? [];
  const memberIds = useMemo(() => members.map((m) => m.id), [members]);
  const present = useMemo(() => new Set(members.filter((m) => m.connected).map((m) => m.id)), [members]);
  const nameOf = useCallback(
    (id: string) => (id === you ? 'Du' : (members.find((m) => m.id === id)?.name ?? 'Jemand')),
    [members, you],
  );
  const state = deriveGolfMatch(GOLF_LEVELS, logRef.current, memberIds, present);
  const colorOf = (id: string) => GOLF_BALL_COLORS[Math.max(0, memberIds.indexOf(id)) % GOLF_BALL_COLORS.length]!;

  const level = GOLF_LEVELS[Math.min(state.hole, GOLF_LEVELS.length - 1)]!;
  const turnPlayer = state.players.find((p) => p.id === state.turn) ?? null;
  const pending = state.pending;
  // Wer meldet das Ergebnis: der Schlagende selbst; ist er gegangen, die erste andere anwesende Person.
  const reporter =
    state.turn === null
      ? null
      : present.has(state.turn)
        ? state.turn
        : (memberIds.find((id) => id !== state.turn && present.has(id)) ?? null);

  const incoming = useMemo(
    () => (pending ? { angle: pending.angle, power: pending.power, clock: pending.clock } : null),
    [pending?.t, pending?.angle, pending?.power, pending?.clock], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const shownLevel = state.finished ? GOLF_LEVELS[GOLF_LEVELS.length - 1]! : level;
  // Ohne Zug (Warteraum, Bahn fertig, Ende) zeigt die Bühne die Bahn nur an.
  const idleView: GolfMatchView = {
    turnKey: `${state.hole}:idle`,
    mine: false,
    active: { x: shownLevel.tee.x, z: shownLevel.tee.z, strokes: 0, clock: 0, color: GOLF_BALL_COLORS[0] },
    incoming: null,
    others: [],
    reports: false,
    onShot: () => {},
    onRest: () => {},
  };
  const matchView: GolfMatchView =
    state.started && !state.finished && turnPlayer && !state.holeDone
      ? {
          turnKey: `${state.hole}:${state.turnT}`,
          mine: turnPlayer.id === you,
          active: { x: turnPlayer.x, z: turnPlayer.z, strokes: turnPlayer.strokes, clock: turnPlayer.clock, color: colorOf(turnPlayer.id) },
          incoming,
          others: state.players.filter((p) => p.id !== turnPlayer.id && !p.done).map((p) => ({ id: p.id, x: p.x, z: p.z, color: colorOf(p.id) })),
          reports: reporter === you,
          onShot: (angle, power, clock) => record({ e: 'shot', t: state.turnT, by: turnPlayer.id, hole: state.hole, angle, power, clock }),
          onRest: (r: GolfRestReport) => record({ e: 'rest', t: state.turnT, by: turnPlayer.id, hole: state.hole, ...r }),
        }
      : idleView;

  const start = () => record({ e: 'start' });
  const nextHole = () => record({ e: 'next', hole: state.hole });

  const copyLink = () => {
    const url = pageAddress(window.location, paths.minigolfRoom(code));
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const menuSections: WorldMenuSection[] = [
    {
      id: 'room',
      title: 'Tisch',
      items: [
        { id: 'room-code', label: 'Tischcode', value: code },
        { id: 'copy-room', label: copied ? 'Kopiert!' : 'Link kopieren', stay: true, onSelect: copyLink, attrs: { 'data-action': 'copy-room' } },
        { id: 'leave-room', label: 'Tisch verlassen', onSelect: onLeave, attrs: { 'data-action': 'leave-room' } },
      ],
    },
    ...extraMenu,
  ];

  if (!GAME_SERVER) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Minigolf" subtitle="Zu mehreren">
          <KnsEmpty title="Kein Spieleserver" text="Für Tische braucht Minigolf den Spieleserver." />
        </KnsPage>
      </ConsoleFrame>
    );
  }
  if (roomState?.status === 'gone') {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Minigolf" subtitle="Zu mehreren">
          <KnsEmpty title="Tisch nicht gefunden" text="Den Tisch gibt es nicht mehr. Lege einen neuen an." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  const byName = (a: string, b: string) => nameOf(a).localeCompare(nameOf(b), 'de');
  const sortedIds = [...memberIds].sort(byName);
  const turnText = !state.started
    ? 'Warteraum'
    : state.finished
      ? 'Alle Bahnen gespielt'
      : state.holeDone
        ? 'Bahn geschafft'
        : state.turn === you
          ? 'Du bist dran: ziehen und loslassen'
          : state.turn
            ? `${nameOf(state.turn)} ${pending ? 'schlägt' : 'ist dran'}`
            : 'Warten auf Mitspieler';
  const hintText = hud.splashed && state.turn === you ? 'Ins Wasser gerollt: zurück an den letzten Platz, ohne Strafe.' : '';
  const holeStrokes = (id: string) => Math.min(state.players.find((p) => p.id === id)?.strokes ?? 0, 8);

  return (
    <ConsoleFrame tab={null}>
      <div ref={shell} className="spw-shell" data-minigolf data-minigolf-room>
        <div className="spw-viewport">
          <WorldMenu title="Minigolf" onBack={onLeave} sections={menuSections} fixed />
          <PeopleBand {...people} fixed />
          <div className="mgf-board" aria-live="polite">
            <strong>
              {state.started && !state.finished ? `Bahn ${state.hole + 1}/${GOLF_LEVELS.length} · ${level.name}` : 'Minigolf zu mehreren'}
            </strong>
            <span data-turn>{turnText}</span>
            {state.started && !state.finished && (
              <span>
                Zusammen: <strong data-strokes>{golfTeamTotal(state, true)}</strong> Schläge · Par {golfTeamPar(GOLF_LEVELS, state.hole + 1, Math.max(1, memberIds.length))}
              </span>
            )}
            {hintText && <span className="mgf-hint">{hintText}</span>}
            {state.started && !state.finished && (
              <ul className="mgf-players" aria-label="Spielende">
                {sortedIds.map((id) => (
                  <li key={id} data-active={id === state.turn || undefined} data-away={!present.has(id) || undefined}>
                    <i style={{ background: colorOf(id) }} aria-hidden="true" />
                    {nameOf(id)} · {holeStrokes(id)}
                    {state.players.find((p) => p.id === id)?.done ? ' ✓' : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Suspense fallback={<div className="spw-loading">Minigolf wird geladen...</div>}>
            <LazyStage level={shownLevel} resetNonce={0} onHud={setHud} onSunk={() => {}} match={matchView} />
          </Suspense>
          {!state.started && (
            <div className="mgf-card" role="dialog" aria-label="Warteraum">
              <h2>Warteraum</h2>
              <p>{members.length <= 1 ? 'Schick den Link an deine Freunde.' : `${members.length} Personen sind da.`}</p>
              <ul className="mgf-players" aria-label="Wer ist da">
                {sortedIds.map((id) => (
                  <li key={id} data-away={!present.has(id) || undefined}>
                    <i style={{ background: colorOf(id) }} aria-hidden="true" />
                    {nameOf(id)}
                  </li>
                ))}
              </ul>
              <button type="button" className="spw-btn mgf-primary" onClick={copyLink} data-action="copy-room">
                {copied ? 'Kopiert!' : 'Link kopieren'}
              </button>
              <button type="button" className="spw-btn mgf-primary" onClick={start} disabled={!room || present.size < 1} data-action="start">
                Los geht’s
              </button>
              <p className="mgf-hint">Reihum schlägt jede Person einmal, bis alle im Loch sind. Gezählt wird gemeinsam.</p>
            </div>
          )}
          {state.started && state.holeDone && !state.finished && (
            <div className="mgf-card" role="dialog" aria-label="Bahn geschafft">
              <h2>Bahn geschafft!</h2>
              <ul className="mgf-players" aria-label="Schläge auf dieser Bahn">
                {sortedIds.map((id) => (
                  <li key={id}>
                    {nameOf(id)}: {holeStrokes(id)} · {scoreWord(holeStrokes(id), level.par)}
                  </li>
                ))}
              </ul>
              <p>
                Zusammen {golfTeamTotal(state, true)} Schläge bisher (Par {golfTeamPar(GOLF_LEVELS, state.hole + 1, Math.max(1, memberIds.length))}).
              </p>
              <button type="button" className="spw-btn mgf-primary" onClick={nextHole} data-action="weiter">
                {state.hole + 1 < GOLF_LEVELS.length ? 'Nächste Bahn' : 'Fertig'}
              </button>
            </div>
          )}
          {state.finished && (
            <div className="mgf-card" role="dialog" aria-label="Alle Bahnen geschafft">
              <h2>Alle {GOLF_LEVELS.length} Bahnen geschafft!</h2>
              <ul className="mgf-players" aria-label="Schläge insgesamt">
                {sortedIds.map((id) => (
                  <li key={id}>
                    {nameOf(id)}: {(state.scores[id] ?? []).reduce((a, b) => a + b, 0)} Schläge
                  </li>
                ))}
              </ul>
              <p>
                Zusammen {golfTeamTotal(state)} Schläge (Par {golfTeamPar(GOLF_LEVELS, GOLF_LEVELS.length, Math.max(1, memberIds.length))}).
              </p>
              <button type="button" className="spw-btn mgf-primary" onClick={onLeave} data-action="ende">
                Tisch verlassen
              </button>
            </div>
          )}
        </div>
      </div>
    </ConsoleFrame>
  );
}
