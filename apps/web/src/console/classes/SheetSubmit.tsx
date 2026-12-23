import type { RenderedVersion } from '@brett-und-blatt/engine';
import type { ClassView } from '@brett-und-blatt/online';
import { askConfirm, KnsActionRow, KnsBanner, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { classAct } from '../../lib/classes';
import { buildSubmission, hasSheetConsent, setSheetConsent, SHEET_NOTICE, submitSheet, withdrawSheet } from '../../lib/classSheets';

/*
 * Abgeben unter einem Blatt der Klasse (#2247, Weg C). Nur mit Schalter `blatt-abgabe` eingebunden. Nichts geht von selbst: erst
 * die Einwilligung (beim ersten Mal), dann der Knopf „Abgeben“.
 */

type Value = Parameters<typeof buildSubmission>[1];

export function SheetSubmit({ code, sheetId, rendered, value }: { code: string; sheetId: string; rendered: RenderedVersion; value: Value }) {
  const [view, setView] = useState<ClassView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void classAct(code, 'view').then((reply) => {
      if (!live) return;
      if (reply.ok) setView(reply.view);
      else setProblem(reply.error);
    });
    return () => {
      live = false;
    };
  }, [code]);
  if (problem) return <KnsBanner tone="warning" title={`Abgeben geht gerade nicht: ${problem}`} />;
  if (!view) return null;
  if (view.lead) return <KnsBanner title="Du leitest diese Klasse: So sehen die Mitglieder das Blatt, du gibst nichts ab." />;
  const entry = view.sheets?.find((s) => s.id === sheetId);
  if (!view.me || !entry) return <KnsBanner title="Dieses Blatt kann in der Klasse nicht (mehr) abgegeben werden." />;

  const submission = buildSubmission(rendered, value);
  const answered = submission.tasks.some((t) => t.r !== 'empty');
  const run = async (action: () => ReturnType<typeof withdrawSheet>, done: string) => {
    setBusy(true);
    setNote(null);
    try {
      const reply = await action();
      if (reply.ok) setView(reply.view);
      setNote(reply.ok ? done : reply.error);
    } catch {
      setNote('Das hat nicht geklappt. Bitte noch einmal versuchen.');
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    if (!hasSheetConsent(code)) {
      if (!(await askConfirm({ title: 'An die Klassenleitung abgeben?', text: SHEET_NOTICE, action: 'Einverstanden und abgeben' }))) return;
      setSheetConsent(code);
    }
    await run(() => submitSheet(code, sheetId, view.leadKeys, submission), 'Abgegeben. Änderst du etwas, gib noch einmal ab.');
  };
  return (
    <KnsSection title={`Abgeben an die Klasse „${view.name}“`} hint="Geschickt wird nur, wenn du auf den Knopf tippst: deine Antworten und ob sie richtig sind.">
      {entry.submitted && <KnsInfoRow label="Du hast dieses Blatt abgegeben." value="✓" />}
      {!answered && <KnsInfoRow label="Beantworte zuerst eine Aufgabe." value="" />}
      <KnsActionRow label={entry.submitted ? 'Neue Fassung abgeben' : 'Deine Antworten abgeben'} hint={entry.submitted ? 'Ersetzt deine bisherige Abgabe.' : undefined} action="Abgeben" variant="primary" disabled={busy || !answered} onAction={() => void submit()} />
      {entry.submitted && <KnsActionRow label="Abgabe zurückziehen" hint="Sie wird auf dem Server gelöscht. Deine Antworten hier bleiben." action="Zurückziehen" disabled={busy} onAction={() => void run(() => withdrawSheet(code, sheetId), 'Die Abgabe ist gelöscht.')} />}
      {note && <KnsBanner title={note} />}
    </KnsSection>
  );
}
