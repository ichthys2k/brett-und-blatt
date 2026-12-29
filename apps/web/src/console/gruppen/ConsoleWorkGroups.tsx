import { GROUP_MAX_MEMBERS, type GroupView } from '@brett-und-blatt/werkort/group';
import { KnsToggleRow, KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow, askConfirm } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState } from 'react';
import { useFeature } from '../../lib/features';
import { saveOwnProfile } from '../../lib/playerPass';
import { pageAddress, paths } from '../../lib/router';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';
import { loadClasses } from '../../lib/classes';
import { createGroup, groupAction, groupInviteCode, joinGroup, leaveGroup, loadGroups, pullGroups, rememberGroupsPage } from '../../lib/workGroups';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleProfileForm } from '../ConsoleProfileForm';
import { ConsoleLoading } from '../ConsoleState';
import { LinkDialog } from '../LinkDialog';
import { CircleGroups } from './CircleGroups';

/*
 * Gruppen im Aufbauspiel (#2577, D5, Schalter `aufbau-gruppen`): anlegen, einladen, beitreten, losbauen, verlassen. Vorerst nirgends
 * verlinkt (`#/aufbau-gruppen`).
 */

/** `lost`: Der Server war nicht zu erreichen. `out`: Man wurde herausgenommen. `gone`: Es gibt sie nicht mehr. */
type Shown = GroupView | 'lost' | 'out' | 'gone' | null;

const JOIN_ERRORS = {
  code: 'Das ist kein Einladungslink für eine Gruppe.',
  full: `Diese Gruppe ist voll. Mehr als ${GROUP_MAX_MEMBERS} Personen passen nicht hinein.`,
  expired: 'Dieser Einladungslink gilt nicht mehr. Lass dir von der Leitung einen neuen geben.',
  offline: 'Der Spieleserver ist gerade nicht zu erreichen. Versuche es gleich noch einmal.',
} as const;

const OFFLINE = JOIN_ERRORS.offline;
const list = new Intl.ListFormat('de', { type: 'conjunction' });
const mine = (): string[] => Object.entries(loadGroups()).filter(([, entry]) => !entry.gone).map(([id]) => id);

export function ConsoleWorkGroups({ invite }: { invite?: string | undefined }) {
  const on = useFeature('aufbau-gruppen');
  const [profile, setProfile] = useState(() => storage.loadProfile());
  const [ids, setIds] = useState(mine);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const [pasted, setPasted] = useState('');
  const name = profile?.name.trim() ?? '';

  useEffect(() => {
    if (on) rememberGroupsPage();
  }, [on]);
  // Ein zweites Gerät desselben Passes kennt die Gruppen erst nach dem Abgleich.
  useEffect(() => void pullGroups().then(() => setIds(mine())), []);

  const run = async (what: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    setError(await what());
    setIds(mine());
    setBusy(false);
  };
  const join = (text: string) =>
    run(async () => {
      const done = await joinGroup(text, name);
      if (typeof done === 'string') return JOIN_ERRORS[done];
      setJoining(false);
      setPasted('');
      // Ersetzen, damit „Zurück“ und Neuladen nicht noch einmal beitreten.
      if (invite) window.location.replace(paths.workGroups);
      return null;
    });

  const page = (content: React.ReactNode) => (
    <ConsoleFrame tab={null}>
      <KnsPage title="Gruppen im Aufbauspiel" subtitle="Zu zweit bis zu acht am selben Hang graben, fällen und bauen." className="kns-tournament">
        {content}
      </KnsPage>
    </ConsoleFrame>
  );
  if (!GAME_SERVER) return page(<KnsEmpty icon="🏗️" title="Es gibt gerade keinen Spieleserver." />);
  if (!on) return page(<KnsEmpty icon="🔒" title="Gruppen sind noch nicht freigeschaltet." />);
  if (!name) {
    return page(
      <KnsSection title="Wie heißt du?" hint="Diesen Namen sehen die anderen in deiner Gruppe.">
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
        <KnsSection title="Du bist eingeladen" hint={`Die anderen in der Gruppe sehen dich als „${name}“ und was du dort baust.`}>
          <KnsActionRow label="Der Gruppe beitreten" action="Beitreten" variant="primary" disabled={busy} onAction={() => void join(invite)} />
          <KnsLinkRow label="Nein danke" href={paths.workGroups} />
        </KnsSection>
      ) : (
        <div className="kns-tournament-actions">
          <KnsButton variant="primary" size="l" data-kns-autofocus="" disabled={busy} onClick={() => void run(async () => ((await createGroup(name)) ? null : OFFLINE))}>
            ➕ Gruppe anlegen
          </KnsButton>
          <KnsButton size="l" onClick={() => setJoining(true)}>
            🔗 Mit Link beitreten
          </KnsButton>
        </div>
      )}
      {ids.length === 0 && !invite && <KnsEmpty icon="🏗️" title="Noch keine Gruppe." text="Lege eine an und lade andere mit einem Link ein, oder tritt mit einem Link bei, den du bekommen hast." />}
      {ids.map((id) => (
        <GroupCard key={id} id={id} onLeft={() => setIds(mine())} onError={setError} />
      ))}
      {!invite && loadClasses().map((c) => <CircleGroups key={c.code} at={{ circle: 'class', code: c.code }} title={`Gruppen der Klasse „${c.name}“`} onChange={() => setIds(mine())} />)}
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
          <KnsSection hint={`Die anderen in der Gruppe sehen dich als „${name}“.`}>
            <KnsTextRow label="Einladungslink" value={pasted} maxLength={300} onChange={setPasted} />
          </KnsSection>
        </KnsDialog>
      )}
    </>,
  );
}

function GroupCard({ id, onLeft, onError }: { id: string; onLeft: () => void; onError: (error: string | null) => void }) {
  const [group, setGroup] = useState<Shown>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const answer = await groupAction(id, 'view');
    setGroup(answer?.ok ? (answer.value.group as GroupView) : answer?.status === 403 ? 'out' : answer?.status === 404 ? 'gone' : 'lost');
  }, [id]);
  useEffect(() => void load(), [load]);

  const act = async (action: string, more: Record<string, unknown> = {}) => {
    setBusy(true);
    onError(null);
    const answer = await groupAction(id, action, more);
    setBusy(false);
    if (answer?.ok) setGroup(answer.value.group as GroupView);
    else onError(OFFLINE);
    return answer?.ok ? answer.value : null;
  };
  const leave = async (last: boolean) => {
    const text = last
      ? 'Du bist die letzte Person. Mit dir verschwindet die Gruppe mit allem, was ihr gebaut habt.'
      : 'Dein Beutel und dein Werkzeug in dieser Gruppe werden sofort gelöscht. Was ihr gemeinsam gebaut habt, bleibt den anderen.';
    if (!(await askConfirm({ title: 'Gruppe verlassen?', text, action: 'Verlassen', danger: true }))) return;
    setBusy(true);
    const done = await leaveGroup(id);
    setBusy(false);
    if (done) onLeft();
    else onError(OFFLINE);
  };

  if (group === null) return <ConsoleLoading title="Die Gruppe wird geladen …" />;
  if (group === 'lost') {
    return (
      <KnsSection title="Gruppe">
        <KnsActionRow label="Nicht erreichbar" hint={OFFLINE} action="Nochmal" onAction={() => void load()} />
      </KnsSection>
    );
  }
  if (group === 'out' || group === 'gone') {
    return (
      <KnsSection title="Gruppe">
        <KnsActionRow label={group === 'out' ? 'Du bist nicht mehr dabei' : 'Diese Gruppe gibt es nicht mehr'} hint={group === 'out' ? 'Die Leitung hat dich herausgenommen. Dein Beutel dort bleibt 30 Tage liegen, falls sie dich wieder einlädt. „Entfernen“ löscht ihn sofort.' : undefined} action="Entfernen" onAction={() => void leaveGroup(id).then((done) => (done ? onLeft() : onError(OFFLINE)))} />
      </KnsSection>
    );
  }
  const { members, you, lead } = group;
  const leads = lead === you;
  const others = members.filter((m) => m.id !== you).map((m) => m.name);
  return (
    <KnsSection title={others.length > 0 ? `Gruppe mit ${list.format(others)}` : 'Deine neue Gruppe'} hint={`${members.length} von ${GROUP_MAX_MEMBERS} Personen`}>
      <KnsLinkRow label="Losbauen" hint="Am Rand der Stadt, alle zugleich am selben Werkort" href={paths.workGroupWorld(id)} />
      <KnsList>
        {members.map((m) => (
          <KnsListItem
            key={m.id}
            leading={m.id === lead ? '👑' : '👤'}
            title={m.id === you ? `${m.name} (du)` : m.name}
            {...(m.id === lead ? { meta: 'Leitung' } : {})}
            {...(leads && m.id !== you
              ? {
                  actions: (
                    <KnsButton
                      disabled={busy}
                      aria-label={`${m.name} herausnehmen`}
                      onClick={() =>
                        void askConfirm({ title: `${m.name} herausnehmen?`, text: 'Diese Person kann dann nicht mehr mitbauen. Was gemeinsam gebaut wurde, bleibt.', action: 'Herausnehmen', danger: true }).then((yes) => {
                          if (!yes) return;
                          setLink(null);
                          void act('remove', { member: m.id });
                        })
                      }
                    >
                      Herausnehmen
                    </KnsButton>
                  ),
                }
              : {})}
          />
        ))}
      </KnsList>
      {leads && members.length < GROUP_MAX_MEMBERS && (
        <KnsActionRow
          label="Einladen"
          hint="Der Link gilt 24 Stunden für alle, die noch hineinpassen. Ein neuer Link ersetzt den alten."
          action="Link holen"
          disabled={busy}
          onAction={() => void act('invite').then((value) => value && setLink(pageAddress(window.location, paths.workGroupInvite(groupInviteCode(id, value.invite as string)))))}
        />
      )}
      {group.door !== null && (
        <KnsToggleRow
          label="Beitreten ohne Link"
          hint="Für alle aus der Klasse oder Lobby, in der sich die Gruppe zeigt. Nimmst du jemanden heraus, geht das aus."
          checked={group.door}
          onChange={(open) => void act('door', { open })}
        />
      )}
      {link && <LinkDialog title="In deine Gruppe einladen" link={link} onClose={() => setLink(null)} />}
      <KnsActionRow label="Gruppe verlassen" action="Verlassen" variant="danger" disabled={busy} onAction={() => void leave(members.length === 1)} />
    </KnsSection>
  );
}
