import { reportRankedRoom } from '../lib/tafelRankServer';
import { askConfirm, KnsBanner, KnsButton, KnsEmpty, KnsPage, KnsSeatRow } from '@brett-und-blatt/ui';
import { TOURNAMENT_CODE_PATTERN, parseRoomCode, roomCapabilities, type Capability, type OnlineSession, type RoomMessage } from '@brett-und-blatt/online';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '../components/controls';
import { ModeratorPanel, type ModeratorMember } from '../components/ModeratorPanel';
import { EncounterRequestBox, ReactionMenu, SignalToasts } from '../components/OnlineParts';
import { reloadForUpdate } from '../lib/appUpdate';
import { hasFigure } from '../lib/figureStore';
import { t } from '../i18n';
import { requestNotificationPermission } from '../lib/notifications';
import { PushToggle } from '../components/PushToggle';
import { GAME_SERVER, useRoomConnection, type RoomConnection } from '../lib/online';
import { saveOwnProfile } from '../lib/playerPass';
import { findGame, games, type LoadedGame } from '../lib/registry';
import { setOwnPresence } from '../lib/friends';
import { navigate, paths } from '../lib/router';
import { storage, type Profile } from '../lib/storage';
import { GameTable } from './Play';
import { ConsoleFrame } from '../console/ConsoleFrame';
import { ConsoleLobby } from '../console/ConsoleLobby';
import { ConsoleProfileForm } from '../console/ConsoleProfileForm';
import { ConsoleLoading } from '../console/ConsoleState';
import { TakeBackBar } from '../components/TakeBackBar';
import { Avatar } from '../components/Avatar';
import { VoiceMenu } from '../components/VoiceMenu';
import { useVoice } from '../lib/voice';
import { partyVoiceCovers, usePartyState } from '../lib/party';
import { worldReturnOr } from '../console/ConsoleFrame';
import { forgetRoom, rememberRoom } from '../lib/myRooms';
import { takePendingRoomSetup } from '../lib/pendingRoomGame';
import { seatMember } from '../lib/seatIdentity';

function Notice({ text, action, loading = false }: { text: string; action?: React.ReactNode; loading?: boolean }) {
  // Konsole (#672, P7): Zustände des Raums als Konsolen-Seite im Rahmen.
  return (
    <ConsoleFrame tab="together">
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

export function RoomScreen({ code: rawCode, knock = false }: { code: string; knock?: boolean }) {
  const code = parseRoomCode(rawCode);
  const [profile, setProfile] = useState<Profile | null>(() => storage.loadProfile());
  const [state, connection] = useRoomConnection(code ?? '', code ? profile : null, false, knock);
  // Sprachchat (#352): vor allen frühen Rückgaben, wie es React für Hooks verlangt.
  const { voice, voiceState } = useVoice(connection, state);
  // Läuft schon der Party-Sprachchat für alle hier, gibt es keinen zweiten im Raum.
  const partyTalk = partyVoiceCovers(usePartyState(), state?.room);
  useEffect(() => {
    if (partyTalk && voiceState.joined) voice?.leave();
  }, [partyTalk, voiceState.joined, voice]);
  // Konsolen-Oberfläche (#623): Die Lobby steht im Rahmen der Konsole, die laufende Partie nicht.

  // Ranglisten auf dem Server (nur mit Freigabe): nach der Partie den Raum nennen; das Ergebnis liest der Server selbst.
  const rankedDone = state?.room?.phase === 'finished' && state.room.lobby.gameId === 'tafelrunde';
  useEffect(() => {
    if (code && rankedDone) void reportRankedRoom(code);
  }, [code, rankedDone]);

  // Meine Partien (#687): Den Raum merken, solange man Mitglied ist; verlassen, entfernt oder nicht mehr da → vergessen.
  const remembered = state?.room;
  useEffect(() => {
    if (!code || !state) return;
    if (state.status === 'gone' || state.status === 'kicked' || state.status === 'left') {
      forgetRoom(code);
      return;
    }
    if (!remembered || !state.you) return;
    const info = remembered.lobby.gameId ? findGame(remembered.lobby.gameId) : undefined;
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

  const [invite, setInvite] = useState(false);
  const inviteShown = useCallback(() => setInvite(false), []);
  // Online-Partie von der Spielseite (Konsole): das vorgemerkte Spiel als Gastgeber einmal einstellen.
  const hostReady = Boolean(code && connection && remembered && state?.you && remembered.hostId === state.you && remembered.phase === 'lobby');
  useEffect(() => {
    if (!hostReady || !code || !connection) return;
    const setup = takePendingRoomSetup(code);
    if (!setup) return;
    if (remembered?.lobby.gameId !== setup.gameId) connection.send({ type: 'setGame', gameId: setup.gameId });
    for (const [id, value] of Object.entries(setup.options)) connection.send({ type: 'setOption', id, value });
    if (setup.time) connection.send({ type: 'setTime', time: setup.time });
    if (setup.rounds) connection.send({ type: 'setRounds', rounds: setup.rounds });
    if (setup.invite) setInvite(true);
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

  // Anwesenheit für Freunde (#1120): in welchem Raum und bei welchem Spiel; nur gezeigt, wenn eingeschaltet.
  const presenceRoom = state?.room ?? null;
  const presenceGame = presenceRoom?.lobby.gameId ? findGame(presenceRoom.lobby.gameId)?.name : undefined;
  const presenceKey = presenceRoom ? JSON.stringify([presenceRoom.code, presenceGame, presenceRoom.lobby.isPublic, presenceRoom.phase, Boolean(presenceRoom.tavern)]) : null;
  useEffect(() => {
    if (!presenceKey || !presenceRoom) return;
    setOwnPresence({ where: presenceRoom.tavern ? 'taverne' : 'raum', code: presenceRoom.code, ...(presenceGame ? { game: presenceGame } : {}), ...(presenceRoom.lobby.isPublic ? { open: true } : {}), ...(presenceRoom.phase !== 'lobby' ? { running: true } : {}) });
    return () => setOwnPresence(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenceKey]);

  if (!code) return <Notice text={t('online.notFound')} />;
  if (!profile) {
    // Wer noch keinen Spitznamen hat, legt ihn vor dem Betreten an (Konsole, #698).
    return (
      <ConsoleFrame tab="together">
        <KnsPage title={`${t('online.room')} ${code}`} subtitle={t('console.online.whoHint')}>
          <ConsoleProfileForm
            initial={null}
            submitLabel={t('online.enter')}
            onSave={(next) => {
              saveOwnProfile(next);
              setProfile(next);
            }}
          />
        </KnsPage>
      </ConsoleFrame>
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
    // Anklopfen (#1120): warten auf die Raumleitung, abgelehnt oder ohne Antwort.
    case 'knocking':
      return <Notice text={t('knock.waiting')} loading />;
    case 'knockDenied':
      return <Notice text={t('knock.denied')} />;
    case 'knockTimeout':
      return <Notice text={t('knock.timeout')} />;
  }
  if (!state.room || !state.you) return <Notice text={t('online.connecting')} loading />;

  const room = state.room;
  const isHost = room.hostId === state.you;
  const leave = async () => {
    if (!(await askConfirm(t('online.leaveConfirm')))) return;
    forgetRoom(room.code);
    connection.leave();
    navigate(room.match ? worldReturnOr(paths.tournament(room.match.tournament)) : paths.online);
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
    <Button className="w-full" onClick={() => navigate(worldReturnOr(paths.tournament(room.match!.tournament)))}>
      {worldReturnOr('') ? '🏙️ Zurück in die Stadt' : `🏆 ${t('tournament.backToPage')}`}
    </Button>
  );
  const banner = state.status === 'reconnecting' && (
    <p className="bub-room-banner bub-room-warning fixed inset-x-0 bottom-0 z-30 bg-warning px-3 py-2 text-center text-sm font-medium text-white">{t('online.reconnecting')}</p>
  );
  const toasts = <SignalToasts signals={state.signals} members={room.members} />;
  // Begegnungsanfrage an uns (#1585): kleines Hinweisfeld mit Ja und Nein.
  const encounterFrom = state.encounter ? room.members.find((m) => m.id === state.encounter!.from) : undefined;
  const encounterBox = state.encounter && encounterFrom && <EncounterRequestBox name={encounterFrom.name} kind={state.encounter.kind} onAnswer={(yes) => connection.encounter(yes ? 'yes' : 'no', state.encounter!.from, state.encounter!.kind)} />;
  const encounterPeers = room.members.filter((m) => m.id !== state.you && m.figure).map((m) => ({ id: m.id, name: m.name }));
  // Anklopfende (#1120): nur die Raumleitung lässt herein oder nicht.
  const knockBox = isHost && room.knocks && room.knocks.length > 0 && (
    <div className="bub-room-banner fixed inset-x-3 top-28 z-30 mx-auto flex max-w-md flex-col gap-2" role="region" aria-label={t('friends.knock')}>
      {room.knocks.map((k) => (
        <KnsBanner
          key={k.id}
          tone="info"
          title={t('knock.request', { name: `${k.avatar} ${k.name}` })}
          action={
            <span className="flex gap-2">
              <KnsButton variant="primary" onClick={() => connection.send({ type: 'answerKnock', id: k.id, ok: true })}>
                {t('knock.admit')}
              </KnsButton>
              <KnsButton onClick={() => connection.send({ type: 'answerKnock', id: k.id, ok: false })}>{t('knock.deny')}</KnsButton>
            </span>
          }
        />
      ))}
    </div>
  );
  const voiceMenu = (inBar: boolean) => partyTalk ? null : <VoiceMenu voice={voice} state={voiceState} members={room.members} you={state.you} off={room.voiceOff === 'feature' ? 'public' : room.voiceOff} isHost={isHost} onAllow={(allowed) => connection.send({ type: 'setVoice', allowed })} onReport={(member) => connection.send({ type: 'reportVoice', member })} onRelease={(member) => connection.send({ type: 'releaseVoice', member })} inBar={inBar} />;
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
            pointers: {
              seat: session.yourSeat,
              hidden: seatMembers.flatMap((m, i) => (m && (m.voiceMuted || voiceState.silenced.includes(m.id)) ? [i] : [])),
              send: (focus) => connection.send({ type: 'tableFocus', zone: focus?.zone ?? null, at: focus?.at ?? null }),
              subscribe: connection.onTableFocus,
            },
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
            figures: seatMembers.map((m) => m?.figure ?? null),
            memberIds: seatMembers.map((m) => m?.id ?? null),
            crests: seatMembers.map((m) => m?.crest ?? null),
            frames: seatMembers.map((m) => m?.frame ?? null),
            invite: { code: room.code, link: `${window.location.origin}${window.location.pathname}${paths.room(room.code)}` },
            ...(loaded.info.takeBack ? { bar: <TakeBackBar session={session} /> } : {}),
            chat: (inBar: boolean) => (
              <>
                {voiceMenu(inBar)}
                <ReactionMenu inBar={inBar} onFigure={hasFigure()} peers={encounterPeers} onEncounter={(peer, kind) => connection.encounter('ask', peer, kind)} onReact={(emoji, clip) => connection.send(clip ? { type: 'react', emoji, clip } : { type: 'react', emoji })} onSay={(phrase) => connection.send({ type: 'say', phrase })} phrases={loaded.ui.phrases} />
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
        {knockBox}
        {encounterBox}
      </>
    );
  }

  if (room.match) {
    // Konsole (#672, P7): Warten auf die Turnier-Partie im Rahmen, Plätze wie `KnsSeatRow`.
    return (
      <>
        <ConsoleFrame tab="together">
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
              <KnsButton onClick={() => navigate(worldReturnOr(paths.tournament(room.match!.tournament)))}>{worldReturnOr('') ? '🏙️ Zurück in die Stadt' : `🏆 ${t('tournament.backToPage')}`}</KnsButton>
            )}
          </KnsPage>
        </ConsoleFrame>
        {errorBox}
        {banner}
      </>
    );
  }

  // Konsole (#642): eigene Lobby im Rahmen, Meldungen darunter.
  return (
    <ConsoleFrame tab="together">
      <ConsoleLobby room={room} state={state} connection={connection} isHost={isHost} onLeave={leave} voiceMenu={voiceMenu(false)} inviteOpen={invite} onInviteShown={inviteShown} />
      {toasts}
      {errorBox}
      {banner}
      {knockBox}
      {encounterBox}
    </ConsoleFrame>
  );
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
