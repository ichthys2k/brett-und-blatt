import {
  applyWorksheetCommand,
  EXERCISE_FORM_LABELS,
  mathToPlain,
  renderWorksheet,
  SPACE_STYLE_LABELS,
  WORKSHEET_LIMITS,
  type Worksheet,
  type WorksheetBlock,
  type WorksheetCommand,
  readWorksheetFile,
  WORKSHEET_FILE_EXTENSION,
  WORKSHEET_FILE_MAX_BYTES,
  worksheetFileText,
} from '@brett-und-blatt/engine';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsField, KnsList, KnsListItem, KnsSection, KnsStepperRow, KnsSubTabs, KnsTextRow, KnsToggleRow, math } from '@brett-und-blatt/ui';
import { lazy, Suspense, useRef, useState } from 'react';
import { downloadFile, safeFileName } from '../../lib/download';
import { navigate, paths } from '../../lib/router';
import { findSheets, groupBySeries, seriesOf } from '../../lib/worksheetOverview';
import { addWorksheet, liveWorksheets, randomWorksheetId, removeWorksheet, saveWorksheet, syncedWorksheets, useWorksheets } from '../../lib/worksheetStore';
import { stopWorksheetShare } from '../../lib/worksheetShare';
import { LessonEditor, LessonList } from './Lessons';
import { PrintLayer } from './PrintSheets';
import { ShareSheetDialog } from './ShareSheetDialog';
import { itemPreview, WorksheetExerciseDialog } from './WorksheetExerciseDialog';
import { WorksheetImportDialog } from './WorksheetImport';
import { WorksheetPage } from './WorksheetPages';
import { WorksheetStuff } from './WorksheetStuff';

const WorksheetShow = lazy(() => import('./present/PresentTools').then((m) => ({ default: m.WorksheetShow })));
const PresentSheet = lazy(() => import('./present/PresentSheet').then((m) => ({ default: m.PresentSheet })));

/*
 * Arbeitsblätter im Lernen-Hub (#2247, `#/lernstoff/blaetter`): Liste und Editor mit Vorschau und Druck. Jede Änderung ist ein Befehl für
 * `applyWorksheetCommand` (Engine). Alles bleibt auf dem Gerät bzw. reist verschlüsselt mit dem Spielerpass.
 */

const FULL = `Mehr als ${WORKSHEET_LIMITS.sheets} Blätter gehen nicht, oder der Speicher dieses Geräts ist voll. Lösche zuerst ein altes Blatt.`;

export function WorksheetPart({ sheetId, stuff = false, show = false, present = false, lessons = false, lessonId }: { sheetId?: string; stuff?: boolean; show?: boolean; present?: boolean; lessons?: boolean; lessonId?: string }) {
  if (sheetId) return <Editor id={sheetId} present={present} />;
  if (lessonId) return <LessonEditor id={lessonId} present={present} />;
  return (
    <>
      <KnsSubTabs
        tabs={[
          { id: 'blaetter', label: '📄 Meine Blätter', href: paths.learnHub('blaetter') },
          { id: 'stoff', label: '🔎 Stoff und Aufgaben', href: paths.worksheetStuff },
          { id: 'vorfuehren', label: '📺 Vorführen', href: paths.worksheetShow },
          { id: 'stunden', label: 'Stunden', href: paths.lessons },
        ]}
        current={stuff ? 'stoff' : show ? 'vorfuehren' : lessons ? 'stunden' : 'blaetter'}
        label="Werkstatt"
      />
      {lessons ? (
        <LessonList />
      ) : stuff ? (
        <WorksheetStuff />
      ) : show ? (
        <Suspense fallback={<KnsBanner title="Lädt …" />}>
          <WorksheetShow />
        </Suspense>
      ) : (
        <SheetList />
      )}
    </>
  );
}

const fileName = (sheet: Worksheet) => `${safeFileName(sheet.title, 'arbeitsblatt')}${WORKSHEET_FILE_EXTENSION}`;
const saveFile = (sheet: Worksheet) => downloadFile(fileName(sheet), worksheetFileText(sheet), 'application/json');

const summary = (sheet: Worksheet): string => {
  const exercises = sheet.blocks.filter((b) => b.type === 'exercise').length;
  return [[sheet.subject, sheet.grade && `Klasse ${sheet.grade}`].filter(Boolean).join(' '), `${sheet.blocks.length} Bausteine, ${exercises} Aufgaben`, `geändert am ${new Date(sheet.updatedAt).toLocaleDateString('de')}`].filter(Boolean).join(' · ');
};

function SheetList() {
  const all = useWorksheets();
  const sheets = liveWorksheets(all);
  const synced = new Set(syncedWorksheets(all).map((s) => s.id));
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [importing, setImporting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const groups = groupBySeries(findSheets(sheets, query));
  const grouped = sheets.some((s) => s.series?.trim());
  const read = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setNotice(null);
    const read = file.size > WORKSHEET_FILE_MAX_BYTES ? null : readWorksheetFile(await file.text().catch(() => ''), randomWorksheetId(), Date.now());
    if (!read) return setProblem(`„${file.name}“ ist keine Arbeitsblatt-Datei (${WORKSHEET_FILE_EXTENSION}).`);
    if (sheets.length >= WORKSHEET_LIMITS.sheets || !saveWorksheet(read.sheet)) return setProblem(FULL);
    setNotice(`„${read.sheet.title || 'Arbeitsblatt'}“ eingelesen.${read.dropped > 0 ? ` ${read.dropped} Teile der Datei ließen sich nicht übernehmen.` : ''}`);
  };
  const create = (copyOf?: Worksheet) => {
    const sheet = addWorksheet(copyOf);
    if (!sheet) return setProblem(FULL);
    setProblem(null);
    if (!copyOf) navigate(paths.worksheet(sheet.id));
  };
  const remove = async (sheet: Worksheet) => {
    if (await askConfirm({ title: `„${sheet.title || 'Arbeitsblatt'}“ löschen?`, text: 'Das Blatt verschwindet auch auf deinen anderen Geräten.', action: 'Löschen', danger: true })) {
      if (!removeWorksheet(sheet.id)) return setProblem('Der Speicher ließ sich nicht schreiben.');
      // Ein weitergegebenes Blatt verschwindet auch vom Server.
      void stopWorksheetShare(sheet.id).catch(() => setProblem('Das Blatt ist gelöscht, aber der Link ließ sich ohne Verbindung nicht abschalten.'));
    }
  };
  return (
    <KnsSection title="Arbeitsblätter" hint="Aus deinem Lernstoff zusammenstellen, als Fassung A und B mit Lösungsblatt drucken oder als PDF sichern. Die Blätter liegen auf diesem Gerät und reisen verschlüsselt mit deinem Spielerpass.">
      {problem && (
        <KnsBanner tone="warning" title="Nicht möglich" onClose={() => setProblem(null)}>
          {problem}
        </KnsBanner>
      )}
      {notice && <KnsBanner title={notice} onClose={() => setNotice(null)} />}
      <KnsActionRow label="Neues Arbeitsblatt" action="➕ Anlegen" variant="primary" onAction={() => create()} />
      <KnsActionRow label="Aus einem Dokument" hint="Word, PDF, Markdown oder Text in Bausteine zerlegen und prüfen." action="📥 Importieren" onAction={() => setImporting(true)} />
      {importing && <WorksheetImportDialog sheets={sheets} onClose={() => setImporting(false)} />}
      <KnsActionRow label="Blatt aus einer Datei" hint={`Eine gesicherte ${WORKSHEET_FILE_EXTENSION}-Datei als neues Blatt einlesen.`} action="📂 Einlesen" onAction={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        accept={`${WORKSHEET_FILE_EXTENSION},application/json`}
        hidden
        onChange={(event) => {
          const element = event.target;
          void read(element.files?.[0]).then(() => (element.value = ''));
        }}
      />
      {sheets.length > 0 && <KnsTextRow label="Blätter durchsuchen" type="search" value={query} placeholder="Titel, Reihe oder Inhalt" onChange={setQuery} />}
      {sheets.length === 0 && <KnsEmpty icon="📄" title="Noch kein Arbeitsblatt." />}
      {sheets.length > 0 && groups.length === 0 && <KnsEmpty icon="🔎" title="Kein Blatt passt zur Suche." />}
      {groups.map((group) => (
        <div key={group.series}>
          {grouped && <h3 className="kns-ws-series">{group.series || 'Ohne Reihe'}</h3>}
          <KnsList>
          {group.sheets.map((sheet) => (
            <KnsListItem
              key={sheet.id}
              className="kns-ws-item"
              leading={<span aria-hidden="true">📄</span>}
              title={sheet.title || 'Arbeitsblatt'}
              meta={`${summary(sheet)}${synced.has(sheet.id) ? '' : ' · nur auf diesem Gerät (Abgleich voll)'}`}
              href={paths.worksheet(sheet.id)}
              actions={
                <>
                  <KnsButton variant="quiet" aria-label={`${sheet.title} kopieren`} onClick={() => create(sheet)}>
                    ⧉
                  </KnsButton>
                  <KnsButton variant="quiet" aria-label={`${sheet.title} löschen`} onClick={() => void remove(sheet)}>
                    🗑️
                  </KnsButton>
                </>
              }
            />
          ))}
          </KnsList>
        </div>
      ))}
    </KnsSection>
  );
}

// ---------------------------------------------------------------- Editor

const BLOCK_NAMES: Record<WorksheetBlock['type'], string> = { heading: 'Überschrift', text: 'Text', note: 'Merkkasten', space: 'Schreibfläche', break: 'Seitenumbruch', exercise: 'Aufgabe' };
const BLOCK_ICONS: Record<WorksheetBlock['type'], string> = { heading: '🔤', text: '📝', note: '📌', space: '✏️', break: '✂️', exercise: '🧮' };

function blockMeta(block: WorksheetBlock): string {
  switch (block.type) {
    case 'heading':
    case 'text':
      return mathToPlain(block.text).slice(0, 80) || '(leer)';
    case 'note':
      return mathToPlain(block.title || block.text).slice(0, 80) || '(leer)';
    case 'space':
      return `${SPACE_STYLE_LABELS[block.style]}, ${block.height} mm`;
    case 'break':
      return 'Neue Seite';
    case 'exercise':
      return `${block.items.length} ${block.items.length === 1 ? 'Eintrag' : 'Einträge'} · ${mathToPlain(block.prompt)}`;
  }
}

function Editor({ id, present }: { id: string; present: boolean }) {
  const all = useWorksheets();
  const stored = all.find((s) => s.id === id);
  // Stand, der sich nicht speichern ließ (Speicher voll): Er bleibt hier sichtbar.
  const [draft, setDraft] = useState<Worksheet | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [word, setWord] = useState<'idle' | 'busy'>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const [view, setView] = useState<'A' | 'B'>('A');
  const [solutions, setSolutions] = useState<'aufgaben' | 'loesung'>('aufgaben');
  const sheet = draft && (!stored || draft.updatedAt > stored.updatedAt) ? draft : stored;

  if (!sheet || sheet.deletedAt !== undefined)
    return <KnsEmpty icon="📄" title="Dieses Arbeitsblatt gibt es hier nicht (mehr)." action={<KnsButton onClick={() => navigate(paths.learnHub('blaetter'))}>Zur Liste</KnsButton>} />;

  /** Wendet Befehle nacheinander an und speichert. `false`, wenn nichts davon ging (zu groß oder voll). */
  const run = (...commands: WorksheetCommand[]): boolean => {
    const next = commands.reduce((s, c) => applyWorksheetCommand(s, c), sheet);
    if (next === sheet) return false;
    const saved = saveWorksheet(next);
    setDraft(saved ? null : next);
    setProblem(saved ? null : 'Der Speicher dieses Geräts ist voll: Die letzte Änderung ist nicht gespeichert.');
    return true;
  };
  const add = (block: WorksheetBlock, ...more: WorksheetCommand[]) => {
    if (!run({ type: 'addBlock', block }, ...more) || !canAdd(block)) return setProblem(`Das Blatt ist voll (höchstens ${WORKSHEET_LIMITS.blocks} Bausteine und etwa ${WORKSHEET_LIMITS.bytes / 1000} KB). Nimm weniger Aufgaben oder lege ein zweites Blatt an.`);
    if (block.type !== 'break' && block.type !== 'exercise') setEditing(block.id);
  };
  const canAdd = (block: WorksheetBlock) => applyWorksheetCommand(sheet, { type: 'addBlock', block }) !== sheet;
  const saveWord = async (solved: boolean) => {
    setWord('busy');
    setNotice(null);
    try {
      // Erst beim Herunterladen nachladen.
      const { buildWorksheetDocx, DOCX_MIME } = await import('../../lib/worksheetDocx');
      const { bytes, missing } = await buildWorksheetDocx(sheet, solved);
      downloadFile(`${safeFileName(sheet.title, 'arbeitsblatt')}${solved ? '-loesung' : ''}.docx`, bytes.slice(), DOCX_MIME);
      if (missing) setNotice(`${missing === 1 ? 'Ein Bild ließ' : `${missing} Bilder ließen`} sich nicht in die Word-Datei übernehmen; in der Datei steht dort ein Hinweis. Die Druckansicht zeigt alle.`);
    } catch {
      setProblem('Die Word-Datei ließ sich nicht erzeugen. Bist du beim ersten Mal offline, versuche es mit Verbindung noch einmal.');
    } finally {
      setWord('idle');
    }
  };
  const rendered = renderWorksheet(sheet);
  const version = rendered.versions.find((v) => v.label === view) ?? rendered.versions[0]!;
  const multi = rendered.versions.length > 1;
  const series = seriesOf(liveWorksheets(all));
  const edited = sheet.blocks.find((b) => b.id === editing);
  const meta = (patch: Extract<WorksheetCommand, { type: 'setMeta' }>['patch']) => run({ type: 'setMeta', patch });

  return (
    <>
      <KnsActionRow label="Alle Arbeitsblätter" action="‹ Zur Liste" onAction={() => navigate(paths.learnHub('blaetter'))} />
      {problem && (
        <KnsBanner tone="warning" title="Achtung" onClose={() => setProblem(null)}>
          {problem}
        </KnsBanner>
      )}
      <div className="kns-ws">
        <div>
          <KnsSection title="Blatt">
            <KnsTextRow label="Titel" value={sheet.title} maxLength={WORKSHEET_LIMITS.title} onChange={(title) => meta({ title })} />
            <KnsTextRow label="Fach" value={sheet.subject} maxLength={WORKSHEET_LIMITS.short} onChange={(subject) => meta({ subject })} />
            <KnsTextRow label="Klasse" value={sheet.grade} maxLength={WORKSHEET_LIMITS.short} onChange={(grade) => meta({ grade })} />
            <KnsTextRow label="Reihe" hint="Unterrichtsreihe, nach der die Liste gruppiert." value={sheet.series ?? ''} maxLength={WORKSHEET_LIMITS.short} placeholder="z. B. Brüche" onChange={(series) => meta({ series })} />
            {series.length > 0 && <KnsChoiceRow label="Vorhandene Reihe" value={sheet.series ?? ''} choices={[{ value: '', label: 'Ohne Reihe' }, ...series.map((s) => ({ value: s, label: s }))]} onChange={(value) => meta({ series: value })} mode="dialog" />}
            <KnsTextRow label="Hinweis oben" value={sheet.intro} maxLength={500} placeholder="z. B. Du hast 20 Minuten." onChange={(intro) => meta({ intro })} />
            <KnsChoiceRow label="Fassungen" hint="Fassung B: andere Zahlen, anders gemischt." value={String(sheet.versions)} choices={[{ value: '1', label: 'Eine' }, { value: '2', label: 'A und B' }]} onChange={(v) => meta({ versions: v === '2' ? 2 : 1 })} />
            <KnsToggleRow label="Zeile für den Namen" checked={sheet.nameLine} onChange={(nameLine) => meta({ nameLine })} />
            <KnsToggleRow label="Zeile für das Datum" checked={sheet.dateLine} onChange={(dateLine) => meta({ dateLine })} />
            <KnsActionRow label="Zahlen und Mischung" action="🎲 Neu würfeln" onAction={() => meta({ seed: randomWorksheetId() })} />
          </KnsSection>
          <KnsSection title="Bausteine" hint="Antippen zum Bearbeiten.">
            {sheet.blocks.length === 0 ? (
              <KnsEmpty icon="🧩" title="Das Blatt ist noch leer." />
            ) : (
              <KnsList>
                {sheet.blocks.map((block, i) => (
                  <KnsListItem
                    key={block.id}
                    focusId={`baustein:${block.id}`}
                    leading={<span aria-hidden="true">{BLOCK_ICONS[block.type]}</span>}
                    title={block.type === 'exercise' ? EXERCISE_FORM_LABELS[block.form] : BLOCK_NAMES[block.type]}
                    meta={blockMeta(block)}
                    onActivate={() => setEditing(block.id)}
                    actions={
                      <>
                        <KnsButton variant="quiet" aria-label={`${BLOCK_NAMES[block.type]} ${i + 1} nach oben`} disabled={i === 0} onClick={() => run({ type: 'moveBlock', id: block.id, to: i - 1 })}>
                          ↑
                        </KnsButton>
                        <KnsButton variant="quiet" aria-label={`${BLOCK_NAMES[block.type]} ${i + 1} nach unten`} disabled={i === sheet.blocks.length - 1} onClick={() => run({ type: 'moveBlock', id: block.id, to: i + 1 })}>
                          ↓
                        </KnsButton>
                      </>
                    }
                  />
                ))}
              </KnsList>
            )}
          </KnsSection>
          <KnsSection title="Baustein hinzufügen">
            <div className="kns-ws-add">
              <KnsButton variant="primary" onClick={() => setAdding(true)}>
                🧮 Aufgaben
              </KnsButton>
              <KnsButton onClick={() => setImporting(true)}>📥 Aus Dokument</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'heading', text: '' })}>🔤 Überschrift</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'text', text: '' })}>📝 Text</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'note', title: 'Merke', text: '' })}>📌 Merkkasten</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'space', style: 'grid', height: 60 })}>✏️ Schreibfläche</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'break' })}>✂️ Seitenumbruch</KnsButton>
            </div>
          </KnsSection>
          <KnsSection title="Am Gerät">
            <KnsActionRow label="Am Gerät lösen" hint="Selbst ausprobieren, wie Kinder das Blatt sehen." action="Ausprobieren" onAction={() => navigate(paths.sheetSolve(sheet.id))} />
            <KnsActionRow label="An Kinder geben" hint="Als Link oder QR-Code; die Antworten bleiben auf den Geräten der Kinder." action="Link und QR-Code" variant="primary" onAction={() => setSharing(true)} />
          </KnsSection>
          <KnsSection title="Ausgeben">
            <KnsActionRow label="Am Beamer vorführen" hint="Aufgabe für Aufgabe im Vollbild, Lösungen auf Knopfdruck." action="📺 Vorführen" variant="primary" onAction={() => navigate(paths.worksheetPresent(sheet.id))} />
            <KnsActionRow label="Arbeitsblatt und Lösungsblatt" hint="Im Druckfenster „Als PDF speichern“ wählen, um eine Datei zu bekommen." action="🖨️ Drucken / PDF" onAction={() => setPrinting(true)} />
            <KnsActionRow label="Arbeitsblatt als Word-Datei" hint="Zum Weiterbearbeiten; Formeln stehen als Text darin." action="📄 .docx" disabled={word === 'busy'} onAction={() => void saveWord(false)} />
            <KnsActionRow label="Lösungsblatt als Word-Datei" hint="Eigene Datei mit den Lösungen aller Fassungen." action="📄 .docx" disabled={word === 'busy'} onAction={() => void saveWord(true)} />
            {notice && <KnsBanner title={notice} onClose={() => setNotice(null)} />}
            <KnsActionRow label="Als Datei sichern" hint="Zum Aufheben oder Weitergeben; in der Liste wieder einlesbar." action="💾 Sichern" onAction={() => saveFile(sheet)} />
          </KnsSection>
        </div>
        <KnsSection title="Vorschau" className="kns-ws-preview">
          {multi && <KnsChoiceRow label="Fassung" value={version.label} choices={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }]} onChange={setView} />}
          <KnsChoiceRow label="Blatt" value={solutions} choices={[{ value: 'aufgaben', label: 'Aufgaben' }, { value: 'loesung', label: 'Lösungen' }]} onChange={setSolutions} />
          <div className="kns-ws-paper">
            <WorksheetPage sheet={sheet} version={version} multi={multi} solutions={solutions === 'loesung'} />
          </div>
        </KnsSection>
      </div>
      {adding && (
        <WorksheetExerciseDialog
          onClose={() => setAdding(false)}
          onAdd={(block, topic) => {
            setAdding(false);
            add(
              { ...block, id: randomWorksheetId() },
              { type: 'setMeta', patch: { ...(sheet.subject ? {} : { subject: topic.subject }), ...(sheet.grade ? {} : { grade: topic.grade }) } },
            );
          }}
        />
      )}
      {sharing && <ShareSheetDialog sheet={sheet} onClose={() => setSharing(false)} />}
      {importing && (
        <WorksheetImportDialog
          target={sheet}
          onClose={() => {
            setImporting(false);
            setDraft(null);
          }}
        />
      )}
      {edited && (
        <BlockDialog
          block={edited}
          run={run}
          onClose={() => setEditing(null)}
          onRemove={async () => {
            if (!(await askConfirm({ title: `${BLOCK_NAMES[edited.type]} entfernen?`, action: 'Entfernen', danger: true }))) return;
            run({ type: 'removeBlock', id: edited.id });
            setEditing(null);
          }}
        />
      )}
      {present && (
        <Suspense fallback={null}>
          <PresentSheet sheet={sheet} onClose={() => navigate(paths.worksheet(sheet.id))} />
        </Suspense>
      )}
      {printing && (
        <PrintLayer title={sheet.title || 'Arbeitsblatt'} onClose={() => setPrinting(false)}>
          {[false, true].flatMap((solved) => rendered.versions.map((v) => <WorksheetPage key={`${solved}-${v.label}`} sheet={sheet} version={v} multi={multi} solutions={solved} />))}
        </PrintLayer>
      )}
    </>
  );
}

function BlockDialog({ block, run, onClose, onRemove }: { block: WorksheetBlock; run: (command: WorksheetCommand) => boolean; onClose: () => void; onRemove: () => void }) {
  const update = (patch: Record<string, unknown>) => run({ type: 'updateBlock', id: block.id, patch });
  const area = (label: string, value: string, key: string) => (
    <KnsField label={label} hint="Formeln wie in Anki: \(\frac{1}{2}\)">
      <textarea className="kns-input" rows={5} maxLength={WORKSHEET_LIMITS.text} value={value} onChange={(event) => update({ [key]: event.target.value })} />
    </KnsField>
  );
  return (
    <KnsDialog
      title={BLOCK_NAMES[block.type]}
      onClose={onClose}
      actions={
        <>
          <KnsButton variant="danger" onClick={onRemove}>
            Entfernen
          </KnsButton>
          <KnsButton variant="primary" onClick={onClose}>
            Fertig
          </KnsButton>
        </>
      }
    >
      {block.type === 'heading' && <KnsTextRow label="Überschrift" value={block.text} maxLength={WORKSHEET_LIMITS.title} onChange={(text) => update({ text })} />}
      {block.type === 'text' && area('Text', block.text, 'text')}
      {block.type === 'note' && (
        <>
          <KnsTextRow label="Titel" value={block.title} maxLength={WORKSHEET_LIMITS.title} onChange={(title) => update({ title })} />
          {area('Merksatz', block.text, 'text')}
        </>
      )}
      {block.type === 'space' && (
        <>
          <KnsChoiceRow label="Art" value={block.style} choices={(['lines', 'grid', 'primary'] as const).map((value) => ({ value, label: SPACE_STYLE_LABELS[value] }))} onChange={(style) => update({ style })} mode="dialog" />
          <KnsStepperRow label="Höhe" value={block.height} min={10} max={WORKSHEET_LIMITS.space} step={5} format={(n) => `${n} mm`} onChange={(height) => update({ height })} />
        </>
      )}
      {block.type === 'break' && <KnsBanner title="Seitenumbruch">Alles danach beginnt beim Drucken auf einer neuen Seite.</KnsBanner>}
      {block.type === 'exercise' && (
        <>
          <KnsTextRow label="Arbeitsauftrag" value={block.prompt} maxLength={500} onChange={(prompt) => update({ prompt })} />
          <KnsStepperRow label="Punkte je Teilaufgabe" value={block.points} min={0} max={WORKSHEET_LIMITS.points} onChange={(points) => update({ points })} />
          {block.items.some((i) => i.kind === 'task') && <KnsStepperRow label="Aufgaben je Vorlage" value={block.perItem} min={1} max={WORKSHEET_LIMITS.perItem} onChange={(perItem) => update({ perItem })} />}
          {block.form !== 'match' && block.form !== 'cloze' && (
            <>
              <KnsStepperRow label="Platz zum Schreiben" value={block.space} min={0} max={80} step={2} format={(n) => `${n} mm`} onChange={(space) => update({ space })} />
              <KnsToggleRow label="Zweispaltig" checked={block.columns === 2} onChange={(two) => update({ columns: two ? 2 : 1 })} />
            </>
          )}
          <KnsList>
            {block.items.map((item) => (
              <KnsListItem
                key={item.id}
                title={math(itemPreview(item))}
                actions={
                  <KnsButton variant="quiet" aria-label={`${mathToPlain(itemPreview(item))} entfernen`} disabled={block.items.length === 1} onClick={() => update({ items: block.items.filter((i) => i.id !== item.id) })}>
                    ✕
                  </KnsButton>
                }
              />
            ))}
          </KnsList>
        </>
      )}
    </KnsDialog>
  );
}
