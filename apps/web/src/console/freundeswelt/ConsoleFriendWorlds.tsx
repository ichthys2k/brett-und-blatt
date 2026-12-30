import { FRIENDS_MAX, type FriendView } from '@brett-und-blatt/werkort/friends';
import { KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow, askConfirm } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useFeature } from '../../lib/features';
import { createFriendWorld, friendInviteCode, friendViewIn, friendWorldAction, friendWorldIds, friendWorldKey, joinFriendWorld, leaveFriendWorld, pullFriendWorlds } from '../../lib/friendWorlds';
import { saveOwnProfile } from '../../lib/playerPass';
import { pageAddress, paths } from '../../lib/router';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleProfileForm } from '../ConsoleProfileForm';
import { ConsoleLoading } from '../ConsoleState';
import { LinkDialog } from '../LinkDialog';
import { FriendLead } from '../stadtwelt/CityLead';

/* Private Welten mit Freunden (#2577, Schalter `freundeswelt`): anlegen, einladen, beitreten, losbauen, leiten, verlassen. */

/** `lost`: Der Server war nicht zu erreichen. `out`: herausgenommen, oder die Welt gibt es nicht mehr. */
type Shown = FriendView | 'lost' | 'out' | null;

const JOIN_ERRORS = {
  code: 'Das ist kein Einladungslink für eine private Welt.',
  full: `Diese Welt ist voll. Mehr als ${FRIENDS_MAX} Personen passen nicht hinein.`,
  expired: 'Dieser Einladungslink gilt nicht mehr. Lass dir einen neuen geben.',
  offline: 'Der Spieleserver ist gerade nicht zu erreichen. Versuche es gleich noch einmal.',
} as const;
const OFFLINE = JOIN_ERRORS.offline;
const list = new Intl.ListFormat('de', { type: 'conjunction' });

export function ConsoleFriendWorlds({ invite }: { invite?: string | undefined }) {
  const on = useFeature('freundeswelt');
  const [profile, setProfile] = useState(() => storage.loadProfile());
  const [ids, setIds] = useState(friendWorldIds);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const [pasted, setPasted] = useState('');
  const name = profile?.name.trim() ?? '';

  // Ein zweites Gerät desselben Passes kennt die Welten erst nach dem Abgleich.
  useEffect(() => void pullFriendWorlds().then(() => setIds(friendWorldIds())), []);

  const run = async (what: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    setError(await what());
    setIds(friendWorldIds());
    setBusy(false);
  };
  const join = (text: string) =>
    run(async () => {
      const done = await joinFriendWorld(text, name);
      if (done !== 'ok') return JOIN_ERRORS[done];
      setJoining(false);
      setPasted('');
      // Ersetzen, damit „Zurück“ und Neuladen nicht noch einmal beitreten.
      if (invite) window.location.replace(paths.friendWorlds);
      return null;
    });

  const page = (content: ReactNode) => (
    <ConsoleFrame tab="together">
      <KnsPage title="Private Welt mit Freunden" subtitle={`Bis zu ${FRIENDS_MAX} zusammen graben und bauen. Hinein kommt nur, wer eingeladen ist.`} className="kns-tournament">
        {content}
      </KnsPage>
    </ConsoleFrame>
  );
  if (!GAME_SERVER) return page(<KnsEmpty icon="🏠" title="Es gibt gerade keinen Spieleserver." />);
  if (!on) return page(<KnsEmpty icon="🔒" title="Private Welten sind noch nicht freigeschaltet." />);
  if (!name) {
    return page(
      <KnsSection title="Wie heißt du?" hint="Diesen Namen sehen die anderen in deiner Welt.">
        <ConsoleProfileForm
          initial={null}
          submitLabel="Weiter"
          onSave={(next) => {
            saveOwnProfile(next);
            setProfile(next);
          }}
        />
      </KnsSection>,
    );
  }
  return page(
    <>
      {error && <KnsBanner tone="warning">{error}</KnsBanner>}
      {invite ? (
        <KnsSection title="Du bist eingeladen" hint={`Die anderen in der Welt sehen dich als „${name}“ und was du dort baust.`}>
          <KnsActionRow label="In die Welt kommen" action="Beitreten" variant="primary" disabled={busy} onAction={() => void join(invite)} />
          <KnsLinkRow label="Nein danke" href={paths.friendWorlds} />
        </KnsSection>
      ) : (
        <div className="kns-tournament-actions">
          <KnsButton variant="primary" size="l" data-kns-autofocus="" disabled={busy} onClick={() => void run(async () => ((await createFriendWorld(name)) ? null : OFFLINE))}>
            ➕ Neue Welt
          </KnsButton>
          <KnsButton size="l" onClick={() => setJoining(true)}>
            🔗 Mit Link beitreten
          </KnsButton>
        </div>
      )}
      {ids.length === 0 && !invite && <KnsEmpty icon="🏠" title="Noch keine private Welt." text="Lege eine an und lade Freunde mit einem Link ein, oder tritt mit einem Link bei, den du bekommen hast." />}
      {ids.map((id) => (
        <WorldCard key={id} id={id} onLeft={() => setIds(friendWorldIds())} onError={setError} />
      ))}
      {joining && (
        <KnsDialog
          title="Mit Link beitreten"
          size="s"
          onClose={() => setJoining(false)}
          actions={
            <KnsButton variant="primary" disabled={busy || !pasted.trim()} onClick={() => void join(pasted)}>
              Beitreten
            </KnsButton>
          }
        >
          {error && <KnsBanner tone="warning">{error}</KnsBanner>}
          <KnsSection hint={`Die anderen in der Welt sehen dich als „${name}“.`}>
            <KnsTextRow label="Einladungslink" value={pasted} maxLength={300} onChange={setPasted} />
          </KnsSection>
        </KnsDialog>
      )}
    </>,
  );
}

function WorldCard({ id, onLeft, onError }: { id: string; onLeft: () => void; onError: (error: string | null) => void }) {
  const [world, setWorld] = useState<Shown>(null);
  const [link, setLink] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const answer = await friendWorldAction(id, 'view');
    setWorld(friendViewIn(answer) ?? (answer?.status === 403 && answer.value.error === 'denied' ? 'out' : 'lost'));
  }, [id]);
  useEffect(() => void load(), [load]);

  const act = async (action: string, more: Record<string, unknown> = {}) => {
    setBusy(true);
    onError(null);
    const answer = await friendWorldAction(id, action, more);
    setBusy(false);
    const next = friendViewIn(answer);
    if (next) setWorld(next);
    else onError(OFFLINE);
    return next ? answer!.value : null;
  };
  const drop = async () => {
    setBusy(true);
    const done = await leaveFriendWorld(id);
    setBusy(false);
    if (done) onLeft();
    else onError(OFFLINE);
  };
  const leave = async (last: boolean) => {
    const text = last
      ? 'Du bist die letzte Person. Mit dir verschwindet die Welt mit allem, was ihr gebaut habt.'
      : 'Dein Beutel und dein Werkzeug in dieser Welt werden sofort gelöscht. Was ihr gebaut habt, bleibt den anderen.';
    if (await askConfirm({ title: 'Welt verlassen?', text, action: 'Verlassen', danger: true })) await drop();
  };
  // Erst das Fenster schließen, dann die Rückfrage: Zwei Fenster übereinander verwirren.
  const choose = async (question: { title: string; text: string; action: string; danger?: boolean }, action: string, who: string) => {
    setOpen(null);
    if (!(await askConfirm(question))) return;
    setLink(null);
    await act(action, { who });
  };

  if (world === null) return <ConsoleLoading title="Die Welt wird geladen …" />;
  if (world === 'lost') {
    return (
      <KnsSection title="Private Welt">
        <KnsActionRow label="Nicht erreichbar" hint={OFFLINE} action="Nochmal" onAction={() => void load()} />
      </KnsSection>
    );
  }
  if (world === 'out') {
    return (
      <KnsSection title="Private Welt">
        <KnsActionRow label="Du bist nicht mehr dabei" hint="Du wurdest herausgenommen, oder die Welt gibt es nicht mehr." action="Entfernen" disabled={busy} onAction={() => void drop()} />
      </KnsSection>
    );
  }
  const { members, you, lead } = world;
  const leads = lead === you;
  const others = members.filter((m) => m.who !== you).map((m) => m.name);
  const person = members.find((m) => m.who === open);
  return (
    <>
      <KnsSection title={others.length > 0 ? `Welt mit ${list.format(others)}` : 'Deine neue Welt'} hint={`${members.length} von ${FRIENDS_MAX} Personen`}>
        <KnsLinkRow label="Losbauen" hint="Alle graben und bauen am selben Gelände" href={paths.friendWorld(id)} />
        <KnsList>
          {members.map((m) => (
            <KnsListItem
              key={m.who}
              leading={m.who === lead ? '👑' : '👤'}
              title={m.who === you ? `${m.name} (du)` : m.name}
              {...(m.who === lead ? { meta: 'Leitung' } : {})}
              {...(leads && m.who !== you ? { trailing: '›', disabled: busy, onActivate: () => setOpen(m.who) } : {})}
            />
          ))}
        </KnsList>
        {leads && members.length < FRIENDS_MAX && (
          <KnsActionRow
            label="Freunde einladen"
            hint="Der Link gilt 24 Stunden für alle, die noch hineinpassen. Schick ihn nur Leuten, die du kennst. Ein neuer Link ersetzt den alten."
            action="Link holen"
            disabled={busy}
            onAction={() => void act('invite').then((value) => value && setLink(pageAddress(window.location, paths.friendWorldInvite(friendInviteCode(id, value.invite as string)))))}
          />
        )}
        <KnsActionRow label="Welt verlassen" action="Verlassen" variant="danger" disabled={busy} onAction={() => void leave(members.length === 1)} />
      </KnsSection>
      {leads && <FriendLead id={id} accessKey={friendWorldKey(id) ?? ''} />}
      {link && <LinkDialog title="In deine Welt einladen" link={link} onClose={() => setLink(null)} />}
      {person && (
        <KnsDialog
          title={person.name}
          size="s"
          onClose={() => setOpen(null)}
          actions={
            <>
              <KnsButton onClick={() => void choose({ title: `${person.name} die Leitung geben?`, text: 'Dann lädt diese Person ein, nimmt zurück und nimmt Leute heraus. Du baust normal weiter mit.', action: 'Leitung geben' }, 'lead', person.who)}>Leitung geben</KnsButton>
              <KnsButton onClick={() => void choose({ title: `${person.name} herausnehmen?`, text: 'Diese Person kann nicht mehr mitbauen, und ihr Beutel hier wird gelöscht. Was sie gebaut hat, bleibt.', action: 'Herausnehmen', danger: true }, 'remove', person.who)}>Herausnehmen</KnsButton>
            </>
          }
        >
          <p>Baut in deiner Welt mit.</p>
        </KnsDialog>
      )}
    </>
  );
}
