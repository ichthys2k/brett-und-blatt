import { renderWorksheet, type Worksheet } from '@brett-und-blatt/engine';
import type { ClassSheetView, ClassView } from '@brett-und-blatt/online';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsInfoRow, KnsList, KnsListItem, KnsSection, math } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { loadSubmissions, giveSheetToClass, RESULT_LABELS, sheetTasks, taskOverview, type MemberSubmission, type SheetTask } from '../../lib/classSheets';
import { useFeature } from '../../lib/features';
import { paths } from '../../lib/router';
import type { ClassApply } from '../../lib/useClass';
import { fetchSharedWorksheet } from '../../lib/worksheetShare';
import { useWorksheets } from '../../lib/worksheetStore';

/*
 * Arbeitsblätter der Klasse (#2247, Weg C; Schalter `blatt-abgabe`, sonst erscheint nichts). Mitglieder öffnen ein Blatt und geben
 * dort ab; die Leitung gibt Blätter an die Klasse, liest die Abgaben und nimmt Blätter zurück. Keine Rangliste, keine Punkte, keine
 * Noten: je Aufgabe, wie viele richtig sind, und je Kind die Antworten. Entschlüsseltes lebt nur, solange das Fenster offen ist.
 */

export function ConsoleClassSheets({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const on = useFeature('blatt-abgabe', code);
  if (!on) return null;
  return view.lead ? <Lead code={code} view={view} apply={apply} /> : <Member code={code} view={view} />;
}

const HINT = 'Am Gerät lösen. Abgegeben wird nur, wenn du unter dem Blatt auf „Abgeben“ tippst.';

function Member({ code, view }: { code: string; view: ClassView }) {
  if (!view.sheets?.length) return null;
  return (
    <KnsSection title="📝 Arbeitsblätter der Klasse" hint={HINT}>
      <div className="kns-tournament-list">
        <KnsList>
          {view.sheets.map((sheet) => (
            <KnsListItem key={sheet.id} leading="📝" title={sheet.name} meta={sheet.submitted ? '✓ abgegeben' : 'noch nicht abgegeben'} trailing="Öffnen ›" href={paths.classSheet(sheet.key, sheet.version, code, sheet.id)} />
          ))}
        </KnsList>
      </div>
    </KnsSection>
  );
}

function Lead({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const worksheets = useWorksheets().filter((s) => s.deletedAt === undefined && s.blocks.length > 0);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const pupils = view.members.filter((m) => !m.lead);
  const sheets = view.sheets ?? [];
  const chosen = sheets.find((s) => s.id === open);
  const give = async (sheet: Worksheet, version: 'A' | 'B') => {
    setBusy(true);
    setNote(null);
    try {
      const reply = await giveSheetToClass(code, sheet, version);
      if (!reply.ok) return setNote(reply.error);
      setAdding(false);
      await apply('view');
    } catch {
      setNote('Das hat nicht geklappt. Prüfe die Verbindung und versuche es noch einmal.');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (sheet: ClassSheetView) => {
    if (await askConfirm({ title: 'Blatt zurücknehmen?', text: `„${sheet.name}“ verschwindet aus der Klasse, und alle Abgaben dazu werden gelöscht.`, action: 'Zurücknehmen', danger: true })) await apply('sheetRemove', { id: sheet.id });
  };
  return (
    <KnsSection title="📝 Arbeitsblätter der Klasse" hint="Die Mitglieder lösen das Blatt am Gerät und können ihre Antworten abgeben. Die Abgaben sind verschlüsselt, nur die Leitung kann sie öffnen; sie werden spätestens nach 90 Tagen gelöscht.">
      {sheets.length === 0 && <KnsInfoRow label="Noch kein Blatt in dieser Klasse." value="" />}
      {sheets.length > 0 && (
        <div className="kns-tournament-list">
          <KnsList>
            {sheets.map((sheet) => (
              <KnsListItem
                key={sheet.id}
                leading="📝"
                title={sheet.name}
                meta={`${sheet.by?.length ?? 0} von ${pupils.length} abgegeben${sheet.version === 'B' ? ' · Fassung B' : ''}`}
                label={`Abgaben zu ${sheet.name} ansehen`}
                onActivate={() => setOpen(sheet.id)}
                actions={
                  <KnsButton variant="quiet" aria-label={`${sheet.name} zurücknehmen`} onClick={() => void remove(sheet)}>
                    🗑️
                  </KnsButton>
                }
              />
            ))}
          </KnsList>
        </div>
      )}
      {worksheets.length === 0 ? (
        <KnsInfoRow label="Du hast noch kein Arbeitsblatt." hint="Anlegen unter Lernstoff, Arbeitsblätter." value="" />
      ) : (
        <KnsActionRow label="Arbeitsblatt in die Klasse geben" hint="Das Blatt wird verschlüsselt abgelegt; der Schlüssel geht an die Mitglieder. Der Server gibt ihn nur an sie weiter, könnte das Blatt damit aber lesen." action="➕" onAction={() => setAdding(true)} />
      )}
      {note && !adding && <KnsBanner title={note} />}
      {adding && (
        <KnsDialog title="Arbeitsblatt in die Klasse geben" size="m" onClose={() => setAdding(false)}>
          <KnsSection>
            {worksheets.flatMap((sheet) =>
              (sheet.versions === 2 ? (['A', 'B'] as const) : (['A'] as const)).map((version) => (
                <KnsActionRow key={`${sheet.id}${version}`} label={`${sheet.title || 'Arbeitsblatt'}${sheet.versions === 2 ? ` (Fassung ${version})` : ''}`} action="In die Klasse" disabled={busy} onAction={() => void give(sheet, version)} />
              )),
            )}
            {note && <KnsBanner title={note} />}
          </KnsSection>
        </KnsDialog>
      )}
      {chosen && <Answers code={code} view={view} sheet={chosen} onClose={() => setOpen(null)} />}
    </KnsSection>
  );
}

function Answers({ code, view, sheet, onClose }: { code: string; view: ClassView; sheet: ClassSheetView; onClose: () => void }) {
  const [rows, setRows] = useState<MemberSubmission[] | 'error' | null>(null);
  const [tasks, setTasks] = useState<SheetTask[]>([]);
  const [who, setWho] = useState<string | null>(null);
  const me = view.me!;
  useEffect(() => {
    let live = true;
    void loadSubmissions(code, me, sheet.id).then((list) => live && setRows(list ?? 'error'));
    // Die Aufgabentexte stehen im weitergegebenen Blatt, nicht in den Abgaben.
    void fetchSharedWorksheet(sheet.key).then((result) => {
      if (!live || typeof result === 'string') return;
      const versions = renderWorksheet(result).versions;
      setTasks(sheetTasks(versions.find((v) => v.label === sheet.version) ?? versions[0]!));
    });
    return () => {
      live = false;
    };
  }, [code, me, sheet.id, sheet.key, sheet.version]);
  const list = Array.isArray(rows) ? rows : [];
  const member = (id: string) => view.members.find((m) => m.id === id);
  const name = (id: string) => member(id)?.name ?? 'Mitglied';
  // Alphabetisch, keine Rangfolge.
  const sorted = [...list].sort((a, b) => name(a.id).localeCompare(name(b.id), 'de'));
  const missing = view.members.filter((m) => !m.lead && !list.some((r) => r.id === m.id)).map((m) => m.name);
  const chosen = list.find((r) => r.id === who);
  const prompts = new Map(tasks.map((t) => [t.key, t.prompt]));
  const heading = (label: string, key: string) => (
    <>
      {label} {math(prompts.get(key) ?? 'Diese Aufgabe wurde seither geändert.')}
    </>
  );
  return (
    <KnsDialog title={chosen ? `${name(chosen.id)}: ${sheet.name}` : sheet.name} size="l" onClose={onClose} actions={chosen ? <KnsButton onClick={() => setWho(null)}>‹ Zum Überblick</KnsButton> : undefined}>
      {rows === null && <KnsInfoRow label="Die Abgaben werden geholt …" value="" />}
      {rows === 'error' && <KnsBanner tone="danger" title="Die Abgaben konnten nicht geholt werden." />}
      {Array.isArray(rows) && !chosen && (
        <>
          <KnsSection title={`Abgegeben (${list.length})`} hint={missing.length > 0 ? `Noch nicht: ${missing.join(', ')}` : undefined}>
            {list.length === 0 && <KnsInfoRow label="Noch hat niemand abgegeben." value="" />}
            {list.length > 0 && (
              <div className="kns-tournament-list">
                <KnsList>
                  {sorted.map((row) => (
                    <KnsListItem
                      key={row.id}
                      leading={member(row.id)?.avatar ? <Avatar value={member(row.id)!.avatar} /> : '👤'}
                      title={name(row.id)}
                      meta={row.data ? undefined : 'Mit einem anderen Schlüssel verschlüsselt. Bitte noch einmal abgeben lassen.'}
                      trailing={row.data ? 'Antworten ›' : undefined}
                      onActivate={row.data ? () => setWho(row.id) : undefined}
                    />
                  ))}
                </KnsList>
              </div>
            )}
          </KnsSection>
          {list.some((r) => r.data) && (
            <KnsSection title="Je Aufgabe">
              {taskOverview(
                tasks,
                list.flatMap((r) => (r.data ? [r.data] : [])),
              ).map((task) => (
                <KnsInfoRow
                  key={task.key}
                  label={heading(task.label, task.key)}
                  hint={task.empty > 0 ? `${task.empty} ohne Antwort` : undefined}
                  value={task.self > 0 && task.right === 0 ? `${task.selfYes} von ${task.total}: passt (selbst verglichen)` : `${task.right} von ${task.total} richtig`}
                />
              ))}
            </KnsSection>
          )}
        </>
      )}
      {chosen?.data && (
        <KnsSection>
          {chosen.data.tasks.map((task) => (
            <KnsInfoRow key={task.k} label={heading(task.l, task.k)} hint={task.a ? <>Antwort: {math(task.a)}</> : undefined} value={RESULT_LABELS[task.r]} />
          ))}
        </KnsSection>
      )}
    </KnsDialog>
  );
}
