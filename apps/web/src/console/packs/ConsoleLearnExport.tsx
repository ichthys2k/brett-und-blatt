import { deckSummaries } from '@brett-und-blatt/engine';
import { EXPORT_FORMATS, exportFormat, type ExportFormatId } from '@brett-und-blatt/engine/fragenexport';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsInfoRow, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { listPacks, loadPackLight } from '../../lib/ankiStore';
import { OWN } from '../../lib/collectionSource';
import { downloadFile } from '../../lib/download';
import { buildExport, countNotes, type ExportResult, type ExportSource } from '../../lib/learnExport';
import { loadCollection } from '../../lib/library';
import { ConsoleTextExport } from './ConsoleAnkiText';

/*
 * Lernpaket ausgeben (Refs #1767): Paket und Format wählen, Datei speichern. Alle Formate stehen gleichberechtigt in einer Liste (Anki-Text
 * und Anki-Paket, CSV, Kahoot, Blooket, Quizlet, Moodle GIFT und XML, Aiken, QTI). Der Bericht nennt, was ein Format nicht kann
 * (Falschantworten, Bilder, Paare), und was ausgelassen wurde. Logik in `packages/engine/src/fragenexport/`, Dateibau in `lib/learnExport.ts`.
 */

const NAME_MAX = 80;

export function ConsoleLearnExport({ onClose }: { onClose: () => void }) {
  const [own] = useState(loadCollection);
  const [stored, setStored] = useState<{ id: string; name: string }[]>([]);
  const [sourceId, setSourceId] = useState('own:all');
  const [format, setFormat] = useState<ExportFormatId>('kahoot');
  const [loaded, setLoaded] = useState<ExportSource | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [ankiOptions, setAnkiOptions] = useState(false);

  useEffect(() => {
    listPacks().then((packs) => setStored(packs.map((p) => ({ id: p.id, name: p.name }))), () => setStored([]));
  }, []);

  const choices = useMemo(
    () => [
      { value: 'own:all', label: `Alle eigenen Karten (${own.notes.length})` },
      ...deckSummaries(own)
        .filter((d) => d.notes > 0)
        .map((d) => ({ value: `own:deck:${d.id}`, label: `${d.name} (${d.notes})` })),
      ...stored.map((p) => ({ value: `pack:${p.id}`, label: `📦 ${p.name}` })),
    ],
    [own, stored],
  );
  const label = choices.find((c) => c.value === sourceId)?.label.replace(/ \(\d+\)$/, '') ?? 'Lernpaket';

  const lastName = useRef('');
  // Quelle laden (eigene Sammlung sofort, eingelesene Pakete aus dem Speicher).
  useEffect(() => {
    let alive = true;
    setLoaded(null);
    const finish = (source: ExportSource | null) => alive && (setLoaded(source), setName((n) => (n && n !== lastName.current ? n : (source?.label ?? ''))), (lastName.current = source?.label ?? ''));
    if (sourceId === 'own:all') finish({ id: sourceId, label: 'Eigene Karten', collection: own, mediaOwner: OWN });
    else if (sourceId.startsWith('own:deck:')) {
      const deckId = Number(sourceId.slice('own:deck:'.length));
      finish({ id: sourceId, label: own.decks.find((d) => d.id === deckId)?.name.split('::').at(-1) ?? 'Stapel', collection: own, deckId, mediaOwner: OWN });
    } else {
      const id = sourceId.slice('pack:'.length);
      void loadPackLight(id).then(
        (pack) => finish(pack ? { id: sourceId, label: pack.name, collection: pack.collection, mediaOwner: id } : null),
        () => finish(null),
      );
    }
    return () => {
      alive = false;
    };
  }, [sourceId, own]);

  const info = exportFormat(format);
  // Vorschau und Datei: Fragenformate sofort, Anki-Formate erst beim Speichern (Paket ist groß).
  useEffect(() => {
    let alive = true;
    setResult(null);
    setError(null);
    setSaved(false);
    if (!loaded || info.anki) return;
    buildExport(loaded, format, name.trim().slice(0, NAME_MAX) || loaded.label).then(
      (r) => alive && setResult(r),
      () => alive && setError('Die Datei konnte nicht erstellt werden.'),
    );
    return () => {
      alive = false;
    };
  }, [loaded, format, name, info.anki]);

  const save = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    try {
      const r = result ?? (await buildExport(loaded, format, name.trim().slice(0, NAME_MAX) || loaded.label));
      downloadFile(r.fileName, r.bytes as BlobPart, r.mime);
      setSaved(true);
    } catch {
      setError('Die Datei konnte nicht erstellt werden.');
    } finally {
      setBusy(false);
    }
  };

  const count = result?.written ?? (loaded ? countNotes(loaded) : 0);
  return (
    <>
      <KnsDialog
        title="Lernpaket ausgeben"
        size="l"
        onClose={onClose}
        actions={
          <KnsButton variant="primary" disabled={busy || !loaded || count === 0} onClick={() => void save()}>
            {busy ? 'Einen Moment …' : '💾 Datei speichern'}
          </KnsButton>
        }
      >
        <KnsSection hint="Die Datei lässt sich in anderen Werkzeugen einlesen. Alles geschieht auf diesem Gerät.">
          <KnsChoiceRow label="Paket" mode="dialog" value={sourceId} onChange={setSourceId} choices={choices} />
          <KnsChoiceRow<ExportFormatId> label="Format" mode="dialog" value={format} onChange={setFormat} choices={EXPORT_FORMATS.map((f) => ({ value: f.id, label: `${f.label} (.${f.ext})`, hint: f.hint }))} />
          <KnsTextRow label="Name" hint="Dateiname und Titel in der Datei" value={name} maxLength={NAME_MAX} onChange={setName} />
        </KnsSection>
        <KnsBanner tone="info">{info.hint}.</KnsBanner>
        {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        {loaded && (
          <KnsSection title="Das kommt in die Datei">
            <KnsInfoRow label={info.anki ? 'Notizen' : 'Fragen'} value={String(count)} />
            {result?.byKind.map((k) => (
              <KnsInfoRow key={k.label} label={k.label} value={String(k.count)} />
            ))}
            <KnsInfoRow label="Ausgelassen" value={String(result?.skipped.length ?? 0)} />
          </KnsSection>
        )}
        {loaded && count === 0 && <KnsBanner tone="warning">In diesem Paket gibt es nichts, was sich in diesem Format ausgeben lässt.</KnsBanner>}
        {result && result.skipped.length > 0 && (
          <KnsSection title="Nicht ausgegeben">
            {result.skipped.map((item, index) => (
              <KnsInfoRow key={index} label={item.title} hint={item.reason} value="⚠️" />
            ))}
          </KnsSection>
        )}
        {result && result.notices.length > 0 && (
          <KnsSection title="Mit Einschränkung">
            {result.notices.map((item, index) => (
              <KnsInfoRow key={index} label={item.title} hint={item.reason} value="ℹ️" />
            ))}
          </KnsSection>
        )}
        {info.anki && (
          <KnsSection title="Anki-Optionen">
            <KnsBanner tone="info">Medien (Bilder, Töne) gibt es nur im Anki-Paket. Mehr Optionen (Lernstand mitgeben, Spalten, Teilen per Link) stehen im ausführlichen Dialog.</KnsBanner>
            <KnsActionRow label="Weitere Optionen für Anki-Text und -Paket" hint="Spalten, Lernstand, Teilen per Link" action="Öffnen" onAction={() => setAnkiOptions(true)} />
          </KnsSection>
        )}
        {saved && (
          <KnsBanner tone="success" title="Gespeichert">
            Die Datei liegt in deinen Downloads. {info.choicesOnly ? 'Beim Einlesen im anderen Werkzeug ggf. die Hinweise oben beachten.' : ''}
          </KnsBanner>
        )}
      </KnsDialog>
      {ankiOptions && <ConsoleTextExport onClose={() => setAnkiOptions(false)} />}
    </>
  );
}
