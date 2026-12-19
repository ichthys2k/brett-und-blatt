import { ALL_BUB_NOTETYPES, addDeck, convertH5p, deckSummaries, exportTextFile, importTextFile, learnCards, parseTextFile, suggestImport, type DuplicateMode, type TextImportLog, type TextImportOptions } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsField, KnsInfoRow, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { exportApkg } from '../../lib/ankiPackage';
import { h5pFilter } from '../../lib/h5pFilter';
import { loadMedia } from '../../lib/ankiStore';
import { currentArchiveLink, publishArchive, stopArchiveShare } from '../../lib/archiveShare';
import { OWN } from '../../lib/collectionSource';
import { downloadFile } from '../../lib/download';
import { loadLearnBook } from '../../lib/learnStore';
import { loadCollection, saveCollection } from '../../lib/library';
import { GAME_SERVER } from '../../lib/server';
import { LinkDialog } from '../LinkDialog';

/*
 * Anki-Text in der Konsole (#650, Nachbau von `AnkiImport`/`AnkiExport` aus `screens/AnkiText.tsx`): Text einfügen
 * oder Datei wählen, Spalten zuordnen, Duplikate wie in Anki; Ausgabe als Text, Datei oder Anki-Paket und Teilen.
 * Für längere Texte ist eine echte Tastatur empfohlen. Logik in `packages/engine/src/anki/textfile.ts`.
 */

const FILE_MAX = 5 * 1024 * 1024;
const DELIMITER_NAME = { tab: 'Tabulator', pipe: 'Senkrechtstrich', semicolon: 'Semikolon', colon: 'Doppelpunkt', comma: 'Komma', space: 'Leerzeichen' } as const;

export function ConsoleTextImport({ onClose, file: initial }: { onClose: () => void; file?: File }) {
  const [col, setCol] = useState(loadCollection);
  const [h5pReport, setH5pReport] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<TextImportOptions | null>(null);
  const [deckChoice, setDeckChoice] = useState<number | 'new'>(0);
  const [deckName, setDeckName] = useState('');
  const [log, setLog] = useState<TextImportLog | null>(null);
  const file = useMemo(() => (text.trim() ? parseTextFile(text) : null), [text]);
  useEffect(() => {
    if (!file) return setOpts(null);
    const suggested = suggestImport(col, file);
    setOpts(suggested);
    setDeckChoice(suggested.deckId);
    setLog(null);
  }, [file, col]);
  const pick = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (chosen.size > FILE_MAX) return setError('Die Datei ist zu groß (höchstens 5 MB).');
    setError(null);
    if (/\.h5p$/i.test(chosen.name)) {
      try {
        const { unzipSync } = await import('fflate');
        const result = convertH5p(unzipSync(new Uint8Array(await chosen.arrayBuffer()), { filter: h5pFilter() }), `H5P::${chosen.name.replace(/\.h5p$/i, '')}`);
        // Die Notiztypen von Brett & Blatt (Quizfrage u. a.) müssen in der Sammlung stehen, sonst findet der Import sie nicht.
        setCol((c) => ({ ...c, notetypes: [...c.notetypes, ...ALL_BUB_NOTETYPES.filter((n) => !c.notetypes.some((x) => x.id === n.id))] }));
        setH5pReport(`${result.notes} Karten aus „${result.title}“${result.license ? ` (${result.license})` : ''}.${result.skipped.length ? ` Übersprungen: ${result.skipped.map((x) => `${x.title}: ${x.reason}`).join('; ')}.` : ''}`);
        setText(result.notes ? result.text : '');
      } catch {
        setH5pReport(null);
        setError('Diese H5P-Datei konnte nicht gelesen werden.');
      }
      return;
    }
    setH5pReport(null);
    setText(await chosen.text());
  };
  useEffect(() => {
    if (initial) void pick(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const notetype = opts ? col.notetypes.find((nt) => nt.id === opts.notetypeId) : undefined;
  const columns = file ? Array.from({ length: file.columnCount }, (_, i) => i + 1) : [];
  const label = (c: number) => `Spalte ${c}${file?.headers.columns?.[c - 1] ? ` (${file.headers.columns[c - 1]})` : ''}`;
  const columnChoices = (none: string) => [{ value: '0', label: none }, ...columns.map((c) => ({ value: String(c), label: label(c) }))];
  const run = () => {
    if (!file || !opts) return;
    let target = col;
    let deckId = opts.deckId;
    if (deckChoice === 'new') {
      const added = addDeck(col, deckName.trim() || 'Import');
      target = added.col;
      deckId = added.deck.id;
    } else deckId = deckChoice;
    const result = importTextFile(target, file, { ...opts, deckId });
    saveCollection(result.col);
    setLog(result.log);
  };
  return (
    <KnsDialog
      title="Aus Anki-Text importieren"
      size="l"
      onClose={onClose}
      actions={
        log ? (
          <KnsButton variant="primary" onClick={onClose}>
            Fertig
          </KnsButton>
        ) : (
          <KnsButton variant="primary" disabled={!file || !opts || file.rows.length === 0} onClick={run}>
            Importieren
          </KnsButton>
        )
      }
    >
      <KnsSection hint="Text oder CSV im Format des Anki-Text-Imports: eine Karte je Zeile, Felder durch Tabulator, Semikolon oder Komma getrennt. Kopfzeilen wie #separator:tab gelten. Für längere Texte ist eine echte Tastatur empfohlen.">
        <KnsActionRow label="Datei wählen (.txt, .csv, .tsv, .h5p)" action="📂 Auswählen" onAction={() => input.current?.click()} />
        <input ref={input} type="file" hidden accept=".txt,.csv,.tsv,.h5p,text/plain,text/csv,text/tab-separated-values" onChange={(event) => void pick(event.target.files?.[0])} />
        <div className="kns-row kns-row-wide">
          <KnsField label="… oder Text einfügen">
            <textarea rows={6} className="kns-mono" value={text} placeholder={'house\tHaus\ndog\tHund'} onChange={(event) => setText(event.target.value)} />
          </KnsField>
        </div>
      </KnsSection>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      {h5pReport && <KnsBanner tone={text ? 'info' : 'warning'} title="H5P-Bericht">{h5pReport}</KnsBanner>}
      {file && opts && notetype && (
        <>
          <KnsSection title={`${file.rows.length} Zeilen, ${file.columnCount} Spalten`} hint={`Trennzeichen: ${DELIMITER_NAME[file.delimiter]} · ${file.isHtml ? 'mit HTML' : 'ohne HTML (Text wird maskiert)'}`}>
            {file.rows.slice(0, 4).map((row, i) => (
              <KnsInfoRow key={i} label={row.join(' · ')} value="" />
            ))}
          </KnsSection>
          <KnsSection title="Zuordnung">
            <KnsChoiceRow
              label="Notiztyp"
              mode="dialog"
              value={String(opts.notetypeId)}
              onChange={(value) => {
                const nt = col.notetypes.find((x) => x.id === Number(value))!;
                const regular = columns.filter((c) => ![opts.guidColumn, opts.deckColumn, opts.notetypeColumn, opts.tagsColumn].includes(c));
                setOpts({ ...opts, notetypeId: nt.id, fieldColumns: nt.flds.map((_, i) => regular[i] ?? 0) });
              }}
              choices={col.notetypes.map((nt) => ({ value: String(nt.id), label: nt.name }))}
            />
            {!opts.notetypeColumn &&
              notetype.flds.map((f, i) => (
                <KnsChoiceRow key={f.name} label={`Feld „${f.name}“ aus`} mode="dialog" value={String(opts.fieldColumns[i] ?? 0)} onChange={(value) => setOpts({ ...opts, fieldColumns: opts.fieldColumns.map((c, j) => (j === i ? Number(value) : c)) })} choices={columnChoices('(leer lassen)')} />
              ))}
            <KnsChoiceRow label="Tags aus" mode="dialog" value={String(opts.tagsColumn ?? 0)} onChange={(value) => setOpts({ ...opts, tagsColumn: Number(value) || undefined })} choices={columnChoices('(keine)')} />
            {!opts.deckColumn && (
              <KnsChoiceRow
                label="Stapel"
                mode="dialog"
                value={String(deckChoice)}
                onChange={(value) => setDeckChoice(value === 'new' ? 'new' : Number(value))}
                choices={[...deckSummaries(col).map((d) => ({ value: String(d.id), label: `${d.name} (${d.notes})` })), { value: 'new', label: 'Neuer Stapel …' }]}
              />
            )}
            {deckChoice === 'new' && !opts.deckColumn && <KnsTextRow label="Name des neuen Stapels" value={deckName} maxLength={80} onChange={setDeckName} />}
            <KnsChoiceRow<DuplicateMode>
              label="Wenn eine Karte schon da ist"
              hint="Gleiches erstes Feld"
              value={opts.duplicates}
              onChange={(duplicates) => setOpts({ ...opts, duplicates })}
              choices={[
                { value: 'update', label: 'Aktualisieren' },
                { value: 'ignore', label: 'Auslassen' },
                { value: 'new', label: 'Als neue Karte' },
              ]}
            />
            <KnsChoiceRow<TextImportOptions['matchScope']>
              label="Vergleichen im"
              value={opts.matchScope}
              onChange={(matchScope) => setOpts({ ...opts, matchScope })}
              choices={[
                { value: 'notetype', label: 'Notiztyp' },
                { value: 'notetype+deck', label: 'Notiztyp und Stapel' },
              ]}
            />
            <KnsToggleRow label="Die Felder enthalten HTML" checked={opts.isHtml} onChange={(isHtml) => setOpts({ ...opts, isHtml })} />
          </KnsSection>
        </>
      )}
      {log && (
        <KnsBanner tone="success">
          {log.new} neu, {log.updated} aktualisiert, {log.duplicate} schon vorhanden, {log.skipped} übersprungen
          {log.unknownNotetype > 0 ? ` (${log.unknownNotetype} mit unbekanntem Notiztyp)` : ''}
          {log.createdDecks.length > 0 ? ` · neue Stapel: ${log.createdDecks.join(', ')}` : ''}. Stapel mit Paaren erscheinen unter „Meine Pakete“.
        </KnsBanner>
      )}
    </KnsDialog>
  );
}

export function ConsoleTextExport({ onClose }: { onClose: () => void }) {
  const [col] = useState(loadCollection);
  const [deck, setDeck] = useState<number | 'all'>('all');
  const [guid, setGuid] = useState(true);
  const [notetype, setNotetype] = useState(true);
  const [deckCol, setDeckCol] = useState(true);
  const [tags, setTags] = useState(true);
  const [html, setHtml] = useState(true);
  const [withLearning, setWithLearning] = useState(false);
  const learned = useMemo(() => Object.keys(loadLearnBook().cards).length, []);
  const [message, setMessage] = useState<string | null>(null);
  const out = useMemo(() => exportTextFile(col, { ...(deck === 'all' ? {} : { deckId: deck }), guid, notetype, deck: deckCol, tags, html }), [col, deck, guid, notetype, deckCol, tags, html]);
  const count = out.split('\n').filter((line) => line && !line.startsWith('#')).length;
  const packId = deck === 'all' ? 'own:all' : `own:deck:${deck}`;
  const [shareLink, setShareLink] = useState<string | null>(() => currentArchiveLink(packId));
  const [showLink, setShowLink] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setShareLink(currentArchiveLink(packId)), [packId]);
  const savePackage = async () => {
    try {
      const media = await loadMedia(OWN);
      const book = loadLearnBook();
      const learning = withLearning && learned > 0 ? { cards: learnCards(col, book), revlog: book.log, crt: book.crt } : {};
      const bytes = await exportApkg({ collection: col, media, ...learning, ...(deck === 'all' ? {} : { deckId: deck }) }, { scheduling: withLearning && learned > 0, media: true });
      downloadFile('brett-und-blatt.apkg', bytes as BlobPart, 'application/octet-stream');
    } catch {
      setMessage('Das Paket konnte nicht erstellt werden.');
    }
  };
  const sharePackage = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const media = await loadMedia(OWN);
      const deckName = deck === 'all' ? 'Eigene Sammlung' : (col.decks.find((d) => d.id === deck)?.name ?? 'Stapel');
      const bytes = await exportApkg({ collection: col, media, ...(deck === 'all' ? {} : { deckId: deck }) }, { scheduling: false, media: true });
      setShareLink(await publishArchive(packId, bytes, { name: deckName, notes: count, cards: count }));
      setShowLink(true);
    } catch {
      setMessage('Das Paket konnte nicht geteilt werden.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <KnsDialog title="Als Anki-Text oder Paket ausgeben" size="l" onClose={onClose}>
        <KnsSection>
          <KnsChoiceRow label="Stapel" mode="dialog" value={String(deck)} onChange={(value) => setDeck(value === 'all' ? 'all' : Number(value))} choices={[{ value: 'all', label: 'Alle Karten' }, ...deckSummaries(col).map((d) => ({ value: String(d.id), label: `${d.name} (${d.notes})` }))]} />
          <KnsToggleRow label="Kennung (guid)" hint="Damit Anki bearbeitete Karten wiedererkennt" checked={guid} onChange={setGuid} />
          <KnsToggleRow label="Notiztyp" checked={notetype} onChange={setNotetype} />
          <KnsToggleRow label="Stapel" checked={deckCol} onChange={setDeckCol} />
          <KnsToggleRow label="Tags" checked={tags} onChange={setTags} />
          <KnsToggleRow label="Mit HTML" hint="Sonst reiner Text" checked={html} onChange={setHtml} />
        </KnsSection>
        <KnsSection title={`${count} Karten`}>
          <div className="kns-row kns-row-wide">
            <KnsField label="Text">
              <textarea rows={6} readOnly className="kns-mono" value={out} onFocus={(event) => event.currentTarget.select()} />
            </KnsField>
          </div>
          <KnsActionRow label="Text kopieren" action="📋" disabled={count === 0} onAction={() => void navigator.clipboard?.writeText(out).then(() => setMessage('Kopiert.'), () => setMessage('Kopieren war nicht möglich. Markiere den Text und kopiere ihn von Hand.'))} />
          <KnsActionRow label="Als Textdatei speichern" action="💾" disabled={count === 0} onAction={() => downloadFile('brett-und-blatt-karten.txt', out, 'text/plain;charset=utf-8')} />
        </KnsSection>
        <KnsSection title="Anki-Paket">
          {learned > 0 && <KnsToggleRow label="Lernstand mitgeben" hint="Protokoll der letzten 30 Tage" checked={withLearning} onChange={setWithLearning} />}
          <KnsActionRow label="📦 Als Anki-Paket (.apkg) speichern" action="💾" disabled={count === 0} onAction={() => void savePackage()} />
          {GAME_SERVER && (
            <KnsActionRow
              label={shareLink ? '🔗 Geteiltes Anki-Paket' : '🔗 Als Anki-Paket teilen'}
              hint="Mit Bildern und Tönen, ohne Lernstand, im Browser verschlüsselt. Nur wer den Link hat, kann es öffnen; nach einem Jahr ohne Abruf gelöscht."
              action={shareLink ? 'Link zeigen' : 'Teilen'}
              disabled={count === 0 || busy}
              onAction={() => (shareLink ? setShowLink(true) : void sharePackage())}
            />
          )}
          {shareLink && (
            <KnsActionRow
              label="Teilen beenden"
              action="⏹"
              disabled={busy}
              onAction={async () => {
                setBusy(true);
                try {
                  await stopArchiveShare(packId);
                  setShareLink(null);
                  setMessage('Geteilt wird nicht mehr; der Link zeigt nichts mehr.');
                } finally {
                  setBusy(false);
                }
              }}
            />
          )}
        </KnsSection>
        {message && <KnsBanner>{message}</KnsBanner>}
      </KnsDialog>
      {showLink && shareLink && <LinkDialog title="Anki-Paket" link={shareLink} onClose={() => setShowLink(false)} />}
    </>
  );
}
