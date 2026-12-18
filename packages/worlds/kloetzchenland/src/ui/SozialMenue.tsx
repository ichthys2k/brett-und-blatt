/*
 * Fenster der sozialen Funktionen in Klötzchenland (Vorhaben #1865, L1 #1868 und L2 #1869): Auswahl der Schnellsätze,
 * Liste der Leute und die Personenkarte „Diese Person“ mit Ausblenden, Melden und Hilfe. Nur Katalog und feste Knöpfe,
 * kein Freitext; alles mit Touch, Maus und Controller bedienbar (Konsolen-Bausteine, kein `window.confirm`).
 */
import { RadialMenu } from '@brett-und-blatt/hud';
import { KnsButton, KnsDialog, KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { HELP_CONTACTS, telHref, type PersonEntry } from '../personen';
import { PHRASE_GROUPS, phrasesOfGroup } from '../phrasen';

export type SocialView = null | 'main' | { group: string } | 'people' | { person: string };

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

function PersonCard({ person, hidden, reported, onToggleHidden, onReport, onClose }: { person: PersonEntry; hidden: boolean; reported: boolean; onToggleHidden: () => void; onReport: () => void; onClose: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <KnsDialog title={`Diese Person: ${person.name}`} onClose={onClose} className="kzl-personenkarte bub-game-panel" data-kzl-personenkarte="" actions={<KnsButton onClick={onClose}>Fertig</KnsButton>}>
      <div className="kzl-karte-knoepfe">
        <KnsButton variant="secondary" size="l" data-action="person-ausblenden" aria-pressed={hidden} onClick={onToggleHidden}>
          {hidden ? 'Wieder einblenden' : 'Ausblenden'}
        </KnsButton>
        <p className="kzl-karte-hinweis">Ausblenden: Du siehst diese Person, ihre Emotes und ihre Sätze nicht mehr. Nur für dich.</p>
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

export function SozialMenue({ view, setView, calm, onToggleCalm, onPhrase, people, hidden, reported, onToggleHidden, onReport }: SozialMenueProps) {
  if (view === null) return null;
  const close = () => setView(null);
  if (view === 'main') {
    return (
      <RadialMenu
        title="Sagen und Leute"
        items={[
          ...PHRASE_GROUPS.map((g) => ({ id: `g:${g.id}`, label: g.label })),
          { id: 'people', label: 'Leute' },
          { id: 'calm', label: calm ? 'Ruhemodus: an' : 'Ruhemodus: aus', note: calm ? 'tippen zum Ausschalten' : 'blendet Sprechblasen und Emotes anderer aus' },
        ]}
        onPick={(id) => {
          if (id === 'people') setView('people');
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
  if (view === 'people') {
    return (
      <KnsDialog title="Leute in der Welt" onClose={() => setView('main')} className="kzl-leute bub-game-panel" data-kzl-leute="">
        {people.length === 0 ? (
          <p>Gerade ist niemand sonst hier.</p>
        ) : (
          <KnsList>
            {people.map((p) => (
              <KnsListItem key={p.id} title={p.name} meta={hidden.has(p.id) ? 'für dich ausgeblendet' : p.hiddenUntil ? 'vorübergehend ausgeblendet' : undefined} onActivate={() => setView({ person: p.id })} label={`${p.name}, Personenkarte öffnen`} />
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
  return <PersonCard person={person} hidden={hidden.has(person.id)} reported={reported.has(person.id)} onToggleHidden={() => onToggleHidden(person.id)} onReport={() => onReport(person.id)} onClose={() => setView('people')} />;
}
