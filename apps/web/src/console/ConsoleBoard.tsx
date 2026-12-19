import { SEEK_ANY, SEEK_MAX_GAMES, SEEK_MOODS, SEEK_SEATS, type SeekMood, type SeekNoteView, type SeekSeats } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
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
import { ConsoleFrame } from './ConsoleFrame';

const ALL = 'alle';

/**
 * Schwarzes Brett der Konsole (#643, U8), Muster „Liste mit Aktion“: der eigene Zettel oben (bzw. „Zettel
 * anheften“ als Fenster), dann Vorschlag, Filter und die Zettel der anderen. Verbindung und Aktionen kommen aus
 * `lib/board.ts`, Texte und Helfer aus `screens/Board.tsx`.
 */
export function ConsoleBoard() {
  const hidden = useBoardHidden();
  if (hidden) {
    return (
      <ConsoleFrame tab="together">
        <KnsPage title={t('console.board.title')}>
          <KnsEmpty
            icon="🙈"
            title={t('console.board.hidden')}
            action={
              <KnsButton variant="primary" onClick={() => setBoardHidden(false)}>
                {t('console.board.show')}
              </KnsButton>
            }
          />
        </KnsPage>
      </ConsoleFrame>
    );
  }
  return <BoardBody />;
}

function BoardBody() {
  const [state, actions] = useBoard();
  const now = useNow();
  const mine = state.notes.find((note) => note.mine) ?? null;
  const [writing, setWriting] = useState(false);
  const [gameFilter, setGameFilter] = useState(ALL);
  const [seatsFilter, setSeatsFilter] = useState<SeekSeats>('any');
  const [moodFilter, setMoodFilter] = useState<SeekMood | typeof ALL>(ALL);
  const others = state.notes.filter(
    (note) =>
      !note.mine &&
      (gameFilter === ALL || note.party !== undefined || note.games.includes(gameFilter) || note.games.includes(SEEK_ANY)) &&
      matchesSeats(note, seatsFilter) &&
      (moodFilter === ALL || note.mood === moodFilter),
  );

  return (
    <ConsoleFrame tab="together">
      <KnsPage
        title={t('console.board.title')}
        subtitle={t('console.board.subtitle')}
        actions={
          !mine && (
            <KnsButton variant="primary" disabled={state.status !== 'open'} data-kns-autofocus="" aria-haspopup="dialog" onClick={() => setWriting(true)}>
              📌 {t('console.board.post')}
            </KnsButton>
          )
        }
      >
        <div className="kns-board">
          {state.status !== 'open' && <KnsBanner>{state.status === 'offline' ? t('console.board.offline') : t('console.board.connecting')}</KnsBanner>}
          {state.error && <KnsBanner tone="danger">{ERRORS[state.error] ?? ERRORS.unknown}</KnsBanner>}

          {state.proposal && <Proposal state={state} now={now} onConfirm={actions.confirm} />}

          {mine && <MyNote note={mine} now={now} actions={actions} />}

          {state.push !== null && (
            <ConsolePush
              enabled={state.push}
              onEnable={actions.pushOn}
              onDisable={actions.pushOff}
              explain="Auch bei geschlossener App: eine Meldung, wenn jemand auf deinem Zettel „Bin dabei“ sagt, ein Vorschlag auf deine Zusage wartet oder dein Raum steht. Dein Zettel bleibt dann hängen, bis er abläuft. Die Meldung nennt keine Namen."
              note="Gilt nur für diesen Zettel und endet mit ihm."
            />
          )}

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

          <KnsSection title={t('console.board.notes', { n: others.length })}>
            <div className="kns-board-notes">
              {others.length === 0 ? (
                <KnsEmpty icon="📭" title={state.notes.some((note) => !note.mine) ? 'Kein Zettel passt zu deiner Auswahl.' : 'Gerade hängt kein Zettel.'} text={state.notes.some((note) => !note.mine) ? undefined : 'Hänge deinen auf – wer Lust hat, sagt „Bin dabei“.'} />
              ) : (
                <KnsList>
                  {others.map((note) => (
                    <NoteItem key={note.id} note={note} now={now} actions={actions} />
                  ))}
                </KnsList>
              )}
            </div>
          </KnsSection>
        </div>
      </KnsPage>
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
    </ConsoleFrame>
  );
}

function noteMeta(note: SeekNoteView, now: number): string {
  return `${MOODS[note.mood].emoji} ${MOODS[note.mood].label} · ${SEATS[note.seats]} · ${minutesLeft(note, now)}`;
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
      ? 'Wer Lust hat, tritt mit „Party beitreten“ deiner Party bei. Die Sprache bleibt im Ruhemodus, bis du ihn in der Party aufhebst.'
      : note.room !== undefined
      ? 'Wer Lust hat, kommt mit „Mitspielen“ direkt in deinen Raum. Der Zettel verschwindet, sobald die Runde voll ist oder startet.'
      : votes === 0
        ? 'Noch hat niemand „Bin dabei“ gesagt. Lass diese Seite offen – sobald genug Leute zusagen, fragt das Brett dich.'
        : `${votes} ${votes === 1 ? 'Person ist' : 'Personen sind'} dabei.`;
  return (
    <KnsSection title={`📌 ${t('console.board.mine')}`} hint={minutesLeft(note, now)}>
      <KnsInfoRow label={note.party !== undefined ? 'Deine Party' : note.room !== undefined ? 'Deine offene Runde' : 'Spiele'} value={note.party !== undefined ? 'Party sucht Mitglieder' : note.games.map(gameLabel).join(' · ')} />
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
        <p className="kns-board-text">Wie sollen dich die anderen nennen? Dein Name und dein Bild stehen auf dem Zettel.</p>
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
        <strong>{profile.name}</strong> – so stehst du auf dem Zettel. Er hängt 30 Minuten (du kannst ihn verlängern) und verschwindet, wenn du die Seite schließt.
      </p>
    </KnsDialog>
  );
}
