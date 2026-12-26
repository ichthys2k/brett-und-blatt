import { CARD_SECTIONS, CLASS_GOALS, classGoalById, classStamps, type CardSection, type ClassView } from '@brett-und-blatt/online';
import { CITY_RANKS, compareVillages, formatDuration } from '@brett-und-blatt/brezelbach';
import { parseCrest } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsCode, KnsConfirm, KnsDialog, KnsEmpty, KnsField, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsSplit, KnsTextRow, KnsToggleRow, PlayerCrest } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { QrCode } from '../../components/OnlineParts';
import { LEARNING_NOTICE } from '../../lib/classLearning';
import { syncClassPasses } from '../../lib/classPassesShare';
import { createClassPasses, exportAliases, loadAllChildPasses, loadChildPasses, newChildCard, printChildCards, setupChildLogin, setupMissingLogins } from '../../lib/classPasses';
import type { ChildPass } from '../../lib/classPassesCore';
import { listClassInChildPasses } from '../../lib/classPassesList';
import { askConfirm } from '@brett-und-blatt/ui';
import { classLoginLink, rescueLink } from '../../lib/classLogin';
import { loadOrgs } from '../../lib/orgServer';
import { downloadFile } from '../../lib/download';
import { parseOrgCode } from '@brett-und-blatt/online';
import { parseNames } from '../../lib/classPassesCore';
import { classTables, villageEntry } from '../../lib/klassendorf';
import { enterKlassenstadt } from '../../lib/klassenstadt';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { classAct, forgetClass, hiddenSections, openClassRoom, openClassVillage, setClassBrezelbach, setClassSeasons, setClassShop, setClassStory, setSectionHidden } from '../../lib/classes';
import { findGame } from '../../lib/registry';
import { navigate, pageAddress, paths } from '../../lib/router';
import { STAMP_ICON, STAMP_LABEL, type StampKind } from '../../lib/stamps';
import { storage } from '../../lib/storage';
import { classLeaderboard, classLink, useClass } from '../../lib/useClass';
import { ConsoleFrame } from '../ConsoleFrame';
import { LinkDialog } from '../LinkDialog';
import { ClassEndDialog, type ClassEndRequest } from './ClassEndDialog';
import { ConsoleClassSheets } from './ClassSheets';
import { ConsoleClassTasks } from './ClassTasks';
import { ConsoleClassLesson } from './ClassLesson';
import { ConsoleClassOfficialTopic } from './ClassOfficialTopic';
import { ConsoleClassPacks, ConsoleDueLead, ConsoleDueMember, ConsoleLearningLead, ConsoleLearningMember, ConsoleAiClass, ConsoleSubtractionClass, ConsoleClassTools } from './ClassLearningParts';
import { ConsoleLoading } from '../ConsoleState';
import { FeatureOffRow } from '../FeatureOff';
import { useFeature } from '../../lib/features';
import { AddByCardDialog } from '../AddByCard';
import { ClassRank } from '../rank/ClassRank';
import { enrollInClass } from '../../lib/memberCard';

type Tab = 'overview' | 'members' | 'wall' | 'learning' | 'lesson' | 'lead';
const ICONS: Record<Tab, string> = { overview: '🏠', members: '👥', wall: '🎖️', learning: '📚', lesson: '📋', lead: '🛠' };
const LABELS: Record<Tab, string> = { overview: 'Übersicht', members: 'Mitglieder', wall: 'Stempel & Rangliste', learning: 'Lernen', lesson: 'Unterricht', lead: 'Leitung' };

const SECTION_LABELS: Record<CardSection, string> = { stamps: 'Stempel (Stempelwand)', trophies: 'Pokale', favorites: 'Lieblingsspiele', album: 'Album-Fortschritt', botRating: 'Bot-Wertung', brezelbach: 'Mutschelland (Dorf: Stufe, Bewohner, Stempel, gebackene Mutscheln)' };
const MEMBER_SECTION_LABELS: Record<CardSection, string> = { stamps: 'Stempel', trophies: 'Pokale', favorites: 'Lieblingsspiele', album: 'Album-Fortschritt', botRating: 'Bot-Wertung', brezelbach: 'Mutschelland-Dorf' };
const gameName = (id: string) => findGame(id)?.name ?? id;

/**
 * Eine Klasse in der Konsole (#648, U11), Muster „Detail mit Kategorien“: Übersicht (Räume der Klasse, Beitritt),
 * Mitglieder (mit Profil, Anfragen, eigene Sichtbarkeit), Stempel und Rangliste, Lernen und – für die Leitung –
 * Leitung (Einladen, Einstellungen, Klassenausweise, Auflösen). Logik in `lib/useClass.ts`.
 */
export function ConsoleClass({ code }: { code: string }) {
  const { view, state, message, setMessage, apply, alive, resendCard } = useClass(code);
  const [tab, setTab] = useState<Tab>('overview');
  const [leaving, setLeaving] = useState(false);
  // Entfernen und Auflösen fragt hier, nicht im Reiter: Nach dem Auflösen gibt es den Reiter nicht mehr.
  const [ending, setEnding] = useState<ClassEndRequest | null>(null);
  // Klassenausweise mit der Mitleitung teilen (#743): beim Öffnen und nach jeder Änderung abgleichen.
  const [passesTick, setPassesTick] = useState(0);
  const passesSig = useRef('');
  // Geteilte Klassenausweise sind freigabepflichtig (#1359).
  const sharePasses = useFeature('mitleitung', code);
  useEffect(() => {
    if (!sharePasses || !view?.lead || !view.passes) return;
    const sig = JSON.stringify([view.passes.v, view.passes.missing, view.passes.stale, view.passes.recipients.map((r) => r.id), view.passes.blocked, loadAllChildPasses().filter((c) => c.classCode === code).map((c) => c.at)]);
    if (passesSig.current === sig) return;
    passesSig.current = sig;
    void syncClassPasses(code, view).then((result) => {
      if (!alive.current) return;
      if (result.status === 'problem') setMessage(result.text);
      if (result.status === 'stored') void apply('view');
      setPassesTick((tick) => tick + 1);
    });
  }, [code, view, alive, apply, setMessage, sharePasses]);
  // Klassenkarten: Die Klasse gehört in den Pass jedes Kindes, sonst kennt sein Gerät sie nach dem Scannen nicht.
  useEffect(() => {
    if (!view?.lead) return;
    void listClassInChildPasses(code, view.name, loadChildPasses()).then((listed) => {
      if (listed > 0 && alive.current) setMessage(`Die Klasse steht jetzt auch in ${listed === 1 ? 'einem Kinderpass' : `${listed} Kinderpässen`}. Die Kinder müssen die App nur neu laden.`);
    });
  }, [code, view, alive, setMessage]);
  const title = view?.name ?? 'Klasse';
  let content: React.ReactNode;
  if (state === 'loading' && !view) content = <ConsoleLoading />;
  else if (state === 'missing') content = <KnsEmpty icon="🎒" title="Diese Klasse gibt es nicht (mehr). Prüfe den Code." />;
  else if (state === 'error' && !view) content = <KnsEmpty icon="⚠️" title="Keine Verbindung. Bitte später noch einmal versuchen." />;
  else if (view && !view.me) content = <JoinClass view={view} apply={apply} />;
  else if (view) {
    const tabs: Tab[] = ['overview', 'members', 'wall', 'learning', ...(view.lead ? (['lesson', 'lead'] as Tab[]) : [])];
    const current = tabs.includes(tab) ? tab : 'overview';
    content = (
      <KnsSplit label="Klasse" nav={tabs.map((id) => ({ id, icon: ICONS[id], label: LABELS[id] }))} current={current} onSelect={(id) => setTab(id as Tab)}>
        <div className="kns-tournament-body">
          {view.lead && (view.loginRequests?.length ?? 0) > 0 && (
            <KnsSection title="🎓 Anmeldewünsche" hint="Ein Kind möchte sich an einem Gerät anmelden. Geh hin, prüf die drei Bilder auf beiden Geräten und schick dann den Pass.">
              {view.loginRequests!.map((request) => (
                <KnsLinkRow key={`${request.login}:${request.pairing}`} label={`${request.avatar} ${request.name}`} hint={`seit ${new Date(request.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`} href={paths.pairingForChild(request.pairing, request.login)} />
              ))}
            </KnsSection>
          )}
          {current === 'overview' && (
            <>
              {/* Zum Schuljahresende (Juli bis September) an die Leitung: Daten nicht länger als nötig aufheben. */}
              {view.lead && [6, 7, 8].includes(new Date().getMonth()) && (
                <KnsSection title="Schuljahresende" hint="Wird die Klasse noch gebraucht? Sonst löse sie zum Schuljahresende auf (Reiter „Leitung“): So bleibt nichts gespeichert, was niemand mehr braucht.">
                  <KnsActionRow label="Zur Leitung" action="🛠" onAction={() => setTab('lead')} />
                </KnsSection>
              )}
              <ClassRooms code={code} view={view} apply={apply} onError={(text) => alive.current && setMessage(text)} />
              <KnsSection>
                <KnsActionRow label="Klasse verlassen" action="🚪" variant="danger" onAction={() => setLeaving(true)} />
              </KnsSection>
            </>
          )}
          {current === 'members' && <ClassMembers code={code} view={view} apply={apply} onVisibility={resendCard} onMessage={setMessage} onEnd={setEnding} />}
          {current === 'wall' && (
            <>
              <ClassWall view={view} />
              {view.leaderboard && <ClassRank code={code} name={view.name} />}
            </>
          )}
          {current === 'learning' && (
            <>
              <ConsoleClassPacks code={code} view={view} apply={apply} />
              <ConsoleClassTasks code={code} view={view} apply={apply} />
              <ConsoleClassSheets code={code} view={view} apply={apply} />
              <ConsoleLearningMember code={code} view={view} />
              <ConsoleDueMember code={code} view={view} />
              {view.lead && <ConsoleLearningLead code={code} view={view} apply={apply} />}
              {view.lead && <ConsoleDueLead code={code} view={view} apply={apply} />}
              <ConsoleSubtractionClass view={view} apply={apply} />
              <ConsoleAiClass view={view} apply={apply} />
              <ConsoleClassTools code={code} view={view} apply={apply} />
              {!view.lead && view.packs.length === 0 && !view.learning && !view.dueCards && view.aiPerWeek <= 0 && !view.subtraction && !view.sheets?.length && <KnsEmpty icon="📚" title="In dieser Klasse gibt es noch nichts zu lernen." />}
            </>
          )}
          {current === 'lesson' && view.lead && (
            <>
              <ConsoleClassLesson code={code} view={view} apply={apply} />
              <ConsoleClassOfficialTopic code={code} apply={apply} />
              <ConsoleClassTasks code={code} view={view} apply={apply} />
            </>
          )}
          {current === 'lead' && view.lead && <ClassLead key={passesTick} code={code} view={view} apply={apply} onMessage={setMessage} onEnd={setEnding} />}
        </div>
      </KnsSplit>
    );
  }
  return (
    <ConsoleFrame tab="learn">
      <KnsPage title={`🎒 ${title}`} subtitle={view?.me ? `${view.members.length} Mitglieder${view.lead ? ' · Du leitest' : ''}` : undefined} className="kns-tournament">
        {content}
        {message && (
          <KnsBanner floating onClose={() => setMessage(null)}>
            {message}
          </KnsBanner>
        )}
        {ending && (
          <ClassEndDialog
            code={code}
            request={ending}
            run={async () => {
              if (ending.kind === 'remove') return Boolean(await apply('remove', { id: ending.member.id }));
              const reply = await classAct(code, 'dissolve');
              const ok = reply.ok || reply.status === 200;
              if (ok) forgetClass(code);
              else setMessage(reply.error);
              return ok;
            }}
            onClose={(done) => {
              setEnding(null);
              if (!done) return;
              if (ending.kind === 'dissolve') navigate(paths.classes);
              else void apply('view');
            }}
          />
        )}
        {leaving && (
          <KnsConfirm
            title="Klasse verlassen?"
            text="Du bist dann nicht mehr Mitglied; zurück geht es nur mit dem Code."
            action="Verlassen"
            danger
            onCancel={() => setLeaving(false)}
            onConfirm={() => {
              setLeaving(false);
              void classAct(code, 'leave').then((reply) => {
                if (reply.ok) {
                  forgetClass(code);
                  navigate(paths.classes);
                } else setMessage(reply.error);
              });
            }}
          />
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}

/** Hinweis, solange der Ausweis nur auf diesem Gerät liegt. */
export function PlayerCodeTip() {
  if (storage.loadPlayerCode()) return null;
  return (
    <KnsBanner title="💡 Tipp: Spielercode anlegen" action={<KnsButton onClick={() => navigate(paths.account)}>Spielerausweis</KnsButton>}>
      Dein Ausweis ist gerade nur auf diesem Gerät gespeichert. Mit einem Spielercode geht deine Klassenmitgliedschaft nicht verloren, wenn du das Gerät wechselst oder Browser-Daten löschst.
    </KnsBanner>
  );
}

/** Noch kein Mitglied: warten, Profil anlegen oder beitreten. */
function JoinClass({ view, apply }: { view: ClassView; apply: (action: string) => Promise<unknown> }) {
  const profile = storage.loadProfile();
  if (view.waiting) return <KnsBanner title="⏳ Du wartest auf die Zusage der Leitung.">Diese Seite aktualisiert sich selbst.</KnsBanner>;
  if (!profile) return <KnsEmpty icon="🪪" title="Zuerst ein Profil anlegen" action={<KnsLinkRow label="Zum Pass" href={paths.pass} />} />;
  if (!view.open) return <KnsEmpty icon="🔒" title="Der Beitritt ist gerade geschlossen." />;
  return (
    <>
      <KnsSection title={`Der Klasse „${view.name}“ beitreten?`} hint="Die anderen sehen dann deinen Namen, dein Bild und dein Wappen.">
        <KnsActionRow label={`Beitreten${view.approval ? ' (die Leitung muss zustimmen)' : ''}`} action="✓" variant="primary" onAction={() => void apply('join')} />
      </KnsSection>
      {view.learning && <KnsBanner>{LEARNING_NOTICE}</KnsBanner>}
      <PlayerCodeTip />
    </>
  );
}

/** Offene Räume der Klasse; einen eigenen öffnen. Dazu das Klassendorf (D5 #1906): geschlossen, nur für Mitglieder, die Leitung öffnet und schließt es. */
function ClassRooms({ code, view, apply, onError }: { code: string; view: ClassView; apply: (action: string, extra?: Record<string, unknown>) => Promise<unknown>; onError: (text: string) => void }) {
  const village = villageEntry(view);
  const tables = classTables(view);
  return (
    <>
      <KnsSection title="Klassenstadt" hint="Eure eigene Stadt in Mutschelbach: immer derselbe Ort, nur für Mitglieder dieser Klasse, ohne Sprache und ohne Freitext. Du findest sie jederzeit wieder, auch wenn die Leitung nicht da ist.">
        <KnsActionRow
          label="Zur Klassenstadt"
          action="🏙️"
          variant="primary"
          onAction={() =>
            void enterKlassenstadt(code)
              .then((room) => navigate(paths.worldRoom(LOBBY_WORLD_ID, room)))
              .catch((error: unknown) => onError(error instanceof Error ? error.message : 'Die Klassenstadt ließ sich nicht öffnen.'))
          }
        />
      </KnsSection>
      <KnsSection title="Klassendorf" hint="Ein geschlossenes Dorf nur für diese Klasse, ohne Sprache und ohne Freitext. Der Zugang steht nur hier; die Leitung hat Ruhe-Knopf, Tische und Turnierbühne.">
        {village ? (
          <div className="kns-tournament-list">
            <KnsList>
              <KnsListItem
                leading={<Avatar value={village.avatar} />}
                title={`Klassendorf von ${village.name}`}
                trailing="Betreten ›"
                href={paths.worldRoom('dorf', village.code)}
                actions={
                  view.lead ? (
                    <KnsButton variant="quiet" aria-label="Klassendorf aus der Liste nehmen" onClick={() => void apply('closeRoom', { room: village.code })}>
                      ✕
                    </KnsButton>
                  ) : undefined
                }
              />
            </KnsList>
          </div>
        ) : (
          <KnsInfoRow label={view.lead ? 'Das Klassendorf ist gerade nicht offen.' : 'Die Leitung hat das Klassendorf gerade nicht geöffnet.'} value="" />
        )}
        {view.lead && !village && (
          <KnsActionRow
            label="Klassendorf öffnen"
            action="🏘️"
            variant="primary"
            onAction={() =>
              void openClassVillage(code).then((result) => {
                if ('error' in result) return onError(result.error);
                navigate(paths.worldRoom('dorf', result.room));
              })
            }
          />
        )}
      </KnsSection>
      <KnsSection title="Offene Tische der Klasse" hint="Die Tische sind nicht öffentlich: Nur Mitglieder dieser Klasse sehen sie hier und in der Klassenstadt. Ein Tisch bleibt sechs Stunden in der Liste.">
        {tables.length === 0 ? (
          <KnsInfoRow label="Gerade ist kein Tisch für die Klasse offen." value="" />
        ) : (
          <div className="kns-tournament-list">
            <KnsList>
              {tables.map((room) => (
                <KnsListItem
                  key={room.code}
                  leading={<Avatar value={room.avatar} />}
                  title={`Tisch von ${room.name}`}
                  trailing="Beitreten ›"
                  href={paths.room(room.code)}
                  actions={
                    room.mine || view.lead ? (
                      <KnsButton variant="quiet" aria-label={`Tisch von ${room.name} aus der Liste nehmen`} onClick={() => void apply('closeRoom', { room: room.code })}>
                        ✕
                      </KnsButton>
                    ) : undefined
                  }
                />
              ))}
            </KnsList>
          </div>
        )}
        <KnsActionRow
          label="Tisch für die Klasse öffnen"
          action="➕"
          variant="primary"
          onAction={() =>
            void openClassRoom(code).then((result) => {
              if ('error' in result) return onError(result.error);
              if (result.warning) onError(result.warning);
              navigate(paths.room(result.room));
            })
          }
        />
      </KnsSection>
    </>
  );
}

/** Mitglieder mit Profil (A), Leitung vergeben, Entfernen; Anfragen; eigene Sichtbarkeit. */
function ClassMembers({ code, view, apply, onVisibility, onMessage, onEnd }: { code: string; onEnd: (request: ClassEndRequest) => void; view: ClassView; apply: (action: string, extra?: Record<string, unknown>) => Promise<unknown>; onVisibility: () => void; onMessage: (text: string | null) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<CardSection[]>(hiddenSections);
  const member = view.members.find((m) => m.id === selected);
  // Mitleitung in einer Schulklasse ist freigabepflichtig (#1359); entziehen geht immer.
  const coLead = useFeature('mitleitung', view.code) || !view.school;
  // Leitung entziehen (#743): Was die Person schon von den Ausweisen kennt, bleibt bei ihr.
  const toggleLead = async (m: { id: string; name: string; lead: boolean }) => {
    if (m.lead && !(await askConfirm({ title: `${m.name} nicht mehr als Leitung?`, text: `${m.name} kannte die Ausweise der Klasse (Rettungscodes, Anmeldedaten) und behält, was schon im eigenen Pass liegt. Wer verhindern will, dass ${m.name} sich damit anmeldet oder PINs zurücksetzt, stellt neue Karten aus (Reiter „Leitung“ → Klassenausweise). Neue Ausweise bekommt ${m.name} nicht mehr.`, action: 'Leitung entziehen' }))) return;
    void apply('lead', { id: m.id, lead: !m.lead });
  };
  return (
    <>
      {view.lead && view.pending.length > 0 && (
        <KnsSection title="Möchten beitreten">
          <div className="kns-tournament-list">
            <KnsList>
              {view.pending.map((entry) => (
                <KnsListItem
                  key={entry.id}
                  leading={<Avatar value={entry.avatar} />}
                  title={`${entry.name} möchte beitreten`}
                  actions={
                    <>
                      <KnsButton variant="primary" onClick={() => void apply('accept', { id: entry.id })}>
                        Zulassen
                      </KnsButton>
                      <KnsButton onClick={() => void apply('reject', { id: entry.id })}>Ablehnen</KnsButton>
                    </>
                  }
                />
              ))}
            </KnsList>
          </div>
        </KnsSection>
      )}
      {view.lead && (
        <KnsSection>
          <AddByCardRow code={code} view={view} apply={apply} onMessage={onMessage} />
        </KnsSection>
      )}
      <KnsSection title={`Mitglieder (${view.members.length})`}>
        <div className="kns-tournament-list">
          <KnsList>
            {view.members.map((m) => {
              const crest = m.crest ? parseCrest(m.crest) : null;
              return (
                <KnsListItem
                  key={m.id}
                  className={m.id === view.me ? 'kns-match-mine' : undefined}
                  leading={crest ? <PlayerCrest spec={crest} size={36} label={`Wappen von ${m.name}`} /> : <Avatar value={m.avatar} />}
                  title={m.name}
                  meta={m.lead ? 'Leitung' : undefined}
                  label={`Profil von ${m.name} ansehen`}
                  onActivate={() => setSelected(m.id)}
                  actions={
                    view.lead && m.id !== view.me ? (
                      <>
                        {(m.lead || coLead) && (
                          <KnsButton variant="quiet" aria-label={`${m.name} ${m.lead ? 'als Leitung entfernen' : 'zur Leitung machen'}`} onClick={() => void toggleLead(m)}>
                            {m.lead ? '⭐' : '☆'}
                          </KnsButton>
                        )}
                        {!m.lead && (
                          <KnsButton variant="quiet" aria-label={`${m.name} entfernen`} onClick={() => onEnd({ kind: 'remove', member: { id: m.id, name: m.name, avatar: m.avatar } })}>
                            ✕
                          </KnsButton>
                        )}
                      </>
                    ) : undefined
                  }
                />
              );
            })}
          </KnsList>
        </div>
      </KnsSection>
      <KnsSection title="Das zeige ich den anderen">
        {CARD_SECTIONS.map((section) => (
          <KnsToggleRow
            key={section}
            label={MEMBER_SECTION_LABELS[section]}
            hint={view.sections[section] ? undefined : 'Von der Leitung ausgeschaltet'}
            disabled={!view.sections[section]}
            checked={view.sections[section] && !hidden.includes(section)}
            onChange={(on) => {
              setSectionHidden(section, !on);
              setHidden(hiddenSections());
              onVisibility();
            }}
          />
        ))}
      </KnsSection>
      {member && (
        <KnsDialog title={member.name} size="m" onClose={() => setSelected(null)}>
          {!member.card ? (
            <KnsEmpty icon="👤" title="Hier gibt es noch nichts zu sehen." />
          ) : (
            <KnsSection>
              {member.card.stamps?.map((item) => (
                <KnsInfoRow key={item.gameId} label={gameName(item.gameId)} value={item.kinds.map((kind) => STAMP_ICON[kind as StampKind]).join(' ')} hint={item.kinds.map((kind) => STAMP_LABEL[kind as StampKind]).join(', ')} />
              ))}
              {member.card.trophies && member.card.trophies.length > 0 && <KnsInfoRow label="🏆 Pokale" value={member.card.trophies.map((t) => `${gameName(t.gameId)} ${t.count}`).join(' · ')} />}
              {member.card.favorites && member.card.favorites.length > 0 && <KnsInfoRow label="⭐ Lieblingsspiele" value={member.card.favorites.map(gameName).join(' · ')} />}
              {member.card.village && <KnsInfoRow label="🏘️ Mutschelland" value={villageText(member.card.village)} />}
              {member.card.album && member.card.album.length > 0 && <KnsInfoRow label="📖 Album" value={member.card.album.map((a) => `${gameName(a.gameId)} (${a.count} ${a.count === 1 ? 'Fund' : 'Funde'})`).join(' · ')} />}
              {member.card.botRating?.map((b) => (
                <KnsInfoRow key={`bot-${b.gameId}`} label={`🤖 ${gameName(b.gameId)}`} value={b.rating ? `${b.rating} Elo` : 'Noch keine Wertung'} hint={`${b.games} ${b.games === 1 ? 'Partie' : 'Partien'}${typeof b.wins === 'number' ? `, ${b.wins} Siege` : ''}`} />
              ))}
            </KnsSection>
          )}
        </KnsDialog>
      )}
    </>
  );
}

/**
 * Klassenziel von Brezelbach (#865) groß für die Tafel: Name, Satz, breiter Balken und Zahlen – nur Summen, keine Namen
 * und keine Beiträge einzelner Mitglieder (Datenschutz, Plan Abschnitt 7a).
 */
export function BoardGoal({ goal }: { goal: NonNullable<ClassView['goal']> }) {
  const def = classGoalById(goal.id);
  if (!def) return null;
  const done = goal.reachedAt !== undefined;
  return (
    <div className="kns-class-board-goal" data-kns-id="board-goal">
      <p className="kns-class-board-goal-title">
        <span aria-hidden="true">{def.emoji}</span> {def.name}
      </p>
      <p className="kns-class-board-goal-text">{done ? 'Geschafft! Die ganze Klasse hat es gemeinsam erreicht. 🎉' : def.text}</p>
      <progress className="kns-class-board-goal-bar" max={goal.target} value={Math.min(goal.sum, goal.target)} aria-label={`${def.name}: ${formatDuration(goal.sum)} von ${formatDuration(goal.target)}`} />
      <p className="kns-class-board-goal-numbers">
        {formatDuration(Math.min(goal.sum, goal.target))} von {formatDuration(goal.target)} Backzeit
      </p>
    </div>
  );
}

/** „Städtchen · 5 Bewohner · 7 Stempel“ aus dem Dorf einer Klassenkarte. */
function villageText(village: { rank: number; residents: number; stamps: number; produced?: number }): string {
  const city = CITY_RANKS[Math.min(village.rank, CITY_RANKS.length - 1)]!;
  return `${city.emoji} ${city.name} · ${village.residents} Bewohner · ${village.stamps} Stempel${village.produced !== undefined ? ` · ${village.produced.toLocaleString('de-DE')} Mutscheln` : ''}`;
}

/** Stempelwand und Rangliste (wenn die Leitung sie zeigt). */
export function ClassWall({ view }: { view: ClassView }) {
  const games = view.sections.stamps ? [...new Set(view.members.flatMap((m) => m.card?.stamps?.map((s) => s.gameId) ?? []))] : [];
  const shared = classStamps(view.members.map((m) => m.card));
  const board = view.leaderboard ? classLeaderboard(view, gameName) : [];
  // Dörfer (#858): nur mit dem Brezelbach-Abschnitt der Klasse; Rangfolge nur, wenn die Leitung die Rangliste zeigt, sonst alphabetisch.
  const villages = view.sections.brezelbach
    ? view.members
        .flatMap((m) => (m.card?.village ? [{ member: m, village: m.card.village }] : []))
        .sort((a, b) => (view.leaderboard ? compareVillages(a.village, b.village) : 0) || a.member.name.localeCompare(b.member.name))
    : [];
  if (games.length === 0 && board.length === 0 && villages.length === 0) return <KnsEmpty icon="🎖️" title="Noch keine Stempel und keine Rangliste." text="Sobald Mitglieder spielen und ihre Karte zeigen, erscheint hier die Wand." />;
  return (
    <>
      {shared.length > 0 && (
        <KnsSection title={`🎖️ Klassen-Stempel (${shared.length})`} hint="Von allen aktuellen Mitgliedern der Klasse schon gespielt:">
          <div className="kns-chip-row kns-team-row">
            {shared.map((gameId) => (
              <span key={gameId} className="kns-chip">
                🌟 {gameName(gameId)}
              </span>
            ))}
          </div>
        </KnsSection>
      )}
      {games.length > 0 && (
        <KnsSection title="Stempelwand">
          {games.map((gameId) => (
            <KnsInfoRow
              key={gameId}
              label={`${gameName(gameId)}${shared.includes(gameId) ? ' 🎖️' : ''}`}
              value={view.members
                .flatMap((m) => {
                  const entry = m.card?.stamps?.find((s) => s.gameId === gameId);
                  return entry ? [`${m.avatar} ${entry.kinds.length}`] : [];
                })
                .join('  ')}
            />
          ))}
        </KnsSection>
      )}
      {villages.length > 0 && (
        <KnsSection title="🏘️ Dörfer der Klasse" hint={view.leaderboard ? 'Nach gebackenen Mutscheln insgesamt geordnet' : 'Jedes Dorf wächst in seinem eigenen Tempo'}>
          {villages.map(({ member: m, village }) => (
            <KnsInfoRow key={m.id} label={`${m.avatar} ${m.name}`} value={villageText(village)} />
          ))}
        </KnsSection>
      )}
      {board.map(({ gameId, ranked }) => (
        <KnsSection key={gameId} title={`🏆 ${gameName(gameId)}`} hint={`${ranked.length} Teilnehmer · Bot-Wertung und Pokale`}>
          {ranked.map((entry, index) => (
            <KnsInfoRow
              key={entry.member.id}
              label={`${index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`} ${entry.member.avatar} ${entry.member.name}`}
              value={[entry.rating !== null ? `${entry.rating} Elo` : entry.games > 0 ? `${entry.games} ${entry.games === 1 ? 'Partie' : 'Partien'}` : '', entry.trophies > 0 ? `🏆 ${entry.trophies}` : ''].filter(Boolean).join(' · ')}
            />
          ))}
        </KnsSection>
      ))}
    </>
  );
}

/** „Mit Karte hinzufügen“ (#816): Die Leitung scannt die Rettungs- oder Klassenkarte einer Person und trägt sie ein. */
function AddByCardRow({ code, view, apply, onMessage }: { code: string; view: ClassView; apply: (action: string, extra?: Record<string, unknown>) => Promise<unknown>; onMessage: (text: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <KnsActionRow label="Mit Karte hinzufügen" hint="QR-Code der Rettungskarte mit Kamera oder Webcam scannen" action="📷" onAction={() => setOpen(true)} />
      {open && (
        <AddByCardDialog
          target={`„${view.name}“`}
          onEnroll={(person) => enrollInClass(code, view.name, person, view.members.length)}
          onClose={() => setOpen(false)}
          onDone={(text) => {
            setOpen(false);
            // Erst neu laden, dann melden: Jede erfolgreiche Antwort räumt die Meldung sonst wieder ab.
            void apply('view').then(() => onMessage(text));
          }}
        />
      )}
    </>
  );
}

/** Leitung: Einladen, Einstellungen, Sichtbarkeit der Karten, Umbenennen, Klassenausweise, Auflösen. */
function ClassLead({ code, view, apply, onMessage, onEnd }: { code: string; onEnd: (request: ClassEndRequest) => void; view: ClassView; apply: (action: string, extra?: Record<string, unknown>) => Promise<unknown>; onMessage: (text: string | null) => void }) {
  const [name, setName] = useState(view.name);
  const [invite, setInvite] = useState(false);
  const [deviceLink, setDeviceLink] = useState(false);
  const [directLink, setDirectLink] = useState<ChildPass | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [board, setBoard] = useState(false);
  const [names, setNames] = useState('');
  const [progress, setProgress] = useState<string | null>(null);
  const [children, setChildren] = useState(() => loadChildPasses().filter((c) => c.classCode === code));
  const link = classLink(code);
  return (
    <>
      <KnsSection title="Einladen" hint="Zeig den QR-Code an der Tafel oder schick den Link.">
        <div className="kns-row kns-row-wide">
          <KnsCode value={code} label="Klassencode" />
        </div>
        <KnsActionRow label="Link und QR-Code" action="🔗" onAction={() => setInvite(true)} />
        <KnsActionRow label="An der Tafel groß anzeigen" action="📺" onAction={() => setBoard(true)} />
        <AddByCardRow code={code} view={view} apply={apply} onMessage={onMessage} />
      </KnsSection>
      <KnsSection title="Einstellungen">
        <KnsToggleRow label="Beitritt ist offen" checked={view.open} onChange={(open) => void apply('configure', { open })} />
        <KnsToggleRow label="Beitritte bestätigen" checked={view.approval} onChange={(approval) => void apply('configure', { approval })} />
        <KnsToggleRow label="Rangliste anzeigen" hint="Bot-Wertung, Pokale und Tafelrunde" checked={view.leaderboard} onChange={(leaderboard) => void apply('configure', { leaderboard })} />
        <KnsToggleRow label="Rahmen und Titel anzeigen" checked={view.frames} onChange={(frames) => void apply('configure', { frames })} />
        <KnsToggleRow
          label="Mutschelland erlauben"
          hint="Aus: keine Backzeit, keine Kachel, nur ein Hinweis; der Spielstand bleibt"
          checked={view.brezelbach}
          onChange={(brezelbach) => {
            setClassBrezelbach(code, brezelbach);
            void apply('configure', { brezelbach });
          }}
        />
        <KnsToggleRow
          label="Jahreszeiten-Events in Mutschelland"
          hint="Aus: keine Weihnachtsbäckerei und keine anderen Feste; sonst läuft die Saison nach dem Kalender"
          checked={view.seasons}
          onChange={(seasons) => {
            setClassSeasons(code, seasons);
            void apply('configure', { seasons });
          }}
        />
        <KnsToggleRow
          label="Weihnachtsgeschichte in Mutschelland"
          hint="Aus: Stall, Krippe, Hirten und Könige fehlen, die weltliche Weihnachtsbäckerei läuft weiter"
          checked={view.story}
          onChange={(story) => {
            setClassStory(code, story);
            void apply('configure', { story });
          }}
        />
        <KnsToggleRow
          label="Laden für die Spielfigur"
          hint="Aus: Kleidung und Zubehör der Figur lassen sich nicht kaufen; die Figur bleibt, wie sie ist. Alles Bisherige bleibt erhalten"
          checked={view.shop}
          onChange={(shop) => {
            setClassShop(code, shop);
            void apply('configure', { shop });
          }}
        />
        <KnsTextRow label="Name der Klasse" value={name} maxLength={30} onChange={setName} />
        <KnsActionRow label="Neuen Namen speichern" action="OK" disabled={!name.trim() || name.trim() === view.name} onAction={() => void apply('configure', { name: name.trim() })} />
      </KnsSection>
      {view.brezelbach && (
        <KnsSection title="Klassenziel von Mutschelland" hint="Alle Partien und Lernrunden der Klasse bringen gemeinsam eine Mutschelbacher Baustelle voran – kooperativ, ohne Rangliste.">
          {view.goal && (
            <p className="kns-row kns-row-wide">
              {classGoalById(view.goal.id)?.emoji} <strong>{classGoalById(view.goal.id)?.name}</strong>: {formatDuration(Math.min(view.goal.sum, view.goal.target))} von {formatDuration(view.goal.target)}
              {view.goal.reachedAt ? ' – geschafft! 🎉' : ''}
            </p>
          )}
          {CLASS_GOALS.map((goal) => (
            <KnsActionRow
              key={goal.id}
              label={`${goal.emoji} ${goal.name}`}
              hint={`${goal.text} Braucht ${formatDuration(goal.perMemberSeconds)} Backzeit je Mitglied.`}
              action={view.goal?.id === goal.id ? 'Neu beginnen' : 'Wählen'}
              onAction={() => {
                void (async () => {
                  if (view.goal && !(await askConfirm({ title: `${goal.name} wählen?`, text: 'Das bisherige Klassenziel und sein Fortschritt werden abgelöst; alle beginnen von vorn.', action: 'Wählen' }))) return;
                  void apply('goal', { goal: goal.id });
                })();
              }}
            />
          ))}
        </KnsSection>
      )}
      <KnsSection title="Das dürfen die Klassenkarten zeigen">
        {CARD_SECTIONS.map((section) => (
          <KnsToggleRow key={section} label={SECTION_LABELS[section]} checked={view.sections[section]} onChange={(on) => void apply('configure', { sections: { [section]: on } })} />
        ))}
      </KnsSection>
      <ClassSchool view={view} apply={apply} />
      {view.passes && (
        <KnsSection title="Ausweise der Leitungen" hint="Die Ausweise der Klasse liegen verschlüsselt in der Klasse. Nur Leitungen können sie öffnen; auch die Schule und der Betreiber der Seite nicht.">
          <KnsInfoRow label="Zugriff haben" value={view.passes.recipients.length - view.passes.missing.length > 0 ? view.members.filter((m) => view.passes!.recipients.some((r) => r.id === m.id) && !view.passes!.missing.includes(m.id)).map((m) => m.name).join(', ') : 'noch niemand'} />
          {view.passes.missing.length > 0 && <KnsInfoRow label="Wird eingepackt für" value={view.members.filter((m) => view.passes!.missing.includes(m.id)).map((m) => m.name).join(', ')} hint="Beim nächsten Öffnen der Klasse durch eine Leitung mit Ausweisen." />}
          {view.passes.waitingKey.length > 0 && <KnsInfoRow label="Wartet auf den ersten Besuch" value={view.members.filter((m) => view.passes!.waitingKey.includes(m.id)).map((m) => m.name).join(', ')} />}
          {view.passes.blocked.length > 0 && <KnsInfoRow label="Zugriff ruht" value={view.members.filter((m) => view.passes!.blocked.includes(m.id)).map((m) => m.name).join(', ')} hint="Keine Lehrkraft der Schule mehr. Über „☆“ in der Mitgliederliste lässt sich die Leitung entziehen." />}
        </KnsSection>
      )}
      <KnsSection title="Klassenausweise" hint="Für Kinder ohne eigenen Ausweis: ein Name je Zeile. Jedes Kind ist gleich in der Klasse und meldet sich an Klassengeräten an, indem es sein Gesicht antippt und seine vier Bilder eingibt. Die Karten druckst du aus.">
        <div className="kns-row kns-row-wide">
          <KnsField label="Namen, ein Kind je Zeile">
            <textarea rows={4} value={names} onChange={(event) => setNames(event.target.value)} />
          </KnsField>
        </div>
        <KnsActionRow
          label={progress ? `Lege an … ${progress}` : 'Ausweise anlegen und Karten drucken'}
          action="🪪"
          disabled={progress !== null || parseNames(names).length === 0}
          onAction={async () => {
            const list = parseNames(names);
            setProgress(`0 von ${list.length}`);
            const result = await createClassPasses(code, list, (done, total) => setProgress(`${done} von ${total}`));
            setChildren(loadChildPasses().filter((c) => c.classCode === code));
            setProgress(null);
            setNames('');
            onMessage(result.error ? `${result.created.length} angelegt, dann ein Fehler: ${result.error}` : `${result.created.length} Ausweise angelegt.`);
            void apply('view');
            if (result.created.length > 0) printChildCards(result.created, view.name);
          }}
        />
        {children.some((child) => !child.login) && (
          <KnsActionRow
            label={progress ? `Richte ein … ${progress}` : 'Anmeldung mit vier Bildern für alle einrichten'}
            hint="Für Klassenausweise von früher: Danach brauchen die Kinder keinen Spielercode und keine PIN mehr."
            action="🙂"
            variant="primary"
            disabled={progress !== null}
            onAction={async () => {
              setProgress('0');
              const result = await setupMissingLogins(code, (done, total) => setProgress(`${done} von ${total}`));
              setChildren(loadChildPasses().filter((c) => c.classCode === code));
              setProgress(null);
              onMessage(result.error ? `${result.done} eingerichtet, dann ein Fehler: ${result.error}` : `Anmeldung für ${result.done} Kinder eingerichtet.`);
            }}
          />
        )}
        {children.length > 0 && (
          <KnsList>
            {children.map((child) => {
              const on = selected.includes(child.token);
              return (
                <KnsListItem
                  key={child.playerCode}
                  leading={on ? '☑' : '☐'}
                  title={`${child.avatar} ${child.name}`}
                  meta={`${child.emoji ? `Bilder ${child.emoji}` : 'Noch ohne Anmeldung mit Bildern'}${child.alias ? ` · ${child.alias}` : ''}`}
                  label={`${child.name} ${on ? 'abwählen' : 'zum Drucken auswählen'}`}
                  onActivate={() => setSelected(on ? selected.filter((t) => t !== child.token) : [...selected, child.token])}
                  actions={
                    <>
                      <KnsButton
                        variant="quiet"
                        aria-label={`${child.emoji ? 'Neue Bilder' : 'Bilder einrichten'}: ${child.name}`}
                        onClick={() =>
                          void setupChildLogin(child, Boolean(child.emoji))
                            .then((next) => {
                              setChildren(loadChildPasses().filter((c) => c.classCode === code));
                              onMessage(`Bilder für ${next.name}: ${next.emoji}. Karte neu drucken!`);
                            })
                            .catch(() => onMessage('Das ließ sich gerade nicht einrichten. Später noch einmal versuchen.'))
                        }
                      >
                        🙂
                      </KnsButton>
                      <KnsButton variant="quiet" aria-label={`Direktlink: ${child.name}`} title="Direktlink zum Pass (wie der QR-Code der Karte)" onClick={() => setDirectLink(child)}>
                        🔗
                      </KnsButton>
                      <KnsButton
                        variant="quiet"
                        aria-label={`Neue Karte: ${child.name}`}
                        onClick={async () => {
                          if (!(await askConfirm({ title: `Neue Karte für ${child.name}?`, text: 'Die alte Karte und ihr Direktlink gelten danach nicht mehr. Drucke die neue gleich aus.', action: 'Neue Karte' }))) return;
                          void newChildCard(child)
                            .then((next) => {
                              setChildren(loadChildPasses().filter((c) => c.classCode === code));
                              onMessage(`Neue Karte für ${next.name}; die alte gilt nicht mehr.`);
                              printChildCards([next], view.name);
                            })
                            .catch(() => onMessage('Die neue Karte ließ sich gerade nicht ausstellen. Später noch einmal versuchen.'));
                        }}
                      >
                        🔁
                      </KnsButton>
                    </>
                  }
                />
              );
            })}
          </KnsList>
        )}
        {selected.length > 0 && (
          <KnsActionRow
            label={`${selected.length} ${selected.length === 1 ? 'Karte' : 'Karten'} drucken`}
            action="🖨️"
            variant="primary"
            onAction={() => printChildCards(children.filter((c) => selected.includes(c.token)), view.name)}
          />
        )}
        {children.length > 0 && <KnsActionRow label="Alle Karten drucken" hint="Scheckkartenformat, zehn je Seite. Jede Karte ist zugleich die Rettungskarte des Kindes. 🙂 vergibt neue Bilder, 🔗 zeigt den Link hinter dem QR-Code zum Kopieren, 🔁 stellt eine neue Karte aus (die alte gilt dann nicht mehr)." action="🖨️" onAction={() => printChildCards(children, view.name)} />}
        {children.length > 0 && (
          <KnsActionRow
            label="Pseudonyme für Noten exportieren"
            hint="Zwei Dateien: zuordnung.csv (Pseudonym und Spitzname) – nur für dich, nicht in KI-Ordner oder Chats – und pseudonyme.csv als Vorlage für die Notentabelle. Jedes Kind behält sein Pseudonym (z. B. K-4F7Q) dauerhaft; es hat nichts mit Bildern oder Rettungscode zu tun."
            action="📥"
            onAction={() => {
              const files = exportAliases(code);
              const stem = view.name.replace(/[^A-Za-z0-9ÄÖÜäöüß_-]+/g, '-');
              downloadFile(`zuordnung-${stem}.csv`, files.mapping, 'text/csv;charset=utf-8');
              window.setTimeout(() => downloadFile(`pseudonyme-${stem}.csv`, files.aliases, 'text/csv;charset=utf-8'), 400);
              setChildren(loadChildPasses().filter((c) => c.classCode === code));
              onMessage(`Pseudonyme für ${files.count} Kinder exportiert. Die Zuordnung nur bei dir aufbewahren.`);
            }}
          />
        )}
        {children.some((child) => child.login) && <KnsActionRow label="Klassengeräte einrichten" hint="Den Link oder QR-Code auf jedem Klassengerät öffnen: Es merkt sich die Klasse und zeigt die Gesichter." action="▦" onAction={() => setDeviceLink(true)} />}
      </KnsSection>
      <KnsSection>
        <KnsActionRow label="Klasse auflösen" hint="Alle Mitglieder verlieren sie." action="🗑️" variant="danger" onAction={() => onEnd({ kind: 'dissolve' })} />
      </KnsSection>
      {invite && <LinkDialog title={`Klasse „${view.name}“`} link={link} onClose={() => setInvite(false)} />}
      {directLink && (
        <LinkDialog title={`Direktlink für ${directLink.name}`} link={rescueLink(directLink.syncCode)} onClose={() => setDirectLink(null)}>
          <p className="kns-row-hint">
            Dieser Link öffnet den ganzen Pass von {directLink.name}, genau wie die Rettungskarte. Gib ihn nur diesem Kind oder den Eltern, nie in einen Gruppen-Chat.
          </p>
          <p className="kns-row-hint">
            Mit 🔁 „Neue Karte“ werden dieser Link und die alte Karte ungültig. Wer den Pass schon geöffnet hat, behält, was auf seinem Gerät liegt.
          </p>
        </LinkDialog>
      )}
      {deviceLink && <LinkDialog title={`Anmelden in „${view.name}“`} link={classLoginLink(code)} onClose={() => setDeviceLink(false)} />}
      {board && (
        <KnsDialog title={view.name} size="l" onClose={() => setBoard(false)}>
          {view.brezelbach && view.goal && <BoardGoal goal={view.goal} />}
          <div className="kns-class-board">
            <p className="kns-row-hint">Mit der Kamera scannen oder auf {pageAddress(window.location, paths.classes).replace(/^https?:\/\//, '')} eingeben:</p>
            <p className="kns-class-board-code">{code}</p>
            <QrCode text={link} label={`QR-Code für die Klasse ${view.name}`} />
          </div>
        </KnsDialog>
      )}
    </>
  );
}

/**
 * Schule der Klasse (#741): Die Leitung beantragt die Zuordnung zu einer Schule, in der sie Lehrkraft (oder Leitung/Betreiber)
 * ist; die Schule bestätigt. Lösen kann nur die Schule. Genau eine Schule je Klasse.
 */
function ClassSchool({ view, apply }: { view: ClassView; apply: (action: string, extra?: Record<string, unknown>) => Promise<unknown> }) {
  const [text, setText] = useState('');
  const on = useFeature('schulzuordnung', view.code);
  const schools = loadOrgs();
  const typed = parseOrgCode(text);
  if (view.school)
    return (
      <KnsSection title="🏫 Schule" hint="Lösen kann nur die Schule (Betreiber oder Leitung).">
        <KnsInfoRow label={view.school.name} value="✓" />
      </KnsSection>
    );
  // Freigabepflichtig (#1359): ausgeschaltet nur der Hinweis, nur für Leitungen, die eine Schule kennen.
  if (!on)
    return schools.length > 0 || view.schoolRequest ? (
      <KnsSection title="🏫 Schule">
        <FeatureOffRow feature="schulzuordnung" />
      </KnsSection>
    ) : null;
  return (
    <KnsSection title="🏫 Schule" hint="Ordne die Klasse deiner Schule zu. Dafür brauchst du dort die Rolle „Lehrkraft“; die Schule bestätigt. Danach sieht die Schulleitung die Klasse, ihre Mitglieder und die Stempelwand.">
      {view.schoolRequest && <KnsInfoRow label={`Antrag bei „${view.schoolRequest.name}“`} hint="Wartet auf Bestätigung der Schule." value="⏳" />}
      {schools.map((school) => (
        <KnsActionRow key={school.code} label={`🏛️ ${school.name}`} action="Zuordnen" onAction={() => void apply('seekSchool', { org: school.code })} />
      ))}
      <KnsTextRow label="Code der Schule" placeholder="🐶🐱🦊🐻🐸🐧" value={text} onChange={setText} />
      <KnsActionRow label="Mit Code zuordnen" action="➡️" disabled={!typed} onAction={() => typed && void apply('seekSchool', { org: typed }).then(() => setText(''))} />
    </KnsSection>
  );
}
