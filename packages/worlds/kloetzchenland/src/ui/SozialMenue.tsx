/*
 * Fenster der sozialen Funktionen in Klötzchenland (Vorhaben #1865, L1 #1868 und L2 #1869): Auswahl der Schnellsätze,
 * Liste der Leute und die Personenkarte „Diese Person“ mit Ausblenden, Melden und Hilfe. Nur Katalog und feste Knöpfe,
 * kein Freitext; alles mit Touch, Maus und Controller bedienbar (Konsolen-Bausteine, kein `window.confirm`).
 */
import { RadialMenu } from '@brett-und-blatt/hud';
import type { GrabLink } from '@brett-und-blatt/welt3d/light';
import { KnsButton, KnsDialog, KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { EMOTES_BASIC, emotesAvailable, type EmoteDef } from '../emotes';
import { HELP_CONTACTS, telHref, type PersonEntry } from '../personen';
import { PHRASE_GROUPS, phrasesOfGroup } from '../phrasen';
import { GROUP_COLOR_LOOK, bandText, type Zusammen } from '../zusammen';

export type SocialView = null | 'main' | { group: string } | 'people' | { person: string } | 'gesten' | 'mehr';

/** Was die Oberfläche mit Highfive und Gruppe tun kann; die Bühne führt es aus und meldet Gründe als Hinweis. */
export interface ZusammenActions {
  highfive: (id: string) => void;
  highfiveNearest: () => void;
  acceptHighfive: (id: string) => void;
  declineHighfive: (id: string) => void;
  inviteGroup: (id: string) => void;
  acceptGroup: (id: string) => void;
  declineGroup: (id: string) => void;
  leaveGroup: () => void;
  /** Eigenen Raum für die Gruppe öffnen; fehlt die Funktion (kein Server), gibt es den Knopf nicht. */
  openGroupRoom?: () => void;
  /** Dem Raum der Gruppe beitreten (der Code bleibt unsichtbar). */
  enterGroupRoom: () => void;
  dismissGroupRoom: () => void;
  /** Mitnehmen an der Hand (#2064): nur in privaten Räumen vorhanden; fehlt es, gibt es keine Knöpfe dafür. */
  grab?: {
    invite: (id: string) => void;
    inviteNearest: () => void;
    accept: (id: string) => void;
    decline: (id: string) => void;
    release: () => void;
  };
}

export interface SozialMenueProps {
  view: SocialView;
  setView: (next: SocialView) => void;
  calm: boolean;
  onToggleCalm: () => void;
  onPhrase: (id: number) => void;
  people: readonly PersonEntry[];
  hidden: ReadonlySet<string>;
  reported: ReadonlySet<string>;
  onToggleHidden: (id: string) => void;
  onReport: (id: string) => void;
  /** Gesten (L3): Emote senden; das Streicheln gibt es nur mit Passtier. */
  onEmote: (id: string) => void;
  hasPet: boolean;
  /** Highfive und Gruppe (L3/L4); `version` lässt die Karten neu zeichnen, wenn sich der Zustand ändert. */
  zusammen: Zusammen;
  version: number;
  own: string | null;
  actions: ZusammenActions;
  /** Zustand des Mitnehmens (#2064), nur in privaten Räumen. */
  grab?: GrabLink;
  /** Sprache im Raum (#1873): fehlt ohne Sprache, dann gibt es „Stumm“ nicht. */
  voice?: { silenced: ReadonlySet<string>; onSilence: (id: string, on: boolean) => void };
}

/** Mitnehmen in der Personenkarte (#2064): einladen, annehmen oder loslassen; immer nur mit Zustimmung der Person. */
function GrabCardButtons({ personId, own, blocked, actions, grab }: { personId: string; own: string | null; blocked: boolean; actions: ZusammenActions; grab?: GrabLink }) {
  const g = actions.grab;
  if (!g) return null;
  const grip = own && grab ? grab.grip(own) : null;
  if (grip?.partner === personId) {
    return (
      <KnsButton variant="danger" size="l" data-action="person-loslassen" onClick={g.release}>
        Loslassen
      </KnsButton>
    );
  }
  if (grab?.incoming().includes(personId) && !blocked) {
    return (
      <KnsButton variant="primary" size="l" data-action="person-mitnehmen-ja" onClick={() => g.accept(personId)}>
        Mitnehmen annehmen
      </KnsButton>
    );
  }
  return (
    <KnsButton variant="secondary" size="l" data-action="person-mitnehmen" disabled={blocked || grip !== null} onClick={() => g.invite(personId)}>
      An der Hand mitnehmen
    </KnsButton>
  );
}

/** Hilfehinweis mit deutschen Anlaufstellen; immer sichtbar in der Personenkarte. */
export function HelpNotice() {
  return (
    <section className="kzl-hilfe" aria-label="Hilfe" data-kzl-hilfe="">
      <h3 className="kzl-hilfe-titel">Brauchst du Hilfe?</h3>
      <p>Wenn dich etwas ärgert, ängstigt oder traurig macht: Sprich mit jemandem, dem du vertraust. Du kannst auch anrufen, es ist kostenlos.</p>
      <ul className="kzl-hilfe-liste">
        {HELP_CONTACTS.map((c) => (
          <li key={c.phone}>
            <strong>{c.name}:</strong> <a href={telHref(c.phone)}>{c.phone}</a> – {c.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PersonCard({ person, hidden, reported, onToggleHidden, onReport, onClose, zusammen, own, actions, voice, grab }: { grab?: GrabLink; voice?: SozialMenueProps['voice']; person: PersonEntry; hidden: boolean; reported: boolean; onToggleHidden: () => void; onReport: () => void; onClose: () => void; zusammen: Zusammen; own: string | null; actions: ZusammenActions }) {
  const [asking, setAsking] = useState(false);
  const inGroup = zusammen.group?.members.includes(person.id) ?? false;
  const canInvite = !hidden && !reported && !inGroup && (zusammen.group === null || (own !== null && zusammen.isLeader(own)));
  const askedMe = zusammen.highfiveIn.has(person.id);
  const invitedMe = zusammen.groupIn.has(person.id);
  return (
    <KnsDialog title={`Diese Person: ${person.name}`} onClose={onClose} className="kzl-personenkarte bub-game-panel" data-kzl-personenkarte="" actions={<KnsButton onClick={onClose}>Fertig</KnsButton>}>
      <div className="kzl-karte-knoepfe">
        <div role="group" aria-label="Zusammen" className="kzl-karte-zusammen">
          {askedMe && !hidden ? (
            <KnsButton variant="primary" size="l" data-action="person-highfive-ja" onClick={() => actions.acceptHighfive(person.id)}>
              Highfive annehmen
            </KnsButton>
          ) : (
            <KnsButton variant="secondary" size="l" data-action="person-highfive" disabled={hidden || reported} onClick={() => actions.highfive(person.id)}>
              Highfive
            </KnsButton>
          )}
          {invitedMe && !hidden ? (
            <KnsButton variant="primary" size="l" data-action="person-gruppe-ja" disabled={zusammen.group !== null} onClick={() => actions.acceptGroup(person.id)}>
              Einladung annehmen
            </KnsButton>
          ) : inGroup ? (
            <p className="kzl-karte-hinweis">Diese Person ist in deiner Gruppe.</p>
          ) : (
            <KnsButton variant="secondary" size="l" data-action="person-zusammen" disabled={!canInvite} onClick={() => actions.inviteGroup(person.id)}>
              Zusammen spielen
            </KnsButton>
          )}
          {actions.grab && <GrabCardButtons personId={person.id} own={own} blocked={hidden || reported} actions={actions} grab={grab} />}
          <p className="kzl-karte-hinweis">Highfive geht nur ganz in der Nähe und nur, wenn beide zustimmen. Zusammen spielen ist eine Einladung, bis zu 8 Personen, ohne Namen.</p>
        </div>
        <KnsButton variant="secondary" size="l" data-action="person-ausblenden" aria-pressed={hidden} onClick={onToggleHidden}>
          {hidden ? 'Wieder einblenden' : 'Ausblenden'}
        </KnsButton>
        <p className="kzl-karte-hinweis">Ausblenden: Du siehst diese Person, ihre Emotes und ihre Sätze nicht mehr. Nur für dich.</p>
        {voice && (
          <>
            <KnsButton variant="secondary" size="l" data-action="person-stumm" aria-pressed={voice.silenced.has(person.id)} onClick={() => voice.onSilence(person.id, !voice.silenced.has(person.id))}>
              {voice.silenced.has(person.id) ? 'Wieder hören' : 'Stumm'}
            </KnsButton>
            <p className="kzl-karte-hinweis">Stumm: Du hörst diese Person nicht mehr. Nur für dich. Melden macht sie für alle stumm.</p>
          </>
        )}
        {reported ? (
          <p role="status" className="kzl-karte-gemeldet" data-kzl-gemeldet="">
            Danke, du hast diese Person gemeldet. Wir schauen nach. Für dich ist sie jetzt ausgeblendet.
          </p>
        ) : asking ? (
          <div role="group" aria-label="Melden bestätigen" className="kzl-karte-melden">
            <p>Möchtest du diese Person melden? Du musst nichts dazu schreiben.</p>
            <KnsButton variant="danger" size="l" data-action="person-melden-ja" onClick={() => { onReport(); setAsking(false); }}>
              Ja, melden
            </KnsButton>
            <KnsButton variant="quiet" onClick={() => setAsking(false)}>
              Nein, doch nicht
            </KnsButton>
          </div>
        ) : (
          <KnsButton variant="danger" size="l" data-action="person-melden" onClick={() => setAsking(true)}>
            Melden
          </KnsButton>
        )}
      </div>
      <HelpNotice />
    </KnsDialog>
  );
}

export function SozialMenue({ view, setView, calm, onToggleCalm, onPhrase, people, hidden, reported, onToggleHidden, onReport, onEmote, hasPet, zusammen, version, own, actions, voice, grab }: SozialMenueProps) {
  if (view === null) return null;
  const close = () => setView(null);
  if (view === 'main') {
    return (
      <RadialMenu
        title="Sagen und Leute"
        items={[
          ...PHRASE_GROUPS.map((g) => ({ id: `g:${g.id}`, label: g.label })),
          { id: 'people', label: 'Leute' },
          { id: 'gesten', label: 'Gesten' },
          { id: 'mehr', label: 'Mehr Gesten' },
          { id: 'calm', label: calm ? 'Ruhemodus: an' : 'Ruhemodus: aus', note: calm ? 'tippen zum Ausschalten' : 'blendet Sprechblasen und Emotes anderer aus' },
        ]}
        onPick={(id) => {
          if (id === 'people') setView('people');
          else if (id === 'gesten') setView('gesten');
          else if (id === 'mehr') setView('mehr');
          else if (id === 'calm') {
            onToggleCalm();
            close();
          } else if (id.startsWith('g:')) setView({ group: id.slice(2) });
        }}
        onClose={close}
      />
    );
  }
  if (typeof view === 'object' && 'group' in view) {
    const group = PHRASE_GROUPS.find((g) => g.id === view.group);
    return (
      <RadialMenu
        title={group ? `Sagen: ${group.label}` : 'Sagen'}
        items={phrasesOfGroup((group?.id ?? 'gruss')).map((p) => ({ id: `p:${p.id}`, label: p.text }))}
        onPick={(id) => {
          const n = Number(id.slice(2));
          if (id.startsWith('p:') && Number.isInteger(n)) onPhrase(n);
          close();
        }}
        onClose={() => setView('main')}
      />
    );
  }
  if (view === 'gesten' || view === 'mehr') {
    // Zwei Räder zu höchstens acht Einträgen: die ersten fünf Emotes, dann die neuen aus L3 samt Highfive.
    const grabHeld = Boolean(own && grab?.grip(own));
    const list: readonly EmoteDef[] = view === 'gesten' ? EMOTES_BASIC : emotesAvailable(hasPet).filter((e) => !EMOTES_BASIC.includes(e));
    return (
      <RadialMenu
        title={view === 'gesten' ? 'Gesten' : 'Mehr Gesten'}
        items={[...list.map((e) => ({ id: `e:${e.id}`, label: e.label })), ...(view === 'mehr' ? [{ id: 'highfive', label: 'Highfive', note: 'mit der nächsten Person, wenn sie zustimmt' }] : []),
          ...(view === 'mehr' && actions.grab ? [grabHeld ? { id: 'loslassen', label: 'Loslassen', note: 'die Hand wieder frei geben' } : { id: 'mitnehmen', label: 'Mitnehmen', note: 'die nächste Person an die Hand, wenn sie zustimmt' }] : [])]}
        onPick={(id) => {
          if (id === 'highfive') actions.highfiveNearest();
          else if (id === 'mitnehmen') actions.grab?.inviteNearest();
          else if (id === 'loslassen') actions.grab?.release();
          else if (id.startsWith('e:')) onEmote(id.slice(2));
          close();
        }}
        onClose={() => setView('main')}
      />
    );
  }
  if (view === 'people') {
    void version;
    return (
      <KnsDialog title="Leute in der Welt" onClose={() => setView('main')} className="kzl-leute bub-game-panel" data-kzl-leute="">
        <GroupSection zusammen={zusammen} people={people} own={own} actions={actions} />
        {people.length === 0 ? (
          <p>Gerade ist niemand sonst hier.</p>
        ) : (
          <KnsList>
            {people.map((p) => (
              <KnsListItem key={p.id} title={p.name} meta={hidden.has(p.id) ? 'für dich ausgeblendet' : p.hiddenUntil ? 'vorübergehend ausgeblendet' : zusammen.group?.members.includes(p.id) ? 'in deiner Gruppe' : zusammen.highfiveIn.has(p.id) ? 'möchte Highfive' : zusammen.groupIn.has(p.id) ? 'lädt dich ein' : undefined} onActivate={() => setView({ person: p.id })} label={`${p.name}, Personenkarte öffnen`} />
            ))}
          </KnsList>
        )}
        <HelpNotice />
      </KnsDialog>
    );
  }
  const person = people.find((p) => p.id === view.person);
  if (!person) {
    // Die Person ist gegangen: zurück zur Liste.
    queueMicrotask(() => setView('people'));
    return null;
  }
  return <PersonCard person={person} hidden={hidden.has(person.id)} reported={reported.has(person.id)} onToggleHidden={() => onToggleHidden(person.id)} onReport={() => onReport(person.id)} onClose={() => setView('people')} zusammen={zusammen} own={own} actions={actions} voice={voice} grab={grab} />;
}

/** Deine Gruppe: Band, Mitglieder, Verlassen und der eigene Raum. Ohne Gruppe nur ein Hinweis, wie man eine gründet. */
function GroupSection({ zusammen, people, own, actions }: { zusammen: Zusammen; people: readonly PersonEntry[]; own: string | null; actions: ZusammenActions }) {
  const g = zusammen.group;
  if (!g) {
    return <p className="kzl-gruppe-hinweis">Du bist in keiner Gruppe. Öffne eine Person und wähle „Zusammen spielen“, um bis zu 8 Personen einzuladen.</p>;
  }
  const nameOf = (id: string) => (id === own ? 'Du' : people.find((p) => p.id === id)?.name ?? 'Jemand');
  const look = GROUP_COLOR_LOOK[g.color];
  return (
    <section className="kzl-gruppe" aria-label="Deine Gruppe" data-kzl-gruppe="">
      <h3 className="kzl-gruppe-titel">
        <span className="kzl-gruppenband" style={{ background: look.bg, color: look.fg }}>{bandText(g)}</span>
        {` ${g.members.length} von 8`}
      </h3>
      <ul className="kzl-gruppe-liste">
        {g.members.map((m, i) => (
          <li key={m}>
            {nameOf(m)}
            {i === 0 ? ' (Leitung)' : ''}
          </li>
        ))}
      </ul>
      <div className="kzl-karte-knoepfe">
        {actions.openGroupRoom && (
          <KnsButton variant="secondary" size="l" data-action="gruppe-raum" onClick={actions.openGroupRoom}>
            Eigenen Tisch eröffnen
          </KnsButton>
        )}
        <KnsButton variant="danger" size="l" data-action="gruppe-verlassen" onClick={actions.leaveGroup}>
          Gruppe verlassen
        </KnsButton>
      </div>
    </section>
  );
}

/**
 * Offene Einladungen an mich (Highfive, Gruppe, Raum der Gruppe) als schmale Leiste, immer sichtbar und mit Knöpfen
 * für Touch, Maus und Controller. Ausgeblendete Personen und der Ruhemodus kommen gar nicht erst hinein (`Zusammen`).
 */
export function EinladungsLeiste({ zusammen, version, nameOf, isHidden, actions, grab, own }: { zusammen: Zusammen; version: number; nameOf: (id: string) => string; isHidden: (id: string) => boolean; actions: ZusammenActions; grab?: GrabLink; own?: string | null }) {
  void version;
  const grabIn = grab && actions.grab ? grab.incoming().filter((id) => !isHidden(id)) : [];
  const grip = grab && actions.grab && own ? grab.grip(own) : null;
  const highfives = [...zusammen.highfiveIn.keys()].filter((id) => !isHidden(id));
  const groups = zusammen.group ? [] : [...zusammen.groupIn.keys()].filter((id) => !isHidden(id));
  const offer = zusammen.roomOffer && !isHidden(zusammen.roomOffer.from) ? zusammen.roomOffer : null;
  if (highfives.length === 0 && groups.length === 0 && !offer && grabIn.length === 0 && !grip) return null;
  return (
    <div className="kzl-einladungen" role="region" aria-label="Einladungen" data-kzl-einladungen="">
      {highfives.map((id) => (
        <div key={`h${id}`} className="kzl-einladung" role="group" aria-label={`${nameOf(id)} möchte Highfive`}>
          <span>{nameOf(id)} möchte Highfive</span>
          <KnsButton variant="primary" data-action="highfive-ja" onClick={() => actions.acceptHighfive(id)}>Ja</KnsButton>
          <KnsButton variant="quiet" data-action="highfive-nein" onClick={() => actions.declineHighfive(id)}>Nein</KnsButton>
        </div>
      ))}
      {grabIn.map((id) => (
        <div key={`m${id}`} className="kzl-einladung" role="group" aria-label={`${nameOf(id)} möchte dich an der Hand mitnehmen`} data-kzl-mitnehmen="">
          <span>{nameOf(id)} möchte dich an der Hand mitnehmen</span>
          <KnsButton variant="primary" data-action="mitnehmen-ja" onClick={() => actions.grab?.accept(id)}>Ja</KnsButton>
          <KnsButton variant="quiet" data-action="mitnehmen-nein" onClick={() => actions.grab?.decline(id)}>Nein</KnsButton>
        </div>
      ))}
      {grip && (
        <div className="kzl-einladung" role="group" aria-label="An der Hand" data-kzl-an-der-hand="">
          <span>{grip.role === 'held' ? `Du gehst an der Hand von ${nameOf(grip.partner)}` : `${nameOf(grip.partner)} geht an deiner Hand`}</span>
          <KnsButton variant="danger" data-action="loslassen" onClick={() => actions.grab?.release()}>Loslassen</KnsButton>
        </div>
      )}
      {groups.map((id) => (
        <div key={`g${id}`} className="kzl-einladung" role="group" aria-label={`${nameOf(id)} lädt dich ein`}>
          <span>{nameOf(id)} lädt dich zum Zusammenspielen ein</span>
          <KnsButton variant="primary" data-action="gruppe-ja" onClick={() => actions.acceptGroup(id)}>Ja</KnsButton>
          <KnsButton variant="quiet" data-action="gruppe-nein" onClick={() => actions.declineGroup(id)}>Nein</KnsButton>
        </div>
      ))}
      {offer && (
        <div className="kzl-einladung" role="group" aria-label="Tisch der Gruppe">
          <span>{nameOf(offer.from)} hat einen Tisch für die Gruppe eröffnet</span>
          <KnsButton variant="primary" data-action="gruppe-raum-ja" onClick={actions.enterGroupRoom}>Beitreten</KnsButton>
          <KnsButton variant="quiet" data-action="gruppe-raum-nein" onClick={actions.dismissGroupRoom}>Nein</KnsButton>
        </div>
      )}
    </div>
  );
}
