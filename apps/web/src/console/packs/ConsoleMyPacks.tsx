import { ApkgError, PACK_NAME_MAX, PACK_PAIRS_MIN, PACK_ROWS_MAX, livePacks, packProblem, packsOf, savePackRows, withoutScheduling, type ApkgData, type UserPack } from '@brett-und-blatt/engine';
import { importedDeckName, KnsActionRow, KnsBanner, KnsButton, KnsConfirm, KnsDialog, KnsEmpty, KnsField, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setActiveCardSetId, useActiveCardSetId } from '../../lib/activeCardSet';
import { setActiveSheetPackageId, useActiveSheetPackageId } from '../../lib/activeSheetPackage';
import { APKG_LIMIT_TEXT, exportApkg, importApkg } from '../../lib/ankiPackage';
import { deletePackStored, keepStorage, listPacks, loadPack, savePack, type PackSummary } from '../../lib/ankiStore';
import { currentArchiveLink, fetchArchive, listArchiveShares, publishArchive, stopArchiveShare } from '../../lib/archiveShare';
import { OWN } from '../../lib/collectionSource';
import { downloadFile, safeFileName } from '../../lib/download';
import { GAME_CARD_TEMPLATES, exportGameCardTemplateApkg, type GameCardTemplateId } from '../../lib/gameCardTemplates';
import { deletePack, loadCollection, loadLibrary, rowsFromText, saveCollection, savePack as savePairPack, textFromRows } from '../../lib/library';
import { currentPackLink, publishPack, stopPackShare } from '../../lib/packShare';
import { paths } from '../../lib/router';
import { GAME_SERVER } from '../../lib/server';
import { AI_PROMPT } from '../../lib/aiPrompt';
import { ConsoleFrame } from '../ConsoleFrame';
import { LinkDialog } from '../LinkDialog';
import { ConsoleTextImport } from './ConsoleAnkiText';
import { ConsoleLearnExport } from './ConsoleLearnExport';
import { ConsoleLearnImport, type PickedImport } from './ConsoleLearnImport';
import { ConsoleQuestionImport } from './ConsoleQuestionImport';

const mb = (bytes: number): string => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const errorText = (error: unknown): string => (error instanceof ApkgError ? error.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.');

type Dialog = null | 'newPair' | 'learnImport' | 'learnExport' | 'templates' | 'ai' | { pair: UserPack } | { sharePair: UserPack } | { removePair: UserPack } | { apkg: PackSummary } | { imported: PickedImport };

/**
 * „Meine Pakete“ in der Konsole (#650, U12b), Muster „Liste mit Aktion“: Aktionen zum Anlegen, Einlesen und
 * Ausgeben, darunter die Anki-Pakete (A öffnet ihre Aktionen), Pakete aus dem Spielerpass und die eigenen Paare.
 * Nachbau von `screens/Library.tsx` mit `AnkiPackages.tsx` und `AnkiText.tsx`; Abläufe aus denselben `lib/`-Modulen.
 */
export function ConsoleMyPacks() {
  const [library, setLibrary] = useState(loadLibrary);
  const [packs, setPacks] = useState<PackSummary[] | null>(null);
  const [shares, setShares] = useState(() => listArchiveShares());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const pairs = livePacks(library);
  const refresh = useCallback(() => {
    setLibrary(loadLibrary());
    listPacks().then(
      (loaded) => {
        setPacks(loaded);
        setShares(listArchiveShares());
      },
      () => {
        setPacks([]);
        setShares(listArchiveShares());
      },
    );
  }, []);
  useEffect(refresh, [refresh]);
  const uninstalled = useMemo(() => {
    const local = new Set(packs?.map((p) => p.id) ?? []);
    return Object.entries(shares).filter(([id]) => !id.startsWith('own:') && !local.has(id));
  }, [packs, shares]);
  const run = async (id: string, task: () => Promise<void>) => {
    setBusy(id);
    setNote(null);
    try {
      await task();
    } catch (e) {
      setNote(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const close = () => setDialog(null);
  return (
    <ConsoleFrame tab="learn">
      <KnsPage title="Meine Pakete" subtitle="Eigene Paare und Anki-Pakete für Lernen und Spiele.">
        <div className="kns-tournament-actions">
          <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => setDialog('newPair')}>
            ➕ Neues Paket
          </KnsButton>
          <KnsButton size="l" onClick={() => setDialog('learnImport')}>
            📥 Lernpaket einlesen
          </KnsButton>
          <KnsButton size="l" onClick={() => setDialog('learnExport')}>
            📤 Lernpaket ausgeben
          </KnsButton>
        </div>
        <KnsSection title="Weitere Werkzeuge">
          <KnsLinkRow label="✏️ Notizen und Notiztypen bearbeiten" href={paths.collection(OWN)} />
          <KnsLinkRow label="💰 Eigene Tafeln für „Der große Preis“" href={paths.prizeBoards} />
          <KnsActionRow label="🎴 Spielkarten-Vorlagen für Anki" hint="Offizielle Kartensätze als Anki-Paket" action="Öffnen" onAction={() => setDialog('templates')} />
          <KnsActionRow label="🤖 Karten mit einer KI erzeugen" action="Öffnen" onAction={() => setDialog('ai')} />
        </KnsSection>

        {packs && packs.length > 0 && (
          <KnsSection title="Anki-Pakete">
            <div className="kns-tournament-list">
              <KnsList>
                {packs.map((pack) => (
                  <KnsListItem
                    key={pack.id}
                    leading="📦"
                    title={pack.name}
                    meta={`${pack.notes} Notizen · ${pack.cards} Karten · ${pack.decks} Stapel · ${pack.media} Medien (${mb(pack.mediaBytes)})${pack.learned > 0 ? ` · ${pack.learned} gelernt` : ''}`}
                    trailing="›"
                    onActivate={() => setDialog({ apkg: pack })}
                  />
                ))}
              </KnsList>
            </div>
          </KnsSection>
        )}

        {uninstalled.length > 0 && (
          <KnsSection title="Aus deinem Spielerpass" hint="Auf diesem Gerät noch nicht geladen.">
            {uninstalled.map(([id, entry]) => (
              <div key={id} className="kns-row">
                <span className="kns-row-text">
                  <span className="kns-row-label">📦 {entry.name || 'Geteiltes Paket'}</span>
                  <span className="kns-row-hint">{[entry.notes ? `${entry.notes} Notizen` : '', entry.cards ? `${entry.cards} Karten` : ''].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="kns-row-control">
                  <KnsButton
                    variant="primary"
                    disabled={busy === id}
                    onClick={() =>
                      void run(id, async () => {
                        const bytes = await fetchArchive(entry.key);
                        if (typeof bytes === 'string') return setNote(bytes === 'missing' ? 'Dieses Paket gibt es nicht mehr.' : 'Konnte nicht geladen werden.');
                        await keepStorage();
                        await savePack(entry.name || 'Anki-Paket', withoutScheduling(await importApkg(bytes)));
                        refresh();
                        setNote(`„${entry.name || 'Paket'}“ wurde auf dieses Gerät geladen.`);
                      })
                    }
                  >
                    {busy === id ? 'Lade …' : '📥 Laden'}
                  </KnsButton>
                  <KnsButton variant="quiet" aria-label={`${entry.name || 'Paket'}: Teilen beenden`} disabled={busy === id} onClick={() => void run(id, async () => (await stopArchiveShare(id), refresh(), setNote('Teilen beendet.')))}>
                    🗑️
                  </KnsButton>
                </span>
              </div>
            ))}
          </KnsSection>
        )}

        <KnsSection title="Eigene Paare" hint="Für Paare finden, Schwarzer Peter und Bingo: in der Einrichtung unter „Eigenes Paket“ wählen.">
          {pairs.length === 0 ? (
            <KnsEmpty icon="🧩" title="Noch keine Pakete." text="Lege mit „Neues Paket“ eins an." />
          ) : (
            <div className="kns-tournament-list">
              <KnsList>
                {pairs.map((pack) => (
                  <KnsListItem
                    key={pack.id}
                    leading="🧩"
                    title={pack.name}
                    meta={`${pack.rows.length} Paare${packProblem(pack) ? ` – ${packProblem(pack)}` : ''}`}
                    label={`${pack.name} bearbeiten`}
                    onActivate={pack.rows.length > PACK_ROWS_MAX ? undefined : () => setDialog({ pair: pack })}
                    actions={
                      <>
                        {GAME_SERVER && !packProblem(pack) && (
                          <KnsButton variant="quiet" aria-label={`${pack.name} teilen`} onClick={() => setDialog({ sharePair: pack })}>
                            🔗
                          </KnsButton>
                        )}
                        <KnsButton variant="quiet" aria-label={`${pack.name} löschen`} onClick={() => setDialog({ removePair: pack })}>
                          🗑️
                        </KnsButton>
                      </>
                    }
                  />
                ))}
              </KnsList>
            </div>
          )}
        </KnsSection>
        {note && (
          <KnsBanner floating onClose={() => setNote(null)}>
            {note}
          </KnsBanner>
        )}
      </KnsPage>

      {dialog === 'newPair' && <PairEditor existing={null} onClose={close} onSaved={() => (close(), refresh())} />}
      {dialog && typeof dialog === 'object' && 'pair' in dialog && <PairEditor existing={dialog.pair} onClose={close} onSaved={() => (close(), refresh())} />}
      {dialog && typeof dialog === 'object' && 'sharePair' in dialog && <PairShare pack={dialog.sharePair} onClose={close} />}
      {dialog && typeof dialog === 'object' && 'removePair' in dialog && (
        <KnsConfirm
          title={`Das Paket „${dialog.removePair.name}“ löschen?`}
          action="Löschen"
          danger
          onCancel={close}
          onConfirm={() => {
            deletePack(dialog.removePair.id);
            close();
            refresh();
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && 'apkg' in dialog && <ApkgActions pack={dialog.apkg} onClose={close} onChanged={refresh} onNote={setNote} />}
      {dialog === 'learnImport' && <ConsoleLearnImport onClose={close} onPick={(picked) => setDialog({ imported: picked })} />}
      {dialog && typeof dialog === 'object' && 'imported' in dialog && <ImportedDialog picked={dialog.imported} onClose={() => (close(), refresh())} onTable={(file) => setDialog({ imported: { route: 'text', file } })} />}
      {dialog === 'learnExport' && <ConsoleLearnExport onClose={close} />}
      {dialog === 'templates' && <TemplatesDialog onClose={close} />}
      {dialog === 'ai' && <AiDialog onClose={close} />}
    </ConsoleFrame>
  );
}

/** Eigenes Paar-Paket anlegen oder bearbeiten: ein Paar je Zeile, mit Vorschau. */
function PairEditor({ existing, onClose, onSaved }: { existing: UserPack | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [text, setText] = useState(existing ? textFromRows(existing.rows) : '');
  const parsed = rowsFromText(text, existing?.rows ?? []);
  const problem = packProblem({ rows: parsed.rows });
  const ok = name.trim().length > 0 && !problem;
  return (
    <KnsDialog
      title={existing ? `„${existing.name}“ bearbeiten` : 'Neues Paket'}
      size="l"
      onClose={onClose}
      actions={
        <KnsButton
          variant="primary"
          disabled={!ok}
          onClick={() => {
            savePairPack(existing, name.trim(), parsed.rows);
            onSaved();
          }}
        >
          Speichern
        </KnsButton>
      }
    >
      <KnsSection>
        <KnsTextRow label="Name des Pakets" value={name} maxLength={PACK_NAME_MAX} onChange={setName} />
        <div className="kns-row kns-row-wide">
          <KnsField label="Paare, eine Karte je Zeile" hint={`Feld A und Feld B mit Semikolon oder Tab getrennt. Zeilen aus einer Tabelle (Excel, Anki-Text) lassen sich einfügen. Höchstens ${PACK_ROWS_MAX} Zeilen, je Feld bis 40 Zeichen.`}>
            <textarea rows={8} className="kns-mono" value={text} placeholder={'house;Haus\ndog;Hund\ncat;Katze'} onChange={(event) => setText(event.target.value)} />
          </KnsField>
        </div>
      </KnsSection>
      <KnsBanner tone={problem ? 'warning' : 'info'}>
        {parsed.rows.length} von mindestens {PACK_PAIRS_MIN} Paaren{parsed.skipped > 0 ? ` · ${parsed.skipped} Zeilen übersprungen (leer, ohne zweites Feld oder nicht erlaubt)` : ''}
      </KnsBanner>
      {parsed.rows.length > 0 && (
        <KnsSection title="Vorschau">
          {parsed.rows.slice(0, 12).map((row) => (
            <KnsInfoRow key={row.id} label={row.a} value={row.b} />
          ))}
        </KnsSection>
      )}
    </KnsDialog>
  );
}

/** Ein Paar-Paket teilen: verschlüsselter Link, Teilen beenden. */
function PairShare({ pack, onClose }: { pack: UserPack; onClose: () => void }) {
  const [link, setLink] = useState<string | null>(() => currentPackLink(pack.id));
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch {
      setMessage('Das hat nicht geklappt. Bitte später noch einmal versuchen.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <KnsDialog title={`„${pack.name}“ teilen`} size="m" onClose={onClose}>
        <KnsSection hint="Das Paket wird verschlüsselt abgelegt; nur wer den Link oder QR-Code hat, kann es öffnen. Es gibt keine öffentliche Liste. Nach einem Jahr ohne Abruf wird es gelöscht. Geteilte Pakete stehen unter CC BY-SA 4.0.">
          <KnsActionRow label={link ? 'Link aktualisieren (neuer Stand)' : 'Link erstellen'} action="🔗" variant="primary" disabled={busy} onAction={() => void run(async () => (setLink(await publishPack(pack)), setShow(true)))} />
          {link && <KnsActionRow label="Link und QR-Code" action="▦" onAction={() => setShow(true)} />}
          {link && <KnsActionRow label="Teilen beenden" action="⏹" disabled={busy} onAction={() => void run(async () => (await stopPackShare(pack.id), setLink(null), setMessage('Geteilt wird nicht mehr; der Link zeigt nichts mehr.')))} />}
        </KnsSection>
        {message && <KnsBanner>{message}</KnsBanner>}
      </KnsDialog>
      {show && link && <LinkDialog title={`„${pack.name}“`} link={link} onClose={() => setShow(false)} />}
    </>
  );
}

/** Aktionen eines Anki-Pakets: Spielblatt, Kartenset, Bearbeiten, Ausgeben, Teilen, Paare übernehmen, Löschen. */
function ApkgActions({ pack, onClose, onChanged, onNote }: { pack: PackSummary; onClose: () => void; onChanged: () => void; onNote: (text: string) => void }) {
  const activeSheet = useActiveSheetPackageId();
  const activeSet = useActiveCardSetId();
  const [busy, setBusy] = useState(false);
  const [exportOpts, setExportOpts] = useState<{ scheduling: boolean; media: boolean; latest: boolean } | null>(null);
  const [link, setLink] = useState<string | null>(() => currentArchiveLink(pack.id));
  const [showLink, setShowLink] = useState(false);
  const [removing, setRemoving] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      onNote(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const doExport = () =>
    run(async () => {
      const stored = await loadPack(pack.id);
      if (!stored || !exportOpts) return;
      const bytes = await exportApkg({ collection: stored.pack.collection, cards: stored.pack.cards, revlog: stored.pack.revlog, media: stored.media, crt: stored.pack.crt, conf: stored.pack.conf, dconf: stored.pack.dconf }, { scheduling: exportOpts.scheduling, media: exportOpts.media, format: exportOpts.latest ? 'latest' : 'legacy2' });
      downloadFile(`${safeFileName(pack.name)}.apkg`, bytes as BlobPart, 'application/octet-stream');
      setExportOpts(null);
    });
  const share = () =>
    run(async () => {
      const stored = await loadPack(pack.id);
      if (!stored) return;
      const bytes = await exportApkg({ collection: stored.pack.collection, media: stored.media, conf: stored.pack.conf, dconf: stored.pack.dconf }, { scheduling: false, media: true });
      setLink(await publishArchive(pack.id, bytes, { name: pack.name, notes: pack.notes, cards: pack.cards }));
      setShowLink(true);
      onChanged();
    });
  const takePairs = () =>
    run(async () => {
      const stored = await loadPack(pack.id);
      if (!stored) return;
      let col = loadCollection();
      let count = 0;
      for (const view of packsOf(stored.pack.collection)) {
        col = savePackRows(col, null, importedDeckName(pack.name, view.name), view.rows.map((r) => ({ a: r.a, b: r.b }))).col;
        count += view.rows.length;
      }
      if (count === 0) return onNote('In diesem Paket stecken keine Paare (Notizen mit zwei Textfeldern, ohne Bild und Ton).');
      saveCollection(col);
      onChanged();
      onNote(`${count} Paare stehen jetzt unter „Eigene Paare“.`);
    });
  return (
    <>
      <KnsDialog title={`📦 ${pack.name}`} size="m" onClose={onClose}>
        {exportOpts ? (
          <KnsSection title="Als .apkg ausgeben">
            {pack.learned > 0 && <KnsToggleRow label="Lernfortschritt mitgeben" checked={exportOpts.scheduling} onChange={(scheduling) => setExportOpts({ ...exportOpts, scheduling })} />}
            {pack.media > 0 && <KnsToggleRow label="Bilder und Ton mitgeben" checked={exportOpts.media} onChange={(media) => setExportOpts({ ...exportOpts, media })} />}
            <KnsToggleRow label="Neues Paketformat (kleiner)" hint="Nur für neuere Anki-Versionen. Ohne Haken lesen es alle." checked={exportOpts.latest} onChange={(latest) => setExportOpts({ ...exportOpts, latest })} />
            <KnsActionRow label=".apkg speichern" action="💾" variant="primary" disabled={busy} onAction={() => void doExport()} />
            <KnsActionRow label="Zurück" action="↩" onAction={() => setExportOpts(null)} />
          </KnsSection>
        ) : (
          <>
            <KnsSection title="In Spielen verwenden">
              <KnsToggleRow label="🃏 Als Spielblatt verwenden" hint="Für Skat, Schafkopf, Mau-Mau und andere klassische Spiele" checked={activeSheet === pack.id} onChange={(on) => setActiveSheetPackageId(on ? pack.id : null)} />
              {pack.specialCards > 0 && <KnsToggleRow label={`🎴 Als Kartenset verwenden (${pack.specialCards})`} hint="Geänderte Werte, Namen und Bilder in Drachenspiel, Narrenhof, Quartett und Wölfe" checked={activeSet === pack.id} onChange={(on) => setActiveCardSetId(on ? pack.id : null)} />}
              <KnsActionRow label="🧩 Paare übernehmen" hint="Kopiert die Paare nach „Eigene Paare“" action="➕" disabled={busy} onAction={() => void takePairs()} />
            </KnsSection>
            <KnsSection>
              <KnsLinkRow label="📚 Lernen" href={paths.learning(pack.id)} />
              <KnsLinkRow label="✏️ Bearbeiten" href={paths.collection(pack.id)} />
              <KnsActionRow label="📤 Als .apkg ausgeben" action="Öffnen" disabled={busy} onAction={() => setExportOpts({ scheduling: pack.learned > 0, media: true, latest: false })} />
              <KnsActionRow label="🔗 Teilen" hint="Mit Bildern und Tönen, ohne Lernstand, im Browser verschlüsselt. Nur wer den Link hat, kann es öffnen; nach einem Jahr ohne Abruf gelöscht. Teile nur, was du teilen darfst." action={link ? 'Neuer Stand' : 'Link erstellen'} disabled={busy} onAction={() => void share()} />
              {link && <KnsActionRow label="Link und QR-Code" action="▦" onAction={() => setShowLink(true)} />}
              {link && <KnsActionRow label="Teilen beenden" action="⏹" disabled={busy} onAction={() => void run(async () => (await stopArchiveShare(pack.id), setLink(null), onChanged(), onNote('Geteilt wird nicht mehr; der Link zeigt nichts mehr.')))} />}
              <KnsActionRow label="🗑️ Paket löschen" action="Löschen" variant="danger" disabled={busy} onAction={() => setRemoving(true)} />
            </KnsSection>
          </>
        )}
      </KnsDialog>
      {showLink && link && <LinkDialog title={`„${pack.name}“`} link={link} onClose={() => setShowLink(false)} />}
      {removing && (
        <KnsConfirm
          title={`Das Anki-Paket „${pack.name}“ löschen?`}
          action="Löschen"
          danger
          onCancel={() => setRemoving(false)}
          onConfirm={() =>
            void run(async () => {
              await deletePackStored(pack.id);
              setRemoving(false);
              onClose();
              onChanged();
            })
          }
        />
      )}
    </>
  );
}

/** Der Dialog des Weges, den „Lernpaket einlesen“ gewählt hat. */
function ImportedDialog({ picked, onClose, onTable }: { picked: PickedImport; onClose: () => void; onTable: (file: File) => void }) {
  if (picked.route === 'apkg') return <ApkgImportDialog onClose={onClose} {...(picked.file ? { file: picked.file } : {})} />;
  if (picked.route === 'text') return <ConsoleTextImport onClose={onClose} {...(picked.file ? { file: picked.file } : {})} />;
  return <ConsoleQuestionImport onClose={onClose} onTable={onTable} {...(picked.file ? { file: picked.file } : {})} {...(picked.format ? { format: picked.format } : {})} />;
}

/** Anki-Paket einlesen, Muster „Schritte“: Datei wählen → Vorschau und Name → Speichern. */
function ApkgImportDialog({ onClose, file: initial }: { onClose: () => void; file?: File }) {
  const input = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<ApkgData | null>(null);
  const [name, setName] = useState('');
  const [keepProgress, setKeepProgress] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setData(null);
    setSaved(false);
    try {
      const read = await importApkg(new Uint8Array(await file.arrayBuffer()));
      setData(read);
      setName(file.name.replace(/\.(apkg|colpkg)$/i, ''));
      setKeepProgress(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (initial) void pick(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const learned = data ? data.cards.filter((c) => c.reps > 0 || c.type > 0).length : 0;
  const store = async () => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      await keepStorage();
      await savePack(name.trim() || 'Anki-Paket', keepProgress ? data : withoutScheduling(data));
      setSaved(true);
      setData(null);
    } catch {
      setError('Das Paket konnte nicht gespeichert werden (vermutlich ist kein Speicherplatz frei).');
    } finally {
      setBusy(false);
    }
  };
  const step = saved ? 3 : data ? 2 : 1;
  return (
    <KnsDialog
      title="Anki-Paket einlesen"
      size="m"
      onClose={onClose}
      actions={
        step === 2 ? (
          <KnsButton variant="primary" disabled={busy} onClick={() => void store()}>
            Speichern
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
        <KnsSection hint={`Eine Datei .apkg oder .colpkg aus Anki, bis ${APKG_LIMIT_TEXT}. Alles bleibt auf diesem Gerät; Skripte in den Karten werden nicht ausgeführt.`}>
          <KnsActionRow label="Datei wählen" action={busy ? 'Einen Moment …' : '📂 Auswählen'} variant="primary" disabled={busy} onAction={() => input.current?.click()} />
          <input ref={input} type="file" accept=".apkg,.colpkg" hidden onChange={(event) => void pick(event.target.files?.[0])} />
        </KnsSection>
      )}
      {step === 2 && data && (
        <>
          <KnsSection>
            <KnsInfoRow label="Notizen" value={String(data.collection.notes.length)} />
            <KnsInfoRow label="Karten" value={String(data.cards.length)} />
            <KnsInfoRow label="Stapel und Notiztypen" value={`${data.collection.decks.length} · ${data.collection.notetypes.length}`} />
            <KnsInfoRow label="Medien" value={`${data.media.size} (${mb([...data.media.values()].reduce((s, b) => s + b.length, 0))})`} />
            <KnsTextRow label="Name" value={name} maxLength={80} onChange={setName} />
            {learned > 0 && <KnsToggleRow label={`Lernfortschritt übernehmen (${learned} Karten schon gelernt)`} hint="Bei fremden Stapeln lieber nicht: Sonst übernimmst du deren Abstände und Markierungen." checked={keepProgress} onChange={setKeepProgress} />}
          </KnsSection>
          {data.warnings.length > 0 && <KnsBanner tone="warning" title="Hinweise">{data.warnings.join(' · ')}</KnsBanner>}
        </>
      )}
      {step === 3 && <KnsBanner tone="success">Gespeichert. Das Paket steht unter „Anki-Pakete“.</KnsBanner>}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsDialog>
  );
}

/** Offizielle Kartensätze als Anki-Paket herunterladen. */
function TemplatesDialog({ onClose }: { onClose: () => void }) {
  const [busyId, setBusyId] = useState<GameCardTemplateId | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const download = async (id: GameCardTemplateId) => {
    setBusyId(id);
    setStatus(null);
    try {
      const { fileName, bytes } = await exportGameCardTemplateApkg(id);
      downloadFile(fileName, bytes as BlobPart, 'application/octet-stream');
      setStatus(`„${fileName}“ wurde heruntergeladen.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Export fehlgeschlagen.');
    } finally {
      setBusyId(null);
    }
  };
  return (
    <KnsDialog title="🎴 Spielkarten-Vorlagen für Anki" size="m" onClose={onClose}>
      <KnsSection hint="Offizielle Kartensätze (Spielblatt, Drachenspiel, Narrenhof, Quartett, Wölfe) direkt als Anki-Paket.">
        {GAME_CARD_TEMPLATES.map((tmpl) => (
          <KnsActionRow key={tmpl.id} label={`${tmpl.emoji} ${tmpl.title}`} hint={tmpl.description} action={busyId === tmpl.id ? 'Erstelle …' : '📥 .apkg'} disabled={busyId === tmpl.id} onAction={() => void download(tmpl.id)} />
        ))}
      </KnsSection>
      {status && <KnsBanner>{status}</KnsBanner>}
    </KnsDialog>
  );
}

/** Vorlage für eine Anfrage an eine KI. */
function AiDialog({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <KnsDialog
      title="Karten mit einer KI erzeugen"
      size="m"
      onClose={onClose}
      actions={
        <KnsButton variant="primary" onClick={() => void navigator.clipboard?.writeText(AI_PROMPT).then(() => setCopied(true), () => setCopied(false))}>
          {copied ? 'Kopiert' : 'Anfrage kopieren'}
        </KnsButton>
      }
    >
      <KnsSection hint="Gib einer KI diese Anfrage (Thema einsetzen) und füge die Antwort unter „Aus Anki-Text importieren“ ein. Das Format ist dasselbe wie in Anki.">
        <div className="kns-row kns-row-wide">
          <KnsField label="Anfrage">
            <textarea rows={6} readOnly className="kns-mono" value={AI_PROMPT} onFocus={(event) => event.currentTarget.select()} />
          </KnsField>
        </div>
      </KnsSection>
    </KnsDialog>
  );
}
