import { CircleGroups } from './gruppen/CircleGroups';
import { groupsKnownHere } from '../lib/workGroups';
import { baseGameId, needsPrivateTable, resolveOptions, timePresetsOf, type AnyGameModule, type Options, type TimePresetId, ownWordsCount, ruleBadges } from '@brett-und-blatt/engine';
import { MAX_SEATS, type RoomMessage } from '@brett-und-blatt/online';
import {
  KnsActionRow,
  KnsBanner,
  KnsButton,
  KnsChoiceRow,
  KnsCode,
  KnsDialog,
  KnsGrid,
  KnsInfoRow,
  KnsList,
  KnsSection,
  KnsStepperRow,
  KnsTile,
  KnsToggleRow,
  OwnContentLockContext,
  OwnWordsField,
  RuleBadges,
} from '@brett-und-blatt/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { countdownLeft } from '../lib/partyLobby';
import { canFillWithBots, fillWithBotsAndStart } from '../lib/botFill';
import { QuizToggle } from './QuizToggle';
import { RoundsRow, RulePackRow } from './RulePackRow';

/**
 * Die Optionen für `SetupExtra` in der Lobby: wie `resolveOptions`, aber geheime Optionen (#793) behalten ihre Kurzform vom Server
 * (Name und Anzahl des Lernstoffs), damit die Auswahl zeigen kann, was gerade spielt.
 */
function withRedacted(module: AnyGameModule, options: Options): Options {
  const resolved = resolveOptions(module, options);
  for (const spec of module.options) if (spec.redact && typeof options[spec.id] === 'string') resolved[spec.id] = options[spec.id]!;
  return resolved;
}
import { ConsoleCustomCards } from './lobby/ConsoleCustomCards';
import { parseCatalogOption } from '../components/LobbyParts';
import { ConsoleCardSetRow, ConsoleMemberRow, ConsolePinRoomRow, ConsoleSeatRow, ConsoleTeamSummary } from './lobby/LobbyRows';
import { ConsolePush } from './ConsolePush';
import { InviteBlock } from './InviteBlock';
import { InviteFriends } from './InviteFriends';
import { t } from '../i18n';
import { describeTime } from '../lib/format';
import { useActiveLook } from '../lib/look';
import type { RoomConnection, RoomState } from '../lib/online';
import { saveOwnProfile } from '../lib/playerPass';
import { games } from '../lib/registry';
import { GAME_SERVER as BOARD_SERVER } from '../lib/server';
import { seatIdentity } from '../lib/seatIdentity';
import { useLobby } from '../lib/useLobby';
import { playerCountText, tileArtUrl } from './GameTile';

const TIME_PRESETS: TimePresetId[] = ['relaxed', 'normal', 'fast'];
const onlineGames = games.filter((info) => info.players.max >= 2);

type MessageKey = Parameters<typeof t>[0];

/**
 * Lobby eines Raums in der Konsole (#642, U7), Muster „Detail“: links Raumcode, Spiel und Einladen, rechts
 * „Partie starten“, Spiel, Plätze, Regeln, Zeit, Raum und Mitglieder. Logik in `lib/useLobby.ts`; Platz- und
 * Mitgliedszeilen, Teams, Kartenset und „Ans Schwarze Brett“ sind seit dem Neubau Konsolen-Teile
 * (`console/lobby/LobbyRows.tsx`).
 */
export function ConsoleLobby({
  room,
  state,
  connection,
  isHost,
  onLeave,
  voiceMenu,
  inviteOpen = false,
  onInviteShown,
}: {
  room: RoomMessage;
  state: RoomState;
  connection: RoomConnection;
  isHost: boolean;
  onLeave: () => void;
  voiceMenu?: ReactNode;
  /** Frisch von der Spielseite eröffnet: die Einladung gleich zeigen. */
  inviteOpen?: boolean;
  onInviteShown?: () => void;
}) {
  const l = useLobby(room, state, connection, isHost);
  const { lobby, game, teams, send } = l;
  const look = useActiveLook();
  const [dialog, setDialog] = useState<null | 'invite' | 'game'>(null);
  useEffect(() => {
    if (!inviteOpen) return;
    setDialog('invite');
    onInviteShown?.();
  }, [inviteOpen, onInviteShown]);
  const crest = game ? tileArtUrl(look, game.info.id) : undefined;
  // Eigene Texte, getippte Antworten und eigener Lernstoff gehen nur an privaten Tischen (mitgelieferter Stoff überall); der Server sagt, ob das hier so ist.
  const noOwnTexts = room.noOwnTexts;
  const needsPrivate = game !== null && game !== undefined && (needsPrivateTable(game.module, lobby.options, room.officialLearn) || Boolean(l.checksum));
  const gameChoices = noOwnTexts === 'always' ? onlineGames.filter((info) => !info.freeText && !info.hostSeat) : onlineGames;
  const choiceMeta = (info: (typeof onlineGames)[number]) => (lobby.isPublic && (info.freeText || info.hostSeat) ? `${playerCountText(info)} · nur privat` : playerCountText(info));
  const seatRange = game ? { min: game.info.players.min, max: Math.min(game.info.players.max, MAX_SEATS) } : null;
  const visibleOptions = game
    ? game.module.options
        .filter((spec) => !spec.hidden && (!isHost || !spec.customUi))
        .filter((spec) => !spec.when || Object.entries(spec.when).every(([id, values]) => values.includes(lobby.options[id] ?? '')))
    : [];

  return (
    <div className="kns-lobby">
      <section className="kns-lobby-info" aria-label={t('online.room')}>
        <KnsCode value={room.code} label={t('online.room')} copy={false} />
        <p className="kns-lobby-badges">
          <span>{lobby.isPublic ? `🌐 ${t('online.badge.public')}` : `🔒 ${t('online.badge.private')}`}</span>
          {l.checksum && (
            <KnsButton variant="quiet" onClick={() => l.setShowCustomCards(true)}>
              ✨ Anki #{l.checksum}
            </KnsButton>
          )}
        </p>
        {voiceMenu && <div className="kns-lobby-voice">{voiceMenu}</div>}
        {game ? (
          <div className="kns-lobby-game">
            <span className="kns-lobby-art" aria-hidden="true">
              {crest ? <img src={crest} alt="" decoding="async" /> : game.info.emoji}
            </span>
            <div>
              <p className="kns-lobby-game-name">{game.info.name}</p>
              <p className="kns-lobby-meta">{playerCountText(game.info)}</p>
            </div>
          </div>
        ) : (
          <p className="kns-lobby-meta">{t('online.noGame')}</p>
        )}
        <div className="kns-lobby-buttons">
          <KnsButton aria-haspopup="dialog" onClick={() => setDialog('invite')}>
            📨 {t('console.lobby.invite')}
          </KnsButton>
          {isHost && (
            <KnsButton title={t('display.party.openHint')} onClick={() => window.open(l.partyLink, 'bub-beamer', 'popup,width=1280,height=720')}>
              📺 {t('display.party.open')}
            </KnsButton>
          )}
          <KnsButton variant="quiet" onClick={onLeave}>
            ← {t('online.leave')}
          </KnsButton>
        </div>
      </section>

      <div className="kns-lobby-main">
        <LobbyCountdown startsAt={room.startsAt} serverOffset={state.serverOffset ?? 0} />
        {isHost ? (
          <div className="kns-lobby-start">
            <KnsButton variant="primary" size="l" disabled={!l.ready} data-kns-autofocus="" data-kns-id="lobby:start" onClick={() => send({ type: 'start' })}>
              ▶ {t('online.start')}
            </KnsButton>
            {canFillWithBots(isHost, game?.info, game?.module.bots.length ?? 0, l) && (
              <KnsButton size="l" data-kns-id="lobby:bots" onClick={() => fillWithBotsAndStart(lobby.seats, send)}>
                🤖 {t('console.lobby.botsStart')}
              </KnsButton>
            )}
            {game && l.humansMissing > 0 && <p className="kns-lobby-meta">{t('setup.needHumans', { n: game.info.minHumans ?? 1 })}</p>}
            {l.ready && l.openSeats > 0 && <p className="kns-lobby-meta">{t('online.openSeatsDropped', { n: l.openSeats })}</p>}
          </div>
        ) : (
          <KnsBanner>{t('online.startHint')}</KnsBanner>
        )}

        <KnsSection title={t('online.game')}>
          {isHost ? (
            <KnsActionRow label={game ? game.info.name : t('online.noGame')} action={t('console.lobby.chooseGame')} onAction={() => setDialog('game')} />
          ) : (
            <KnsInfoRow label={t('online.game')} value={game ? game.info.name : t('online.noGame')} />
          )}
        </KnsSection>
        {isHost && lobby.gameId && !noOwnTexts && (
          <KnsSection>
            <ConsoleCardSetRow gameId={lobby.gameId} checksum={l.checksum || undefined} onSet={(catalog) => send({ type: 'setCustomCardCatalog', catalog })} />
          </KnsSection>
        )}

        {game && seatRange && (
          <KnsSection title={t('online.seats')}>
            {isHost && seatRange.min < seatRange.max && (
              <KnsStepperRow label={t('setup.playerCount')} value={lobby.seats.length} min={seatRange.min} max={seatRange.max} onChange={(count) => send({ type: 'setSeatCount', count })} />
            )}
            {l.canFillSeats && <KnsActionRow label={t('online.fillSeats', { n: l.unseatedConnected })} action="🪑" onAction={() => send({ type: 'fillSeats' })} />}
            {isHost && teams && <KnsActionRow label={t('online.shuffleTeams')} action="🔀" onAction={() => send({ type: 'shuffleTeams' })} />}
            {teams && <ConsoleTeamSummary names={teams.names} seats={lobby.seats} minPerTeam={teams.minPerTeam} />}
            <div className="kns-tournament-list">
              <KnsList>
                {lobby.seats.map((seat, index) => (
                  <ConsoleSeatRow
                    key={index}
                    teams={teams}
                    seatCount={lobby.seats.length}
                    index={index}
                    seat={seat}
                    game={game}
                    isHost={isHost}
                    you={state.you}
                    mySeat={l.mySeat}
                    member={seat.kind === 'human' ? l.memberName(seat.memberId) : undefined}
                    send={send}
                  />
                ))}
              </KnsList>
            </div>
          </KnsSection>
        )}

        {game?.info.series && !game.info.joinMidGame && !room.match && (
          <KnsSection title={t('series.rounds')} hint={t('series.hint')}>
            {isHost ? (
              <RoundsRow value={lobby.rounds ?? 1} onChange={(rounds) => send({ type: 'setRounds', rounds })} />
            ) : (
              <KnsInfoRow label={t('series.rounds')} value={(lobby.rounds ?? 1) === 1 ? t('series.one') : t('series.n', { n: lobby.rounds! })} />
            )}
          </KnsSection>
        )}

        {game && (visibleOptions.length > 0 || isHost) && (
          <KnsSection title={t('setup.rules')}>
            {isHost && lobby.gameId && <QuizToggle gameId={lobby.gameId} onSwitch={(gameId) => send({ type: 'setGame', gameId })} />}
            {isHost && <RulePackRow module={game.module} options={lobby.options} onApply={(changes) => Object.entries(changes).forEach(([id, value]) => send({ type: 'setOption', id, value }))} />}
            <RuleBadges badges={ruleBadges(game.module, lobby.options)} />
            {visibleOptions.map((spec) => {
              const value = String(lobby.options[spec.id] ?? spec.default);
              if (isHost && spec.privateOnly && noOwnTexts) {
                return <KnsInfoRow key={spec.id} label={spec.label} hint="Weitere Auswahl nur an privaten Tischen." value={spec.choices.find((choice) => String(choice.value) === value)?.label ?? value} />;
              }
              return isHost ? (
                <KnsChoiceRow
                  key={spec.id}
                  label={spec.label}
                  value={value}
                  choices={spec.choices.map((choice) => ({ value: String(choice.value), label: choice.label }))}
                  onChange={(next) => send({ type: 'setOption', id: spec.id, value: spec.choices.find((choice) => String(choice.value) === next)?.value ?? next })}
                />
              ) : (
                <KnsInfoRow key={spec.id} label={spec.label} value={spec.choices.find((choice) => String(choice.value) === value)?.label ?? value} />
              );
            })}
            {isHost && game.ui.SetupExtra && game.module.options.some((spec) => ((spec.id === 'pack' || spec.id === 'lern' || spec.id === 'fragen') && spec.hidden) || spec.customUi) && (
              <div className="kns-lobby-embed">
                <OwnContentLockContext.Provider value={Boolean(noOwnTexts)}>
                  <game.ui.SetupExtra options={withRedacted(game.module, lobby.options)} seats={lobby.seats.length} setOption={(id, value) => send({ type: 'setOption', id, value })} />
                </OwnContentLockContext.Provider>
              </div>
            )}
            {game.module.options
              .filter((spec) => spec.words && (!spec.when || Object.entries(spec.when).every(([id, values]) => values.includes(lobby.options[id] ?? ''))))
              .map((spec) => {
                const count = ownWordsCount(lobby.options[spec.id], spec.words!);
                if (!isHost) return count > 0 ? <KnsInfoRow key={spec.id} label={spec.label} value={`${count} von der Tischleitung`} /> : null;
                if (noOwnTexts) return <KnsInfoRow key={spec.id} label={spec.label} value="Nur an privaten Tischen" />;
                return <OwnWordsField key={`${lobby.gameId}-${spec.id}`} spec={spec} value={String(lobby.options[spec.id] ?? '')} onChange={(value) => send({ type: 'setOption', id: spec.id, value })} />;
              })}
            {!isHost && typeof lobby.options.pack === 'string' && lobby.options.pack !== '' && <KnsInfoRow label="📚" value="Eigenes Paket der Tischleitung" />}
          </KnsSection>
        )}

        {game && (
          <KnsSection title={t('setup.time')}>
            {isHost ? (
              <KnsChoiceRow<TimePresetId>
                label={t('setup.time')}
                hint={describeTime(timePresetsOf(game.module, lobby.options)[lobby.time])}
                value={lobby.time}
                choices={TIME_PRESETS.map((preset) => ({ value: preset, label: t(`time.${preset}` as MessageKey) }))}
                onChange={(time) => send({ type: 'setTime', time })}
              />
            ) : (
              <KnsInfoRow label={t('setup.time')} value={`${t(`time.${lobby.time}` as MessageKey)} · ${describeTime(timePresetsOf(game.module, lobby.options)[lobby.time])}`} />
            )}
          </KnsSection>
        )}

        {isHost && (
          <KnsSection title={t('console.lobby.room')}>
            {!lobby.isPublic && needsPrivate && !game?.info.hostSeat && (
              <KnsInfoRow
                label={t('online.publicListing')}
                hint={game?.info.freeText ? 'Bei diesem Spiel schreibt ihr eigene Texte, die alle am Tisch lesen. Deshalb bleibt der Tisch privat.' : 'Eigene Texte, eigene Inhalte und getippte Antworten gehen nur an privaten Tischen. Nimm sie heraus, dann kann der Tisch öffentlich werden.'}
                value="Nur privat"
              />
            )}
            {!game?.info.hostSeat && (lobby.isPublic || !needsPrivate) && <KnsToggleRow label={t('online.publicListing')} hint={t('online.publicListingHint')} checked={lobby.isPublic} onChange={(isPublic) => send({ type: 'setPublic', isPublic })} />}
            <KnsToggleRow label={t('join.allow')} hint={t('join.allowHint')} checked={lobby.acceptRequests ?? lobby.isPublic} onChange={(allowed) => send({ type: 'setAcceptRequests', allowed })} />
            <KnsToggleRow label={t('online.namesLocked')} hint={t('online.namesLockedHint')} checked={lobby.namesLocked ?? false} onChange={(locked) => send({ type: 'setNamesLocked', locked })} />
            {!room.match && <KnsToggleRow label={t('online.takeBack')} hint={t('online.takeBackHint')} checked={lobby.takeBack ?? true} onChange={(allowed) => send({ type: 'setTakeBack', allowed })} />}
            {lobby.isPublic && lobby.gameId && BOARD_SERVER && (
              <ConsolePinRoomRow code={room.code} />
            )}
          </KnsSection>
        )}

        {room.correspondence && state.push !== null && (
          <ConsolePush enabled={state.push} onEnable={(message) => connection.send(message)} onDisable={() => connection.send({ type: 'pushUnsubscribe' })} />
        )}

        {!lobby.isPublic && !room.match && groupsKnownHere() && <CircleGroups at={{ circle: 'room', code: room.code }} title="Gruppen im Aufbauspiel" />}

        <KnsSection title={t('online.members')} hint={!isHost && lobby.namesLocked ? t('online.namesLockedNotice') : undefined}>
          <div className="kns-tournament-list">
          <KnsList>
            {room.members.map((member, memberIndex) => {
              const seatIndex = lobby.seats.findIndex((seat) => seat.kind === 'human' && seat.memberId === member.id);
              const identity = seatIdentity({ index: seatIndex >= 0 ? seatIndex : memberIndex, kind: 'human', gameId: lobby.gameId ?? '', memberAvatar: member.avatar });
              return (
                <ConsoleMemberRow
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
                  onKick={() => send({ type: 'kick', memberId: member.id })}
                />
              );
            })}
          </KnsList>
          </div>
        </KnsSection>
      </div>

      {dialog === 'invite' && (
        <KnsDialog title={t('console.lobby.invite')} size="m" onClose={() => setDialog(null)}>
          <div className="kns-lobby-invite">
            <InviteBlock code={room.code} codeLabel={t('online.room')} link={l.link} shareText={t('online.shareText', { code: room.code })} />
            <InviteFriends code={room.code} gameId={lobby.gameId ?? undefined} />
            <KnsSection title={t('display.open')} hint={t('display.openHint')}>
              <KnsActionRow label={t('display.open')} action="📺" onAction={() => window.open(l.displayLink, '_blank', 'noopener')} />
              <KnsActionRow label={t('display.copyLink')} action="🔗" onAction={() => void navigator.clipboard?.writeText(l.displayLink).catch(() => undefined)} />
              {(room.displays ?? 0) > 0 && <KnsInfoRow label={t('display.connected', { n: room.displays ?? 0 })} value="📺" />}
            </KnsSection>
          </div>
        </KnsDialog>
      )}

      {dialog === 'game' && (
        <KnsDialog title={t('console.lobby.chooseGame')} size="l" onClose={() => setDialog(null)}>
          <KnsGrid label={t('console.lobby.chooseGame')}>
            {gameChoices.map((info) => (
              <li key={info.id}>
                <KnsTile
                  onActivate={() => {
                    send({ type: 'setGame', gameId: info.id });
                    setDialog(null);
                  }}
                  art={tileArtUrl(look, info.id) ? <img src={tileArtUrl(look, info.id)} alt="" loading="lazy" decoding="async" /> : info.emoji}
                  title={info.name}
                  meta={choiceMeta(info)}
                  mark={info.id === baseGameId(lobby.gameId ?? '') ? '✓' : undefined}
                  aria-pressed={info.id === baseGameId(lobby.gameId ?? '')}
                  aria-label={`${info.name}, ${choiceMeta(info)}`}
                  data-bub-autofocus={info.id === baseGameId(lobby.gameId ?? '') ? '' : undefined}
                />
              </li>
            ))}
          </KnsGrid>
        </KnsDialog>
      )}

      {l.showCustomCards && l.checksum && <ConsoleCustomCards checksum={l.checksum} catalog={parseCatalogOption(lobby.options?.customCardCatalog)} onClose={() => l.setShowCustomCards(false)} />}
    </div>
  );
}

/** Countdown der Party-Lobby (#1399) auch auf dem eigenen Gerät: „Gleich geht’s los: 3“. */
function LobbyCountdown({ startsAt, serverOffset }: { startsAt: number | undefined; serverOffset: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startsAt === undefined) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [startsAt]);
  const left = countdownLeft(startsAt, serverOffset, now);
  if (left === null) return null;
  return (
    <div role="status" aria-live="polite">
      <KnsBanner>⏱ {left > 0 ? t('console.lobby.countdown', { n: left }) : t('display.party.go')}</KnsBanner>
    </div>
  );
}
