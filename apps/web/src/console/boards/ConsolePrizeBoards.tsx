import { ORDER_MAX, ORDER_MIN, ORDER_PART_MAX } from '@brett-und-blatt/engine';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsField, KnsInfoRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { ACTIONS, ACTION_TEXT_MAX, ACTION_TITLE_MAX, actionInfo, secondsText, type CustomAction } from '../../../../../packages/games/grosser-preis/src/actions';
import {
  actionCount,
  ANSWER_MAX,
  BOARD_FILE_MAX,
  BOARD_OPTION_MAX,
  BoardImportError,
  boardProblem,
  boardSize,
  CATEGORIES_MAX,
  CATEGORY_MAX,
  emptyBoard,
  emptyEntry,
  ENTRIES_MAX,
  exportBoard,
  importNotes,
  INFO_MAX,
  parseBoard,
  POINTS,
  QUESTION_MAX,
  questionCount,
  sortEntries,
  TITLE_MAX,
  toPoints,
  type BoardCategory,
  type BoardEntry,
  type ImportReport,
  type PrizeBoard,
} from '../../../../../packages/games/grosser-preis/src/boards';
import { mediaIdsOf, type MediaMark } from '../../../../../packages/games/grosser-preis/src/media';
import { forgetMedia, pruneMedia, setMediaMark } from '../../../../../packages/games/grosser-preis/src/mediaStore';
import { BOARDS_MAX, deleteBoard, loadBoards, newBoardId, saveBoard, setPendingBoard, type StoredBoard } from '../../../../../packages/games/grosser-preis/src/boardStore';
import { downloadFile, safeFileName } from '../../lib/download';
import { boardToCode, codeToJson } from '../../lib/prizeBoardCode';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { MediaField } from './MediaField';

/*
 * Eigene Tafeln für „Der große Preis“ (#2297, Etappe 3): Liste, Editor, Teilen als Datei oder Code und Import. Alles bleibt auf
 * diesem Gerät, auch Bilder, Ton und Video der Felder (`MediaField.tsx`); beim Teilen gehen die Dateien nicht mit. Regeln und Format in `packages/games/grosser-preis/src/boards.ts`.
 */

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const contents = (board: PrizeBoard) => [plural(questionCount(board), 'Frage', 'Fragen'), ...(actionCount(board) ? [plural(actionCount(board), 'Aktion', 'Aktionen')] : [])].join(' · ');
const describe = (board: PrizeBoard) => `${plural(board.categories.length, 'Kategorie', 'Kategorien')} · ${contents(board)}`;
const ACTION_TIMES = [0, 30, 60, 120, 180, 240, 300, 600];
const FULL = `Speichern nicht möglich: Der Gerätespeicher ist voll oder es gibt schon ${BOARDS_MAX} Tafeln.`;

export function ConsolePrizeBoards() {
  const [boards, setBoards] = useState(loadBoards);
  const [open, setOpen] = useState<StoredBoard | null>(null);
  const [importing, setImporting] = useState(false);
  const [sharing, setSharing] = useState<PrizeBoard | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Verwaiste Dateien aus früheren Besuchen wegräumen.
  useEffect(() => void pruneMedia(), []);

  /** Jede Änderung wird sofort gespeichert. */
  const keep = (board: PrizeBoard, id: string) => {
    const before = mediaIdsOf(loadBoards().filter((b) => b.id === id));
    const ok = saveBoard(board, id);
    // Dateien gelöschter Felder und Kategorien wegräumen.
    if (ok) void forgetMedia(before);
    setNote(ok ? null : FULL);
    setOpen({ ...board, id, at: Date.now() });
    setBoards(loadBoards());
  };
  const remove = async (board: StoredBoard) => {
    if (!(await askConfirm({ title: `Die Tafel „${board.title || 'Ohne Titel'}“ löschen?`, text: mediaIdsOf([board]).length ? 'Sie ist danach samt ihren Bildern, Tönen und Videos von diesem Gerät verschwunden.' : 'Sie ist danach von diesem Gerät verschwunden.', action: 'Löschen' }))) return;
    deleteBoard(board.id);
    void forgetMedia(mediaIdsOf([board]));
    setBoards(loadBoards());
  };

  return (
    <ConsoleFrame tab="learn">
      {open ? (
        <BoardEditor key={open.id} board={open} onChange={(board) => keep(board, open.id)} onBack={() => (setOpen(null), setBoards(loadBoards()))} onShare={() => setSharing(open)} />
      ) : (
        <KnsPage title="Eigene Tafeln" subtitle="Für „Der große Preis“. Die Tafeln enthalten die Lösungen und bleiben auf diesem Gerät.">
          <div className="kns-tournament-actions">
            <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => keep(emptyBoard(), newBoardId())}>
              ➕ Neue Tafel
            </KnsButton>
            <KnsButton size="l" onClick={() => setImporting(true)}>
              📥 Tafel einlesen
            </KnsButton>
          </div>
          <KnsSection title="Deine Tafeln">
            {boards.length === 0 ? (
              <KnsEmpty icon="💰" title="Noch keine Tafel." text="Lege eine an oder lies eine Datei ein." />
            ) : (
              <div className="kns-tournament-list">
                <KnsList>
                  {boards.map((board) => (
                    <KnsListItem
                      key={board.id}
                      leading="💰"
                      title={board.title || 'Ohne Titel'}
                      meta={`${describe(board)}${board.tags.length ? ` · ${board.tags.join(', ')}` : ''}${boardProblem(board) ? ' · noch nicht spielbar' : ''}`}
                      label={`${board.title || 'Ohne Titel'} bearbeiten`}
                      onActivate={() => setOpen(board)}
                      actions={
                        <>
                          <KnsButton variant="quiet" aria-label={`${board.title || 'Ohne Titel'} teilen`} onClick={() => setSharing(board)}>
                            🔗
                          </KnsButton>
                          <KnsButton variant="quiet" aria-label={`${board.title || 'Ohne Titel'} löschen`} onClick={() => void remove(board)}>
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
        </KnsPage>
      )}
      {note && (
        <KnsBanner tone="danger" floating onClose={() => setNote(null)}>
          {note}
        </KnsBanner>
      )}
      {sharing && <ShareDialog board={sharing} onClose={() => setSharing(null)} />}
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onTake={(board) => {
            setImporting(false);
            keep(board, newBoardId());
          }}
        />
      )}
    </ConsoleFrame>
  );
}

function BoardEditor({ board, onChange, onBack, onShare }: { board: PrizeBoard; onChange: (board: PrizeBoard) => void; onBack: () => void; onShare: () => void }) {
  const [editing, setEditing] = useState<{ column: number; row: number | null } | null>(null);
  const [tags, setTags] = useState(board.tags.join(', '));
  const problem = boardProblem(board);
  const setCategory = (column: number, category: BoardCategory) => onChange({ ...board, categories: board.categories.map((c, i) => (i === column ? category : c)) });
  const removeCategory = async (column: number) => {
    const category = board.categories[column]!;
    if (category.entries.length && !(await askConfirm({ title: `„${category.name || `Kategorie ${column + 1}`}“ löschen?`, text: `${plural(category.entries.length, 'Feld', 'Felder')} gehen mit verloren.`, action: 'Löschen' }))) return;
    onChange({ ...board, categories: board.categories.filter((_, i) => i !== column) });
  };
  const play = () => {
    setPendingBoard((board as StoredBoard).id);
    // `einrichten`: Die Einrichtung gleich offen, dort wird die vorgemerkte Tafel gewählt.
    navigate(paths.setup('grosser-preis', { einrichten: '1' }));
  };
  return (
    <KnsPage title={board.title || 'Ohne Titel'} subtitle={describe(board)}>
      <div className="kns-tournament-actions">
        <KnsButton size="l" data-kns-autofocus="" onClick={onBack}>
          ‹ Alle Tafeln
        </KnsButton>
        <KnsButton variant="primary" size="l" disabled={!!problem} onClick={play}>
          ▶ Spielen
        </KnsButton>
        <KnsButton size="l" onClick={onShare}>
          🔗 Teilen
        </KnsButton>
      </div>
      <KnsBanner tone={problem ? 'warning' : 'success'}>
        {problem ?? `Spielbar. Gespeichert auf diesem Gerät (${boardSize(board)} von ${BOARD_OPTION_MAX} Zeichen).`}
      </KnsBanner>
      <KnsSection title="Tafel">
        <KnsTextRow label="Titel" value={board.title} maxLength={TITLE_MAX} onChange={(title) => onChange({ ...board, title })} />
        <KnsTextRow
          label="Schlagwörter"
          hint="Mit Komma getrennt, z. B. Klasse 6, Erdkunde"
          value={tags}
          maxLength={200}
          onChange={(value) => {
            setTags(value);
            onChange({ ...board, tags: value.split(',').map((t) => t.trim().slice(0, 30)).filter(Boolean).slice(0, 10) });
          }}
        />
      </KnsSection>
      {board.categories.map((category, column) => (
        <KnsSection key={column} title={category.name || `Kategorie ${column + 1}`}>
          <KnsTextRow label={`Name der Kategorie ${column + 1}`} value={category.name} maxLength={CATEGORY_MAX} onChange={(name) => setCategory(column, { ...category, name })} />
          {category.entries.length > 0 && (
            <div className="kns-tournament-list">
              <KnsList>
                {category.entries.map((entry, row) => (
                  <KnsListItem
                    key={row}
                    leading={<strong>{entry.points}</strong>}
                    title={entry.joker ? '🃏 Joker-Feld' : entry.action !== undefined ? `🎯 ${actionInfo(entry.action).title || 'Aktion ohne Titel'}` : entry.question || 'Noch ohne Frage'}
                    meta={`${entry.joker ? 'Die Punkte gehen an das Team an der Reihe.' : entry.action !== undefined ? `Aktion für alle Teams · ${secondsText(actionInfo(entry.action).seconds)}` : entry.order ? `Reihenfolge: ${entry.order.join(' → ')}` : `${entry.answer ? `Lösung: ${entry.answer}` : 'Lösung fehlt'}${entry.wrong.length ? ` · ${plural(entry.wrong.length, 'falsche Antwort', 'falsche Antworten')}` : ''}`}${entry.media ? (entry.spot ? ' · 📍 Stelle im Bild' : ' · 📎 mit Datei') : ''}`}
                    label={`${category.name || `Kategorie ${column + 1}`}, ${entry.points} Punkte bearbeiten`}
                    onActivate={() => setEditing({ column, row })}
                  />
                ))}
              </KnsList>
            </div>
          )}
          <KnsActionRow label="Feld hinzufügen" hint={category.entries.length >= ENTRIES_MAX ? `Höchstens ${ENTRIES_MAX} Felder.` : undefined} action="➕" disabled={category.entries.length >= ENTRIES_MAX} onAction={() => setEditing({ column, row: null })} />
          <KnsActionRow label="Kategorie löschen" action="🗑️" onAction={() => void removeCategory(column)} />
        </KnsSection>
      ))}
      <KnsSection>
        <KnsActionRow
          label="Kategorie hinzufügen"
          hint={`Höchstens ${CATEGORIES_MAX}.`}
          action="➕"
          disabled={board.categories.length >= CATEGORIES_MAX}
          onAction={() => onChange({ ...board, categories: [...board.categories, { name: `Kategorie ${board.categories.length + 1}`, entries: [] }] })}
        />
      </KnsSection>
      {editing && (
        <EntryDialog
          category={board.categories[editing.column]!}
          row={editing.row}
          onClose={() => setEditing(null)}
          onSave={(entries) => {
            setCategory(editing.column, { ...board.categories[editing.column]!, entries: sortEntries(entries) });
            setEditing(null);
          }}
        />
      )}
    </KnsPage>
  );
}

function EntryDialog({ category, row, onClose, onSave }: { category: BoardCategory; row: number | null; onClose: () => void; onSave: (entries: BoardEntry[]) => void }) {
  const [entry, setEntry] = useState<BoardEntry>(() => {
    if (row !== null) return category.entries[row]!;
    // Der nächste noch freie Wert ist vorgewählt.
    return emptyEntry(POINTS.find((p) => !category.entries.some((e) => e.points === p)) ?? 100);
  });
  const set = (patch: Partial<BoardEntry>) => setEntry((old) => ({ ...old, ...patch }));
  const [mark, setMark] = useState<MediaMark | null | undefined>(undefined);
  // Beim Schließen wegräumen, was auf keiner Tafel mehr steht: verworfene, ersetzte und entfernte Dateien.
  const files = useRef<string[]>(entry.media ? [entry.media] : []);
  useEffect(() => {
    const used = files.current;
    return () => void forgetMedia(used);
  }, []);
  const save = () => {
    const spot = !!entry.media && !entry.order && !!mark;
    // Ohne geladene Datei (`undefined`) bleibt alles, wie es war.
    if (entry.media && mark !== undefined) void setMediaMark(entry.media, entry.order ? null : mark).catch(() => undefined);
    const media = entry.media ? { media: entry.media, ...(spot || (mark === undefined && entry.spot) ? { spot: true as const } : {}) } : {};
    const clean: BoardEntry = entry.joker
      ? { ...emptyEntry(entry.points), joker: true }
      : entry.action !== undefined
        ? { ...emptyEntry(entry.points), action: typeof entry.action === 'number' ? entry.action : { ...entry.action, title: entry.action.title.trim(), text: entry.action.text.trim() } }
      : entry.order
        ? { ...emptyEntry(entry.points), question: entry.question.trim(), info: entry.info.trim(), order: entry.order.map((p) => p.trim()).filter(Boolean), ...(entry.media ? { media: entry.media } : {}) }
        : { points: entry.points, question: entry.question.trim(), answer: entry.answer.trim(), wrong: [...new Set(entry.wrong.map((w) => w.trim()).filter((w) => w && w !== entry.answer.trim()))], info: entry.info.trim(), ...media };
    onSave(row === null ? [...category.entries, clean] : category.entries.map((e, i) => (i === row ? clean : e)));
  };
  return (
    <KnsDialog
      title={row === null ? 'Neues Feld' : 'Feld bearbeiten'}
      size="l"
      onClose={onClose}
      actions={
        <>
          {row !== null && (
            <KnsButton variant="quiet" onClick={() => onSave(category.entries.filter((_, i) => i !== row))}>
              🗑️ Feld löschen
            </KnsButton>
          )}
          <KnsButton onClick={onClose}>Abbrechen</KnsButton>
          <KnsButton variant="primary" onClick={save}>
            Übernehmen
          </KnsButton>
        </>
      }
    >
      <KnsSection>
        <KnsChoiceRow<string> label="Punkte" mode="inline" value={String(entry.points)} choices={POINTS.map((p) => ({ value: String(p), label: String(p) }))} onChange={(value) => set({ points: toPoints(Number(value)) })} />
        <KnsChoiceRow<string>
          label="Art"
          hint="Reihenfolge: 3 bis 6 Teile werden gemischt gezeigt und müssen sortiert werden. Aktion: ein kleines Spiel für alle Teams."
          mode="inline"
          value={entry.joker ? 'joker' : entry.action !== undefined ? 'action' : entry.order ? 'order' : 'frage'}
          choices={[
            { value: 'frage', label: 'Frage' },
            { value: 'order', label: 'Reihenfolge' },
            { value: 'action', label: 'Aktion' },
            { value: 'joker', label: 'Joker-Feld' },
          ]}
          onChange={(art) => set({ joker: art === 'joker', order: art === 'order' ? (entry.order ?? ['', '', '']) : art === 'joker' ? entry.order : undefined, action: art === 'action' ? (entry.action ?? ACTIONS[0]!.id) : undefined })}
        />
        {entry.joker && <KnsInfoRow label="Ohne Frage: Das Team an der Reihe bekommt die Punkte." value="🃏" />}
      </KnsSection>
      {!entry.joker && entry.action !== undefined && <ActionFields action={entry.action} onChange={(action) => set({ action })} />}
      {!entry.joker && entry.action === undefined && (
        <KnsSection>
          <div className="kns-row kns-row-wide">
            <KnsField label="Frage">
              <textarea rows={3} value={entry.question} maxLength={QUESTION_MAX} onChange={(event) => set({ question: event.target.value })} />
            </KnsField>
          </div>
          {entry.order ? (
            <>
              {Array.from({ length: entry.order.length }, (_, i) => (
                <KnsTextRow
                  key={i}
                  label={`${i + 1}. Teil`}
                  hint={i === 0 ? `In der richtigen Reihenfolge eintragen (${ORDER_MIN} bis ${ORDER_MAX} Teile).` : undefined}
                  value={entry.order![i]!}
                  maxLength={ORDER_PART_MAX}
                  onChange={(value) => set({ order: entry.order!.map((part, n) => (n === i ? value : part)) })}
                />
              ))}
              <KnsActionRow label="Teil hinzufügen" action="➕" disabled={entry.order.length >= ORDER_MAX} onAction={() => set({ order: [...entry.order!, ''] })} />
              <KnsActionRow label="Letzten Teil entfernen" action="➖" disabled={entry.order.length <= ORDER_MIN} onAction={() => set({ order: entry.order!.slice(0, -1) })} />
            </>
          ) : (
            <>
          <KnsTextRow label="Lösung" value={entry.answer} maxLength={ANSWER_MAX} onChange={(answer) => set({ answer })} />
          {[0, 1, 2].map((i) => (
            <KnsTextRow
              key={i}
              label={`Falsche Antwort ${i + 1}`}
              hint={i === 0 ? 'Freiwillig; damit können die Handys auswählen.' : undefined}
              value={entry.wrong[i] ?? ''}
              maxLength={ANSWER_MAX}
              onChange={(value) => set({ wrong: Array.from({ length: Math.max(entry.wrong.length, i + 1) }, (_, n) => (n === i ? value : (entry.wrong[n] ?? ''))) })}
            />
          ))}
            </>
          )}
          <KnsTextRow label="Zusatz zur Lösung" hint="Freiwillig, erscheint mit der Lösung." value={entry.info} maxLength={INFO_MAX} onChange={(info) => set({ info })} />
        </KnsSection>
      )}
      {!entry.joker && entry.action === undefined && (
        <MediaField id={entry.media} mark={entry.media ? mark : null} allowMark={!entry.order} onFile={(media) => set({ media, spot: undefined })} onMark={setMark} onAdded={(id) => files.current.push(id)} />
      )}
    </KnsDialog>
  );
}

/** Eingebaute Aktion wählen oder eine eigene beschreiben. */
function ActionFields({ action, onChange }: { action: number | CustomAction; onChange: (action: number | CustomAction) => void }) {
  const info = actionInfo(action);
  const own = typeof action === 'number' ? null : action;
  return (
    <KnsSection>
      <KnsChoiceRow<string>
        label="Aktion"
        value={own ? 'own' : String(action)}
        choices={[{ value: 'own', label: '✏️ Eigene Aktion' }, ...ACTIONS.map((a) => ({ value: String(a.id), label: a.title }))]}
        onChange={(value) => onChange(value === 'own' ? (own ?? { title: '', text: '', seconds: 120 }) : Number(value))}
      />
      {own ? (
        <>
          <KnsTextRow label="Titel" value={own.title} maxLength={ACTION_TITLE_MAX} onChange={(title) => onChange({ ...own, title })} />
          <div className="kns-row kns-row-wide">
            <KnsField label="Beschreibung">
              <textarea rows={3} value={own.text} maxLength={ACTION_TEXT_MAX} onChange={(event) => onChange({ ...own, text: event.target.value })} />
            </KnsField>
          </div>
          <KnsChoiceRow<string>
            label="Zeit"
            mode="inline"
            value={String(own.seconds)}
            choices={[...new Set([...ACTION_TIMES, own.seconds])].sort((a, b) => a - b).map((s) => ({ value: String(s), label: secondsText(s) }))}
            onChange={(value) => onChange({ ...own, seconds: Number(value) })}
          />
        </>
      ) : (
        <>
          <div className="kns-row kns-row-wide">
            <p>{info.text}</p>
          </div>
          <KnsInfoRow label={`Material: ${info.material}`} value={secondsText(info.seconds)} />
        </>
      )}
    </KnsSection>
  );
}

function ShareDialog({ board, onClose }: { board: PrizeBoard; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const copy = async () => {
    const next = await boardToCode(exportBoard(board));
    setCode(next);
    try {
      await navigator.clipboard.writeText(next);
      setMessage('Code kopiert.');
    } catch {
      setMessage('Bitte den Code unten markieren und kopieren.');
    }
  };
  const files = mediaIdsOf([board]).length;
  return (
    <KnsDialog title={`„${board.title || 'Ohne Titel'}“ teilen`} onClose={onClose}>
      {files > 0 && <KnsBanner tone="warning">{plural(files, 'Feld hat', 'Felder haben')} ein Bild, einen Ton oder ein Video. Diese Dateien gehen nicht mit: Sie bleiben auf diesem Gerät.</KnsBanner>}
      <KnsSection hint="Datei und Code enthalten alle Lösungen; gib sie nur an Lehrkräfte weiter. Nichts wird hochgeladen.">
        <KnsActionRow label="Als Datei speichern" hint="JSON" action="💾" variant="primary" onAction={() => downloadFile(`${safeFileName(board.title, 'tafel')}.json`, exportBoard(board), 'application/json')} />
        <KnsActionRow label="Als Code kopieren" hint="Zum Einfügen bei „Tafel einlesen“" action="📋" onAction={() => void copy()} />
      </KnsSection>
      {message && <KnsBanner>{message}</KnsBanner>}
      {code && (
        <div className="kns-row kns-row-wide">
          <KnsField label="Tafel-Code">
            <textarea rows={4} className="kns-mono" readOnly value={code} onFocus={(event) => event.target.select()} />
          </KnsField>
        </div>
      )}
    </KnsDialog>
  );
}

function ImportDialog({ onClose, onTake }: { onClose: () => void; onTake: (board: PrizeBoard) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ board: PrizeBoard; report: ImportReport } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const read = async (source: () => Promise<string>) => {
    setError(null);
    setResult(null);
    try {
      setResult(parseBoard(await source()));
    } catch (e) {
      setError(e instanceof BoardImportError ? e.message : 'Die Datei konnte nicht gelesen werden.');
    }
  };
  const pick = async (file: File | undefined) => {
    if (!file) return;
    await read(async () => {
      if (file.size > BOARD_FILE_MAX) throw new BoardImportError(`Die Datei ist zu groß (höchstens ${BOARD_FILE_MAX / 1024} KB).`);
      return codeToJson(await file.text());
    });
    if (input.current) input.current.value = '';
  };
  const notes = result ? importNotes(result.report) : [];
  return (
    <KnsDialog
      title="Tafel einlesen"
      size="l"
      onClose={onClose}
      actions={
        result ? (
          <KnsButton variant="primary" onClick={() => onTake(result.board)}>
            {contents(result.board)} übernehmen
          </KnsButton>
        ) : undefined
      }
    >
      <KnsSection hint="Eine JSON-Datei oder ein Tafel-Code. Gelesen wird nur Text; Bilder, Ton und Video werden nicht übernommen. Bekannte Minispiele werden zu Aktionsfeldern.">
        <KnsActionRow label="Datei wählen" hint=".json" action="📂 Auswählen" variant="primary" onAction={() => input.current?.click()} />
        <input ref={input} type="file" accept=".json,application/json,text/plain" hidden onChange={(event) => void pick(event.target.files?.[0])} />
        <div className="kns-row kns-row-wide">
          <KnsField label="Oder Code bzw. JSON einfügen">
            <textarea rows={4} className="kns-mono" value={text} onChange={(event) => setText(event.target.value)} />
          </KnsField>
        </div>
        <KnsActionRow label="Eingefügtes prüfen" action="Prüfen" disabled={!text.trim()} onAction={() => void read(() => codeToJson(text))} />
      </KnsSection>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      {result && (
        <KnsSection title={result.board.title}>
          {result.board.categories.map((category, i) => (
            <KnsInfoRow key={i} label={category.name} value={plural(category.entries.length, 'Feld', 'Felder')} />
          ))}
          {notes.map((line) => (
            <KnsInfoRow key={line} label={line} value="⚠️" />
          ))}
        </KnsSection>
      )}
      {result && boardProblem(result.board) && <KnsBanner tone="warning">{boardProblem(result.board)} Du kannst die Tafel trotzdem übernehmen und im Editor ändern.</KnsBanner>}
    </KnsDialog>
  );
}
