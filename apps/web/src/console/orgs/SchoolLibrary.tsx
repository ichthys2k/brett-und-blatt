import type { OrgView } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsList, KnsListItem, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { listPacks, type PackSummary } from '../../lib/ankiStore';
import { loadClasses } from '../../lib/classes';
import { navigate, paths } from '../../lib/router';
import { adoptLibraryPack, libraryPackToClass, shareForLibrary } from '../../lib/schoolLibrary';

type LibraryPack = NonNullable<OrgView['library']>[number];
type Act = (action: string, extra?: Record<string, unknown>) => Promise<unknown>;

/*
 * Paket-Bibliothek der Schule (#1056): Lehrkräfte, Leitung und Betreiber einer Schule sehen hier die eingestellten Pakete,
 * holen sie in ihre eigenen Pakete, legen sie direkt in eine Klasse oder stellen eigene Pakete ein. Nur für die eigene Schule.
 */
export function SchoolLibrary({ view, busy, act }: { view: OrgView; busy: boolean; act: Act }) {
  const library = view.library ?? [];
  const staff = view.me?.roles.some((r) => r === 'operator' || r === 'lead') ?? false;
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<LibraryPack | null>(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const subjects = useMemo(() => [...new Set(library.map((p) => p.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')), [library]);
  const shown = filter ? library.filter((p) => p.subject === filter) : library;
  const run = async (task: () => Promise<string | null>) => {
    setWorking(true);
    setNote(null);
    try {
      setNote(await task());
    } catch {
      setNote('Das hat nicht geklappt. Bitte später noch einmal versuchen.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      <KnsSection title={`📚 Bibliothek der Schule (${library.length})`} hint="Pakete, die Lehrkräfte dieser Schule teilen. Nur Lehrkräfte, Leitung und Betreiber der Schule sehen sie. KI-Karten und fremde Pakete vor dem Einsatz bitte selbst prüfen.">
        <KnsActionRow label="Eigenes Paket einstellen" hint="Ein Paket aus „Meine Pakete“ – auch eins, das du mit KI erzeugt hast." action="➕ Einstellen" variant="primary" disabled={busy || working} onAction={() => setAdding(true)} />
        {subjects.length > 1 && <KnsChoiceRow label="Fach" value={filter} choices={[{ value: '', label: 'Alle Fächer' }, ...subjects.map((s) => ({ value: s, label: s }))]} onChange={setFilter} mode="dialog" />}
      </KnsSection>
      {shown.length === 0 ? (
        <KnsEmpty icon="📚" title="Noch keine Pakete in der Bibliothek." />
      ) : (
        <div className="kns-tournament-list">
          <KnsList>
            {shown.map((pack) => (
              <KnsListItem
                key={pack.id}
                leading="📦"
                title={pack.name}
                meta={[pack.subject, pack.level, `${pack.cards} Karten`, pack.byName ? `von ${pack.byName}` : 'von einer früheren Lehrkraft'].filter(Boolean).join(' · ')}
                trailing="›"
                onActivate={() => setOpen(pack)}
              />
            ))}
          </KnsList>
        </div>
      )}
      {note && <KnsBanner>{note}</KnsBanner>}
      {open && <PackDialog pack={open} mayRemove={open.mine || staff} working={working || busy} run={run} act={act} onClose={() => setOpen(null)} />}
      {adding && <AddDialog working={working || busy} run={run} act={act} onClose={() => setAdding(false)} />}
    </>
  );
}

function PackDialog({ pack, mayRemove, working, run, act, onClose }: { pack: LibraryPack; mayRemove: boolean; working: boolean; run: (task: () => Promise<string | null>) => Promise<void>; act: Act; onClose: () => void }) {
  const classes = loadClasses();
  const [classCode, setClassCode] = useState(classes[0]?.code ?? '');
  return (
    <KnsDialog title={pack.name} size="m" onClose={onClose}>
      <KnsSection hint={[pack.subject, pack.level, `${pack.cards} Karten`, pack.byName && `eingestellt von ${pack.byName}`, new Date(pack.at).toLocaleDateString('de-DE')].filter(Boolean).join(' · ')}>
        <KnsActionRow
          label="In meine Pakete holen"
          hint="Danach kannst du es lernen, bearbeiten und in Spielen nutzen."
          action="⬇️ Holen"
          disabled={working}
          onAction={() =>
            void run(async () => {
              const result = await adoptLibraryPack(pack);
              if ('error' in result) return result.error;
              onClose();
              navigate(paths.learning(result.id));
              return null;
            })
          }
        />
        {classes.length > 0 ? (
          <>
            <KnsChoiceRow label="Klasse" value={classCode} choices={classes.map((c) => ({ value: c.code, label: c.name }))} onChange={setClassCode} mode="dialog" />
            <KnsActionRow
              label="Direkt in diese Klasse legen"
              hint="Nur, wenn du die Klasse leitest. Ein Zeitfenster stellst du danach in der Klasse unter „Lernen“ ein."
              action="🏫 In die Klasse"
              disabled={working || !classCode}
              onAction={() =>
                void run(async () => {
                  const result = await libraryPackToClass(classCode, pack);
                  if ('error' in result) return result.error;
                  onClose();
                  return `„${pack.name}“ liegt jetzt in der Klasse „${classes.find((c) => c.code === classCode)?.name ?? ''}“.`;
                })
              }
            />
          </>
        ) : null}
        {mayRemove && (
          <KnsActionRow
            label="Aus der Bibliothek nehmen"
            hint="Wer es schon geholt oder in eine Klasse gelegt hat, behält es."
            action="🗑️ Zurückziehen"
            disabled={working}
            onAction={() =>
              void run(async () => {
                await act('libraryRemove', { id: pack.id });
                onClose();
                return null;
              })
            }
          />
        )}
      </KnsSection>
    </KnsDialog>
  );
}

function AddDialog({ working, run, act, onClose }: { working: boolean; run: (task: () => Promise<string | null>) => Promise<void>; act: Act; onClose: () => void }) {
  const [mine, setMine] = useState<PackSummary[] | null>(null);
  const [packId, setPackId] = useState('');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  useEffect(() => {
    void listPacks().then(
      (list) => {
        setMine(list);
        if (list[0]) {
          setPackId(list[0].id);
          setName(list[0].name.slice(0, 40));
        }
      },
      () => setMine([]),
    );
  }, []);
  const chosen = mine?.find((p) => p.id === packId);
  return (
    <KnsDialog
      title="Paket einstellen"
      size="m"
      onClose={onClose}
      actions={
        <KnsButton
          variant="primary"
          disabled={working || !chosen || !name.trim()}
          onClick={() =>
            void run(async () => {
              const shared = await shareForLibrary(packId);
              if ('error' in shared) return shared.error;
              await act('libraryAdd', { name: name.trim(), key: shared.key, subject: subject.trim(), level: level.trim(), cards: shared.cards });
              onClose();
              return `„${name.trim()}“ steht jetzt in der Bibliothek.`;
            })
          }
        >
          {working ? 'Teile …' : 'Einstellen'}
        </KnsButton>
      }
    >
      {mine === null ? (
        <KnsEmpty icon="⏳" title="Lädt …" />
      ) : mine.length === 0 ? (
        <KnsEmpty icon="📦" title="Du hast noch kein eigenes Anki-Paket." action={<KnsButton onClick={() => navigate(paths.learnHub('erstellen'))}>Mit KI erzeugen oder einlesen</KnsButton>} />
      ) : (
        <KnsSection hint="Geteilt wird das Paket ohne deinen Lernstand, mit Bildern und Tönen, verschlüsselt. Die Schule gibt den Schlüssel nur ihren Lehrkräften; der Server könnte das Paket damit lesen. Stelle nur Pakete ein, die du teilen darfst.">
          <KnsChoiceRow
            label="Paket"
            value={packId}
            choices={mine.map((p) => ({ value: p.id, label: `${p.name} (${p.notes} Karten)` }))}
            onChange={(id) => {
              setPackId(id);
              setName((mine.find((p) => p.id === id)?.name ?? '').slice(0, 40));
            }}
            mode="dialog"
          />
          <KnsTextRow label="Name in der Bibliothek" value={name} onChange={setName} maxLength={40} />
          <KnsTextRow label="Fach" hint="z. B. Biologie" value={subject} onChange={setSubject} maxLength={30} />
          <KnsTextRow label="Klasse oder Stufe" hint="z. B. Klasse 7" value={level} onChange={setLevel} maxLength={30} />
        </KnsSection>
      )}
    </KnsDialog>
  );
}
