import {
  EXERCISE_DEFAULT_PROMPTS,
  EXERCISE_DEFAULT_SPACE,
  EXERCISE_FORM_LABELS,
  exerciseCandidates,
  exerciseForms,
  Rng,
  taskInstances,
  WORKSHEET_LIMITS,
  type ExerciseBlock,
  type ExerciseForm,
  type LearnItem,
} from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsStepperRow, KnsToggleRow, loadLearnMappings, math, topicGroup, topicLabel } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import type { TopicEntry } from '../../lib/learnHub';
import { useFullTopic, useLocalSources, useTopicList } from './useLearnSources';

/* Aufgaben aus einem Thema auf das Arbeitsblatt holen (#2247): Thema, Übungsform (nur mögliche), Anzahl oder einzelne Aufgaben. */

/** So viele Einträge stehen höchstens zur Wahl (große Vokabelthemen). */
const LIST_MAX = 100;

/** Ein Lerneintrag als eine Zeile; Aufgabenvorlagen mit einem Beispiel. */
export function itemPreview(item: LearnItem): string {
  switch (item.kind) {
    case 'task':
      return taskInstances(item, Rng.fromSeed(item.id, 'beispiel'), 1)[0]?.task.prompt ?? item.prompt;
    case 'choice':
      return `${item.question} ${item.image && !item.image.startsWith('figur:') ? item.image : ''} → ${item.correct || '(ohne Lösung)'}`;
    case 'cloze':
      return item.text.replace(/\{\{c\d+::(.*?)(::.*?)?\}\}/g, '[$1]');
    case 'pair':
      return `${item.a} → ${item.b}`;
    case 'estimate':
      return item.question;
    case 'term':
      return item.term;
    default:
      return item.id;
  }
}

export function WorksheetExerciseDialog({ onAdd, onClose }: { onAdd: (block: Omit<ExerciseBlock, 'id'>, topic: TopicEntry) => void; onClose: () => void }) {
  const { local } = useLocalSources();
  const [mappings] = useState(loadLearnMappings);
  const list = useTopicList(local, mappings);
  const entries = useMemo(() => list.topics ?? [], [list.topics]);
  const [topicKey, setTopicKey] = useState('');
  const [wanted, setWanted] = useState<ExerciseForm>('task');
  const [picked, setPicked] = useState<{ key: string; ids: ReadonlySet<string> } | null>(null);
  const [wantedPerItem, setPerItem] = useState<number | null>(null);
  const [points, setPoints] = useState(1);
  const full = useFullTopic(entries.find((e) => e.key === topicKey), mappings);
  const entry = full.entry;
  const items = useMemo(() => entry?.parts.flatMap((p) => p.items) ?? [], [entry]);
  const forms = useMemo(() => exerciseForms(items), [items]);
  const form = forms.includes(wanted) ? wanted : forms[0];
  const candidates = useMemo(() => (form ? exerciseCandidates(form, items, topicKey).slice(0, LIST_MAX) : []), [form, items, topicKey]);
  const max = Math.min(candidates.length, WORKSHEET_LIMITS.items);
  const key = `${topicKey}/${form}`;
  const first = (n: number) => new Set(candidates.slice(0, n).map((i) => i.id));
  const ids: ReadonlySet<string> = picked?.key === key ? picked.ids : first(Math.min(max, form === 'task' ? 6 : 8));
  const chosen = candidates.filter((i) => ids.has(i.id));
  const hasTasks = chosen.some((i) => i.kind === 'task');
  // Rechenaufgaben vertragen zwei je Vorlage; beim Zuordnen und Ankreuzen würde das Blatt sonst schnell lang.
  const perItem = wantedPerItem ?? (form === 'task' ? 2 : 1);
  const choices = useMemo(() => entries.map((e) => ({ value: e.key, label: `${topicGroup(e)}: ${topicLabel(e)}`, searchText: `${e.subject} ${e.grade} ${e.topic}` })), [entries]);

  const add = () => {
    if (!entry || !form || chosen.length === 0) return;
    onAdd({ type: 'exercise', form, prompt: EXERCISE_DEFAULT_PROMPTS[form], items: chosen, perItem: hasTasks ? perItem : 1, points, space: EXERCISE_DEFAULT_SPACE[form], columns: form === 'task' ? 2 : 1 }, entry);
  };

  return (
    <KnsDialog
      title="Aufgaben aus einem Thema"
      onClose={onClose}
      size="l"
      actions={
        <>
          <KnsButton onClick={onClose}>Abbrechen</KnsButton>
          <KnsButton variant="primary" disabled={chosen.length === 0} onClick={add}>
            Hinzufügen
          </KnsButton>
        </>
      }
    >
      {full.loading && <KnsBanner title="Lädt …">Das Thema wird geholt.</KnsBanner>}
      {(full.failed || list.failed) && (
        <KnsBanner tone="warning" title="Nicht geladen" action={<KnsButton onClick={full.failed ? full.retry : list.reload}>Erneut versuchen</KnsButton>}>
          Offizielle Lernpakete ließen sich nicht laden.
        </KnsBanner>
      )}
      {list.topics === null ? (
        <KnsBanner title="Lädt …">Die Lernpakete werden geholt.</KnsBanner>
      ) : (
        <KnsChoiceRow label="Thema" value={entry ? topicKey : ''} choices={[{ value: '', label: 'Bitte wählen …' }, ...choices]} onChange={setTopicKey} mode="dialog" search="Thema suchen" />
      )}
      {entry && !form && <KnsBanner title="Nicht druckbar">Dieses Thema hat keinen Stoff, der sich auf Papier üben lässt (z. B. nur Bilddateien oder Umfragen).</KnsBanner>}
      {entry && form && (
        <>
          <KnsChoiceRow label="Übungsform" value={form} choices={forms.map((f) => ({ value: f, label: EXERCISE_FORM_LABELS[f] }))} onChange={setWanted} mode="dialog" />
          <KnsStepperRow label="Anzahl" hint={`${candidates.length} stehen zur Wahl, höchstens ${max} je Aufgabe. Einzelne lassen sich unten an- und abwählen.`} value={chosen.length} min={1} max={max} onChange={(n) => setPicked({ key, ids: first(n) })} />
          {hasTasks && <KnsStepperRow label="Aufgaben je Vorlage" hint="Jede Vorlage rechnet mit eigenen Zahlen." value={perItem} min={1} max={WORKSHEET_LIMITS.perItem} onChange={setPerItem} />}
          <KnsStepperRow label="Punkte je Teilaufgabe" value={points} min={0} max={10} onChange={setPoints} />
          {candidates.map((item) => (
            <KnsToggleRow
              key={item.id}
              label={math(itemPreview(item))}
              checked={ids.has(item.id)}
              disabled={!ids.has(item.id) && chosen.length >= max}
              onChange={(on) => {
                const next = new Set(ids);
                if (on) next.add(item.id);
                else next.delete(item.id);
                setPicked({ key, ids: next });
              }}
            />
          ))}
        </>
      )}
    </KnsDialog>
  );
}
