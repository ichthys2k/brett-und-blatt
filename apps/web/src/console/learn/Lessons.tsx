import { applyPlanCommand, PLAN_LIMITS, planMinutes, mathToPlain, type LessonPlan, type PlanCommand, type PlanPart, type PlanPhase, type PlanTool } from '@brett-und-blatt/engine';
import { askConfirm, Icon, KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsField, KnsList, KnsListItem, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { lazy, Suspense, useState } from 'react';
import { addLesson, liveLessons, removeLesson, saveLesson, syncedLessons, useLessons } from '../../lib/lessonPlanStore';
import { gameInfos } from '../../lib/modules';
import { navigate, paths } from '../../lib/router';
import { liveWorksheets, randomWorksheetId, useWorksheets } from '../../lib/worksheetStore';
import { fieldsOf, inputOf, ToolFields, toolProblem, TOOLS, type Fields } from './present/toolInput';

const LessonShow = lazy(() => import('./present/LessonShow').then((m) => ({ default: m.LessonShow })));

/*
 * Stundenplaner der Lehrerwerkstatt (#2247, Etappe 5; `#/lernstoff/blaetter?ansicht=stunden`): Liste und Editor. Jede Änderung ist ein
 * Befehl für `applyPlanCommand` (Engine). Gespeichert wird wie bei den Blättern auf dem Gerät und mit dem Spielerpass.
 */

const FULL = `Mehr als ${PLAN_LIMITS.lessons} Stunden gehen nicht, oder der Speicher dieses Geräts ist voll. Lösche zuerst eine alte Stunde.`;
const MINUTES = [0, 1, 2, 3, 4, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 60, 90];

const summary = (lesson: LessonPlan): string =>
  [[lesson.subject, lesson.grade && `Klasse ${lesson.grade}`].filter(Boolean).join(' '), `${lesson.phases.length} Phasen`, `${planMinutes(lesson)} Minuten`].filter(Boolean).join(' · ');

export function LessonList() {
  const all = useLessons();
  const lessons = liveLessons(all);
  const synced = new Set(syncedLessons(all).map((l) => l.id));
  const [problem, setProblem] = useState<string | null>(null);
  const create = (copyOf?: LessonPlan) => {
    const lesson = addLesson(copyOf);
    if (!lesson) return setProblem(FULL);
    setProblem(null);
    if (!copyOf) navigate(paths.lesson(lesson.id));
  };
  const remove = async (lesson: LessonPlan) => {
    if (await askConfirm({ title: `„${lesson.title || 'Stunde'}“ löschen?`, text: 'Die Stunde verschwindet auch auf deinen anderen Geräten.', action: 'Löschen', danger: true })) {
      if (!removeLesson(lesson.id)) setProblem('Der Speicher ließ sich nicht schreiben.');
    }
  };
  return (
    <KnsSection title="Unterrichtsstunden" hint="Eine Stunde aus Phasen mit Zeit aufbauen, mit Blättern, Werkzeugen, Spielen und Texten, und am Beamer durchblättern. Die Stunden liegen auf diesem Gerät und reisen verschlüsselt mit deinem Spielerpass.">
      {problem && (
        <KnsBanner tone="warning" title="Nicht möglich" onClose={() => setProblem(null)}>
          {problem}
        </KnsBanner>
      )}
      <KnsActionRow label="Neue Stunde" action="Anlegen" variant="primary" onAction={() => create()} />
      {lessons.length === 0 ? (
        <KnsEmpty title="Noch keine Stunde." />
      ) : (
        <KnsList>
          {lessons.map((lesson) => (
            <KnsListItem
              key={lesson.id}
              className="kns-ws-item kns-ws-stunde"
              leading={<Icon name="uhr" />}
              title={lesson.title || 'Unterrichtsstunde'}
              meta={`${summary(lesson)}${synced.has(lesson.id) ? '' : ' · nur auf diesem Gerät (Abgleich voll)'}`}
              href={paths.lesson(lesson.id)}
              actions={
                <>
                  <KnsButton variant="quiet" aria-label={`${lesson.title} am Beamer starten`} onClick={() => navigate(paths.lessonPresent(lesson.id))}>
                    <Icon name="fernseher" />
                  </KnsButton>
                  <KnsButton variant="quiet" aria-label={`${lesson.title} kopieren`} onClick={() => create(lesson)}>
                    <Icon name="seiten" />
                  </KnsButton>
                  <KnsButton variant="quiet" aria-label={`${lesson.title} löschen`} onClick={() => void remove(lesson)}>
                    <Icon name="papierkorb" />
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

const PART_NAMES: Readonly<Record<PlanPart['type'], string>> = { sheet: 'Arbeitsblatt', tool: 'Werkzeug', game: 'Spiel', text: 'Text' };
const PART_ICONS = { sheet: 'blatt', tool: 'werkzeug', game: 'gamepad', text: 'stift' } as const;

/** Offenes Fenster: ein neuer Baustein (ohne `part`) oder ein vorhandener. */
type Editing = { phase: string; type: PlanPart['type']; part?: PlanPart };

export function LessonEditor({ id, present }: { id: string; present: boolean }) {
  const all = useLessons();
  const stored = all.find((l) => l.id === id);
  const sheets = liveWorksheets(useWorksheets());
  // Stand, der sich nicht speichern ließ (Speicher voll): Er bleibt hier sichtbar.
  const [draft, setDraft] = useState<LessonPlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const lesson = draft && (!stored || draft.updatedAt > stored.updatedAt) ? draft : stored;

  if (!lesson || lesson.deletedAt !== undefined) return <KnsEmpty title="Diese Stunde gibt es hier nicht (mehr)." action={<KnsButton onClick={() => navigate(paths.lessons)}>Zur Liste</KnsButton>} />;

  const run = (command: PlanCommand): boolean => {
    const next = applyPlanCommand(lesson, command);
    if (next === lesson) {
      setProblem(`Das passt nicht mehr hinein: höchstens ${PLAN_LIMITS.phases} Phasen, je Phase ${PLAN_LIMITS.parts} Bausteine und zusammen etwa ${PLAN_LIMITS.bytes / 1000} KB.`);
      return false;
    }
    const saved = saveLesson(next);
    setDraft(saved ? null : next);
    setProblem(saved ? null : 'Der Speicher dieses Geräts ist voll: Die letzte Änderung ist nicht gespeichert.');
    return true;
  };

  const partTitle = (part: PlanPart): { title: string; meta: string } => {
    switch (part.type) {
      case 'text':
        return { title: PART_NAMES.text, meta: mathToPlain(part.text).slice(0, 80) || '(leer)' };
      case 'sheet': {
        const sheet = sheets.find((s) => s.id === part.sheetId);
        return { title: sheet ? sheet.title || 'Arbeitsblatt' : part.title || 'Arbeitsblatt', meta: sheet ? PART_NAMES.sheet : 'Arbeitsblatt fehlt auf diesem Gerät' };
      }
      case 'game': {
        const game = gameInfos.find((g) => g.id === part.gameId);
        return { title: game?.name ?? (part.title || part.gameId), meta: game ? PART_NAMES.game : 'Spiel in dieser Fassung der App unbekannt' };
      }
      case 'tool': {
        const problem = toolProblem(part.tool, fieldsOf(part.input));
        return { title: TOOLS.find((t) => t.value === part.tool)!.label, meta: problem ? `So geht es nicht: ${problem}` : PART_NAMES.tool };
      }
    }
  };

  const removePhase = async (phase: PlanPhase) => {
    if (phase.parts.length > 0 && !(await askConfirm({ title: `Phase „${phase.name}“ löschen?`, text: 'Mit ihren Bausteinen.', action: 'Löschen', danger: true }))) return;
    run({ type: 'removePhase', id: phase.id });
  };

  return (
    <>
      <KnsActionRow label="Alle Stunden" action="Zur Liste" onAction={() => navigate(paths.lessons)} />
      {problem && (
        <KnsBanner tone="warning" title="Achtung" onClose={() => setProblem(null)}>
          {problem}
        </KnsBanner>
      )}
      <KnsSection title="Stunde" hint={`Geplant: ${planMinutes(lesson)} Minuten.`}>
        <KnsTextRow label="Titel" value={lesson.title} maxLength={PLAN_LIMITS.title} onChange={(title) => run({ type: 'setMeta', patch: { title } })} />
        <KnsTextRow label="Fach" value={lesson.subject} maxLength={PLAN_LIMITS.short} onChange={(subject) => run({ type: 'setMeta', patch: { subject } })} />
        <KnsTextRow label="Klasse" value={lesson.grade} maxLength={PLAN_LIMITS.short} onChange={(grade) => run({ type: 'setMeta', patch: { grade } })} />
        <KnsActionRow label="Am Beamer starten" hint="Phase für Phase im Vollbild, mit Zeitschalter." action="Starten" variant="primary" onAction={() => navigate(paths.lessonPresent(lesson.id))} />
      </KnsSection>
      {lesson.phases.map((phase, i) => {
        const name = phase.name || `Phase ${i + 1}`;
        return (
          <KnsSection key={phase.id} title={`${i + 1}. ${name}`}>
            <KnsTextRow label="Name der Phase" value={phase.name} maxLength={PLAN_LIMITS.short} onChange={(value) => run({ type: 'updatePhase', id: phase.id, patch: { name: value } })} />
            <KnsChoiceRow
              label="Minuten"
              value={String(phase.minutes)}
              choices={[...new Set([...MINUTES, phase.minutes])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: n ? `${n} Minuten` : 'Ohne Zeit' }))}
              onChange={(value) => run({ type: 'updatePhase', id: phase.id, patch: { minutes: Number(value) } })}
              mode="dialog"
            />
            {phase.parts.length > 0 && (
              <KnsList>
                {phase.parts.map((part, j) => {
                  const { title, meta } = partTitle(part);
                  return (
                    <KnsListItem
                      key={part.id}
                      focusId={`stunde:${phase.id}:${part.id}`}
                      className="kns-ws-item kns-ws-stunde"
                      leading={<Icon name={PART_ICONS[part.type]} />}
                      title={title}
                      meta={meta}
                      onActivate={() => setEditing({ phase: phase.id, type: part.type, part })}
                      actions={
                        <>
                          <KnsButton variant="quiet" aria-label={`${name}: ${title} nach oben`} disabled={j === 0} onClick={() => run({ type: 'movePart', phase: phase.id, id: part.id, to: j - 1 })}>
                            <Icon name="pfeil-runter" className="kns-ws-hoch" />
                          </KnsButton>
                          <KnsButton variant="quiet" aria-label={`${name}: ${title} nach unten`} disabled={j === phase.parts.length - 1} onClick={() => run({ type: 'movePart', phase: phase.id, id: part.id, to: j + 1 })}>
                            <Icon name="pfeil-runter" />
                          </KnsButton>
                          <KnsButton variant="quiet" aria-label={`${name}: ${title} entfernen`} onClick={() => run({ type: 'removePart', phase: phase.id, id: part.id })}>
                            <Icon name="papierkorb" />
                          </KnsButton>
                        </>
                      }
                    />
                  );
                })}
              </KnsList>
            )}
            <div className="kns-ws-add" role="group" aria-label={`Baustein zu ${name} hinzufügen`}>
              {(['sheet', 'tool', 'game', 'text'] as const).map((type) => (
                <KnsButton key={type} disabled={phase.parts.length >= PLAN_LIMITS.parts} aria-label={`${PART_NAMES[type]} zu ${name} hinzufügen`} onClick={() => setEditing({ phase: phase.id, type })}>
                  <Icon name={PART_ICONS[type]} /> {PART_NAMES[type]}
                </KnsButton>
              ))}
            </div>
            <div className="kns-ws-add" role="group" aria-label={`Phase ${name} ordnen`}>
              <KnsButton variant="quiet" aria-label={`Phase ${name} nach oben`} disabled={i === 0} onClick={() => run({ type: 'movePhase', id: phase.id, to: i - 1 })}>
                Phase nach oben
              </KnsButton>
              <KnsButton variant="quiet" aria-label={`Phase ${name} nach unten`} disabled={i === lesson.phases.length - 1} onClick={() => run({ type: 'movePhase', id: phase.id, to: i + 1 })}>
                Phase nach unten
              </KnsButton>
              <KnsButton variant="quiet" aria-label={`Phase ${name} löschen`} onClick={() => void removePhase(phase)}>
                Phase löschen
              </KnsButton>
            </div>
          </KnsSection>
        );
      })}
      <KnsActionRow
        label="Weitere Phase"
        action="Hinzufügen"
        disabled={lesson.phases.length >= PLAN_LIMITS.phases}
        onAction={() => run({ type: 'addPhase', phase: { id: randomWorksheetId(), name: 'Neue Phase', minutes: 5, parts: [] } })}
      />
      {editing && (
        <PartDialog
          editing={editing}
          onClose={() => setEditing(null)}
          onSave={(part, close) => {
            const ok = run(editing.part ? { type: 'updatePart', phase: editing.phase, id: editing.part.id, patch: part } : { type: 'addPart', phase: editing.phase, part });
            if (ok && close) setEditing(null);
          }}
        />
      )}
      {present && (
        <Suspense fallback={null}>
          <LessonShow lesson={lesson} sheets={sheets} onClose={() => navigate(paths.lesson(lesson.id))} />
        </Suspense>
      )}
    </>
  );
}

function PartDialog({ editing, onClose, onSave }: { editing: Editing; onClose: () => void; onSave: (part: PlanPart, close: boolean) => void }) {
  const { part } = editing;
  const id = () => part?.id ?? randomWorksheetId();
  const [text, setText] = useState(part?.type === 'text' ? part.text : '');
  const [tool, setTool] = useState<PlanTool>(part?.type === 'tool' ? part.tool : 'schriftlich');
  const [fields, setFields] = useState<Fields>(() => fieldsOf(part?.type === 'tool' ? part.input : {}));
  const [query, setQuery] = useState('');
  const sheets = liveWorksheets(useWorksheets());
  const problem = editing.type === 'tool' ? toolProblem(tool, fields) : null;
  const words = query.trim().toLocaleLowerCase('de');
  const games = editing.type === 'game' ? gameInfos.filter((g) => !g.draft && !g.unlisted && g.name.toLocaleLowerCase('de').includes(words)) : [];
  const done = editing.type === 'text' ? () => onSave({ id: id(), type: 'text', text }, true) : editing.type === 'tool' ? () => onSave({ id: id(), type: 'tool', tool, input: inputOf(tool, fields) }, true) : null;

  return (
    <KnsDialog
      title={PART_NAMES[editing.type]}
      onClose={onClose}
      actions={
        <>
          <KnsButton onClick={onClose}>Abbrechen</KnsButton>
          {done && (
            <KnsButton variant="primary" disabled={problem !== null || (editing.type === 'text' && !text.trim())} onClick={done}>
              Übernehmen
            </KnsButton>
          )}
        </>
      }
    >
      {editing.type === 'text' && (
        <KnsField label="Text" hint="Zum Beispiel ein Auftrag oder eine Leitfrage. Formeln wie in Anki: \(\frac{1}{2}\)">
          <textarea className="kns-input" rows={6} maxLength={PLAN_LIMITS.text} value={text} onChange={(event) => setText(event.target.value)} />
        </KnsField>
      )}
      {editing.type === 'tool' && (
        <>
          <KnsChoiceRow label="Werkzeug" value={tool} choices={TOOLS} onChange={setTool} mode="dialog" />
          <ToolFields tool={tool} fields={fields} onChange={setFields} plot />
          {problem && (
            <KnsBanner tone="warning" title="So geht es nicht">
              {problem}
            </KnsBanner>
          )}
        </>
      )}
      {editing.type === 'sheet' &&
        (sheets.length === 0 ? (
          <KnsEmpty title="Noch kein Arbeitsblatt." text="Lege zuerst unter „Meine Blätter“ eines an." />
        ) : (
          <KnsList>
            {sheets.map((sheet) => (
              <KnsListItem
                key={sheet.id}
                title={sheet.title || 'Arbeitsblatt'}
                meta={[sheet.subject, sheet.grade && `Klasse ${sheet.grade}`].filter(Boolean).join(' · ') || undefined}
                onActivate={() => onSave({ id: id(), type: 'sheet', sheetId: sheet.id, title: sheet.title }, true)}
              />
            ))}
          </KnsList>
        ))}
      {editing.type === 'game' && (
        <>
          <KnsTextRow label="Spiel suchen" type="search" value={query} onChange={setQuery} />
          {games.length === 0 ? (
            <KnsEmpty title="Kein Spiel passt zur Suche." />
          ) : (
            <KnsList>
              {games.map((game) => (
                <KnsListItem key={game.id} title={game.name} onActivate={() => onSave({ id: id(), type: 'game', gameId: game.id, title: game.name }, true)} />
              ))}
            </KnsList>
          )}
        </>
      )}
    </KnsDialog>
  );
}
