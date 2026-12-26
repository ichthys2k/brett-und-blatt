import { parseRoomCode, type ClientMessage } from '@brett-und-blatt/online';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/controls';
import { SignalToasts } from '../components/OnlineParts';
import { PartyLobby } from './display/PartyLobby';
import { reloadForUpdate } from '../lib/appUpdate';
import { t } from '../i18n';
import { GAME_SERVER, useRoomConnection, type RoomState } from '../lib/online';
import { stageScale } from '../lib/stage';
import { withInvite } from '../lib/roomInvite';
import { paths } from '../lib/router';
import { GameTable } from './Play';
import { useLoadedGame } from './Room';
import { seatMember } from '../lib/seatIdentity';

/** Hält den Bildschirm wach, solange der Tisch läuft (Fernseher, Beamer, Tablet). */
export function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null;
      } catch {
        // Nicht überall erlaubt; der Tisch läuft trotzdem.
      }
    };
    void request();
    const onVisible = () => {
      if (!document.hidden) void request();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

export function FullscreenButton() {
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  if (!document.documentElement.requestFullscreen) return null;
  return (
    <button
      type="button"
      className="bub-display-full fixed right-3 bottom-3 z-30 grid size-11 place-items-center rounded-full bg-surface-2/80 text-xl opacity-60 hover:opacity-100 focus-visible:opacity-100"
      aria-label={t('display.fullscreen')}
      title={t('display.fullscreen')}
      onClick={() => (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
    >
      {full ? '🗗' : '⛶'}
    </button>
  );
}

/**
 * Das Spiel auf dem Fernseher: Es denkt, die Fläche sei etwa 1280 × 720 groß, und wird als Ganzes auf den
 * Bildschirm hochgezogen. So werden Karten, Steine und Schrift groß, ohne dass jedes Spiel eine eigene
 * Fernsehansicht braucht. Festgesetzte Elemente (Siegerehrung, Sprechblasen) bleiben in der Bühne.
 */
export function Stage({ children }: { children: ReactNode }) {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const scale = stageScale(size.width, size.height);
  return (
    <div className="fixed inset-0 overflow-hidden">
      <div style={{ width: size.width / scale, height: size.height / scale, transform: `scale(${scale})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}

function Message({ text, action }: { text: string; action?: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-8 text-center">
      <div className="space-y-4">
        <p className="text-3xl">{text}</p>
        {action}
      </div>
    </main>
  );
}

function Scene({ state, send }: { state: RoomState; send: (message: ClientMessage) => void }) {
  const room = state.room!;
  const game = useLoadedGame(room.lobby.gameId);
  if (state.game && room.phase !== 'lobby') {
    const { session, loaded } = state.game;
    const seatMembers = room.lobby.seats.map((seat) => seatMember(seat, room.members));
    return (
      <Stage>
        <GameTable
          key={session.id}
          session={session}
          game={loaded}
          online={{
            yourSeat: null,
            isHost: false,
            display: true,
            onLobby: () => undefined,
            onLeave: () => undefined,
            avatars: seatMembers.map((m) => m?.avatar ?? null),
            figures: seatMembers.map((m) => m?.figure ?? null),
            invite: { code: room.code, link: `${window.location.origin}${window.location.pathname}${withInvite(paths.room(room.code), room.code, room.invite ?? null)}` },
          }}
        />
      </Stage>
    );
  }
  // Party-Lobby (#1399): Steuern darf nur das Fenster, das die Raumleitung mit ihrem Geräte-Token geöffnet hat.
  const canLead = state.leader != null && state.leader === room.hostId && room.phase === 'lobby';
  return <PartyLobby room={room} game={game} canLead={canLead} serverOffset={state.serverOffset ?? 0} send={send} />;
}

/**
 * Tisch-Bildschirm (#100): zeigt den offenen Tisch groß, ohne Platz. Mit `leader` (Beamer-Fenster der Raumleitung,
 * `#/tisch/<Code>?leitung=1`, #1399) meldet er sich mit dem Geräte-Token an und darf in der Party-Lobby Plätze,
 * Teams und Start bedienen; in der Partie bleibt er reine Zuschauersicht.
 */
export function DisplayScreen({ code: rawCode, leader = false }: { code: string; leader?: boolean }) {
  const code = parseRoomCode(rawCode);
  const [state, connection] = useRoomConnection(code ?? '', null, code !== null ? (leader ? 'leader' : true) : false);
  useWakeLock();

  if (!code) return <Message text={t('online.notFound')} />;
  if (!GAME_SERVER || !state) return <Message text={t('online.unavailable')} />;
  switch (state.status) {
    case 'gone':
      return <Message text={t('online.notFound')} />;
    case 'outdated':
      return <Message text={t('online.outdated')} action={<Button onClick={reloadForUpdate}>↻</Button>} />;
    // Privater Tisch ohne Einladungslink: Die Tischleitung lässt den Bildschirm herein.
    case 'knocking':
      return <Message text={t('knock.displayWaiting')} />;
    case 'knockDenied':
      return <Message text={t('knock.denied')} />;
    case 'knockTimeout':
      return <Message text={t('knock.timeout')} action={<Button onClick={() => window.location.reload()}>↻</Button>} />;
    case 'kicked':
    case 'left':
      return <Message text={t('online.notFound')} />;
  }
  if (!state.room) return <Message text={t('online.connecting')} />;
  return (
    <>
      <Scene state={state} send={(message) => connection?.send(message)} />
      <SignalToasts signals={state.signals} members={state.room.members} />
      <FullscreenButton />
      {state.status === 'reconnecting' && <p className="bub-room-banner bub-room-warning fixed inset-x-0 bottom-0 z-30 bg-warning px-3 py-2 text-center text-sm font-medium text-white">{t('online.reconnecting')}</p>}
    </>
  );
}
