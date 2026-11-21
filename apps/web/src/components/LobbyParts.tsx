/* Bausteine der Lobby (#642): aus screens/Room.tsx herausgelöst, damit klassische Lobby und Konsole sie teilen. */
import { PlayerShield } from '@brett-und-blatt/ui';
import { BOT_LEVELS, teamsFor, type CustomCardCatalog } from '@brett-und-blatt/engine';
import { CARD_SET_GAMES, useActiveCardSet, useChangedCatalog } from '../lib/activeCardSet';
import { type LobbySeat, type MemberInfo } from '@brett-und-blatt/online';
import { useState } from 'react';
import { Button, Segmented } from './controls';
import { ProfileForm } from './OnlineParts';
import { t } from '../i18n';
import { levelLabel } from '../lib/format';
import { type RoomConnection } from '../lib/online';
import { type LoadedGame } from '../lib/registry';
import { type Profile } from '../lib/storage';
import { TeamChip } from './Teams';
import { botName } from '../lib/botPortraits';
import { seatIdentity } from '../lib/seatIdentity';

export function MemberRow({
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
  identity: { avatar: string; crest: string };
  isYou: boolean;
  isHost: boolean;
  isRoomHost: boolean;
  canEdit: boolean;
  onSave: (profile: Profile) => void;
  onKick: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const shieldLabel = t('crest.of', { name: member.name });
  const hasBadges = isRoomHost || Boolean(member.join) || Boolean(member.nameFixed) || !member.connected;
  return (
    <li className="space-y-2 rounded-xl bg-surface px-3 py-2">
      <div className="flex items-center gap-2.5 wide:gap-3">
        <span className="shrink-0 wide:hidden">
          <PlayerShield avatar={identity.avatar} crest={identity.crest} size={36} label={shieldLabel} />
        </span>
        <span className="hidden shrink-0 wide:block">
          <PlayerShield avatar={identity.avatar} crest={identity.crest} size={56} label={shieldLabel} />
        </span>
        <div className={`min-w-0 flex-1 ${member.connected ? '' : 'text-muted'}`}>
          <div className="wide:flex wide:flex-col wide:gap-1">
            <span className="break-words font-medium wide:text-base wide:font-semibold">
              {member.name}
              {isYou && ` (${t('online.you')})`}
            </span>
            {hasBadges && (
              <span className="inline wide:flex wide:flex-wrap wide:items-center wide:gap-1.5">
                {isRoomHost && (
                  <span className="ml-2 text-xs text-muted wide:ml-0 wide:inline-flex wide:items-center wide:rounded-full wide:border wide:border-line wide:bg-surface-2 wide:px-2 wide:py-0.5">
                    👑 {t('online.host')}
                  </span>
                )}
                {member.join && (
                  <span className="ml-2 text-xs text-muted wide:ml-0 wide:inline-flex wide:items-center wide:rounded-full wide:border wide:border-line wide:bg-surface-2 wide:px-2 wide:py-0.5">
                    🙋 {member.join === 'queued' ? t('join.queuedTag') : t('join.askingTag')}
                  </span>
                )}
                {member.nameFixed && (
                  <span
                    className="ml-1 text-xs wide:ml-0 wide:inline-flex wide:items-center wide:rounded-full wide:border wide:border-line wide:bg-surface-2 wide:px-2 wide:py-0.5"
                    title={t('online.nameFixed')}
                  >
                    🔒<span className="sr-only wide:not-sr-only wide:ml-1">{t('online.nameFixed')}</span>
                  </span>
                )}
                {!member.connected && (
                  <span className="ml-2 text-xs wide:ml-0 wide:inline-flex wide:items-center wide:rounded-full wide:border wide:border-line wide:bg-surface-2 wide:px-2 wide:py-0.5">
                    <span className="wide:hidden">· </span>
                    {t('online.offline')}
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
        {(canEdit && !editing) || (isHost && !isYou) ? (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {canEdit && !editing && (
              <Button
                variant="ghost"
                className="min-h-9 text-sm"
                aria-label={isYou ? t('online.editProfile') : t('online.editProfileFor', { name: member.name })}
                onClick={() => setEditing(true)}
              >
                ✏️ {t('online.editProfile')}
              </Button>
            )}
            {isHost && !isYou && (
              <Button variant="ghost" className="min-h-9 text-sm" onClick={onKick}>
                {t('online.kick')}
              </Button>
            )}
          </div>
        ) : null}
      </div>
      {editing && (
        <div className="space-y-2 border-t border-line pt-2">
          {!isYou && <p className="text-sm text-muted">{t('online.editProfileFor', { name: member.name })}</p>}
          <ProfileForm
            initial={{ name: member.name, avatar: member.avatar }}
            submitLabel={t('online.saveProfile')}
            onSave={(profile) => {
              onSave(profile);
              setEditing(false);
            }}
          />
          <Button variant="ghost" className="w-full" onClick={() => setEditing(false)}>
            {t('online.cancel')}
          </Button>
        </div>
      )}
    </li>
  );
}

export function SeatRow({
  teams,
  compact,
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
  /** Viele Plätze (Bingo bis 30): eine Zeile je Platz, Bot-Auswahl als Klappliste. */
  compact: boolean;
  seatCount: number;
  index: number;
  seat: LobbySeat;
  game: LoadedGame;
  teams: ReturnType<typeof teamsFor>;
  isHost: boolean;
  you: string | null;
  mySeat: number;
  member: MemberInfo | undefined;
  send: RoomConnection['send'];
}) {
  const { ui } = game;
  const mine = seat.kind === 'human' && seat.memberId === you;
  const shieldSize = compact ? 28 : 34;
  const identity =
    seat.kind === 'bot'
      ? seatIdentity({ index, kind: 'bot', gameId: game.info.id })
      : member
        ? seatIdentity({ index, kind: 'human', gameId: game.info.id, memberAvatar: member.avatar, memberCrest: member.crest })
        : null;
  return (
    <li className={`space-y-2 border shadow-sm ${compact ? 'rounded-xl px-3 py-1.5' : 'rounded-2xl p-3'} ${mine ? 'border-accent bg-accent/5' : 'border-line bg-surface'}`}>
      <div className={`flex items-center ${compact ? 'gap-2' : 'flex-wrap gap-3'}`}>
        <ui.SeatSymbol seat={index} seats={seatCount} className={`block flex-none ${compact ? 'size-6' : 'size-8'}`} />
        <span className="text-sm whitespace-nowrap text-muted">{ui.seatLabel(index, seatCount)}</span>
        {teams && seat.team !== undefined && (
          <TeamChip
            names={teams.names}
            team={seat.team}
            onSwitch={isHost || mine ? () => send({ type: 'setTeam', index, team: (seat.team! + 1) % teams.count }) : undefined}
          />
        )}
        <span className={`flex min-w-0 flex-1 items-center gap-2 font-medium`}>
          {seat.kind === 'bot' && identity ? (
            <>
              <PlayerShield avatar={identity.avatar} crest={identity.crest} size={shieldSize} label={t('crest.of', { name: botName(game.info.id) })} />
              {!compact && <span className="min-w-0 truncate">{botName(game.info.id)} · {levelLabel(seat.level)}</span>}
            </>
          ) : member && identity ? (
            <>
              <PlayerShield avatar={identity.avatar} crest={identity.crest} size={shieldSize} label={t('crest.of', { name: member.name })} />
              <span className="min-w-0 truncate">{member.name}</span>
            </>
          ) : (
            <span>{compact && isHost ? '' : t('online.seatOpen')}</span>
          )}
        </span>
        {seat.kind === 'human' && seat.memberId === null && (
          <Button variant={mySeat < 0 ? 'primary' : 'secondary'} className="min-h-9 text-sm" onClick={() => send({ type: 'takeSeat', index })}>
            {t('online.sitHere')}
          </Button>
        )}
        {mine && (
          <Button variant="ghost" className="min-h-9 text-sm" onClick={() => send({ type: 'leaveSeat' })}>
            {t('online.standUp')}
          </Button>
        )}
        {isHost && !mine && seat.kind === 'human' && seat.memberId !== null && (
          <Button variant="ghost" className="min-h-9 text-sm" aria-label={`${t('online.unseat')}: ${member?.name ?? ''}`} onClick={() => send({ type: 'unseat', index })}>
            {compact ? '✕' : t('online.unseat')}
          </Button>
        )}
        {compact && isHost && (seat.kind === 'bot' || seat.memberId === null) && (
          <select
            className="min-h-9 rounded-lg border border-line bg-bg px-2 text-sm"
            aria-label={`${ui.seatLabel(index, seatCount)}: ${t('online.seatOpen')} oder ${t('setup.bot')}`}
            value={seat.kind === 'bot' ? seat.level : 'open'}
            onChange={(event) => send({ type: 'setSeat', index, seat: event.target.value === 'open' ? 'open' : { bot: event.target.value as (typeof BOT_LEVELS)[number] } })}
          >
            <option value="open">{t('online.seatOpen')}</option>
            {BOT_LEVELS.map((level) => (
              <option key={level} value={level}>
                🤖 {levelLabel(level)}
              </option>
            ))}
          </select>
        )}
      </div>
      {!compact && isHost && (seat.kind === 'bot' || seat.memberId === null) && (
        <Segmented
          label={`${ui.seatLabel(index, seatCount)}: ${t('online.seatOpen')} oder ${t('setup.bot')}`}
          value={seat.kind === 'bot' ? seat.level : 'open'}
          choices={[{ value: 'open', label: t('online.seatOpen') }, ...BOT_LEVELS.map((level) => ({ value: level, label: `🤖 ${levelLabel(level)}` }))]}
          onChange={(value) => send({ type: 'setSeat', index, seat: value === 'open' ? 'open' : { bot: value as (typeof BOT_LEVELS)[number] } })}
        />
      )}
    </li>
  );
}

/** Die Option `customCardCatalog` steht im Raum als JSON-Text (#270). */
export function parseCatalogOption(value: unknown): CustomCardCatalog | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    return JSON.parse(value) as CustomCardCatalog;
  } catch {
    return undefined;
  }
}

/** Raumleitung: das aktive Kartenset aus der Bibliothek für diese Partie verwenden oder entfernen (#270). */
export function CardSetLobbyControl({ gameId, checksum, onSet }: { gameId: string; checksum: string | undefined; onSet: (catalog: CustomCardCatalog | null) => void }) {
  const set = useActiveCardSet();
  const changed = useChangedCatalog(gameId, set?.catalog);
  if (!CARD_SET_GAMES[gameId]) return null;
  if (checksum) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm">
        🎴 Eigenes Kartenset aktiv (Anki #{checksum}).
        <Button variant="ghost" onClick={() => onSet(null)}>
          Standardkarten verwenden
        </Button>
      </p>
    );
  }
  if (!set || !changed) return null;
  return (
    <Button variant="ghost" onClick={() => onSet(changed)}>
      🎴 Eigenes Kartenset „{set.name}“ verwenden
    </Button>
  );
}

