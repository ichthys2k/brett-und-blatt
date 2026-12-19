import { ALL_BUB_NOTETYPES, importTextFile, parseTextFile, suggestImport } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsInfoRow, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isTableName } from '../../lib/learnFormat';
import { loadCollection, saveCollection } from '../../lib/library';
import { QUESTION_FILE_ACCEPT, QUESTION_FILE_LIMIT_TEXT, QuestionImportError, readQuestionImport, type QuestionImportReading } from '../../lib/questionImport';

/*
 * Fragen-Import (#1767): Fragenbanken aus Kahoot, Blooket, Quizlet, Moodle, QTI (Canvas, Brightspace, Blackboard) und Respondus einlesen.
 * Muster „Schritte“ wie beim Anki-Paket: Datei wählen → Prüfen (übernommene und übersprungene Fragen mit Grund) → Übernehmen.
 * Die Bibliothek wird erst beim Wählen einer Datei nachgeladen; nichts verlässt das Gerät. Logik in `packages/engine/src/fragenimport/`.
 */

const NAME_MAX = 80;

/** `file` und `format` kommen aus „Lernpaket einlesen“ (Datei schon gewählt); `onTable` öffnet eine nicht erkannte Textdatei als Anki-Text/CSV. */
export function ConsoleQuestionImport({ onClose, file: initial, format, onTable }: { onClose: () => void; file?: File; format?: string; onTable?: (file: File) => void }) {
  const [tried, setTried] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<QuestionImportReading | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ notes: number; updated: number; name: string } | null>(null);
  const view = useMemo(() => (reading ? reading.convert(name.trim().slice(0, NAME_MAX) || reading.name) : null), [reading, name]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setReading(null);
    setDone(null);
    try {
      setTried(file);
      const read = await readQuestionImport({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, format ? { format } : {});
      setReading(read);
      setName(read.name);
    } catch (e) {
      setError(e instanceof QuestionImportError ? e.message : 'Die Datei konnte nicht gelesen werden.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  useEffect(() => {
    if (initial) void pick(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const take = () => {
    if (!view || view.notes === 0) return;
    let col = loadCollection();
    // Die Notiztypen von Brett & Blatt (Quizfrage, Begriff) müssen in der Sammlung stehen, sonst findet der Import sie nicht.
    col = { ...col, notetypes: [...col.notetypes, ...ALL_BUB_NOTETYPES.filter((n) => !col.notetypes.some((x) => x.id === n.id))] };
    const file = parseTextFile(view.text);
    const result = importTextFile(col, file, suggestImport(col, file));
    saveCollection(result.col);
    setDone({ notes: result.log.new, updated: result.log.updated, name: view.name });
    setReading(null);
  };

  const step = done ? 3 : reading ? 2 : 1;
  return (
    <KnsDialog
      title="Lernpaket einlesen"
      size="l"
      onClose={onClose}
      actions={
        step === 2 ? (
          <KnsButton variant="primary" disabled={!view || view.notes === 0} onClick={take}>
            {view ? `${view.questions} ${view.questions === 1 ? 'Frage' : 'Fragen'} übernehmen` : 'Übernehmen'}
          </KnsButton>
        ) : step === 3 ? (
          <KnsButton variant="primary" onClick={onClose}>
            Fertig
          </KnsButton>
        ) : undefined
      }
    >
      <ol className="kns-steps" aria-label="Schritte">
        {['1 Datei', '2 Prüfen', '3 Fertig'].map((label, index) => (
          <li key={label} aria-current={step === index + 1 ? 'step' : undefined}>
            {label}
          </li>
        ))}
      </ol>
      {step === 1 && (
        <KnsSection hint={`Fragen aus Kahoot, Blooket, Quizlet, Moodle (XML, GIFT, Aiken), QTI-Paketen (Canvas, Brightspace, Blackboard) oder Respondus, bis ${QUESTION_FILE_LIMIT_TEXT}. Alles geschieht auf diesem Gerät; nichts wird hochgeladen. Die Art der Datei wird erkannt.`}>
          <KnsActionRow label="Datei wählen" hint=".csv, .xlsx, .txt, .xml, .gift, .zip u. a." action={busy ? 'Einen Moment …' : '📂 Auswählen'} variant="primary" disabled={busy} onAction={() => input.current?.click()} />
          <input ref={input} type="file" accept={QUESTION_FILE_ACCEPT} hidden onChange={(event) => void pick(event.target.files?.[0])} />
        </KnsSection>
      )}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      {error && tried && onTable && isTableName(tried.name) && <KnsActionRow label="Stattdessen als Anki-Text oder CSV öffnen" hint="Spalten selbst zuordnen" action="Öffnen" onAction={() => onTable(tried)} />}
      {step === 2 && reading && view && (
        <>
          <KnsSection title="Das steht in der Datei" hint={`Gelesen als ${reading.formatLabel}.`}>
            <KnsInfoRow label="Übernommene Fragen" value={String(view.questions)} />
            {view.byKind.map((kind) => (
              <KnsInfoRow key={kind.label} label={kind.label} value={String(kind.count)} />
            ))}
            <KnsInfoRow label="Übersprungen" value={String(view.skipped.length)} />
            <KnsTextRow label="Name des Pakets" hint="Die Fragen kommen in den Stapel „Fragen-Import“ unter diesem Namen." value={name} maxLength={NAME_MAX} onChange={setName} />
          </KnsSection>
          {view.notes === 0 && <KnsBanner tone="warning">Aus dieser Datei lässt sich keine Frage übernehmen.</KnsBanner>}
          {view.skipped.length > 0 && (
            <KnsSection title="Prüfbericht: übersprungen" hint="Diese Fragen kann Brett & Blatt nicht abbilden. Sie bleiben in deiner Datei unverändert.">
              {view.skipped.map((item, index) => (
                <KnsInfoRow key={index} label={item.title} hint={item.reason} value="⚠️" />
              ))}
            </KnsSection>
          )}
          {view.notices.length > 0 && (
            <KnsSection title="Übernommen mit Einschränkung">
              {view.notices.map((item, index) => (
                <KnsInfoRow key={index} label={item.title} hint={item.reason} value="ℹ️" />
              ))}
            </KnsSection>
          )}
        </>
      )}
      {step === 3 && done && (
        <KnsBanner tone="success" title="Eingelesen">
          {done.notes} neue Karten{done.updated > 0 ? `, ${done.updated} aktualisiert` : ''} im Stapel „Fragen-Import::{done.name}“. Du findest sie im Lernen-Hub unter „Stoffe“ und unter „Meine Pakete“; Zuordnungen und Karteikarten stehen dort als Paare.
        </KnsBanner>
      )}
    </KnsDialog>
  );
}
