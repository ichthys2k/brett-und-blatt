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
} from '@brett-und-blatt/engine';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsField, KnsList, KnsListItem, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow, math } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { navigate, paths } from '../../lib/router';
import { addWorksheet, liveWorksheets, randomWorksheetId, removeWorksheet, saveWorksheet, syncedWorksheets, useWorksheets } from '../../lib/worksheetStore';
import { PrintLayer } from './PrintSheets';
import { itemPreview, WorksheetExerciseDialog } from './WorksheetExerciseDialog';
import { WorksheetPage } from './WorksheetPages';

/*
 * Arbeitsblätter im Lernen-Hub (#2247, `#/lernstoff/blaetter`): Liste und Editor mit Vorschau und Druck. Jede Änderung ist ein Befehl für
 * `applyWorksheetCommand` (Engine). Alles bleibt auf dem Gerät bzw. reist verschlüsselt mit dem Spielerpass.
 */

const FULL = `Mehr als ${WORKSHEET_LIMITS.sheets} Blätter gehen nicht, oder der Speicher dieses Geräts ist voll. Lösche zuerst ein altes Blatt.`;

export function WorksheetPart({ sheetId }: { sheetId?: string }) {
  return sheetId ? <Editor id={sheetId} /> : <SheetList />;
}

const summary = (sheet: Worksheet): string => {
  const exercises = sheet.blocks.filter((b) => b.type === 'exercise').length;
  return [[sheet.subject, sheet.grade && `Klasse ${sheet.grade}`].filter(Boolean).join(' '), `${sheet.blocks.length} Bausteine, ${exercises} Aufgaben`, `geändert am ${new Date(sheet.updatedAt).toLocaleDateString('de')}`].filter(Boolean).join(' · ');
};

function SheetList() {
  const all = useWorksheets();
  const sheets = liveWorksheets(all);
  const synced = new Set(syncedWorksheets(all).map((s) => s.id));
  const [problem, setProblem] = useState<string | null>(null);
  const create = (copyOf?: Worksheet) => {
    const sheet = addWorksheet(copyOf);
    if (!sheet) return setProblem(FULL);
    setProblem(null);
    if (!copyOf) navigate(paths.worksheet(sheet.id));
  };
  const remove = async (sheet: Worksheet) => {
    if (await askConfirm({ title: `„${sheet.title || 'Arbeitsblatt'}“ löschen?`, text: 'Das Blatt verschwindet auch auf deinen anderen Geräten.', action: 'Löschen', danger: true })) {
      if (!removeWorksheet(sheet.id)) setProblem('Der Speicher ließ sich nicht schreiben.');
    }
  };
  return (
    <KnsSection title="Arbeitsblätter" hint="Aus deinem Lernstoff zusammenstellen, als Fassung A und B mit Lösungsblatt drucken oder als PDF sichern. Die Blätter liegen auf diesem Gerät und reisen verschlüsselt mit deinem Spielerpass.">
      {problem && (
        <KnsBanner tone="warning" title="Nicht möglich" onClose={() => setProblem(null)}>
          {problem}
        </KnsBanner>
      )}
      <KnsActionRow label="Neues Arbeitsblatt" action="➕ Anlegen" variant="primary" onAction={() => create()} />
      {sheets.length === 0 ? (
        <KnsEmpty icon="📄" title="Noch kein Arbeitsblatt." />
      ) : (
        <KnsList>
          {sheets.map((sheet) => (
            <KnsListItem
              key={sheet.id}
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
      )}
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

function Editor({ id }: { id: string }) {
  const stored = useWorksheets().find((s) => s.id === id);
  // Stand, der sich nicht speichern ließ (Speicher voll): Er bleibt hier sichtbar.
  const [draft, setDraft] = useState<Worksheet | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [printing, setPrinting] = useState(false);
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
  const rendered = renderWorksheet(sheet);
  const version = rendered.versions.find((v) => v.label === view) ?? rendered.versions[0]!;
  const multi = rendered.versions.length > 1;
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
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'heading', text: '' })}>🔤 Überschrift</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'text', text: '' })}>📝 Text</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'note', title: 'Merke', text: '' })}>📌 Merkkasten</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'space', style: 'grid', height: 60 })}>✏️ Schreibfläche</KnsButton>
              <KnsButton onClick={() => add({ id: randomWorksheetId(), type: 'break' })}>✂️ Seitenumbruch</KnsButton>
            </div>
          </KnsSection>
          <KnsSection title="Ausgeben">
            <KnsActionRow label="Arbeitsblatt und Lösungsblatt" hint="Im Druckfenster „Als PDF speichern“ wählen, um eine Datei zu bekommen." action="🖨️ Drucken / PDF" onAction={() => setPrinting(true)} />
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
