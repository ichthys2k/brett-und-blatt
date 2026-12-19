import { KnsActionRow, KnsBanner, KnsChoiceRow, KnsDialog, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';
import { detectRoute, IMPORT_FORMATS, type ImportRoute } from '../../lib/learnFormat';

/*
 * Lernpaket einlesen (Refs #1767): ein gemeinsamer Einstieg für alle Formate (Anki-Paket, Anki-Text und CSV, Kahoot, Blooket, Quizlet,
 * Moodle, QTI, Respondus). Datei wählen, die Art wird erkannt, oder das Format von Hand wählen; danach öffnet sich der Dialog des Weges
 * mit der Datei (`ConsoleQuestionImport`, `ConsoleTextImport`, Anki-Paket in `ConsoleMyPacks`). Nichts wird hochgeladen.
 */

export interface PickedImport {
  route: ImportRoute;
  /** Kennung des Formats in der Bibliothek, wenn von Hand gewählt. */
  format?: string;
  file?: File;
}

const AUTO = 'auto';
const ACCEPT = '.apkg,.colpkg,.csv,.tsv,.xlsx,.txt,.text,.xml,.gift,.aiken,.zip,.imscc,.qti,.dat,.docx,.md,.h5p';

export function ConsoleLearnImport({ onClose, onPick }: { onClose: () => void; onPick: (picked: PickedImport) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [choice, setChoice] = useState(AUTO);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const manual = IMPORT_FORMATS.find((f) => f.id === choice);
      if (manual) return onPick({ route: manual.route, ...(manual.format ? { format: manual.format } : {}), file });
      onPick({ route: detectRoute(file.name, new Uint8Array(await file.slice(0, 4096).arrayBuffer())), file });
    } catch {
      setError('Die Datei konnte nicht geöffnet werden.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <KnsDialog title="Lernpaket einlesen" size="l" onClose={onClose}>
      <KnsSection hint="Die Art der Datei wird erkannt. Alles geschieht auf diesem Gerät; nichts wird hochgeladen.">
        <KnsChoiceRow
          label="Format"
          mode="dialog"
          value={choice}
          onChange={setChoice}
          choices={[{ value: AUTO, label: 'Automatisch erkennen' }, ...IMPORT_FORMATS.map((f) => ({ value: f.id, label: f.label }))]}
        />
        <KnsActionRow label="Datei wählen" hint="Eine Datei aus einem der Formate unten" action={busy ? 'Einen Moment …' : '📂 Auswählen'} variant="primary" disabled={busy} data-kns-autofocus="" onAction={() => input.current?.click()} />
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(event) => void pick(event.target.files?.[0])} />
        <KnsActionRow label="Text einfügen" hint="Karten aus Excel, Google Sheets oder einer KI: eine Karte je Zeile" action="📋 Einfügen" onAction={() => onPick({ route: 'text' })} />
      </KnsSection>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      <KnsSection title="Diese Formate gehen">
        {IMPORT_FORMATS.map((f) => (
          <KnsInfoRow key={f.id} label={f.label} hint={f.hint} value="" />
        ))}
      </KnsSection>
    </KnsDialog>
  );
}
