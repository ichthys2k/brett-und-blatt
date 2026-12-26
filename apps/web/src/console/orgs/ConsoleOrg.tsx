import { canGrantRole, type OrgRole, type OrgView } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsCode, KnsConfirm, KnsDialog, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsSplit, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { KIND_LABEL, ROLE_HELP, ROLE_LABEL, roleList } from '../../lib/orgLabels';
import { forgetOrg, openOrgRoom } from '../../lib/orgServer';
import { navigate, paths } from '../../lib/router';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';
import { ORG_LOG_TEXT, grantableRoles, orgInviteLink, orgWhen, useOrg } from '../../lib/useOrg';
import { ConsoleFrame } from '../ConsoleFrame';
import { LinkDialog } from '../LinkDialog';
import { AddByCardDialog } from '../AddByCard';
import { SchoolLibrary } from './SchoolLibrary';
import { enrollInOrg } from '../../lib/memberCard';
import { useFeature } from '../../lib/features';
import { FeatureOffRow } from '../FeatureOff';

type Tab = 'overview' | 'classes' | 'library' | 'members' | 'invite' | 'settings' | 'log';
const ICONS: Record<Tab, string> = { overview: '🏠', classes: '🏫', library: '📚', members: '👥', invite: '📨', settings: '🛠', log: '📜' };
const LABELS: Record<Tab, string> = { overview: 'Übersicht', classes: 'Klassen', library: 'Bibliothek', members: 'Mitglieder und Rollen', invite: 'Einladen', settings: 'Verwalten', log: 'Protokoll' };
type Act = ReturnType<typeof useOrg>['act'];

/**
 * Eine Gruppe (Verein oder Schule) in der Konsole (#648, U11 Teil 2), Muster „Detail mit Kategorien“: Übersicht
 * (eigene Rollen, Angebote, Verlassen), Mitglieder und Rollen, Einladen, Verwalten (Betreiber) und Protokoll.
 * Logik in `lib/useOrg.ts`.
 */
export function ConsoleOrg({ code, invite }: { code: string; invite?: string }) {
  const { view, missing, error, setError, busy, act } = useOrg(code);
  const [tab, setTab] = useState<Tab>('overview');
  const page = (content: React.ReactNode, title = 'Verein oder Schule', subtitle?: string) => (
    <ConsoleFrame tab="learn">
      <KnsPage title={`🏛️ ${title}`} subtitle={subtitle} className="kns-tournament">
        {content}
        {error && (
          <KnsBanner tone="danger" floating onClose={() => setError(null)}>
            {error}
          </KnsBanner>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
  if (!GAME_SERVER) return page(<KnsEmpty icon="🏛️" title="Es gibt gerade keinen Spieleserver." />);
  if (missing)
    return page(
      <KnsEmpty
        icon="🏛️"
        title="Diese Gruppe gibt es nicht (mehr)."
        action={
          <KnsButton
            onClick={() => {
              forgetOrg(code);
              navigate(paths.orgs);
            }}
          >
            Aus meiner Liste entfernen
          </KnsButton>
        }
      />,
    );
  if (!view) return page(<KnsEmpty icon="⏳" title="Lädt …" />);
  const status = view.status !== 'active' && <KnsBanner tone="danger">{view.status === 'blocked' ? 'Diese Gruppe ist gesperrt. Rollen und Einladungen gelten gerade nicht.' : 'Diese Gruppe ist noch nicht freigegeben.'}</KnsBanner>;
  if (!view.me) return page(<>{status}<Redeem invite={invite} busy={busy} act={act} /></>, view.name, KIND_LABEL[view.kind]);
  const me = view.me;
  const staff = me.roles.includes('operator') || me.roles.includes('lead');
  const isOperator = me.roles.includes('operator');
  const grantable = grantableRoles(view);
  const tabs: Tab[] = ['overview', ...(staff && view.kind === 'schule' ? (['classes'] as Tab[]) : []), ...(view.library ? (['library'] as Tab[]) : []), 'members', ...(grantable.length > 0 ? (['invite'] as Tab[]) : []), ...(isOperator ? (['settings'] as Tab[]) : []), ...(staff && view.log.length > 0 ? (['log'] as Tab[]) : [])];
  const current = tabs.includes(tab) ? tab : 'overview';
  return page(
    <>
      {status}
      <KnsSplit label={view.name} nav={tabs.map((id) => ({ id, icon: ICONS[id], label: LABELS[id] }))} current={current} onSelect={(id) => setTab(id as Tab)}>
        <div className="kns-tournament-body">
          {current === 'overview' && <Overview code={code} view={view} busy={busy} act={act} />}
          {current === 'classes' && <SchoolClasses view={view} busy={busy} act={act} />}
          {current === 'library' && <SchoolLibrary view={view} busy={busy} act={act} />}
          {current === 'members' && <Members view={view} busy={busy} act={act} />}
          {current === 'invite' && <Invite code={code} view={view} busy={busy} act={act} />}
          {current === 'settings' && <Settings view={view} busy={busy} act={act} />}
          {current === 'log' && <Log view={view} />}
        </div>
      </KnsSplit>
    </>,
    view.name,
    `${KIND_LABEL[view.kind]} · ${roleList(me.roles)}`,
  );
}

/**
 * Klassen der Schule (#741): offene Anträge bestätigen oder ablehnen, zugeordnete Klassen lösen. Nur Betreiber und Leitung
 * der Schule sehen den Reiter. Lehrkräfte ordnen ihre Klassen auf der Klassenseite zu (Leitung → Schule).
 */
function SchoolClasses({ view, busy, act }: { view: OrgView; busy: boolean; act: Act }) {
  const [detach, setDetach] = useState<{ code: string; name: string } | null>(null);
  const [devices, setDevices] = useState(false);
  // Freigabepflichtig (#1359): ausgeschaltet bleiben nur Ablehnen und Lösen.
  const on = useFeature('schulzuordnung', view.code);
  const requests = view.classRequests ?? [];
  const classes = view.classes ?? [];
  return (
    <>
      {!on && (
        <KnsSection title="Klassen der Schule">
          <FeatureOffRow feature="schulzuordnung" />
        </KnsSection>
      )}
      {requests.length > 0 && (
        <KnsSection title={`Anträge (${requests.length})`} hint="Eine Lehrkraft möchte ihre Klasse der Schule zuordnen. Danach siehst du die Klasse hier.">
          <KnsList>
            {requests.map((r) => (
              <KnsListItem
                key={r.code}
                leading="🏫"
                title={r.name}
                meta={`von ${r.byName || 'unbekannt'} · ${orgWhen(r.at)}`}
                actions={
                  <>
                    {on && (
                      <KnsButton variant="quiet" aria-label={`Bestätigen: ${r.name}`} disabled={busy} onClick={() => void act('acceptClass', { classCode: r.code })}>
                        ✓
                      </KnsButton>
                    )}
                    <KnsButton variant="quiet" aria-label={`Ablehnen: ${r.name}`} disabled={busy} onClick={() => void act('rejectClass', { classCode: r.code })}>
                      ✕
                    </KnsButton>
                  </>
                }
              />
            ))}
          </KnsList>
        </KnsSection>
      )}
      <KnsSection title={`Klassen der Schule (${classes.length})`} hint="Lehrkräfte ordnen ihre Klassen in der Klasse unter „Leitung“ → „Schule“ zu. Lösen kann nur die Schule.">
        {classes.length === 0 ? (
          <KnsEmpty icon="🏫" title="Noch keine Klasse." text="Gib Kolleginnen und Kollegen die Rolle „Lehrkraft“ (Einladen) – dann können sie ihre Klassen zuordnen." />
        ) : (
          <KnsList>
            {classes.map((c) => (
              <KnsListItem
                key={c.code}
                leading="🏫"
                title={c.name}
                meta={`seit ${orgWhen(c.at)}`}
                href={on ? paths.schoolClass(view.code, c.code) : undefined}
                actions={
                  <KnsButton variant="quiet" aria-label={`Lösen: ${c.name}`} disabled={busy} onClick={() => setDetach({ code: c.code, name: c.name })}>
                    ✂️
                  </KnsButton>
                }
              />
            ))}
          </KnsList>
        )}
      </KnsSection>
      {on && classes.length > 0 && (
        <KnsSection title="Schulgeräte einrichten" hint="Öffne den Link oder QR-Code einmal auf jedem Schul-Tablet: Es kennt dann alle Klassen der Schule. Kinder wählen ihre Klasse, tippen ihr Gesicht an und geben ihre vier Bilder ein.">
          <KnsActionRow label="Link und QR-Code" action="▦" onAction={() => setDevices(true)} />
        </KnsSection>
      )}
      {devices && <LinkDialog title={`Schulgeräte: ${view.name}`} link={`${window.location.origin}${window.location.pathname}${paths.schoolLogin(view.code)}`} onClose={() => setDevices(false)} />}
      {detach && (
        <KnsConfirm
          title={`„${detach.name}“ von der Schule lösen?`}
          text="Die Klasse bleibt bestehen, gehört dann aber keiner Schule mehr. Ihre Leitung kann sie danach einer Schule neu zuordnen."
          action="Lösen"
          danger
          onCancel={() => setDetach(null)}
          onConfirm={() => {
            const target = detach.code;
            setDetach(null);
            void act('detachClass', { classCode: target });
          }}
        />
      )}
    </>
  );
}

/** Offene Räume des Vereins (#756); einen eigenen öffnen. */
function OrgRooms({ code, view, busy, act }: { code: string; view: OrgView; busy: boolean; act: Act }) {
  const [problem, setProblem] = useState<string | null>(null);
  const rooms = view.rooms ?? [];
  const staff = view.me!.roles.includes('operator') || view.me!.roles.includes('lead');
  return (
    <KnsSection title="Offene Tische des Vereins" hint="Der Tisch ist nicht öffentlich: Nur Mitglieder dieses Vereins sehen ihn hier. Er bleibt sechs Stunden in der Liste.">
      {rooms.length === 0 ? (
        <KnsInfoRow label="Gerade ist kein Tisch für den Verein offen." value="" />
      ) : (
        <KnsList>
          {rooms.map((room) => (
            <KnsListItem
              key={room.code}
              leading={<Avatar value={room.avatar} />}
              title={`Tisch von ${room.name}`}
              trailing="Beitreten ›"
              href={paths.room(room.code)}
              actions={
                room.mine || staff ? (
                  <KnsButton variant="quiet" aria-label={`Tisch von ${room.name} aus der Liste nehmen`} disabled={busy} onClick={() => void act('closeRoom', { room: room.code })}>
                    ✕
                  </KnsButton>
                ) : undefined
              }
            />
          ))}
        </KnsList>
      )}
      <KnsActionRow
        label="Tisch für den Verein öffnen"
        action="➕"
        variant="primary"
        disabled={busy}
        onAction={() =>
          void openOrgRoom(code).then((result) => {
            if ('error' in result) return setProblem(result.error);
            navigate(paths.room(result.room));
          })
        }
      />
      {problem && <KnsBanner tone="danger" onClose={() => setProblem(null)}>{problem}</KnsBanner>}
    </KnsSection>
  );
}

/** Noch kein Mitglied: Einladungscode eingeben. */
function Redeem({ invite, busy, act }: { invite?: string; busy: boolean; act: Act }) {
  const [input, setInput] = useState(invite ?? '');
  if (!storage.loadProfile()) return <KnsEmpty icon="🪪" title="Zuerst ein Profil anlegen" action={<KnsLinkRow label="Zum Pass" href={paths.pass} />} />;
  return (
    <KnsSection title="Beitreten" hint="Gib den Einladungscode ein (acht Zeichen) oder öffne den Einladungslink.">
      <KnsTextRow label="Einladungscode" placeholder="ABCD2345" maxLength={12} value={input} onChange={(value) => setInput(value.toUpperCase())} />
      <KnsActionRow label="Beitreten" action="✓" variant="primary" disabled={busy || input.trim().length < 8} onAction={() => void act('redeem', { invite: input })} />
    </KnsSection>
  );
}

function Overview({ code, view, busy, act }: { code: string; view: OrgView; busy: boolean; act: Act }) {
  const [leaving, setLeaving] = useState(false);
  const me = view.me!;
  return (
    <>
      {me.offered.length > 0 && (
        <KnsBanner
          title={`Dir wird angeboten: ${roleList(me.offered)}`}
          action={
            <>
              <KnsButton variant="primary" disabled={busy} onClick={() => void act('accept')}>
                Annehmen
              </KnsButton>
              <KnsButton disabled={busy} onClick={() => void act('decline')}>
                Ablehnen
              </KnsButton>
            </>
          }
        />
      )}
      {view.rooms && <OrgRooms code={code} view={view} busy={busy} act={act} />}
      <KnsSection title="Meine Rollen" hint={me.roles.includes('operator') || me.roles.includes('lead') ? 'Tipp: Sichere deinen Pass mit PIN oder Passkey, denn die Rolle hängt an ihm.' : undefined}>
        {me.roles.map((role) => (
          <KnsInfoRow key={role} label={ROLE_LABEL[role]} hint={ROLE_HELP[role]} value="" />
        ))}
        {me.roles.length === 0 && <KnsInfoRow label="Mitglied" value="" />}
      </KnsSection>
      <KnsSection>
        <KnsActionRow label="Gruppe verlassen" action="🚪" variant="danger" disabled={busy} onAction={() => setLeaving(true)} />
      </KnsSection>
      {leaving && (
        <KnsConfirm
          title="Die Gruppe verlassen?"
          text="Deine Rollen in der Gruppe enden damit."
          action="Verlassen"
          danger
          onCancel={() => setLeaving(false)}
          onConfirm={async () => {
            setLeaving(false);
            const reply = await act('leave');
            if (reply.ok) {
              forgetOrg(code);
              navigate(paths.orgs);
            }
          }}
        />
      )}
    </>
  );
}

const toggle = (roles: OrgRole[], role: OrgRole): OrgRole[] => (roles.includes(role) ? roles.filter((r) => r !== role) : [...roles, role]);

/** Mitglieder: A öffnet die Rollen des Mitglieds (anbieten, entziehen, entfernen). */
function Members({ view, busy, act }: { view: OrgView; busy: boolean; act: Act }) {
  const me = view.me!;
  const grantable = grantableRoles(view);
  const isOperator = me.roles.includes('operator');
  const [open, setOpen] = useState<string | null>(null);
  const [offer, setOffer] = useState<OrgRole[]>([]);
  const [removing, setRemoving] = useState(false);
  const member = view.members.find((m) => m.id === open);
  return (
    <KnsSection title={`Mitglieder (${view.members.length})`}>
      <div className="kns-tournament-list">
        <KnsList>
          {view.members.map((m) => {
            const mine = m.id === me.id;
            const manageable = !mine && (grantable.length > 0 || isOperator);
            return (
              <KnsListItem
                key={m.id}
                className={mine ? 'kns-match-mine' : undefined}
                leading={<Avatar value={m.avatar} own={mine} />}
                title={`${m.name}${mine ? ' (du)' : ''}`}
                meta={[roleList(m.roles), m.offered && m.offered.length > 0 ? `⏳ Angebot offen: ${roleList(m.offered)}` : ''].filter(Boolean).join(' · ')}
                trailing={manageable ? '›' : undefined}
                label={manageable ? `Rollen von ${m.name}` : undefined}
                onActivate={
                  manageable
                    ? () => {
                        setOffer([]);
                        setOpen(m.id);
                      }
                    : undefined
                }
              />
            );
          })}
        </KnsList>
      </div>
      {member && (
        <KnsDialog title={member.name} size="m" onClose={() => setOpen(null)}>
          {grantable.length > 0 && (
            <KnsSection title="Rolle anbieten">
              {grantable.map((role) => (
                <KnsToggleRow key={role} label={ROLE_LABEL[role]} hint={ROLE_HELP[role]} checked={offer.includes(role)} onChange={() => setOffer(toggle(offer, role))} />
              ))}
              <KnsActionRow
                label="Anbieten"
                action="✓"
                variant="primary"
                disabled={busy || offer.length === 0}
                onAction={async () => {
                  await act('offer', { id: member.id, roles: offer });
                  setOpen(null);
                }}
              />
            </KnsSection>
          )}
          {member.roles.some((role) => canGrantRole(me.roles, role, view.leaderMayGrant)) && (
            <KnsSection title="Rolle entziehen">
              {member.roles
                .filter((role) => canGrantRole(me.roles, role, view.leaderMayGrant))
                .map((role) => (
                  <KnsActionRow key={role} label={ROLE_LABEL[role]} action="Entziehen" disabled={busy} onAction={() => void act('revoke', { id: member.id, roles: [role] })} />
                ))}
            </KnsSection>
          )}
          {isOperator && (
            <KnsSection>
              <KnsActionRow label="Aus der Gruppe entfernen" action="Entfernen" variant="danger" disabled={busy} onAction={() => setRemoving(true)} />
            </KnsSection>
          )}
        </KnsDialog>
      )}
      {removing && member && (
        <KnsConfirm
          title={`${member.name} aus der Gruppe entfernen?`}
          action="Entfernen"
          danger
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            setRemoving(false);
            setOpen(null);
            void act('remove', { id: member.id });
          }}
        />
      )}
    </KnsSection>
  );
}

/** Einladungen erstellen und (Leitung, Betreiber) offene zurückziehen. */
function Invite({ code, view, busy, act }: { code: string; view: OrgView; busy: boolean; act: Act }) {
  const [roles, setRoles] = useState<OrgRole[]>([]);
  const [created, setCreated] = useState<{ code: string; roles: OrgRole[] } | null>(null);
  const [showLink, setShowLink] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const staff = view.me!.roles.includes('operator') || view.me!.roles.includes('lead');
  return (
    <>
      <KnsSection title="Direkt hinzufügen" hint="Die Person ist dabei und hat ihre Rettungskarte mit? Dann scannst du den QR-Code und trägst sie gleich ein – ohne Rolle. Rollen bietest du danach unter „Mitglieder und Rollen“ an.">
        <KnsActionRow label="Mit Karte hinzufügen" hint="QR-Code der Rettungskarte mit Kamera oder Webcam scannen" action="📷" disabled={busy} onAction={() => setScanning(true)} />
      </KnsSection>
      {notice && (
        <KnsBanner floating onClose={() => setNotice(null)}>
          {notice}
        </KnsBanner>
      )}
      {scanning && (
        <AddByCardDialog
          target={`„${view.name}“`}
          onEnroll={(person) => enrollInOrg(code, view.name, person)}
          onClose={() => setScanning(false)}
          onDone={(text) => {
            setScanning(false);
            void act('view').then(() => setNotice(text));
          }}
        />
      )}
      <KnsSection title="Einladen" hint="Ein Einladungslink gilt 24 Stunden und nur einmal. Ohne Rolle wird die Person nur Mitglied.">
        {grantableRoles(view).map((role) => (
          <KnsToggleRow key={role} label={ROLE_LABEL[role]} hint={ROLE_HELP[role]} checked={roles.includes(role)} onChange={() => setRoles(toggle(roles, role))} />
        ))}
        <KnsActionRow
          label="Einladung erstellen"
          action="📨"
          variant="primary"
          disabled={busy}
          onAction={async () => {
            const reply = await act('invite', { roles });
            if (reply.ok && reply.invite) {
              setCreated({ code: reply.invite.code, roles });
              setShowLink(true);
            }
          }}
        />
      </KnsSection>
      {created && (
        <KnsSection title={`Einladung für ${roleList(created.roles)}`} hint="Zeig den Code nur der eingeladenen Person, er wird nicht noch einmal angezeigt.">
          <div className="kns-row kns-row-wide">
            <KnsCode className="kns-code-long" value={created.code} label="Einladungscode" />
          </div>
          <KnsActionRow label="Link und QR-Code" action="🔗" onAction={() => setShowLink(true)} />
        </KnsSection>
      )}
      {staff && view.invites.length > 0 && (
        <KnsSection title="Offene Einladungen">
          {view.invites.map((item) => (
            <KnsActionRow key={item.id} label={roleList(item.roles)} hint={`gültig bis ${orgWhen(item.expiresAt)}`} action="Zurückziehen" disabled={busy} onAction={() => void act('revokeInvite', { id: item.id })} />
          ))}
        </KnsSection>
      )}
      {showLink && created && <LinkDialog title="Einladungslink" link={orgInviteLink(code, created.code)} onClose={() => setShowLink(false)} />}
    </>
  );
}

/** Betreiber: Name und „Leitung darf Rollen vergeben“. */
function Settings({ view, busy, act }: { view: OrgView; busy: boolean; act: Act }) {
  const [name, setName] = useState(view.name);
  return (
    <KnsSection title="Einstellungen">
      <KnsTextRow label="Name der Gruppe" value={name} maxLength={40} onChange={setName} />
      <KnsActionRow label="Neuen Namen speichern" action="Ändern" disabled={busy || !name.trim() || name.trim() === view.name} onAction={() => void act('configure', { name })} />
      <KnsToggleRow label="Die Leitung darf Rollen unterhalb der Leitung vergeben" checked={view.leaderMayGrant} onChange={(leaderMayGrant) => void act('configure', { leaderMayGrant })} />
    </KnsSection>
  );
}

/** Protokoll der Gruppe (Leitung, Betreiber), neueste zuerst. */
function Log({ view }: { view: OrgView }) {
  const nameOf = (id: string | null | undefined) => view.members.find((m) => m.id === id)?.name ?? 'jemand';
  return (
    <KnsSection title="Protokoll">
      {[...view.log].reverse().map((entry, index) => (
        <KnsInfoRow
          key={`${entry.at}-${index}`}
          label={`${nameOf(entry.by)}: ${ORG_LOG_TEXT[entry.action] ?? entry.action}${entry.roles && entry.roles.length > 0 ? ` (${roleList(entry.roles)})` : ''}${entry.subject && entry.subject !== entry.by ? ` → ${nameOf(entry.subject)}` : ''}`}
          value={orgWhen(entry.at)}
        />
      ))}
    </KnsSection>
  );
}
