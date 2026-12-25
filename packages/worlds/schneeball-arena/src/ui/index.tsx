import { useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import type { PeopleBandProps, WorldMenuItem } from '@brett-und-blatt/hud';
import { BOT_LEVEL_NAMES, BOT_LEVELS, TEAM_INFO, busiestSpot } from '@brett-und-blatt/strategie/light';
import { LobbyOption, MatchLobby, useMatch, type MatchConnection, type MatchRoomInfo } from '@brett-und-blatt/strategie/ui';
import type { SoundName } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { arenaGame } from '../game';
import { HEROES, HERO_IDS, isHeroId, type HeroId } from '../heroes';
import { MAPS, MAP_IDS, isMapId, type MapId } from '../maps';
import { meta } from '../meta';
import type { ArenaOptions } from '../types';
import { HeroPicker } from './HeroPicker';
import { MatchHud } from './MatchHud';
import { ArenaSession } from './session';
import { loadSettings, saveSettings, type ArenaSettings } from './settings';
import './arena.css';

/* Schneeball-Arena in der Web-App: Aufstellung mit Figurenwahl, dann die Runde. */

export interface ArenaViewProps {
  code?: string;
  /** Vorgewählte Karte aus dem Link (`?karte=…`). */
  karte?: string;
  roomState?: MatchRoomInfo | null;
  connection?: MatchConnection | null;
  iceServerUrl?: string | null;
  forceFallback?: boolean;
  onBack: () => void;
  people?: PeopleBandProps;
  menuExtra?: WorldMenuItem[];
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onCopyRoom?: () => void;
  onLeaveRoom?: () => void;
  roomBusy?: boolean;
  copied?: boolean;
  onSound?: (name: SoundName, opts?: { volume?: number }) => void;
  onGameEvent?: (name: string) => void;
  overlayOpen?: boolean;
}

/** Der Marktplatz steht nicht in den Optionen: Er gilt, wenn nichts dasteht. */
const withMap = ({ map: _, ...options }: ArenaOptions, map: MapId): ArenaOptions => (map === 'marktplatz' ? options : { ...options, map });

const BOT_HINTS = { leicht: 'Lassen dir Zeit und werfen gemütlich.', mittel: 'Spielen ordentlich mit und nutzen ihre Fähigkeiten.', schwer: 'Zielen gut, halten zusammen und passen auf sich auf.' } as const;
const MINUTES = [
  { value: 5, label: '5 Minuten', hint: 'Kurze Runde: Schneemänner schmelzen schneller.' },
  { value: 8, label: '8 Minuten', hint: 'Die übliche Länge.' },
  { value: 12, label: '12 Minuten', hint: 'Lange Runde: Zeit für alle Stufen und die ganze Bude.' },
] as const;

export function ArenaView(props: ArenaViewProps) {
  const { onBack, connection = null, roomState = null, onSound, onGameEvent } = props;
  const root = useRef<HTMLDivElement>(null);
  useVollbildMaus(root, { fangErlaubt: false });
  const [settings, setSettings] = useState<ArenaSettings>(loadSettings);
  const session = useMemo(() => new ArenaSession(settings, { command: () => undefined, note: () => undefined, sound: () => undefined, did: () => undefined }), []);
  session.settings = settings;
  const match = useMatch({
    game: arenaGame,
    connection,
    roomState,
    iceServerUrl: props.iceServerUrl ?? null,
    forceFallback: props.forceFallback ?? false,
    onFrame: (frame, now, round) => session.onFrame(frame, now, round),
  });
  const { lobby, me, wish, command, setPaused, online } = match;
  session.hooks.command = command;
  // Die Karte aus dem Link gilt einmal, sobald hier geleitet wird.
  const { setOptions } = match;
  const linked = useRef(false);
  useEffect(() => {
    if (linked.current || !match.isHost || !match.ready || lobby.phase !== 'lobby' || !isMapId(props.karte)) return;
    linked.current = true;
    setOptions(withMap(lobby.options, props.karte));
  }, [match.isHost, match.ready, lobby.phase, lobby.options, props.karte, setOptions]);
  session.hooks.sound = (name, volume) => onSound?.(name, { volume });
  useEffect(() => () => session.dispose(), [session]);

  const mine = lobby.roster.find((r) => r.id === me);
  const team = mine?.team ?? 1;
  const pick: HeroId | null = isHeroId(mine?.pick) ? mine.pick : null;
  const taken = useMemo(() => {
    const out: Partial<Record<HeroId, string>> = {};
    for (const r of lobby.roster) if (r.id !== me && r.team === team && isHeroId(r.pick)) out[r.pick] = r.name;
    return out;
  }, [lobby.roster, me, team]);

  // Immer eine Figur gewählt haben: beim ersten Mal Bruno, bei besetzter Wahl die nächste freie.
  const lastPick = useRef<HeroId>('bruno');
  if (pick) lastPick.current = pick;
  useEffect(() => {
    if (lobby.phase !== 'lobby' || !mine || pick) return;
    const free = [lastPick.current, ...HERO_IDS].find((id) => !taken[id]);
    if (free) wish({ pick: free });
  }, [lobby.phase, mine, pick, taken, wish]);

  const changeSettings = useCallback((next: ArenaSettings) => {
    session.settings = next;
    setSettings(next);
    saveSettings(next);
    if (next.follow) session.focusOwn();
  }, [session]);

  const [hidden, setHidden] = useState(false);
  const [windowOpen, setWindowOpen] = useState(false);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => {
    const rest = !online && (hidden || windowOpen);
    setPaused(rest);
    session.paused = rest;
    session.frozen = windowOpen;
    if (windowOpen) {
      session.setStick(0, 0);
      session.cancelAim();
    }
  }, [online, hidden, windowOpen, setPaused, session, lobby.round]);

  // Szenenbaum für Agenten und Proben, dazu Zugriff auf die Runde für die eigenen Prüfungen.
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    const context = () => session.context();
    w.__worldContext = context;
    w.__arena = {
      stateRef: match.stateRef,
      command,
      session,
      api: () => session.apiRef.current,
      /** Für Vorschaubilder: Bots übernehmen alle Figuren, die Runde läuft `seconds` vor. */
      demo: (seconds: number) => {
        const st = match.stateRef.current;
        if (!st) return;
        arenaGame.setRoster(st, []);
        for (let i = 0; i < seconds * arenaGame.tickHz && !arenaGame.isOver(st); i += 1) arenaGame.tick(st, 1 / arenaGame.tickHz);
        window.setTimeout(() => {
          const at = busiestSpot(session.book.list);
          if (at) session.apiRef.current?.focus(at[0], at[1], { dist: 20 });
        }, 900);
      },
    };
    return () => {
      if (w.__worldContext === context) delete w.__worldContext;
      delete w.__arena;
    };
  }, [session, command, match.stateRef]);

  const running = lobby.phase === 'run';
  // Rückruf über einen Ref: Er wechselt mit jedem Bild der Hülle und löst selbst eines aus.
  const gameEvent = useRef(onGameEvent);
  gameEvent.current = onGameEvent;
  useEffect(() => {
    if (running) gameEvent.current?.('round');
  }, [running, lobby.round]);

  const roomItems: WorldMenuItem[] = !props.code
    ? [
        ...(props.onCreateRoom ? [{ id: 'create-room', label: props.roomBusy ? 'Erstelle …' : 'Online-Tisch', disabled: props.roomBusy ?? false, onSelect: props.onCreateRoom, attrs: { 'data-action': 'create-room' } }] : []),
        ...(props.onJoinRoom ? [{ id: 'join-room', label: 'Beitreten', onSelect: props.onJoinRoom, attrs: { 'data-action': 'join-room' } }] : []),
      ]
    : [
        { id: 'room-code', label: 'Tischcode', value: props.code },
        { id: 'netz', label: roomState?.status === 'open' ? `${match.isHost ? 'Tischleitung' : 'Mitspieler'} · ${match.peers + 1} am Tisch` : roomState?.status === 'gone' ? 'Tisch nicht gefunden' : 'Verbinde …' },
        ...(props.onCopyRoom ? [{ id: 'copy-room', label: props.copied ? 'Kopiert!' : 'Link kopieren', onSelect: props.onCopyRoom, stay: true, attrs: { 'data-action': 'copy-room' as const } }] : []),
        ...(props.onLeaveRoom ? [{ id: 'leave-room', label: 'Tisch verlassen', onSelect: props.onLeaveRoom, attrs: { 'data-action': 'leave-room' as const } }] : []),
      ];

  return (
    <div className="sba-shell" ref={root} data-world-stage={meta.id} data-phase={lobby.phase}>
      {running ? (
        <MatchHud
          key={lobby.round}
          session={session}
          root={root}
          team={session.frame && session.round === lobby.round ? session.frame.team : team}
          roster={lobby.roster}
          me={me}
          isHost={match.isHost}
          online={online}
          paused={match.paused}
          settings={settings}
          onSettings={changeSettings}
          onWindow={setWindowOpen}
          onAgain={match.start}
          onLobby={match.toLobby}
          onBack={onBack}
          roomItems={roomItems}
          menuExtra={props.menuExtra ?? []}
          people={props.people}
          overlayOpen={props.overlayOpen ?? false}
        />
      ) : (
        <div className="sba-lobby" style={{ ['--sba-team' as string]: TEAM_INFO[team].color }}>
          <button type="button" className="sba-back bub-game-button" onClick={onBack} data-hud-world-back="">
            ‹ Zurück
          </button>
          <MatchLobby
            title="Schneeball-Arena"
            subtitle={MAPS[lobby.options.map ?? 'marktplatz'].intro}
            roster={lobby.roster}
            me={me}
            isHost={match.isHost}
            ready={match.ready}
            online={online}
            perTeam={arenaGame.perTeam}
            emptySeat={`Bot (${BOT_LEVEL_NAMES[lobby.options.bots].toLowerCase()})`}
            seatNote={(r) => (isHeroId(r.pick) ? HEROES[r.pick].short : 'wählt noch')}
            onTeam={(t) => wish({ team: t })}
            onStart={match.start}
            startLabel="Los geht’s"
            code={props.code ?? null}
            copied={props.copied ?? false}
            onCopyRoom={props.onCopyRoom}
            onCreateRoom={props.onCreateRoom}
            onJoinRoom={props.onJoinRoom}
            roomBusy={props.roomBusy ?? false}
            lead={<HeroPicker team={team} pick={pick ?? lastPick.current} taken={taken} onPick={(id) => { wish({ pick: id }); onSound?.('stein-setzen', { volume: 0.4 }); }} />}
          >
            <div className="sba-options">
              <LobbyOption label="Karte" value={lobby.options.map ?? 'marktplatz'} disabled={!match.isHost} choices={MAP_IDS.map((id) => ({ value: id, label: MAPS[id].name, hint: MAPS[id].hint }))} onPick={(id) => match.setOptions(withMap(lobby.options, id))} />
              <LobbyOption label="Bots" value={lobby.options.bots} disabled={!match.isHost} choices={BOT_LEVELS.map((b) => ({ value: b, label: BOT_LEVEL_NAMES[b], hint: BOT_HINTS[b] }))} onPick={(bots) => match.setOptions({ ...lobby.options, bots })} />
              <LobbyOption label="Dauer" value={lobby.options.minutes} disabled={!match.isHost} choices={MINUTES} onPick={(minutes) => match.setOptions({ ...lobby.options, minutes })} />
            </div>
          </MatchLobby>
        </div>
      )}
    </div>
  );
}

/** Einheitlicher UI-Einstiegspunkt für den Lazy-Weltlader in `apps/web/src/lib/worlds.ts`. */
export const worldUi = ArenaView;
