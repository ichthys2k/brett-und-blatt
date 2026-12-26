import { listingTime } from '@brett-und-blatt/online';
import { SEEK_ANY, SEEK_MAX_GAMES, SEEK_MOODS, SEEK_SEATS, type OpenRoomListing, type SeekMood, type SeekNoteView, type SeekSeats } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { ConsoleProfileForm } from './ConsoleProfileForm';
import { ConsolePush } from './ConsolePush';
import { t } from '../i18n';
import { useBoard, type BoardActions, type BoardState } from '../lib/board';
import { loadChoice, saveChoice, startingChoice } from '../lib/boardChoice';
import { setBoardHidden, useBoardHidden } from '../lib/boardPrefs';
import { useFavorites } from '../lib/favorites';
import { requestNotificationPermission } from '../lib/notifications';
import { saveOwnProfile } from '../lib/playerPass';
import { party } from '../lib/party';
import { navigate, paths } from '../lib/router';
import { storage, type Profile } from '../lib/storage';
import { BOARD_GAMES, ERRORS, MOODS, SEATS, gameLabel, matchesSeats, minutesLeft, useNow } from '../lib/boardText';
import { formatTimeAgo, openRoomSeatsText } from '../components/OpenRooms';
import { nowEntries, openRoomHref } from './openRooms';
import { useSectionFocus } from './useSectionFocus';

const ALL = 'alle';

export interface NowListProps {
  /** Offene und laufende Tische; `null`, solange die Liste noch kommt. */
  rooms: OpenRoomListing[] | null;
  now: number;
  /** Zeile über der Liste (Weg in die Stadt). */
  above?: ReactNode;
  /** Die Adresse meint die Gesuche (`#/brett`): dorthin rollen und den Fokus setzen. */
  focus: boolean;
}

/**
 * Die eine Liste auf „Jetzt“: offene Tische und Gesuche (#643, U8). Wer die Spielersuche ausgeblendet hat, sieht nur
 * die Tische und baut keine Verbindung zum Brett auf. Verbindung und Aktionen kommen aus `lib/board.ts`.
 */
export function ConsoleNowList(props: NowListProps) {
  const hidden = useBoardHidden();
  return hidden ? <TablesOnly {...props} /> : <TablesAndSeeks {...props} />;
}

function TablesOnly({ rooms, now, above, focus }: NowListProps) {
  const ref = useSectionFocus(focus, true);
  const entries = nowEntries(rooms ?? [], []);
  return (
    <div className="kns-board" ref={ref}>
      {above}
      <KnsSection title={t('console.now.tables')}>
        <div className="kns-board-notes" aria-live="polite">
          {entries.length === 0 ? (
            <KnsEmpty icon={rooms ? '🌙' : '⏳'} title={rooms ? t('console.now.empty') : t('online.connecting')} text={rooms ? t('console.online.emptyHint') : undefined} />
          ) : (
            <KnsList>
              {entries.map((entry) => entry.kind === 'table' && <TableItem key={entry.room.code} room={entry.room} now={now} />)}
            </KnsList>
          )}
        </div>
      </KnsSection>
      <KnsActionRow label={t('console.board.hidden')} action={t('console.board.show')} onAction={() => setBoardHidden(false)} />
    </div>
  );
}

function TablesAndSeeks({ rooms, now: roomNow, above, focus }: NowListProps) {
  const [state, actions] = useBoard();
  const now = useNow();
  const mine = state.notes.find((note) => note.mine) ?? null;
  const [writing, setWriting] = useState(false);
  const [gameFilter, setGameFilter] = useState(ALL);
  const [seatsFilter, setSeatsFilter] = useState<SeekSeats>('any');
  const [moodFilter, setMoodFilter] = useState<SeekMood | typeof ALL>(ALL);
  const ref = useSectionFocus(focus, state.status !== 'connecting');
  const others = state.notes.filter(
    (note) =>
      !note.mine &&
      (gameFilter === ALL || note.party !== undefined || note.games.includes(gameFilter) || note.games.includes(SEEK_ANY)) &&
      matchesSeats(note, seatsFilter) &&
      (moodFilter === ALL || note.mood === moodFilter),
  );
  const entries = nowEntries((rooms ?? []).filter((room) => gameFilter === ALL || room.gameId === gameFilter), others);
  const filteredOut = (rooms?.length ?? 0) > 0 || state.notes.some((note) => !note.mine);

  return (
    <div className="kns-board" ref={ref}>
      {state.status !== 'open' && <KnsBanner>{state.status === 'offline' ? t('console.board.offline') : t('console.board.connecting')}</KnsBanner>}
      {state.error && <KnsBanner tone="danger">{ERRORS[state.error] ?? ERRORS.unknown}</KnsBanner>}

      {state.proposal && <Proposal state={state} now={now} onConfirm={actions.confirm} />}

      {mine && <MyNote note={mine} now={now} actions={actions} />}

      {state.push !== null && (
        <ConsolePush
          enabled={state.push}
          onEnable={actions.pushOn}
          onDisable={actions.pushOff}
          explain="Auch bei geschlossener App: eine Meldung, wenn jemand auf dein Gesuch „Bin dabei“ sagt, ein Vorschlag auf deine Zusage wartet oder dein Tisch steht. Dein Gesuch bleibt dann stehen, bis es abläuft. Die Meldung nennt keine Namen."
          note="Gilt nur für dieses Gesuch und endet mit ihm."
        />
      )}

      {above}

      <KnsSection title={t('console.now.list', { n: entries.length })}>
        {!mine && (
          <div className="kns-board-buttons">
            <KnsButton variant="primary" disabled={state.status !== 'open'} aria-haspopup="dialog" onClick={() => setWriting(true)}>
              📌 {t('console.board.post')}
            </KnsButton>
          </div>
        )}
        <div className="kns-board-notes">
          {entries.length === 0 ? (
            <KnsEmpty
              icon={rooms ? '🌙' : '⏳'}
              title={!rooms ? t('online.connecting') : filteredOut ? t('console.now.noMatch') : t('console.now.empty')}
              text={rooms && !filteredOut ? t('console.now.emptyHint') : undefined}
            />
          ) : (
            <KnsList>
              {entries.map((entry) =>
                entry.kind === 'table' ? <TableItem key={entry.room.code} room={entry.room} now={roomNow} /> : <NoteItem key={entry.note.id} note={entry.note} now={now} actions={actions} />,
              )}
            </KnsList>
          )}
        </div>
      </KnsSection>

      <KnsSection title={t('console.board.filter')}>
        <KnsChoiceRow
          label={t('console.board.filterGame')}
          value={gameFilter}
          mode="dialog"
          onChange={setGameFilter}
          choices={[{ value: ALL, label: t('console.board.allGames') }, ...BOARD_GAMES.map((game) => ({ value: game.id, label: `${game.emoji} ${game.name}` }))]}
        />
        <KnsChoiceRow<SeekSeats> label={t('console.board.seats')} value={seatsFilter} onChange={setSeatsFilter} choices={SEEK_SEATS.map((value) => ({ value, label: value === 'any' ? 'alle' : SEATS[value] }))} />
        <KnsChoiceRow<SeekMood | typeof ALL>
          label={t('console.board.mood')}
          value={moodFilter}
          onChange={setMoodFilter}
          choices={[{ value: ALL, label: 'alle' }, ...SEEK_MOODS.map((value) => ({ value, label: `${MOODS[value].emoji} ${MOODS[value].label}` }))]}
        />
      </KnsSection>
      {writing && (
        <NewNoteDialog
          disabled={state.status !== 'open'}
          onClose={() => setWriting(false)}
          onPost={(input) => {
            actions.post(input);
            setWriting(false);
          }}
        />
      )}
      <KnsActionRow label={t('console.board.hideRow')} action={t('console.board.hide')} onAction={() => setBoardHidden(true)} />
    </div>
  );
}

/** Ein offener oder laufender Tisch in der Liste. */
function TableItem({ room, now }: { room: OpenRoomListing; now: number }) {
  const action = room.running ? t('join.watch') : t('home.openGames.join');
  const seats = openRoomSeatsText(room);
  const kind = room.running ? `👀 ${t('console.now.running')}` : `🚪 ${t('console.now.table')}`;
  return (
    <KnsListItem
      className="kns-now-table"
      focusId={`room:${room.code}`}
      leading={room.gameEmoji}
      title={room.gameName}
      meta={`${kind} · ${room.hostAvatar} ${room.hostName} · ${seats} · ${formatTimeAgo(listingTime(room), now)}`}
      trailing={action}
      label={`${kind}: ${room.gameName}, ${room.hostName}, ${seats}: ${action}`}
      href={openRoomHref(room)}
    />
  );
}

function noteMeta(note: SeekNoteView, now: number): string {
  return `📌 ${t('console.now.seek')} · ${MOODS[note.mood].emoji} ${MOODS[note.mood].label} · ${SEATS[note.seats]} · ${minutesLeft(note, now)}`;
}

function NoteItem({ note, now, actions }: { note: SeekNoteView; now: number; actions: BoardActions }) {
  const leading = (
    <span className="kns-board-avatar">
      <Avatar value={note.avatar} />
    </span>
  );
  if (note.party !== undefined) {
    return (
      <KnsListItem
        className="kns-now-seek"
        leading={leading}
        title={`${note.name} – ${t('console.board.partyLooking')}`}
        meta={noteMeta(note, now)}
        trailing={`👥 ${t('console.board.joinParty')}`}
        label={`${note.name}: ${t('console.board.joinParty')}`}
        onActivate={() => {
          party.join(note.party!);
          navigate(paths.party);
        }}
      />
    );
  }
  if (note.room !== undefined) {
    return (
      <KnsListItem
        className="kns-now-seek"
        leading={leading}
        title={`${note.name} – ${gameLabel(note.games[0]!)}`}
        meta={noteMeta(note, now)}
        trailing={`🚪 ${t('console.board.joinRoom')}`}
        label={`${note.name}, ${gameLabel(note.games[0]!)}: ${t('console.board.joinRoom')}`}
        href={paths.room(note.room)}
      />
    );
  }
  return (
    <KnsListItem
      className="kns-now-seek"
      leading={leading}
      title={note.name}
      meta={noteMeta(note, now)}
      actions={note.games.map((gameId) => {
        const joined = note.joined === gameId;
        const votes = note.votes[gameId] ?? 0;
        return (
          <KnsButton key={gameId} variant={joined ? 'primary' : 'secondary'} aria-pressed={joined} onClick={() => (joined ? actions.unjoin(note.id) : actions.join(note.id, gameId))}>
            👍 {gameId === SEEK_ANY ? 'Bin dabei' : gameLabel(gameId)}
            {votes > 0 ? ` (${votes})` : ''}
          </KnsButton>
        );
      })}
    />
  );
}

function MyNote({ note, now, actions }: { note: SeekNoteView; now: number; actions: BoardActions }) {
  const votes = Object.values(note.votes).reduce((sum, n) => sum + n, 0);
  const status =
    note.party !== undefined
      ? 'Wer Lust hat, tritt mit „Party beitreten“ deiner Party bei. Die Party bleibt ohne Sprache, auch nach dem Gesuch.'
      : note.room !== undefined
      ? 'Wer Lust hat, kommt mit „Mitspielen“ direkt an deinen Tisch. Das Gesuch verschwindet, sobald der Tisch voll ist oder die Partie startet.'
      : votes === 0
        ? 'Noch hat niemand „Bin dabei“ gesagt. Lass diese Seite offen – sobald genug Leute zusagen, wirst du gefragt.'
        : `${votes} ${votes === 1 ? 'Person ist' : 'Personen sind'} dabei.`;
  return (
    <KnsSection title={`📌 ${t('console.board.mine')}`} hint={minutesLeft(note, now)}>
      <KnsInfoRow label={note.party !== undefined ? 'Deine Party' : note.room !== undefined ? 'Dein offener Tisch' : 'Spiele'} value={note.party !== undefined ? 'Party sucht Mitglieder' : note.games.map(gameLabel).join(' · ')} />
      <KnsInfoRow label="Stimmung · Plätze" value={`${MOODS[note.mood].label} · ${SEATS[note.seats]}`} />
      <KnsInfoRow label="Stand" value={status} />
      <div className="kns-board-buttons">
        <KnsButton data-kns-autofocus="" onClick={actions.extend}>
          ⏳ Verlängern
        </KnsButton>
        <KnsButton variant="quiet" onClick={actions.withdraw}>
          Zurückziehen
        </KnsButton>
      </div>
    </KnsSection>
  );
}

function Proposal({ state, now, onConfirm }: { state: BoardState; now: number; onConfirm(noteId: string, ok: boolean): void }) {
  const proposal = state.proposal!;
  const seconds = Math.max(0, Math.ceil((proposal.deadline - now) / 1000));
  return (
    <KnsBanner
      tone="success"
      title={`🎲 ${gameLabel(proposal.gameId)} mit ${proposal.names.join(', ')} – Los geht’s?`}
      action={
        proposal.youConfirmed ? undefined : (
          <>
            <KnsButton variant="primary" data-bub-autofocus="" onClick={() => onConfirm(proposal.noteId, true)}>
              ✅ Ja, los!
            </KnsButton>
            <KnsButton variant="quiet" onClick={() => onConfirm(proposal.noteId, false)}>
              Lieber nicht
            </KnsButton>
          </>
        )
      }
    >
      <p>
        {proposal.confirmed} von {proposal.total} haben zugesagt · noch {seconds} s{proposal.youConfirmed ? ' · ✅ Du bist dabei – wir warten auf die anderen.' : ''}
      </p>
    </KnsBanner>
  );
}

function NewNoteDialog({ disabled, onClose, onPost }: { disabled: boolean; onClose(): void; onPost(input: { name: string; avatar: string; games: string[]; seats: string; mood: string }): void }) {
  const [profile, setProfile] = useState<Profile | null>(() => storage.loadProfile());
  const { favorites } = useFavorites();
  const [start] = useState(() => {
    const known = BOARD_GAMES.map((game) => game.id);
    return startingChoice(loadChoice(known), favorites, known);
  });
  const [picked, setPicked] = useState<string[]>(start.games);
  const [seats, setSeats] = useState<SeekSeats>(start.seats);
  const [mood, setMood] = useState<SeekMood>(start.mood);
  const addable = BOARD_GAMES.filter((game) => !picked.includes(game.id));

  if (!profile) {
    return (
      <KnsDialog title={t('console.board.post')} size="m" onClose={onClose}>
        <p className="kns-board-text">Wie sollen dich die anderen nennen? Dein Name und dein Bild stehen beim Gesuch.</p>
        <ConsoleProfileForm
          initial={null}
          submitLabel="Weiter"
          onSave={(next) => {
            saveOwnProfile(next);
            setProfile(next);
          }}
        />
      </KnsDialog>
    );
  }

  const post = () => {
    saveChoice({ games: picked, seats, mood });
    // Wer anheftet, will wissen, wenn jemand zusagt – auch wenn die Seite im Hintergrund liegt.
    void requestNotificationPermission();
    onPost({ name: profile.name, avatar: profile.avatar, games: picked, seats, mood });
  };

  return (
    <KnsDialog
      title={t('console.board.post')}
      size="m"
      onClose={onClose}
      actions={
        <>
          <KnsButton onClick={onClose}>{t('console.options.cancel')}</KnsButton>
          <KnsButton variant="primary" disabled={disabled} onClick={post}>
            📌 {t('console.board.postNow')}
          </KnsButton>
        </>
      }
    >
      <KnsSection title={`Worauf hast du Lust? (bis zu ${SEEK_MAX_GAMES} Spiele)`}>
        <div className="kns-board-picked">
          {picked.length === 0 && <span className="kns-board-text">Egal, überrascht mich</span>}
          {picked.map((id) => (
            <KnsButton key={id} variant="primary" aria-label={`${gameLabel(id)} entfernen`} onClick={() => setPicked(picked.filter((p) => p !== id))}>
              {gameLabel(id)} ✕
            </KnsButton>
          ))}
        </div>
        {picked.length < SEEK_MAX_GAMES && (
          <KnsChoiceRow label="Spiel hinzufügen" value="" mode="dialog" onChange={(id) => id && setPicked([...picked, id])} choices={[{ value: '', label: '…' }, ...addable.map((game) => ({ value: game.id, label: `${game.emoji} ${game.name}` }))]} />
        )}
      </KnsSection>
      <KnsSection>
        <KnsChoiceRow<SeekSeats> label="Wie viele?" value={seats} onChange={setSeats} choices={SEEK_SEATS.map((value) => ({ value, label: SEATS[value] }))} />
        <KnsChoiceRow<SeekMood> label="Stimmung" value={mood} onChange={setMood} choices={SEEK_MOODS.map((value) => ({ value, label: `${MOODS[value].emoji} ${MOODS[value].label}` }))} />
      </KnsSection>
      <p className="kns-board-text">
        <span aria-hidden="true">
          <Avatar value={profile.avatar} />{' '}
        </span>
        <strong>{profile.name}</strong> – so stehst du beim Gesuch. Es bleibt 30 Minuten (du kannst es verlängern) und verschwindet, wenn du die Seite schließt.
      </p>
    </KnsDialog>
  );
}
