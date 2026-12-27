import {
  addItemCommand,
  applyWorksheetCommand,
  EXERCISE_FORM_LABELS,
  LEARN_KIND_LABELS,
  LEARN_KINDS,
  mathToPlain,
  Rng,
  singleItemForms,
  taskInstances,
  WORKSHEET_LIMITS,
  type ExerciseForm,
  type LearnItem,
  type LearnKind,
  type Worksheet,
} from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsTextRow, LearnFigure, loadLearnMappings, math, topicGroup, topicLabel, topicSources, type LearnLevel } from '@brett-und-blatt/ui';
import { useDeferredValue, useMemo, useState } from 'react';
import { classPackLinks } from '../../lib/classLearning';
import { loadClasses } from '../../lib/classes';
import { kindBadges, type TopicEntry } from '../../lib/learnHub';
import { officialPaths } from '../../lib/topicList';
import { navigate, paths } from '../../lib/router';
import { ORIGIN_LABELS, originOf, searchItems, sheetsOfItems, sheetsOfSummary, sheetUsage, type Hit, type Origin } from '../../lib/worksheetOverview';
import { addWorksheet, liveWorksheets, randomWorksheetId, saveWorksheet, useWorksheets } from '../../lib/worksheetStore';
import { useFullTopic, useFullTopics, useLocalSources, useTopicList } from './useLearnSources';
import { itemPreview } from './WorksheetExerciseDialog';

/*
 * Werkstatt-Überblick (#2247, `#/lernstoff/blaetter?ansicht=stoff`): alle Stoffe nach Thema, mit den Blättern, die sie benutzen, und eine
 * Volltextsuche über die Aufgaben selbst. Ein Treffer lässt sich ansehen und auf ein Blatt legen. Geladen werden nur die Pakete des
 * angetippten Themas, für die Suche die des gewählten Fachs.
 */

/** So viele Zeilen kommen je Schritt in die Liste. */
const PAGE = 40;

const kindName = (kind: LearnKind) => LEARN_KIND_LABELS[kind].one;
const sheetName = (sheet: Worksheet) => sheet.title || 'Arbeitsblatt';
/** Gleich benannte Blätter (Kopien, eingelesene Dateien) nennt die Liste nur einmal. */
const sheetNames = (sheets: readonly Worksheet[]) => [...new Set(sheets.map(sheetName))].join(', ');

export function WorksheetStuff() {
  const { local } = useLocalSources();
  const [mappings] = useState(loadLearnMappings);
  const stored = useWorksheets();
  const sheets = useMemo(() => liveWorksheets(stored), [stored]);
  const usage = useMemo(() => sheetUsage(sheets), [sheets]);
  const [origin, setOrigin] = useState<Origin | ''>('');
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [level, setLevel] = useState<LearnLevel | ''>('');
  const [kind, setKind] = useState<LearnKind | ''>('');
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<Hit | null>(null);
  const [added, setAdded] = useState<{ id: string; title: string } | null>(null);
  const [target, setTarget] = useState('');
  const [classPacks] = useState(() => new Set(loadClasses().flatMap((c) => Object.values(classPackLinks(c.code)))));
  const search = useDeferredValue(query.trim());

  const origins = useMemo(() => [...new Set([...(local ?? []).filter((s) => s.col.notes.length > 0).map((s) => originOf(s, classPacks)), 'official' as const])], [local, classPacks]);
  const shownLocal = useMemo(() => (origin && local ? local.filter((s) => originOf(s, classPacks) === origin) : local), [local, origin, classPacks]);
  const list = useTopicList(shownLocal, mappings, level || null, !origin || origin === 'official');
  const all = useMemo(() => list.topics ?? [], [list.topics]);
  const subjects = [...new Set(all.map((t) => t.subject))];
  const inSubject = all.filter((t) => !subject || t.subject === subject);
  const grades = [...new Set(inSubject.map((t) => t.grade).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
  const kinds = LEARN_KINDS.filter((k) => inSubject.some((t) => t.direct[k]));
  const topics = inSubject.filter((t) => (!grade || (grade === '-' ? !t.grade : t.grade === grade)) && (!kind || t.direct[kind]));
  const chosen = only ? topics.find((t) => t.key === only) : undefined;
  const searching = search !== '' || chosen !== undefined;
  // Ohne Fach sucht die Volltextsuche nur im Stoff auf dem Gerät, sonst müssten alle Pakete geladen werden.
  const searchScope = subject ? topics : topics.filter((t) => officialPaths(t).length === 0);
  const chosenFull = useFullTopic(chosen, mappings, level || null);
  const textFull = useFullTopics(search !== '' && !chosen ? searchScope : null, mappings, level || null, false);
  const loading = list.topics === null || (chosen ? chosenFull.loading : textFull.loading);
  const failed = list.failed ? list.reload : chosenFull.failed ? chosenFull.retry : textFull.failed ? textFull.retry : null;
  const hits = !searching ? [] : searchItems(chosen ? (chosenFull.entry ? [chosenFull.entry] : []) : (textFull.full ?? []), search, kind);
  const hintSubject = search !== '' && !chosen && !subject && searchScope.length < topics.length;
  const groups = [...new Set(topics.slice(0, limit).map(topicGroup))];
  const filter = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setLimit(PAGE);
  };
  const more = (total: number) =>
    total > limit && (
      <div className="kns-ws-add">
        <KnsButton onClick={() => setLimit(limit + PAGE)}>Mehr zeigen ({total - limit} weitere)</KnsButton>
      </div>
    );

  return (
    <>
      {added && (
        <KnsBanner title={`Liegt jetzt auf „${added.title}“.`} onClose={() => setAdded(null)} action={<KnsButton onClick={() => navigate(paths.worksheet(added.id))}>Blatt öffnen</KnsButton>}>
          Weitere Aufgaben kannst du gleich dazulegen.
        </KnsBanner>
      )}
      <KnsSection title="Stoff finden">
        <KnsTextRow label="Aufgaben durchsuchen" type="search" value={query} placeholder="z. B. Nenner oder Photosynthese" onChange={filter(setQuery)} />
        {origins.length > 1 && <KnsChoiceRow label="Herkunft" value={origin} choices={[{ value: '' as const, label: 'Alle' }, ...origins.map((o) => ({ value: o, label: ORIGIN_LABELS[o] }))]} onChange={filter(setOrigin)} mode="inline" />}
        <KnsChoiceRow
          label="Fach"
          value={subject}
          choices={[{ value: '', label: 'Alle' }, ...subjects.map((s) => ({ value: s, label: s }))]}
          onChange={filter((s: string) => {
            setSubject(s);
            setGrade('');
          })}
          mode="dialog"
        />
        <KnsChoiceRow label="Klasse" value={grade} choices={[{ value: '', label: 'Alle' }, ...grades.map((g) => ({ value: g, label: g })), ...(inSubject.some((t) => !t.grade) ? [{ value: '-', label: 'ohne Angabe' }] : [])]} onChange={filter(setGrade)} mode="dialog" />
        <KnsChoiceRow label="Niveau" value={level} choices={(['', 'g', 'm', 'e'] as const).map((value) => ({ value, label: value ? value.toUpperCase() : 'Alle' }))} onChange={filter(setLevel)} mode="inline" />
        <KnsChoiceRow label="Lernart" value={kind} choices={[{ value: '' as const, label: 'Alle' }, ...kinds.map((k) => ({ value: k, label: LEARN_KIND_LABELS[k].many }))]} onChange={filter(setKind)} mode="dialog" />
      </KnsSection>
      {loading && <KnsEmpty icon="⏳" title="Die Lernpakete werden geholt …" />}
      {failed && (
        <KnsBanner tone="warning" title="Nicht geladen" action={<KnsButton onClick={failed}>Erneut versuchen</KnsButton>}>
          Offizielle Lernpakete ließen sich nicht laden.
        </KnsBanner>
      )}
      {hintSubject && <KnsBanner title="Wähle ein Fach">Dann werden auch die Aufgaben der offiziellen Pakete durchsucht.</KnsBanner>}
      {!loading && chosen && (
        <KnsSection title={topicLabel(chosen)} hint={`${topicGroup(chosen)} · ${topicSources(chosen).join(' + ')}`}>
          <div className="kns-ws-add">
            <KnsButton
              onClick={() => {
                setOnly(null);
                setLimit(PAGE);
              }}
            >
              ‹ Alle Themen
            </KnsButton>
          </div>
          {sheetsOfSummary(chosen, sheets, usage).map((sheet) => (
            <KnsLinkRow key={sheet.id} label={`📄 ${sheetName(sheet)}`} hint="Benutzt dieses Thema." href={paths.worksheet(sheet.id)} />
          ))}
        </KnsSection>
      )}
      {!loading && searching && (
        <KnsSection title={hits.length === 1 ? '1 Aufgabe' : `${hits.length} Aufgaben`} hint="Antippen zum Ansehen und Auflegen.">
          {hits.length === 0 ? (
            <KnsEmpty icon="🔎" title="Keine Aufgabe passt." />
          ) : (
            <KnsList>
              {hits.slice(0, limit).map((hit, i) => {
                const on = sheetsOfItems([hit.item], usage);
                const preview = itemPreview(hit.item);
                return (
                  <KnsListItem
                    key={`${hit.topic.key}/${hit.item.id}/${i}`}
                    className="kns-ws-item"
                    focusId={`treffer:${hit.item.id}`}
                    title={math(preview)}
                    meta={[kindName(hit.item.kind), `${topicGroup(hit.topic)}: ${topicLabel(hit.topic)}`, on.length ? `auf ${sheetNames(on)}` : ''].filter(Boolean).join(' · ')}
                    label={`${mathToPlain(preview)}. Aufgabe ansehen`}
                    onActivate={() => setOpen(hit)}
                  />
                );
              })}
            </KnsList>
          )}
          {more(hits.length)}
        </KnsSection>
      )}
      {!loading && !searching && (
        <>
          {topics.length === 0 && <KnsEmpty icon="🔎" title="Kein Thema passt zum Filter." />}
          {groups.map((group) => (
            <KnsSection key={group} title={group}>
              <KnsList>
                {topics
                  .slice(0, limit)
                  .filter((t) => topicGroup(t) === group)
                  .map((topic) => {
                    const on = sheetsOfSummary(topic, sheets, usage);
                    const meta = [`${topic.notes} ${topic.notes === 1 ? 'Eintrag' : 'Einträge'}`, kindBadges(topic.direct), topicSources(topic).join(' + ')].join(' · ');
                    return (
                      <KnsListItem
                        key={topic.key}
                        className="kns-ws-item"
                        focusId={`werkstatt:${topic.key}`}
                        title={topicLabel(topic)}
                        meta={on.length ? `${meta} · benutzt auf: ${sheetNames(on)}` : meta}
                        onActivate={() => {
                          setOnly(topic.key);
                          setLimit(PAGE);
                          window.scrollTo(0, 0);
                        }}
                      />
                    );
                  })}
              </KnsList>
            </KnsSection>
          ))}
          {more(topics.length)}
        </>
      )}
      {open && (
        <HitDialog
          hit={open}
          sheets={sheets}
          target={target}
          onTarget={setTarget}
          onClose={() => setOpen(null)}
          onAdded={(sheet) => {
            setOpen(null);
            setTarget(sheet.id);
            setAdded({ id: sheet.id, title: sheetName(sheet) });
          }}
        />
      )}
    </>
  );
}

/** Alle Angaben eines Eintrags zum Ansehen. */
function itemDetails(item: LearnItem): [string, string][] {
  switch (item.kind) {
    case 'task':
      return [['Beispiel', itemPreview(item)]];
    case 'choice':
      return [['Frage', item.question], ['Richtig', item.correct], ...(item.wrong.length ? ([['Falsch', item.wrong.join(' · ')]] as [string, string][]) : [])];
    case 'cloze':
      return [['Text', itemPreview(item)]];
    case 'pair':
      return [['Vorderseite', item.a], ['Rückseite', item.b]];
    case 'estimate':
      return [['Frage', item.question], ['Lösung', `${String(item.value).replace('.', ',')} ${item.unit}`.trim()]];
    case 'term':
      return [['Begriff', item.term], ...((item.explanation ?? item.hints[0]) ? ([['Erklärung', item.explanation ?? item.hints[0]!]] as [string, string][]) : [])];
    default:
      return [[kindName(item.kind), itemPreview(item)]];
  }
}

function HitDialog({ hit, sheets, target, onTarget, onClose, onAdded }: { hit: Hit; sheets: Worksheet[]; target: string; onTarget: (id: string) => void; onClose: () => void; onAdded: (sheet: Worksheet) => void }) {
  const topic: TopicEntry = hit.topic;
  const forms = useMemo(() => singleItemForms(hit.item, topic.parts.flatMap((p) => p.items), topic.key), [hit, topic]);
  const [wanted, setWanted] = useState<ExerciseForm>('task');
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = forms.find((f) => f.form === wanted) ?? forms[0];
  const existing = sheets.find((s) => s.id === target);
  // Bei Vorlagen gehört das Bild zum Beispiel, sonst steht es im Eintrag.
  const figure = hit.item.kind === 'task' ? taskInstances(hit.item, Rng.fromSeed(hit.item.id, 'beispiel'), 1)[0]?.task.figure : hit.item.kind === 'choice' ? hit.item.image : undefined;

  const add = () => {
    if (!chosen) return;
    const sheet = existing ?? addWorksheet();
    if (!sheet) return setProblem(`Mehr als ${WORKSHEET_LIMITS.sheets} Blätter gehen nicht, oder der Speicher dieses Geräts ist voll.`);
    const command = addItemCommand(sheet, chosen.form, chosen.item, randomWorksheetId());
    if (!command) return setProblem('Diese Aufgabe steht schon auf dem Blatt.');
    let next = applyWorksheetCommand(sheet, command);
    const full = 'Das Blatt ist voll. Wähle ein anderes oder ein neues Blatt.';
    if (next === sheet) return setProblem(full);
    const patch = { ...(existing ? {} : { title: topic.topic }), ...(sheet.subject ? {} : { subject: topic.subject }), ...(sheet.grade ? {} : { grade: topic.grade }) };
    next = applyWorksheetCommand(next, { type: 'setMeta', patch });
    if (!saveWorksheet(next)) return setProblem('Der Speicher dieses Geräts ist voll.');
    onAdded(next);
  };

  return (
    <KnsDialog
      title={topicLabel(topic)}
      onClose={onClose}
      size="l"
      actions={
        <>
          <KnsButton onClick={onClose}>Schließen</KnsButton>
          <KnsButton variant="primary" disabled={!chosen} onClick={add}>
            Auf das Blatt legen
          </KnsButton>
        </>
      }
    >
      {problem && (
        <KnsBanner tone="warning" title="Nicht möglich">
          {problem}
        </KnsBanner>
      )}
      {itemDetails(hit.item).map(([label, value]) => (
        <KnsInfoRow key={label} label={label} value={math(value)} />
      ))}
      {figure && (figure.startsWith('figur:') ? <LearnFigure code={figure} sound={false} /> : <KnsInfoRow label="Bild" value={figure} />)}
      {'info' in hit.item && hit.item.info && <KnsInfoRow label="Hinweis" value={math(hit.item.info)} />}
      {!chosen ? (
        <KnsBanner title="Nicht druckbar">Diese Aufgabe lässt sich nicht aufs Papier bringen.</KnsBanner>
      ) : (
        <>
          <KnsChoiceRow label="Übungsform" value={chosen.form} choices={forms.map((f) => ({ value: f.form, label: EXERCISE_FORM_LABELS[f.form] }))} onChange={setWanted} mode="dialog" />
          <KnsChoiceRow label="Blatt" value={existing?.id ?? ''} choices={[{ value: '', label: 'Neues Blatt' }, ...sheets.map((s) => ({ value: s.id, label: sheetName(s) }))]} onChange={onTarget} mode="dialog" />
        </>
      )}
    </KnsDialog>
  );
}
