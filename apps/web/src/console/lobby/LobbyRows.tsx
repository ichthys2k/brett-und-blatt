import { BOT_LEVELS, parsePlayerFigure, type CustomCardCatalog, type teamsFor } from '@brett-und-blatt/engine';
import { SEEK_MOODS, SEEK_SEATS, type LobbySeat, type MemberInfo, type SeekMood, type SeekSeats } from '@brett-und-blatt/online';
import { useMemberClip } from '../../lib/figureSignals';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsConfirm, KnsDialog, KnsListItem, KnsSection, PlayerFigure, PlayerPortrait } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../../i18n';
import { CARD_SET_GAMES, useActiveCardSet, useChangedCatalog } from '../../lib/activeCardSet';
import { postPartyNote, postRoomNote } from '../../lib/board';
import { party as partyService } from '../../lib/party';
import { botName } from '../../lib/botPortraits';
import { levelLabel } from '../../lib/format';
import type { RoomConnection } from '../../lib/online';
import type { LoadedGame } from '../../lib/registry';
import { seatIdentity } from '../../lib/seatIdentity';
import { storage, type Profile } from '../../lib/storage';
import { ConsoleProfileForm } from '../ConsoleProfileForm';
import { memberPictureUrl, useOwnPictureUrl } from '../../lib/profilePicture';

/*
 * Zeilen der Lobby in der Konsole (#642, Nachbau nach „kompletter Neubau“): Plätze, Mitglieder, Teams, eigenes
 * Kartenset und „Ans Schwarze Brett“ aus `Kns…`-Teilen statt `components/LobbyParts.tsx`, `Teams.tsx` und
 * `PinRoom.tsx`. Die Nachrichten an den Server sind dieselben wie in der klassischen Lobby.
 */

const TEAM_ICONS = ['☀️', '🌙', '🌿', '🔥'];
const teamLabel = (names: string[], team: number) => `${TEAM_ICONS[team] ?? '●'} ${names[team] ?? `Team ${team + 1}`}`;

type BotChoice = 'open' | (typeof BOT_LEVELS)[number];

/** Ein Platz: Symbol, wer sitzt, Team; Nebenknöpfe Hinsetzen/Aufstehen/Platz räumen, Team wechseln, Bot wählen. */
export function ConsoleSeatRow({
  teams,
  seatCount,
  index,
  seat,
  game,
  isHost,
  you,
  mySeat,
  member,
  send,
}: {
  teams: ReturnType<typeof teamsFor>;
  seatCount: number;
  index: number;
  seat: LobbySeat;
  game: LoadedGame;
  isHost: boolean;
  you: string | null;
  mySeat: number;
  member: MemberInfo | undefined;
  send: RoomConnection['send'];
}) {
  const [choosing, setChoosing] = useState(false);
  const { ui } = game;
  const mine = seat.kind === 'human' && seat.memberId === you;
  const seatLabel = ui.seatLabel(index, seatCount);
  const identity =
    seat.kind === 'bot'
      ? seatIdentity({ index, kind: 'bot', gameId: game.info.id, botId: seat.botId })
      : member
        ? seatIdentity({ index, kind: 'human', gameId: game.info.id, memberAvatar: member.avatar })
        : null;
  const ownPicture = useOwnPictureUrl(member?.avatar ?? '', mine && !!member);
  // Wählbare Bots (Schach-Gegner, Figuren des Märchenstammtischs) erscheinen mit eigenem Namen statt mit Stufe.
  const figures = game.module.bots.filter((b) => b.selectable);
  const figure = seat.kind === 'bot' && seat.botId ? figures.find((b) => b.id === seat.botId) : undefined;
  const who = figure ? figure.name : seat.kind === 'bot' ? `${botName(game.info.id)} · ${levelLabel(seat.level)}` : member ? member.name : t('online.seatOpen');
  const shieldName = figure ? figure.name : seat.kind === 'bot' ? botName(game.info.id) : (member?.name ?? '');
  const free = seat.kind === 'bot' || seat.memberId === null;
  const team = teams && seat.team !== undefined ? seat.team : null;
  const canSwitchTeam = team !== null && teams && (isHost || mine);
  const sitHere = seat.kind === 'human' && seat.memberId === null;
  // Leitungsplatz-Spiele (#2297): keine Computerspieler, und die Leitung steht nicht auf.
  const hostSeat = game.info.hostSeat === true;
  const offerBot = isHost && !hostSeat;
  return (
    <>
      <KnsListItem
        className={mine ? 'kns-match-mine' : undefined}
        leading={
          <span className="kns-seat-leading">
            <ui.SeatSymbol seat={index} seats={seatCount} className="kns-seat-symbol" />
            {identity && <PlayerPortrait avatar={identity.avatar} picture={ownPicture ?? (member ? memberPictureUrl(member.avatar, member.figure) : undefined)} size={36} label={t('picture.of', { name: shieldName })} />}
            {seat.kind === 'human' && <MemberFigure member={member} size={36} />}
          </span>
        }
        title={who}
        meta={[seatLabel, team !== null && teams ? teamLabel(teams.names, team) : ''].filter(Boolean).join(' · ')}
        onActivate={sitHere ? () => send({ type: 'takeSeat', index }) : offerBot && free ? () => setChoosing(true) : undefined}
        label={sitHere ? `${seatLabel}: ${t('online.sitHere')}` : offerBot && free ? `${seatLabel}: ${t('online.seatOpen')} oder ${t('setup.bot')}` : undefined}
        trailing={sitHere ? (mySeat < 0 ? `🪑 ${t('online.sitHere')}` : '🪑') : undefined}
        actions={
          <>
            {canSwitchTeam && (
              <KnsButton variant="quiet" aria-label={`${teamLabel(teams.names, team)} – ${t('online.teamSwitch')}`} onClick={() => send({ type: 'setTeam', index, team: (team + 1) % teams.count })}>
                ⇄
              </KnsButton>
            )}
            {mine && !(hostSeat && index === 0) && (
              <KnsButton variant="quiet" onClick={() => send({ type: 'leaveSeat' })}>
                {t('online.standUp')}
              </KnsButton>
            )}
            {isHost && !mine && seat.kind === 'human' && seat.memberId !== null && (
              <KnsButton variant="quiet" aria-label={`${t('online.unseat')}: ${member?.name ?? ''}`} onClick={() => send({ type: 'unseat', index })}>
                {t('online.unseat')}
              </KnsButton>
            )}
            {offerBot && sitHere && (
              <KnsButton variant="quiet" aria-label={`${seatLabel}: ${t('setup.bot')}`} onClick={() => setChoosing(true)}>
                🤖
              </KnsButton>
            )}
          </>
        }
      />
      {choosing && (
        <KnsDialog title={seatLabel} size="s" onClose={() => setChoosing(false)}>
          <KnsSection>
            {(['open', ...BOT_LEVELS] as BotChoice[]).map((value) => (
              <KnsActionRow
                key={value}
                label={value === 'open' ? t('online.seatOpen') : `🤖 ${levelLabel(value)}`}
                action={(seat.kind === 'bot' && !figure ? seat.level : seat.kind === 'bot' ? null : 'open') === value ? '✓' : t('console.lobby.pick')}
                variant={(seat.kind === 'bot' && !figure ? seat.level : seat.kind === 'bot' ? null : 'open') === value ? 'primary' : 'secondary'}
                onAction={() => {
                  send({ type: 'setSeat', index, seat: value === 'open' ? 'open' : { bot: value } });
                  setChoosing(false);
                }}
              />
            ))}
          </KnsSection>
          {figures.length > 0 && (
            <KnsSection title={t('online.figures')}>
              {figures.map((bot) => (
                <KnsActionRow
                  key={bot.id}
                  label={bot.name}
                  action={figure?.id === bot.id ? '✓' : t('console.lobby.pick')}
                  variant={figure?.id === bot.id ? 'primary' : 'secondary'}
                  onAction={() => {
                    send({ type: 'setSeat', index, seat: { bot: bot.levels?.includes('medium') === false ? (bot.levels[0] ?? 'medium') : 'medium', botId: bot.id } });
                    setChoosing(false);
                  }}
                />
              ))}
            </KnsSection>
          )}
        </KnsDialog>
      )}
    </>
  );
}

/** Wie viele besetzte Plätze je Team; meldet, wenn ein Team zu klein ist. */
export function ConsoleTeamSummary({ names, seats, minPerTeam = 1 }: { names: string[]; seats: LobbySeat[]; minPerTeam?: number }) {
  const sizes = names.map((_, team) => seats.filter((s) => s.team === team).length);
  const uneven = minPerTeam > 1 && sizes.some((n) => n < minPerTeam);
  const counts = names.map((_, team) => seats.filter((s) => s.team === team && (s.kind === 'bot' || s.memberId !== null)).length);
  return (
    <>
      <div className="kns-chip-row kns-team-row">
        {names.map((name, team) => (
          <span key={team} className={`kns-chip kns-team kns-team-${team}`}>
            {TEAM_ICONS[team]} {name}: <strong>{counts[team]}</strong>
          </span>
        ))}
      </div>
      {uneven && <KnsBanner tone="warning">{t('online.teamsUneven', { n: minPerTeam })}</KnsBanner>}
    </>
  );
}

/** Ein Mitglied des Raums: Wappen, Name, Kennzeichen; Nebenknöpfe Bearbeiten (Fenster) und Entfernen (Rückfrage). */
export function ConsoleMemberRow({
  member,
  identity,
  isYou,
  isHost,
  isRoomHost,
  canEdit,
  onSave,
  onKick,
}: {
  member: MemberInfo;
  identity: { avatar: string };
  isYou: boolean;
  isHost: boolean;
  isRoomHost: boolean;
  canEdit: boolean;
  onSave: (profile: Profile) => void;
  onKick: () => void;
}) {
  const ownPicture = useOwnPictureUrl(member.avatar, isYou);
  const [editing, setEditing] = useState(false);
  const [kicking, setKicking] = useState(false);
  const badges = [
    isRoomHost ? `👑 ${t('online.host')}` : '',
    member.join ? `🙋 ${member.join === 'queued' ? t('join.queuedTag') : t('join.askingTag')}` : '',
    member.nameFixed ? `🔒 ${t('online.nameFixed')}` : '',
    member.connected ? '' : t('online.offline'),
  ].filter(Boolean);
  return (
    <>
      <KnsListItem
        className={member.connected ? undefined : 'kns-member-away'}
        leading={
          <span className="kns-seat-leading">
            <PlayerPortrait avatar={identity.avatar} picture={ownPicture ?? memberPictureUrl(member.avatar, member.figure)} size={40} label={t('picture.of', { name: member.name })} />
            <MemberFigure member={member} size={40} />
          </span>
        }
        title={`${member.name}${isYou ? ` (${t('online.you')})` : ''}`}
        meta={badges.length > 0 ? badges.join(' · ') : undefined}
        actions={
          <>
            {canEdit && (
              <KnsButton variant="quiet" aria-label={isYou ? t('online.editProfile') : t('online.editProfileFor', { name: member.name })} onClick={() => setEditing(true)}>
                ✏️ {t('online.editProfile')}
              </KnsButton>
            )}
            {isHost && !isYou && (
              <KnsButton variant="quiet" onClick={() => setKicking(true)}>
                {t('online.kick')}
              </KnsButton>
            )}
          </>
        }
      />
      {editing && (
        <KnsDialog title={isYou ? t('online.editProfile') : t('online.editProfileFor', { name: member.name })} size="m" onClose={() => setEditing(false)}>
          <ConsoleProfileForm
            initial={{ name: member.name, avatar: member.avatar }}
            other={!isYou}
            submitLabel={t('online.saveProfile')}
            onSave={(profile) => {
              onSave(profile);
              setEditing(false);
            }}
          />
        </KnsDialog>
      )}
      {kicking && (
        <KnsConfirm
          title={t('online.kick')}
          text={t('online.kickConfirm', { name: member.name })}
          action={t('online.kick')}
          danger
          onCancel={() => setKicking(false)}
          onConfirm={() => {
            setKicking(false);
            onKick();
          }}
        />
      )}
    </>
  );
}

/** Raumleitung: das aktive Kartenset aus der Bibliothek verwenden oder wieder die Standardkarten (#270). */
export function ConsoleCardSetRow({ gameId, checksum, onSet }: { gameId: string; checksum: string | undefined; onSet: (catalog: CustomCardCatalog | null) => void }) {
  const set = useActiveCardSet();
  const changed = useChangedCatalog(gameId, set?.catalog);
  if (!CARD_SET_GAMES[gameId]) return null;
  if (checksum) return <KnsActionRow label={`🎴 ${t('console.lobby.cardSetActive', { checksum })}`} action={t('console.lobby.cardSetDefault')} onAction={() => onSet(null)} />;
  if (!set || !changed) return null;
  return <KnsActionRow label={`🎴 ${t('console.lobby.cardSetUse', { name: set.name })}`} action={t('console.lobby.cardSetUseAction')} onAction={() => onSet(changed)} />;
}

const MOODS: Record<SeekMood, string> = { relaxed: '😌 Locker', serious: '🎯 Ernst', kids: '🧒 Mit Kindern', learning: '📚 Lernen' };
const SEATS: Record<SeekSeats, string> = { any: 'egal', '2': 'zu zweit', '3-4': '3 bis 4', '5+': '5 oder mehr' };
const PIN_ERRORS: Record<string, string> = {
  room: 'Der Tisch steht gerade nicht in „Offene Tische“ – er muss öffentlich sein und freie Plätze haben.',
  party: 'Das geht nur, wenn du die Party leitest und noch Plätze frei sind.',
  rate: 'Bitte einen Moment warten und noch einmal versuchen.',
  name: 'Dein Name passt nicht – bitte ändere ihn in deinem Profil.',
  offline: 'Der Spieleserver antwortet gerade nicht.',
};

/** Die eigene offene Runde als Zettel „Mitspieler gesucht“ ans Schwarze Brett hängen (#65). */
export function ConsolePinRoomRow({ code, kind = 'room' }: { code: string; /** `party`: „Party sucht Mitglieder“ statt „Mitspieler gesucht“. */ kind?: 'room' | 'party' }) {
  const party = kind === 'party';
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<SeekMood>('relaxed');
  const [seats, setSeats] = useState<SeekSeats>('any');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | string>('idle');
  if (state === 'done') return <KnsActionRow label={party ? '📌 Gesuch für deine Party aufgegeben – 30 Minuten. Die Party bleibt ohne Sprache.' : '📌 Gesuch aufgegeben – 30 Minuten oder bis der Tisch voll ist.'} action="✓" disabled onAction={() => undefined} />;
  return (
    <>
      <KnsActionRow
        label="📌 Gesuch aufgeben"
        hint={party ? 'Party sucht Mitglieder – für alle sichtbar. Die Party bleibt danach für immer ohne Sprache.' : 'Mitspieler gesucht – für alle sichtbar, bis der Tisch voll ist.'}
        action="📌"
        onAction={() => setOpen(true)}
      />
      {open && (
        <KnsDialog
          title={party ? 'Party sucht Mitglieder' : 'Mitspieler gesucht'}
          size="s"
          onClose={() => setOpen(false)}
          actions={
            <KnsButton
              variant="primary"
              disabled={state === 'busy'}
              onClick={async () => {
                setState('busy');
                const profile = storage.loadProfile();
                const note = { name: profile?.name ?? 'Gast', avatar: profile?.avatar ?? '🦊', code, seats, mood };
                const result = await (party ? postPartyNote({ ...note, key: partyService.memberKey() }) : postRoomNote(note));
                setState(result === 'ok' ? 'done' : result);
                if (result === 'ok') setOpen(false);
              }}
            >
              📌 Anheften
            </KnsButton>
          }
        >
          {party && <KnsBanner tone="warning">Mit dem Anheften wird die Party dauerhaft still: Niemand kann darin mehr sprechen, auch nicht nach dem Abnehmen des Gesuchs.</KnsBanner>}
          <KnsSection>
            <KnsChoiceRow<SeekSeats> label="Wie viele?" value={seats} onChange={setSeats} choices={SEEK_SEATS.map((value) => ({ value, label: SEATS[value] }))} />
            <KnsChoiceRow<SeekMood> label="Stimmung" value={mood} onChange={setMood} choices={SEEK_MOODS.map((value) => ({ value, label: MOODS[value] }))} />
          </KnsSection>
          {state !== 'idle' && state !== 'busy' && <KnsBanner tone="danger">{PIN_ERRORS[state] ?? 'Das hat nicht geklappt.'}</KnsBanner>}
        </KnsDialog>
      )}
    </>
  );
}

/** Spielfigur eines Mitglieds (#1587), nur wenn es sie im Raum zeigen will; der Server hat die Beschreibung schon geprüft. */
function MemberFigure({ member, size }: { member: MemberInfo | undefined; size: number }) {
  const spec = member?.figure ? parsePlayerFigure(member.figure) : null;
  const reaction = useMemberClip(member?.id);
  // Nur mit „im Raum zeigen“: Wer die Figur bloß als Profilbild gewählt hat, ist mit dem Bild schon gezeigt.
  if (!spec?.inRoom || !member) return null;
  // Eine Reaktion aus dem Rad (#1585) spielt kurz an der Figur des Absenders; danach steht sie wieder.
  return <PlayerFigure spec={spec} view="square" size={size} clip={reaction?.clip ?? 'stehen'} play={reaction?.play} idle={!reaction} label={t('figure.of', { name: member.name })} className="kns-member-figure" />;
}
