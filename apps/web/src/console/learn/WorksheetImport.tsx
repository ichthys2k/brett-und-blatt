import {
  applyDraft,
  createWorksheet,
  DRAFT_KIND_LABELS,
  DRAFT_PROMPTS,
  draftAs,
  draftKinds,
  mathToPlain,
  WORKSHEET_LIMITS,
  type Draft,
  type DraftEntry,
  type DraftKind,
  type DraftPart,
  type Worksheet,
} from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsList, KnsListItem, KnsTextRow, KnsToggleRow, math } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';
import { DOCUMENT_ACCEPT, DocumentError, readDocument } from '../../lib/documentImport';
import { navigate, paths } from '../../lib/router';
import { liveWorksheets, loadWorksheets, randomWorksheetId, saveWorksheet } from '../../lib/worksheetStore';

/*
 * Aus einem Dokument (Word, PDF, Markdown, Text) Bausteine holen (Lehrerwerkstatt Etappe 3, #2247): Datei wählen, den Entwurf prüfen –
 * je Baustein abwählen, Art und Arbeitsauftrag ändern, einzelne Zeilen weglassen – und auf ein neues oder vorhandenes Blatt legen.
 * Gezeigt wird nur Text; Lösungen stammen allein aus dem Dokument.
 */

/** Die Wahl der Lehrkraft zu einem Baustein; der erkannte Stand bleibt erhalten, damit sich die Art zurückstellen lässt. */
interface Choice {
  base: DraftPart;
  kind: DraftKind;
  prompt: string | null;
  off: boolean;
  dropped: ReadonlySet<number>;
}

function chosen(c: Choice): DraftPart {
  const part = draftAs(c.base, c.kind) ?? c.base;
  return { ...part, prompt: c.prompt ?? part.prompt, off: c.off, entries: part.entries.map((e, i) => ({ ...e, off: c.dropped.has(i) })) };
}

function entryMeta(kind: DraftKind, e: DraftEntry): string | undefined {
  const solution = e.solution ? `Lösung: ${mathToPlain(e.solution)}` : '';
  if (kind === 'pairs') return `↔ ${mathToPlain(e.right ?? '')}`;
  if (kind === 'choice') {
    const marked = e.options?.filter((o) => o.marked).length ?? 0;
    const options = (e.options ?? []).map((o) => `${o.marked ? '☒' : '☐'} ${mathToPlain(o.text)}`).join('  ');
    return `${options}${marked === 1 ? '' : marked ? ' · mehrere angekreuzt: Lösung bleibt offen' : ' · ohne Lösung'}`;
  }
  if (kind === 'tasks') return solution || 'ohne Lösung';
  if (kind === 'blanks') return /\{\{c\d+::/.test(e.text) ? undefined : solution || 'ohne Lösung';
  return undefined;
}

const isExercise = (kind: DraftKind): kind is keyof typeof DRAFT_PROMPTS => kind in DRAFT_PROMPTS;

export function WorksheetImportDialog({ target, sheets = [], onClose }: { target?: Worksheet; sheets?: readonly Worksheet[]; onClose: () => void }) {
  const [state, setState] = useState<{ name: string; draft: Draft; choices: Choice[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [where, setWhere] = useState(target?.id ?? '');
  /** Blatt, auf dem nicht alles Platz fand. */
  const [partly, setPartly] = useState<{ id: string; added: number; rejected: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setBusy(true);
    try {
      const draft = await readDocument(file);
      setState({ name: file.name, draft, choices: draft.parts.map((base) => ({ base, kind: base.kind, prompt: null, off: false, dropped: new Set<number>() })) });
    } catch (error) {
      setState(null);
      setProblem(error instanceof DocumentError ? error.message : 'Die Datei ließ sich nicht lesen.');
    } finally {
      setBusy(false);
    }
  };

  const change = (index: number, patch: Partial<Choice>) => setState((s) => s && { ...s, choices: s.choices.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
  const parts = state ? state.choices.map(chosen) : [];
  const count = parts.filter((p) => !p.off && p.entries.some((e) => !e.off)).length;

  const apply = () => {
    if (!state) return;
    const all = loadWorksheets();
    let sheet = liveWorksheets(all).find((s) => s.id === where);
    let used = parts;
    if (!sheet) {
      if (liveWorksheets(all).length >= WORKSHEET_LIMITS.sheets) return setProblem(`Mehr als ${WORKSHEET_LIMITS.sheets} Blätter gehen nicht. Lösche zuerst ein altes Blatt.`);
      // Eine Überschrift ganz vorn wird zum Titel des neuen Blatts.
      const first = parts[0];
      const heading = first?.kind === 'heading' && !first.off ? first.entries[0]!.text : '';
      if (heading) used = parts.slice(1);
      sheet = createWorksheet(randomWorksheetId(), Date.now(), { title: heading || state.name.replace(/\.[^.]+$/, '') });
    }
    const result = applyDraft(sheet, used, randomWorksheetId, Date.now());
    if (result.added === 0 && result.rejected > 0) return setProblem('Das Blatt ist voll. Wähle weniger aus oder lege ein neues Blatt an.');
    if (!saveWorksheet(result.sheet)) return setProblem('Der Speicher dieses Geräts ist voll.');
    if (result.rejected) return setPartly({ id: result.sheet.id, added: result.added, rejected: result.rejected });
    onClose();
    if (!target) navigate(paths.worksheet(result.sheet.id));
  };

  const open = () => {
    onClose();
    if (!target && partly) navigate(paths.worksheet(partly.id));
  };

  return (
    <KnsDialog
      title="Aus einem Dokument"
      onClose={onClose}
      size="l"
      actions={
        partly ? (
          <KnsButton variant="primary" onClick={open}>
            {target ? 'Fertig' : 'Zum Blatt'}
          </KnsButton>
        ) : (
          <>
            <KnsButton onClick={onClose}>Abbrechen</KnsButton>
            <KnsButton variant="primary" disabled={count === 0} onClick={apply}>
              Auf das Blatt ({count})
            </KnsButton>
          </>
        )
      }
    >
      {problem && (
        <KnsBanner tone="warning" title="Nicht möglich" onClose={() => setProblem(null)}>
          {problem}
        </KnsBanner>
      )}
      {partly ? (
        <KnsBanner tone="warning" title="Nicht alles hat Platz">
          {partly.added} Bausteine liegen auf dem Blatt, {partly.rejected} nicht mehr (höchstens {WORKSHEET_LIMITS.blocks} Bausteine und etwa {WORKSHEET_LIMITS.bytes / 1000} KB). Lies das Dokument für ein zweites Blatt noch einmal ein und wähle den Rest.
        </KnsBanner>
      ) : (
        <>
          <KnsActionRow
            label={state ? state.name : 'Dokument wählen'}
            hint="Word (.docx), PDF mit Text, Markdown oder Text. Die Datei bleibt auf diesem Gerät."
            action={busy ? 'Liest …' : state ? '📂 Andere Datei' : '📂 Wählen'}
            disabled={busy}
            onAction={() => input.current?.click()}
          />
          <input
            ref={input}
            type="file"
            accept={DOCUMENT_ACCEPT}
            hidden
            onChange={(event) => {
              const element = event.target;
              void read(element.files?.[0]).then(() => (element.value = ''));
            }}
          />
          {state && (
            <>
              <KnsBanner title="Entwurf – bitte prüfen">
                Lösungen kommen nur aus dem Dokument (angekreuzt, „Lösung: …“, Tabellenzeile); alles andere bleibt ohne.
                {state.draft.images > 0 && ` ${state.draft.images === 1 ? '1 Bild wird' : `${state.draft.images} Bilder werden`} nicht übernommen: Ein Blatt kann keine Bilddateien aufnehmen.`}
                {state.draft.truncated && ' Das Dokument ist länger, als der Entwurf fasst: Das Ende fehlt.'}
                {/\.pdf$/i.test(state.name) && ' Bei PDF können Spalten, Kopfzeilen und Formeln durcheinandergeraten.'}
              </KnsBanner>
              {!target && (
                <KnsChoiceRow
                  label="Ziel"
                  value={where}
                  choices={[{ value: '', label: 'Neues Blatt' }, ...sheets.map((s) => ({ value: s.id, label: s.title || 'Arbeitsblatt' }))]}
                  onChange={setWhere}
                  mode="dialog"
                />
              )}
              {state.choices.map((c, index) => {
                const part = parts[index]!;
                const kinds = draftKinds(c.base);
                return (
                  <section key={c.base.key} className="kns-ws-part" aria-label={`Baustein ${index + 1}`}>
                    <KnsToggleRow label={`${index + 1}. ${DRAFT_KIND_LABELS[c.kind]} übernehmen`} checked={!c.off} onChange={(on) => change(index, { off: !on })} />
                    {!c.off && (
                      <>
                        {kinds.length > 1 && (
                          <KnsChoiceRow label="Art" value={c.kind} choices={kinds.map((value) => ({ value, label: DRAFT_KIND_LABELS[value] }))} onChange={(kind) => change(index, { kind, prompt: null, dropped: new Set() })} mode="dialog" />
                        )}
                        {isExercise(c.kind) && <KnsTextRow label="Arbeitsauftrag" value={c.prompt ?? part.prompt} placeholder={DRAFT_PROMPTS[c.kind]} maxLength={500} onChange={(prompt) => change(index, { prompt })} />}
                        <KnsList>
                          {part.entries.map((e, i) => (
                            <KnsListItem
                              key={i}
                              className={`kns-ws-entry${e.off ? ' kns-ws-off' : ''}`}
                              title={math(e.text || '(ohne Frage)')}
                              meta={entryMeta(c.kind, e)}
                              actions={
                                part.entries.length > 1 && (
                                  <KnsButton
                                    variant="quiet"
                                    aria-pressed={!e.off}
                                    aria-label={`${mathToPlain(e.text).slice(0, 60)} ${e.off ? 'wieder übernehmen' : 'weglassen'}`}
                                    onClick={() => {
                                      const dropped = new Set(c.dropped);
                                      if (!dropped.delete(i)) dropped.add(i);
                                      change(index, { dropped });
                                    }}
                                  >
                                    {e.off ? '↺' : '✕'}
                                  </KnsButton>
                                )
                              }
                            />
                          ))}
                        </KnsList>
                      </>
                    )}
                  </section>
                );
              })}
            </>
          )}
        </>
      )}
    </KnsDialog>
  );
}
