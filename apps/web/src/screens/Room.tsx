import { askConfirm, KnsButton, KnsEmpty, KnsPage, KnsSeatRow, PlayerShield } from '@brett-und-blatt/ui';
import { resolveOptions, timePresetsOf, type TimePresetId } from '@brett-und-blatt/engine';
import { MAX_SEATS, TOURNAMENT_CODE_PATTERN, parseRoomCode, roomCapabilities, type Capability, type OnlineSession, type RoomMessage } from '@brett-und-blatt/online';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button, PlayerCount, Section, Segmented } from '../components/controls';
import { ModeratorPanel, type ModeratorMember } from '../components/ModeratorPanel';
import { ProfileForm, QrCode, ReactionMenu, SignalToasts } from '../components/OnlineParts';
import { reloadForUpdate } from '../lib/appUpdate';
import { t } from '../i18n';
import { describeTime } from '../lib/format';
import { requestNotificationPermission } from '../lib/notifications';
import { PushToggle } from '../components/PushToggle';
import { GAME_SERVER, useRoomConnection, type RoomConnection, type RoomState } from '../lib/online';
import { saveOwnProfile } from '../lib/playerPass';
import { games, type LoadedGame } from '../lib/registry';
import { navigate, paths } from '../lib/router';
import { storage, type Profile } from '../lib/storage';
import { GameTable } from './Play';
import { useActiveShell } from '../lib/shell';
import { ConsoleFrame } from '../console/ConsoleFrame';
import { ConsoleLobby } from '../console/ConsoleLobby';
import { ConsoleLoading } from '../console/ConsoleState';
import { TakeBackBar } from '../components/TakeBackBar';
import { Avatar } from '../components/Avatar';
import { PinRoom } from '../components/PinRoom';
import { GAME_SERVER as BOARD_SERVER } from '../lib/server';
import { TeamSummary } from '../components/Teams';
import { CustomCardsOverlay } from '../components/CustomCardsOverlay';
import { VoiceMenu } from '../components/VoiceMenu';
import { useVoice } from '../lib/voice';
import { forgetRoom, rememberRoom } from '../lib/myRooms';
import { takePendingRoomGame } from '../lib/pendingRoomGame';
import { seatIdentity, seatMember } from '../lib/seatIdentity';
import { CardSetLobbyControl, MemberRow, SeatRow, parseCatalogOption } from '../components/LobbyParts';
import { useLobby } from '../lib/useLobby';

const TIME_PRESETS: TimePresetId[] = ['relaxed', 'normal', 'fast'];
/** Online gibt es nur Spiele für mehrere Personen. */
const onlineGames = games.filter((info) => info.players.max >= 2);

function Page({ children }: { children: React.ReactNode }) {
  return <div className="bub-lobby mx-auto flex min-h-full max-w-xl min-[1100px]:max-w-4xl flex-col gap-5 px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">{children}</div>;
}

function Notice({ text, action, loading = false }: { text: string; action?: React.ReactNode; loading?: boolean }) {
  // Konsole (#672, P7): Zustände des Raums als Konsolen-Seite im Rahmen.
  if (useActiveShell() === 'console') {
    return (
      <ConsoleFrame tab="online">
        <div className="kns-page kns-state-page">
          {loading ? (
            <ConsoleLoading title={text} />
          ) : (
            <KnsEmpty
              icon="🌐"
              title={text}
              action={
                <div className="kns-state-actions">
                  {action}
                  <KnsButton onClick={() => navigate(paths.online)}>← {t('online.title')}</KnsButton>
                </div>
              }
            />
          )}
        </div>
      </ConsoleFrame>
    );
  }
  return (
    <Page>
      <p className="pt-10 text-center text-lg">{text}</p>
      <div className="flex justify-center gap-2">
        {action}
        <Button variant="ghost" onClick={() => navigate(paths.online)}>
          ← {t('online.title')}
        </Button>
      </div>
    </Page>
  );
}

export function RoomScreen({ code: rawCode }: { code: string }) {
  const code = parseRoomCode(rawCode);
  const [profile, setProfile] = useState<Profile | null>(() => storage.loadProfile());
  const [state, connection] = useRoomConnection(code ?? '', code ? profile : null);
  // Sprachchat (#352): vor allen frühen Rückgaben, wie es React für Hooks verlangt.
  const { voice, voiceState } = useVoice(connection, state);
  // Konsolen-Oberfläche (#623): Die Lobby steht im Rahmen der Konsole, die laufende Partie nicht.
  const consoleShell = useActiveShell() === 'console';

  // Meine Partien (#687): Den Raum merken, solange man Mitglied ist; verlassen, entfernt oder nicht mehr da → vergessen.
  const remembered = state?.room;
  useEffect(() => {
    if (!code || !state) return;
    if (state.status === 'gone' || state.status === 'kicked' || state.status === 'left') {
      forgetRoom(code);
      return;
    }
    if (!remembered || !state.you) return;
    const info = remembered.lobby.gameId ? games.find((game) => game.id === remembered.lobby.gameId) : undefined;
    rememberRoom({
      code,
      gameId: remembered.lobby.gameId,
      name: remembered.match?.label ?? info?.name ?? t('display.noGame'),
      emoji: remembered.match ? '🏆' : (info?.emoji ?? '🎲'),
      phase: remembered.phase === 'lobby' ? 'lobby' : 'playing',
      ...(remembered.correspondence ? { correspondence: true } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, state?.status, state?.you, remembered?.phase, remembered?.lobby.gameId, remembered?.match?.label, remembered?.correspondence]);

  // Online-Partie von der Spielseite (Konsole): das vorgemerkte Spiel als Gastgeber einmal einstellen.
  const hostReady = Boolean(code && connection && remembered && state?.you && remembered.hostId === state.you && remembered.phase === 'lobby');
  useEffect(() => {
    if (!hostReady || !code || !connection) return;
    const gameId = takePendingRoomGame(code);
    if (gameId && remembered?.lobby.gameId !== gameId) connection.send({ type: 'setGame', gameId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostReady, code]);

  useEffect(() => {
    if (code && profile) {
      requestNotificationPermission();
    }
  }, [code, profile]);

  // Ein Turniercode im Raum-Link (z. B. aus einer älteren, noch zwischengespeicherten App-Version): zum Turnier weiterleiten.
  const missing = !code || state?.status === 'gone';
  useEffect(() => {
    if (!missing || !GAME_SERVER || !TOURNAMENT_CODE_PATTERN.test(rawCode)) return;
    let stopped = false;
    fetch(`${GAME_SERVER}/turniere/${encodeURIComponent(rawCode)}`)
      .then((response) => (response.ok ? (response.json() as Promise<{ exists: boolean }>) : null))
      .then((body) => body?.exists && !stopped && navigate(paths.tournament(rawCode)))
      .catch(() => undefined);
    return () => {
      stopped = true;
    };
  }, [missing, rawCode]);

  if (!code) return <Notice text={t('online.notFound')} />;
  if (!profile) {
    return (
      <Page>
        <h1 className="text-2xl font-bold">
          {t('online.room')} {code}
        </h1>
        <Section title={t('online.profile')}>
          <ProfileForm
            initial={null}
            submitLabel={t('online.enter')}
            onSave={(next) => {
              saveOwnProfile(next);
              setProfile(next);
            }}
          />
        </Section>
      </Page>
    );
  }
  if (!state || !connection) return <Notice text={t('online.unavailable')} />;
  switch (state.status) {
    case 'gone':
      return <Notice text={t('online.notFound')} />;
    case 'kicked':
      return <Notice text={t('online.kicked')} />;
    case 'outdated':
      return <Notice text={t('online.outdated')} action={<Button onClick={reloadForUpdate} aria-label={t('update.apply')}>↻</Button>} />;
    case 'left':
      return <Notice text={t('online.leave')} />;
  }
  if (!state.room || !state.you) return <Notice text={t('online.connecting')} loading />;

  const room = state.room;
  const isHost = room.hostId === state.you;
  const leave = async () => {
    if (!(await askConfirm(t('online.leaveConfirm')))) return;
    forgetRoom(room.code);
    connection.leave();
    navigate(room.match ? paths.tournament(room.match.tournament) : paths.online);
  };
  /** Name am Lobby-Platz, für den Stand einer Serie. */
  const seatName = (index: number) => {
    const seat = room.lobby.seats[index];
    return (seat?.kind === 'human' && room.members.find((m) => m.id === seat.memberId)?.name) || '?';
  };
  /** Hinweise aufs Gerät (#242): nur bei Fernpartien und nur, wenn der Server sie eingerichtet hat. */
  const pushToggle =
    room.correspondence && state.push !== null ? (
      <div className="mx-3 mt-2">
        <PushToggle enabled={state.push} onEnable={(message) => connection.send(message)} onDisable={() => connection.send({ type: 'pushUnsubscribe' })} />
      </div>
    ) : null;
  const toTournament = room.match && (
    <Button className="w-full" onClick={() => navigate(paths.tournament(room.match!.tournament))}>
      🏆 {t('tournament.backToPage')}
    </Button>
  );
  const banner = state.status === 'reconnecting' && (
    <p className="bub-room-banner bub-room-warning fixed inset-x-0 bottom-0 z-30 bg-warning px-3 py-2 text-center text-sm font-medium text-white">{t('online.reconnecting')}</p>
  );
  const toasts = <SignalToasts signals={state.signals} members={room.members} />;
  const voiceMenu = (inBar: boolean) => <VoiceMenu voice={voice} state={voiceState} members={room.members} you={state.you} off={room.voiceOff} isHost={isHost} onAllow={(allowed) => connection.send({ type: 'setVoice', allowed })} onReport={(member) => connection.send({ type: 'reportVoice', member })} onRelease={(member) => connection.send({ type: 'releaseVoice', member })} inBar={inBar} />;
  const errorBox = state.error ? (
    <p role="alert" className="bub-room-banner bub-room-danger fixed inset-x-3 top-3 z-30 mx-auto max-w-md rounded-xl bg-danger px-3 py-2 text-center text-sm text-white shadow-md">
      {state.error}
    </p>
  ) : (
    state.notice && (
      <p role="status" className="bub-room-banner pointer-events-none fixed inset-x-3 top-3 z-30 mx-auto w-fit max-w-md rounded-xl bg-surface px-3 py-2 text-center text-sm font-medium shadow-md">
        {state.notice}
      </p>
    )
  );

  if (state.game && room.phase !== 'lobby') {
    const { session, loaded } = state.game;
    const seatMembers = (state.room?.lobby.seats ?? []).map((seat) => seatMember(seat, state.room?.members ?? []));
    return (
      <>
        <GameTable
          key={session.id}
          session={session}
          game={loaded}
          online={{
            yourSeat: session.yourSeat,
            displays: room.displays ?? 0,
            isHost,
            ...(room.match ? { finishedNote: room.match.series && !room.match.series.done ? t('tournament.room.seriesNext') : t('tournament.matchOver') } : {}),
            onRestart: (rotate: boolean) => connection.send({ type: 'start', rotate }),
            onLobby: () => connection.send({ type: 'toLobby' }),
            onLeave: leave,
            ...(state.after
              ? {
                  after: {
                    info: state.after,
                    seatCount: room.lobby.seats.filter((seat) => seat.kind === 'bot' || seat.memberId !== null).length,
                    onVote: (choice: 'again' | 'other') => connection.send({ type: 'afterVote', choice }),
                    onPropose: (gameId: string) => connection.send({ type: 'afterPropose', gameId }),
                    onPick: (gameId: string) => connection.send({ type: 'afterPick', gameId }),
                  },
                }
              : {}),
            avatars: seatMembers.map((m) => m?.avatar ?? null),
            crests: seatMembers.map((m) => m?.crest ?? null),
            invite: { code: room.code, link: `${window.location.origin}${window.location.pathname}${paths.room(room.code)}` },
            ...(loaded.info.takeBack ? { bar: <TakeBackBar session={session} /> } : {}),
            chat: (inBar: boolean) => (
              <>
                {voiceMenu(inBar)}
                <ReactionMenu inBar={inBar} onReact={(emoji) => connection.send({ type: 'react', emoji })} onSay={(phrase) => connection.send({ type: 'say', phrase })} phrases={loaded.ui.phrases} />
              </>
            ),
            extra: (
              <>
                {room.match?.series && (
                  <p className="bub-play-notice rounded-xl bg-accent/10 px-3 py-2 text-center text-sm font-semibold">
                    🔁 {t('tournament.room.series', { n: room.match.series.bestOf, a: seatName(0), b: seatName(1), sa: room.match.series.score[0], sb: room.match.series.score[1] })}
                  </p>
                )}
                {toTournament}
                {pushToggle}
                <JoinRequest room={room} you={state.you} yourSeat={session.yourSeat} info={loaded.info} connection={connection} />
                <GameSeats session={session} seatLabel={loaded.ui.seatLabel} room={room} send={connection.send.bind(connection)} />
                <ModeratorEntry session={session} seatLabel={loaded.ui.seatLabel} room={room} you={state.you} capabilities={roomCapabilities(isHost)} connection={connection} />
              </>
            ),
          }}
        />
        {toasts}
        {errorBox}
        {banner}
      </>
    );
  }

  if (room.match && consoleShell) {
    // Konsole (#672, P7): Warten auf die Turnier-Partie im Rahmen, Plätze wie `KnsSeatRow`.
    return (
      <>
        <ConsoleFrame tab="online">
          <KnsPage title={`🏆 ${room.match.label}`} subtitle={room.match.noShow ? t('tournament.room.noShow') : room.lobby.seats.length > 2 ? t('tournament.room.waitingTable') : t('tournament.room.waiting')}>
            <div className="kns-room-wait">
              {room.lobby.seats.map((seat, index) => {
                const member = seatMember(seat, room.members);
                return member ? (
                  <KnsSeatRow key={index} name={member.name} leading={<Avatar value={member.avatar} />} detail={member.connected ? '✅' : '⏳'} />
                ) : (
                  <KnsSeatRow key={index} name={t('tournament.room.empty')} leading="⏳" />
                );
              })}
            </div>
            {room.match && (
              <KnsButton onClick={() => navigate(paths.tournament(room.match!.tournament))}>🏆 {t('tournament.backToPage')}</KnsButton>
            )}
          </KnsPage>
        </ConsoleFrame>
        {errorBox}
        {banner}
      </>
    );
  }

  if (room.match) {
    return (
      <>
        <Page>
          <h1 className="text-2xl font-bold">🏆 {room.match.label}</h1>
          <p className="text-muted">{room.match.noShow ? t('tournament.room.noShow') : room.lobby.seats.length > 2 ? t('tournament.room.waitingTable') : t('tournament.room.waiting')}</p>
          <ul className="space-y-1">
            {room.lobby.seats.map((seat, index) => {
              const member = seatMember(seat, room.members);
              const identity = member
                ? seatIdentity({
                    index,
                    kind: 'human',
                    gameId: room.lobby.gameId ?? '',
                    memberAvatar: member.avatar,
                    memberCrest: member.crest,
                  })
                : null;
              return (
                <li key={index} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
                  {member && identity ? (
                    <>
                      <PlayerShield avatar={identity.avatar} crest={identity.crest} size={32} label={t('crest.of', { name: member.name })} />
                      <span className="min-w-0 flex-1 truncate font-medium">{member.name}</span>
                      <span>{member.connected ? '✅' : '⏳'}</span>
                    </>
                  ) : (
                    <span>⏳ {t('tournament.room.empty')}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {toTournament}
        </Page>
        {errorBox}
        {banner}
      </>
    );
  }

  const lobby = (
    <>
      <Lobby room={room} state={state} connection={connection} isHost={isHost} onLeave={leave} pushToggle={pushToggle} voiceMenu={voiceMenu(false)} />
      {toasts}
      {errorBox}
      {banner}
    </>
  );
  if (consoleShell) {
    // Konsole (#642): eigene Lobby im Rahmen; Meldungen wie in der klassischen Lobby darunter.
    return (
      <ConsoleFrame tab="online">
        <ConsoleLobby room={room} state={state} connection={connection} isHost={isHost} onLeave={leave} voiceMenu={voiceMenu(false)} />
        {toasts}
        {errorBox}
        {banner}
      </ConsoleFrame>
    );
  }
  return lobby;
}

/**
 * Plätze während der Partie: Die Raumleitung nimmt Abwesende vom Platz, Zuschauer
 * übernehmen einen freigegebenen Platz, den solange der Computer spielt.
 */
function GameSeats({
  session,
  seatLabel,
  room,
  send,
}: {
  session: OnlineSession;
  seatLabel: LoadedGame['ui']['seatLabel'];
  room: RoomMessage;
  send: RoomConnection['send'];
}) {
  // Neue Spielstände ändern die Sitzung selbst, nicht den Raum – deshalb eigens abonnieren.
  useSyncExternalStore(
    (listener) => session.subscribe(listener),
    () => session.version,
  );
  if (session.result) return null;
  const seats = session.config.seats.map((seat, index) => {
    const memberId = session.seatMember(index);
    return { index, seat, memberId, member: room.members.find((m) => m.id === memberId), orphaned: seat.kind === 'human' && memberId === null && session.isAway(index) };
  });
  const orphaned = session.yourSeat === null ? seats.filter((s) => s.orphaned) : [];
  if (orphaned.length === 0) return null;
  return (
    <div className="mx-3 mt-2 space-y-2 text-sm">
      {orphaned.map(({ index }) => (
        <div key={index} className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 p-2">
          <span className="flex-1">
            🪑 {seatLabel(index, seats.length)}: {t('online.seatFreeBot')}
          </span>
          <Button variant="primary" className="min-h-9 text-sm" onClick={() => send({ type: 'takeSeat', index })}>
            {t('online.takeOver')}
          </Button>
        </div>
      ))}
    </div>
  );
}

/**
 * Spielleiter-Panel während der Partie (#100): Der Knopf erscheint, wenn `capabilities` etwas erlauben. Die Raumleitung
 * braucht dafür keinen Platz; die Plätze werden aus der laufenden Sitzung gelesen.
 */
function ModeratorEntry({
  session,
  seatLabel,
  room,
  you,
  capabilities,
  connection,
}: {
  session: OnlineSession;
  seatLabel: LoadedGame['ui']['seatLabel'];
  room: RoomMessage;
  you: string | null;
  capabilities: readonly Capability[];
  connection: RoomConnection;
}) {
  const [open, setOpen] = useState(false);
  useSyncExternalStore(
    (listener) => session.subscribe(listener),
    () => session.version,
  );
  if (capabilities.length === 0) return null;
  const requests = room.members.filter((member) => member.join === 'asking');
  const seatCount = session.config.seats.length;
  const members: ModeratorMember[] = room.members.map((member) => {
    const index = session.config.seats.findIndex((_, i) => session.seatMember(i) === member.id);
    return {
      member,
      isYou: member.id === you,
      isRoomHost: member.id === room.hostId,
      seatLabel: index >= 0 ? seatLabel(index, seatCount) : null,
      away: index >= 0 && session.isAway(index),
      seatIndex: index >= 0 && !session.result ? index : null,
    };
  });
  return (
    <>
      <div className="mx-3 mt-2">
        <Button variant="secondary" className="min-h-9 text-sm" onClick={() => setOpen(true)}>
          🛠 {t('mod.open')}
          {requests.length > 0 && (
            <span className="rounded-full bg-accent px-1.5 text-xs text-white" aria-label={t('join.requests')}>
              🙋 {requests.length}
            </span>
          )}
        </Button>
      </div>
      {open && (
        <ModeratorPanel
          capabilities={capabilities}
          members={members}
          namesLocked={room.lobby.namesLocked ?? false}
          displays={room.displays ?? 0}
          requests={requests}
          acceptRequests={room.lobby.acceptRequests ?? room.lobby.isPublic}
          onAnswerJoin={(memberId, ok) => connection.send({ type: 'answerJoin', memberId, ok })}
          onAcceptAllJoins={() => connection.send({ type: 'acceptAllJoins' })}
          onSetAcceptRequests={(allowed) => connection.send({ type: 'setAcceptRequests', allowed })}
          onRename={(memberId, profile) => {
            if (memberId === you) {
              saveOwnProfile(profile);
              connection.rename(profile);
            } else {
              connection.send({ type: 'renameMember', memberId, name: profile.name, avatar: profile.avatar });
            }
          }}
          onKick={(member) => connection.send({ type: 'kick', memberId: member.id })}
          onUnseat={(index) => connection.send({ type: 'unseat', index })}
          onLockNames={(locked) => connection.send({ type: 'setNamesLocked', locked })}
          onRestart={() => connection.send({ type: 'start', rotate: false })}
          onLobby={() => connection.send({ type: 'toLobby' })}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export { useLoadedGame } from '../lib/useLoadedGame';

function Lobby({ room, state, connection, isHost, onLeave, pushToggle, voiceMenu }: { room: RoomMessage; state: RoomState; connection: RoomConnection; isHost: boolean; onLeave: () => void; pushToggle?: React.ReactNode; voiceMenu?: React.ReactNode }) {
  const {
    lobby,
    game,
    teams,
    showQr,
    setShowQr,
    copied,
    showCustomCards,
    setShowCustomCards,
    checksum,
    link,
    displayLink,
    memberName,
    send,
    mySeat,
    humansMissing,
    ready,
    openSeats,
    unseatedConnected,
    canFillSeats,
    copy,
  } = useLobby(room, state, connection, isHost);

  return (
    <Page>
      <header className="flex items-center gap-2">
        <Button variant="ghost" className="px-3" aria-label={t('online.leave')} onClick={onLeave}>
          ←
        </Button>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-muted">{t('online.room')}</p>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${lobby.isPublic ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line bg-surface text-muted'}`}>
              {lobby.isPublic ? `🌐 ${t('online.badge.public')}` : `🔒 ${t('online.badge.private')}`}
            </span>
            {checksum && (
              <button
                type="button"
                onClick={() => setShowCustomCards(true)}
                className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent hover:bg-accent/20 cursor-pointer"
                title={`Eigenes Kartenset (Anki) #${checksum} – Details anzeigen`}
              >
                ✨ Anki #{checksum}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <h1 className="bub-room-code text-3xl tracking-widest">{room.code}</h1>
            {voiceMenu}
          </div>
        </div>
      </header>

      <section className="space-y-3 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <Button onClick={copy}>🔗 {copied ? t('online.copied') : t('online.copyLink')}</Button>
          {'share' in navigator && (
            <Button onClick={() => navigator.share({ title: 'Brett & Blatt', text: t('online.shareText', { code: room.code }), url: link }).catch(() => {})}>📤 {t('online.share')}</Button>
          )}
          <Button variant="ghost" aria-expanded={showQr} onClick={() => setShowQr(!showQr)}>
            ▦ {t('online.qr')}
          </Button>
        </div>
        {showQr && <QrCode text={link} label={`${t('online.qr')}: ${link}`} />}
        <div className="space-y-2 border-t border-line pt-2">
          <p className="text-xs text-muted">{t('display.openHint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => window.open(displayLink, '_blank', 'noopener')}>📺 {t('display.open')}</Button>
            <Button variant="ghost" onClick={() => void navigator.clipboard?.writeText(displayLink).catch(() => undefined)}>
              🔗 {t('display.copyLink')}
            </Button>
          </div>
          {(room.displays ?? 0) > 0 && <p className="text-xs text-muted">{t('display.connected', { n: room.displays ?? 0 })}</p>}
        </div>
        {isHost && (
          <label className="flex cursor-pointer select-none items-center gap-3 border-t border-line pt-2">
            <input
              type="checkbox"
              checked={lobby.isPublic}
              onChange={(e) => send({ type: 'setPublic', isPublic: e.target.checked })}
              className="h-4 w-4 rounded accent-accent"
            />
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t('online.publicListing')}</span>
              <span className="block text-xs text-muted">{t('online.publicListingHint')}</span>
            </div>
            <span className="text-xl" aria-hidden="true">
              🌐
            </span>
          </label>
        )}
        {isHost && lobby.isPublic && lobby.gameId && BOARD_SERVER && <PinRoom code={room.code} />}
        {isHost && (
          <label className="flex cursor-pointer select-none items-center gap-3 border-t border-line pt-2">
            <input
              type="checkbox"
              checked={lobby.acceptRequests ?? lobby.isPublic}
              onChange={(e) => send({ type: 'setAcceptRequests', allowed: e.target.checked })}
              className="h-4 w-4 rounded accent-accent"
            />
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t('join.allow')}</span>
              <span className="block text-xs text-muted">{t('join.allowHint')}</span>
            </div>
            <span className="text-xl" aria-hidden="true">
              🙋
            </span>
          </label>
        )}
        {isHost && (
          <label className="flex cursor-pointer select-none items-center gap-3 border-t border-line pt-2">
            <input
              type="checkbox"
              checked={lobby.namesLocked ?? false}
              onChange={(e) => send({ type: 'setNamesLocked', locked: e.target.checked })}
              className="h-4 w-4 rounded accent-accent"
            />
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t('online.namesLocked')}</span>
              <span className="block text-xs text-muted">{t('online.namesLockedHint')}</span>
            </div>
            <span className="text-xl" aria-hidden="true">
              🔒
            </span>
          </label>
        )}
        {isHost && !room.match && (
          <label className="flex cursor-pointer select-none items-center gap-3 border-t border-line pt-2">
            <input
              type="checkbox"
              checked={lobby.takeBack ?? true}
              onChange={(e) => send({ type: 'setTakeBack', allowed: e.target.checked })}
              className="h-4 w-4 rounded accent-accent"
            />
            <div className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t('online.takeBack')}</span>
              <span className="block text-xs text-muted">{t('online.takeBackHint')}</span>
            </div>
            <span className="text-xl" aria-hidden="true">
              ↶
            </span>
          </label>
        )}
      </section>

      <Section title={t('online.game')}>
        {isHost ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {onlineGames.map((info) => (
              <button
                key={info.id}
                type="button"
                aria-pressed={info.id === lobby.gameId}
                className={`flex items-center gap-2 rounded-xl border p-2 text-left text-sm ${info.id === lobby.gameId ? 'border-accent bg-accent/10 font-semibold' : 'border-line bg-surface'}`}
                onClick={() => send({ type: 'setGame', gameId: info.id })}
              >
                <span className="text-2xl" aria-hidden="true">
                  {info.emoji}
                </span>
                <span className="min-w-0">{info.name}</span>
              </button>
            ))}
          </div>
        ) : game ? (
          <p className="text-lg font-semibold">
            <span aria-hidden="true">{game.info.emoji} </span>
            {game.info.name}
          </p>
        ) : (
          <p className="text-muted">{t('online.noGame')}</p>
        )}
      </Section>
      {isHost && lobby.gameId && <CardSetLobbyControl gameId={lobby.gameId} checksum={checksum} onSet={(catalog) => send({ type: 'setCustomCardCatalog', catalog })} />}

      {game && (
        <>
          <Section title={t('online.seats')}>
            {isHost && (game.info.players.min < Math.min(game.info.players.max, MAX_SEATS) || canFillSeats) && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {game.info.players.min < Math.min(game.info.players.max, MAX_SEATS) && (
                  <PlayerCount
                    label={t('setup.playerCount')}
                    value={lobby.seats.length}
                    min={game.info.players.min}
                    max={Math.min(game.info.players.max, MAX_SEATS)}
                    onChange={(count) => send({ type: 'setSeatCount', count })}
                  />
                )}
                {canFillSeats && (
                  <Button variant="secondary" className="min-h-9 text-sm" onClick={() => send({ type: 'fillSeats' })}>
                    🪑 {t('online.fillSeats', { n: unseatedConnected })}
                  </Button>
                )}
                {teams && (
                  <Button variant="secondary" className="min-h-9 text-sm" onClick={() => send({ type: 'shuffleTeams' })}>
                    🔀 {t('online.shuffleTeams')}
                  </Button>
                )}
              </div>
            )}
            {teams && <TeamSummary names={teams.names} seats={lobby.seats} minPerTeam={teams.minPerTeam} />}
            <ol className="space-y-2">
              {lobby.seats.map((seat, index) => (
                <SeatRow key={index} teams={teams} compact={lobby.seats.length > 10} seatCount={lobby.seats.length} index={index} seat={seat} game={game} isHost={isHost} you={state.you} mySeat={mySeat} member={seat.kind === 'human' ? memberName(seat.memberId) : undefined} send={send} />
              ))}
            </ol>
          </Section>

          {game.module.options.some((spec) => !spec.hidden) && (
            <Section title={t('setup.rules')}>
              {game.module.options
                .filter((spec) => !spec.hidden && (!isHost || !spec.customUi))
                .filter((spec) => !spec.when || Object.entries(spec.when).every(([id, values]) => values.includes(lobby.options[id] ?? '')))
                .map((spec) => {
                  const value = lobby.options[spec.id] ?? spec.default;
                  return (
                    <div key={spec.id} className="space-y-1">
                      <p className="font-medium">{spec.label}</p>
                      {isHost ? (
                        <Segmented label={spec.label} value={value} choices={spec.choices.map((c) => ({ value: c.value, label: c.label }))} onChange={(next) => send({ type: 'setOption', id: spec.id, value: next })} />
                      ) : (
                        <p className="text-muted">{spec.choices.find((c) => c.value === value)?.label}</p>
                      )}
                    </div>
                  );
                })}
              {/* Eigenes Paket aus der Bibliothek (#218) oder eigene Set-Auswahl: dieselbe Wahl wie in der Einrichtung. */}
              {isHost && game.ui.SetupExtra && game.module.options.some((spec) => (spec.id === 'pack' && spec.hidden) || spec.customUi) && (
                <game.ui.SetupExtra options={resolveOptions(game.module, lobby.options)} seats={lobby.seats.length} setOption={(id, value) => send({ type: 'setOption', id, value })} />
              )}
              {!isHost && typeof lobby.options.pack === 'string' && lobby.options.pack !== '' && <p className="text-sm text-muted">📚 Eigenes Paket der Raumleitung</p>}
            </Section>
          )}

          <Section title={t('setup.time')}>
            {isHost ? (
              <Segmented
                label={t('setup.time')}
                value={lobby.time}
                choices={TIME_PRESETS.map((preset) => ({ value: preset, label: t(`time.${preset}`), hint: describeTime(timePresetsOf(game.module, lobby.options)[preset]) }))}
                onChange={(time) => send({ type: 'setTime', time })}
              />
            ) : (
              <p className="text-muted">
                {t(`time.${lobby.time}`)} · {describeTime(timePresetsOf(game.module, lobby.options)[lobby.time])}
              </p>
            )}
          </Section>
        </>
      )}

      {pushToggle}

      <Section title={t('online.members')}>
        {!isHost && lobby.namesLocked && <p className="text-sm text-muted">🔒 {t('online.namesLockedNotice')}</p>}
        <ul className={room.members.length > 4 ? 'grid grid-cols-1 gap-2 min-[1100px]:grid-cols-2' : 'space-y-1.5'}>
          {room.members.map((member, memberIndex) => {
            const seatIndex = lobby.seats.findIndex((seat) => seat.kind === 'human' && seat.memberId === member.id);
            const identity = seatIdentity({
              index: seatIndex >= 0 ? seatIndex : memberIndex,
              kind: 'human',
              gameId: lobby.gameId ?? '',
              memberAvatar: member.avatar,
              memberCrest: member.crest,
            });
            return (
              <MemberRow
                key={member.id}
                member={member}
                identity={identity}
                isYou={member.id === state.you}
                isHost={isHost}
                isRoomHost={member.id === room.hostId}
                canEdit={member.id === state.you ? isHost || (!member.nameFixed && !lobby.namesLocked) : isHost}
                onSave={(profile) => {
                  if (member.id === state.you) {
                    saveOwnProfile(profile);
                    connection.rename(profile);
                  } else {
                    send({ type: 'renameMember', memberId: member.id, name: profile.name, avatar: profile.avatar });
                  }
                }}
                onKick={() => void askConfirm(t('online.kickConfirm', { name: member.name })).then((ok) => ok && send({ type: 'kick', memberId: member.id }))}
              />
            );
          })}
        </ul>
      </Section>

      {isHost && (
        <Button variant="primary" className="w-full" disabled={!ready} onClick={() => send({ type: 'start' })}>
          ▶ {t('online.start')}
        </Button>
      )}
      {isHost && game && humansMissing > 0 && <p className="-mt-3 text-center text-sm text-muted">{t('setup.needHumans', { n: game.info.minHumans ?? 1 })}</p>}
      {isHost && ready && openSeats > 0 ? (
        <p className="-mt-3 text-center text-sm text-muted">{t('online.openSeatsDropped', { n: openSeats })}</p>
      ) : !isHost ? (
        <p className="text-center text-sm text-muted">{t('online.startHint')}</p>
      ) : null}
      {showCustomCards && checksum && (
        <CustomCardsOverlay
          checksum={checksum}
          catalog={parseCatalogOption(lobby.options?.customCardCatalog)}
          onClose={() => setShowCustomCards(false)}
        />
      )}
    </Page>
  );
}

/**
 * Zuschauer in einer laufenden Partie: fragen, ob sie ab der nächsten Runde mitspielen dürfen (#299). Die Raumleitung
 * entscheidet; hier steht nur der eigene Stand (frei, angefragt, vorgemerkt).
 */
function JoinRequest({ room, you, yourSeat, info, connection }: { room: RoomMessage; you: string | null; yourSeat: number | null; info: LoadedGame['info']; connection: RoomConnection }) {
  const me = room.members.find((member) => member.id === you);
  const allowed = !room.match && (room.lobby.acceptRequests ?? room.lobby.isPublic) && !info.joinMidGame && info.players.max > info.players.min;
  if (!me || yourSeat !== null || !allowed) return null;
  if (me.join === 'queued') return <p className="mx-3 mt-2 rounded-xl bg-accent/10 px-3 py-2 text-center text-sm font-semibold">✅ {t('join.queued')}</p>;
  if (me.join === 'asking') {
    return (
      <div className="mx-3 mt-2 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
        <span>🙋 {t('join.asking')}</span>
        <Button variant="ghost" className="min-h-9 text-sm" onClick={() => connection.send({ type: 'cancelAskToJoin' })}>
          {t('join.cancel')}
        </Button>
      </div>
    );
  }
  return (
    <div className="mx-3 mt-2">
      <Button variant="secondary" className="min-h-9 w-full text-sm" onClick={() => connection.send({ type: 'askToJoin' })}>
        🙋 {t('join.ask')}
      </Button>
    </div>
  );
}
