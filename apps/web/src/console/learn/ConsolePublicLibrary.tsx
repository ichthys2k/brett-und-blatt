import { LEARN_KIND_LABELS, type LearnKind } from '@brett-und-blatt/engine';
import { PUBLIC_LICENSE, type PublicListing } from '@brett-und-blatt/online';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { listPacks, type PackSummary } from '../../lib/ankiStore';
import { loadClasses } from '../../lib/classes';
import { loadOrgs } from '../../lib/orgServer';
import {
  adoptPublicPack,
  downloadPublicPack,
  listPublicPacks,
  loadPublicPreview,
  ownPublicPacksFromServer,
  publicPackToClass,
  submitToPublicLibrary,
  withdrawPublicPack,
  type OwnPublicPack,
  type PackPreview,
} from '../../lib/publicLibrary';
import { paths, navigate } from '../../lib/router';
import { storage } from '../../lib/storage';
import { useFeature } from '../../lib/features';
import { FeatureOffRow } from '../FeatureOff';

/*
 * Öffentliche Bibliothek im Lernen-Hub (#1144): suchen, ansehen, holen; Lehrkräfte reichen eigene Pakete ein.
 */

const kindText = (kinds: readonly string[]) => kinds.map((k) => LEARN_KIND_LABELS[k as LearnKind]?.many ?? k).join(', ');
const metaOf = (p: PublicListing) => [p.subject, p.level, p.topic, `${p.cards} Karten`, `von ${p.author}`].join(' · ');
const message = (error: unknown) => (error as Error)?.message || 'Das hat nicht geklappt.';

export function PublicPreview({ preview }: { preview: PackPreview }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = preview.media.map((m) => URL.createObjectURL(new Blob([m.bytes as BlobPart])));
    setUrls(made);
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [preview]);
  return (
    <KnsSection
      title={`Vorschau: ${preview.notes.length} von ${preview.total} Notizen`}
      hint={[preview.flagged ? `⚠️ ${preview.flagged} Notizen mit auffälligen Wörtern (stehen oben).` : '', preview.mediaCount ? `${preview.mediaCount} Bild- oder Tondateien.` : ''].filter(Boolean).join(' ') || undefined}
    >
      {preview.notes.map((note, i) => (
        <KnsInfoRow key={i} label={`${note.flagged ? '⚠️ ' : ''}${note.front.slice(0, 200)}`} hint={note.back.slice(0, 300)} value="" />
      ))}
      {urls.length > 0 && (
        <div className="kns-public-images">
          {urls.map((url, i) => (
            <img key={url} src={url} alt={preview.media[i]?.name ?? ''} />
          ))}
        </div>
      )}
    </KnsSection>
  );
}

export function ConsolePublicLibrary() {
  const [packs, setPacks] = useState<PublicListing[] | null>(null);
  const [own, setOwn] = useState<OwnPublicPack[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState<PublicListing | null>(null);
  const [adding, setAdding] = useState(false);
  const [round, setRound] = useState(0);
  const schools = useMemo(() => loadOrgs(), []);
  // Einreichen ist freigabepflichtig (#1359); Ansehen und Herunterladen bleiben.
  const maySubmit = useFeature('bibliothek', ...schools.map((s) => s.code));
  useEffect(() => {
    let alive = true;
    listPublicPacks().then(
      (list) => alive && (setPacks(list), setError(null)),
      (e) => alive && (setPacks([]), setError(message(e))),
    );
    if (schools.length) ownPublicPacksFromServer().then((list) => alive && setOwn(list), () => undefined);
    return () => {
      alive = false;
    };
  }, [round, schools]);
  const all = packs ?? [];
  const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  const needle = search.trim().toLowerCase();
  const shown = all.filter(
    (p) => (!subject || p.subject === subject) && (!level || p.level === level) && (!kind || p.kinds.includes(kind)) && (!needle || `${p.name} ${p.topic} ${p.subject} ${p.author}`.toLowerCase().includes(needle)),
  );
  const choices = (label: string, values: string[], value: string, set: (v: string) => void, text: (v: string) => string = (v) => v) =>
    values.length > 1 && <KnsChoiceRow label={label} value={value} choices={[{ value: '', label: 'Alle' }, ...values.map((v) => ({ value: v, label: text(v) }))]} onChange={set} mode="dialog" />;
  const withdraw = async (pack: OwnPublicPack) => {
    if (!(await askConfirm({ title: `„${pack.name}“ zurückziehen?`, text: 'Das Paket verschwindet aus der Bibliothek. Kopien, die andere schon geholt haben, bleiben bei ihnen.', action: 'Zurückziehen', danger: true }))) return;
    try {
      await withdrawPublicPack(pack.id);
      setRound((r) => r + 1);
    } catch (e) {
      setError(message(e));
    }
  };
  return (
    <>
      <KnsSection title={`🌍 Öffentliche Bibliothek (${all.length})`} hint={`Lernpakete von Lehrkräften unter ${PUBLIC_LICENSE}, vom Betreiber freigegeben. Etwas stimmt nicht oder verletzt Rechte? Melde es über die Kontaktadresse im Impressum.`}>
        <KnsTextRow label="Suchen" value={search} onChange={setSearch} maxLength={60} />
        {choices('Fach', unique(all.map((p) => p.subject)), subject, setSubject)}
        {choices('Klassenstufe', unique(all.map((p) => p.level)), level, setLevel)}
        {choices('Lernart', unique(all.flatMap((p) => p.kinds)), kind, setKind, (k) => kindText([k]))}
        {schools.length > 0 && !maySubmit && <FeatureOffRow feature="bibliothek" />}
        {schools.length > 0 && maySubmit && <KnsActionRow label="Eigenes Paket einreichen" hint="Für Lehrkräfte. Sichtbar erst nach der Freigabe." action="➕ Einreichen" variant="primary" onAction={() => setAdding(true)} />}
      </KnsSection>
      {error && <KnsBanner>{error}</KnsBanner>}
      {packs === null ? (
        <KnsBanner>Die Bibliothek wird geladen …</KnsBanner>
      ) : shown.length === 0 ? (
        <KnsEmpty icon="🌍" title={all.length ? 'Nichts gefunden.' : 'Noch keine Pakete in der öffentlichen Bibliothek.'} />
      ) : (
        <KnsList>
          {shown.map((p) => (
            <KnsListItem key={p.id} leading="📦" title={p.name} meta={metaOf(p)} trailing="›" onActivate={() => setOpen(p)} />
          ))}
        </KnsList>
      )}
      {own.length > 0 && (
        <KnsSection title="Meine Einreichungen">
          {own.map((p) => (
            <KnsActionRow
              key={p.id}
              label={p.name}
              hint={p.status === 'public' ? 'freigegeben' : p.status === 'pending' ? 'wartet auf die Prüfung' : `abgelehnt${p.reason ? `: ${p.reason}` : ''}`}
              action={p.status === 'rejected' ? 'Entfernen' : 'Zurückziehen'}
              onAction={() => void withdraw(p)}
            />
          ))}
        </KnsSection>
      )}
      {open && <PackDialog pack={open} onClose={() => setOpen(null)} />}
      {adding && (
        <SubmitDialog
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            setRound((r) => r + 1);
          }}
        />
      )}
    </>
  );
}

function PackDialog({ pack, onClose }: { pack: PublicListing; onClose: () => void }) {
  const leading = useMemo(() => loadClasses(), []);
  const [classCode, setClassCode] = useState(leading[0]?.code ?? '');
  const [preview, setPreview] = useState<PackPreview | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const run = async (task: () => Promise<string | null>) => {
    setWorking(true);
    setNote(null);
    try {
      setNote(await task());
    } catch (e) {
      setNote(message(e));
    } finally {
      setWorking(false);
    }
  };
  return (
    <KnsDialog title={pack.name} size="l" onClose={onClose}>
      <KnsSection hint={`${metaOf(pack)} · ${kindText(pack.kinds)} · ${PUBLIC_LICENSE}`}>
        <KnsActionRow label="In meine Sammlung" hint="Landet bei deinen Anki-Paketen zum Lernen und Spielen." action="⬇️ Holen" disabled={working} onAction={() => void run(async () => (navigate(paths.learning(await adoptPublicPack(pack))), null))} />
        <KnsActionRow label="Als .apkg herunterladen" hint="Zum Öffnen in Anki." action="💾 Laden" disabled={working} onAction={() => void run(async () => (await downloadPublicPack(pack), null))} />
        {leading.length > 0 && (
          <>
            {leading.length > 1 && <KnsChoiceRow label="Klasse" value={classCode} choices={leading.map((c) => ({ value: c.code, label: c.name }))} onChange={setClassCode} mode="dialog" />}
            <KnsActionRow
              label="In meine Klasse legen"
              hint="Nur wenn du die Klasse leitest."
              action="🎒 Legen"
              disabled={working}
              onAction={() => void run(async () => (await publicPackToClass(pack, classCode), `Liegt jetzt in der Klasse „${leading.find((c) => c.code === classCode)?.name ?? ''}“.`))}
            />
          </>
        )}
        {!preview && <KnsActionRow label="Karten ansehen" action="👀 Vorschau" disabled={working} onAction={() => void run(async () => (setPreview(await loadPublicPreview(pack.id)), null))} />}
      </KnsSection>
      {note && <KnsBanner>{note}</KnsBanner>}
      {preview && <PublicPreview preview={preview} />}
    </KnsDialog>
  );
}

function SubmitDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const schools = useMemo(() => loadOrgs(), []);
  const [mine, setMine] = useState<PackSummary[] | null>(null);
  const [form, setForm] = useState({ localId: '', school: schools[0]?.code ?? '', name: '', subject: '', level: '', topic: '', author: storage.loadProfile()?.name ?? '', confirmed: false });
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => void listPacks().then(setMine, () => setMine([])), []);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const complete = form.confirmed && [form.localId, form.school, form.name, form.subject, form.level, form.topic, form.author].every((v) => v.trim() !== '');
  const send = async () => {
    setWorking(true);
    setError(null);
    try {
      await submitToPublicLibrary(form);
      onDone();
    } catch (e) {
      setError(message(e));
      setWorking(false);
    }
  };
  return (
    <KnsDialog
      title="Paket einreichen"
      size="l"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" disabled={!complete || working} onClick={() => void send()}>
          {working ? 'Sende …' : 'Zur Prüfung einreichen'}
        </KnsButton>
      }
    >
      {mine?.length === 0 ? (
        <KnsEmpty icon="📦" title="Du hast noch kein eigenes Anki-Paket." />
      ) : (
        <KnsSection hint="Das Paket wird unverschlüsselt hochgeladen und nach der Freigabe für alle sichtbar. Keine Namen oder Fotos von Menschen.">
          <KnsChoiceRow label="Paket" value={form.localId} choices={[{ value: '', label: 'Bitte wählen' }, ...(mine ?? []).map((p) => ({ value: p.id, label: p.name }))]} onChange={(localId) => set({ localId, name: form.name || (mine?.find((p) => p.id === localId)?.name ?? '').slice(0, 60) })} mode="dialog" />
          {schools.length > 1 && <KnsChoiceRow label="Schule" value={form.school} choices={schools.map((s) => ({ value: s.code, label: s.name }))} onChange={(school) => set({ school })} mode="dialog" />}
          <KnsTextRow label="Name in der Bibliothek" value={form.name} onChange={(name) => set({ name })} maxLength={60} />
          <KnsTextRow label="Fach" placeholder="z. B. Mathematik" value={form.subject} onChange={(subject) => set({ subject })} maxLength={30} />
          <KnsTextRow label="Klassenstufe" placeholder="z. B. Klasse 6" value={form.level} onChange={(level) => set({ level })} maxLength={30} />
          <KnsTextRow label="Thema" value={form.topic} onChange={(topic) => set({ topic })} maxLength={80} />
          <KnsTextRow label="Spitzname als Urheberangabe" value={form.author} onChange={(author) => set({ author })} maxLength={30} />
          <KnsToggleRow
            label={`Ich darf das teilen (${PUBLIC_LICENSE})`}
            hint="Alles ist von mir oder frei verwendbar: keine fremden Bilder, keine Lehrbuchtexte. Andere dürfen es unter Namensnennung weitergeben und bearbeiten."
            checked={form.confirmed}
            onChange={(confirmed) => set({ confirmed })}
          />
        </KnsSection>
      )}
      {error && <KnsBanner>{error}</KnsBanner>}
    </KnsDialog>
  );
}
