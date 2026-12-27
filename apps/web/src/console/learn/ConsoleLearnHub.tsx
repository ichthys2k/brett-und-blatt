import {
  addNote,
  adoptContentPack,
  BUB_LEARN_NOTETYPES,
  emptyCollection,
  learnCards,
  learnRoles,
  LEARN_KIND_LABELS,
  LEARN_KINDS,
  LEARN_ROLE_LABELS,
  readContentPack,
  stripHtml,
  suggestMapping,
  type AnkiCollection,
  type AnkiNote,
  type AnkiNotetype,
  type GameInfo,
  type LearnKind,
  type LearnMapping,
  type LearnMappings,
  templateExample,
  errorRuleLabel,
  figureFileName,
  templateProblem,
  Rng,
} from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow, type LearnSource, LearnFigure, loadLearnMappings, math, saveLearnMappings, setPendingLearnChoice, topicGroup, topicLabel, topicSources, useClassLevel } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { CardPreview } from '../../components/CardPreview';
import { AI_LEARN_PROMPTS } from '../../lib/aiPrompt';
import { exportApkg } from '../../lib/ankiPackage';
import { downloadFile } from '../../lib/download';
import { filterTopics, fitText, gameFit, kindBadges, NO_FILTER, type TopicFilter } from '../../lib/learnHub';
import { loadOfficialPack, officialPackIndex, saveForOffline, type OfficialPackEntry } from '../../lib/learnSources';
import { loadLearnBook, loadTraps } from '../../lib/learnStore';
import { MATH_ARTS_PACK, MATH_TOPICS } from '../../lib/mathTopics';
import { serloLinkForSources } from '../../lib/serlo';
import { loadCollection, saveCollection } from '../../lib/library';
import { useMediaResolver } from '../../lib/collectionSource';
import { gameInfos } from '../../lib/modules';
import { games } from '../../lib/registry';
import { navigate, paths, type LearnHubPart } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleTextExport, ConsoleTextImport } from '../packs/ConsoleAnkiText';
import { ConsoleLearnExport } from '../packs/ConsoleLearnExport';
import { ConsoleAiCreate } from './ConsoleAiCreate';
import { ConsolePublicLibrary } from './ConsolePublicLibrary';
import { LearnHubTabs } from './LearnHubTabs';
import { ClassStatsOverview } from './ClassStatsOverview';
import { ClassTasksOverview } from './ClassTasksOverview';
import { PracticePart } from './PracticePart';
import { PracticePlay } from './PracticePlay';
import { ExamSection } from './ExamPrint';
import { PrintSection } from './PrintSheets';
import { useFullTopic, useFullTopics, useLocalSources, useTopicList } from './useLearnSources';
import { officialPaths, type TopicSummary } from '../../lib/topicList';
import { WorksheetPart } from './Worksheets';

/*
 * Der Lernen-Hub (#794, Konzept `docs/spiele/lernen-hub.md`, Abschnitt 7): Stoff → Spiel → Runde. Unterreiter Heute (der Karteikasten,
 * `ConsoleLearn`), Stoffe, Erstellen, Spielen, Klasse, Auswertung und Ausgeben, nur aus Konsolen-Bausteinen. Die Daten kommen aus der
 * Lernschicht (`learnItemsOf`, `deriveItems`), die Spiele melden mit `GameInfo.learn`, welche Lernarten sie annehmen.
 */

/** Vom Reiter „Stoffe“ gewähltes Thema für „Spielen“ (nur in dieser Sitzung, Schlüssel wie `learnTopics`). */
const PLAY_DECK_KEY = 'brett-und-blatt:lernhub-stapel';
const rememberDeck = (key: string) => {
  try {
    window.sessionStorage.setItem(PLAY_DECK_KEY, key);
  } catch {
    // dann wählt man auf „Spielen“ selbst
  }
};
const rememberedDeck = (): string => {
  try {
    return window.sessionStorage.getItem(PLAY_DECK_KEY) ?? '';
  } catch {
    return '';
  }
};

export function ConsoleLearnHub({ part, practice, sheet, stuff, show, present, lessons, lesson }: { part: LearnHubPart; practice?: string; sheet?: string; stuff?: boolean; show?: boolean; present?: boolean; lessons?: boolean; lesson?: string }) {
  // Der Link einer geteilten Rechenübung (#1777) führt gleich in die Übung, ohne die Reiter des Hubs.
  if (part === 'rechnen' && practice) return <PracticePlay code={practice} />;
  return (
    <ConsoleFrame tab="learn">
      <KnsPage title="Lernen" subtitle="Ein Stoff, viele Spiele: Fach und Klasse wählen, Thema antippen, Runde starten." className={part === 'stoffe' || (part === 'blaetter' && sheet) ? 'kns-page-wide' : undefined}>
        <LearnHubTabs current={part} />
        {part === 'stoffe' && <StuffPart />}
        {part === 'bibliothek' && <ConsolePublicLibrary />}
        {part === 'erstellen' && <CreatePart />}
        {part === 'spielen' && <PlayPart />}
        {part === 'rechnen' && <PracticePart />}
        {part === 'blaetter' && <WorksheetPart sheetId={sheet} stuff={stuff} show={show} present={present} lessons={lessons} lessonId={lesson} />}
        {part === 'klasse' && <ClassPart />}
        {part === 'auswertung' && <StatsPart />}
        {part === 'ausgeben' && <ExportPart />}
      </KnsPage>
    </ConsoleFrame>
  );
}

// ---------------------------------------------------------------- Stoffe

/** Gemerkte Filter der Stoffe (#1186), auf diesem Gerät. */
const FILTER_KEY = 'brett-und-blatt:lernfilter';
/** Ohne gemerkten Filter ist die auf diesem Gerät gemerkte Klassenstufe vorgewählt. */
const loadFilter = (classLevel: number | null): TopicFilter => {
  try {
    const value = JSON.parse(window.localStorage.getItem(FILTER_KEY) ?? 'null') as Partial<TopicFilter> | null;
    if (!value && classLevel) return { ...NO_FILTER, grade: String(classLevel) };
    return { ...NO_FILTER, ...(value && typeof value === 'object' ? value : {}), query: '' };
  } catch {
    return NO_FILTER;
  }
};
const saveFilter = (filter: TopicFilter) => {
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify({ ...filter, query: '' }));
  } catch {
    // dann gilt der Filter nur bis zum Neuladen
  }
};

/** Ab dieser Breite steht das gewählte Thema neben der Liste, sonst als Fenster. */
const SIDE_DETAIL_QUERY = '(min-width: 1100px)';
function useWide(query: string): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return wide;
}

const LEVEL_NAMES: Record<string, string> = { '': 'Alle', g: 'G', m: 'M', e: 'E' };

/** Spiele mit Lernstoff aus der Bibliothek und die Quiz-Hüllen (#796), die nur im Hub erscheinen. */
const learnGamesList = () =>
  [...games.filter((g) => g.learn && !g.learn.hull), ...gameInfos.filter((g) => g.learn?.hull && !g.learn.derived && !g.draft)].filter((g): g is GameInfo & { learn: NonNullable<GameInfo['learn']> } => Boolean(g.learn));

/** Stoffe (#1186): eine Zeile je Thema, gefiltert nach Fach, Klasse und Niveau; das gewählte Thema mit Zahlen, Quellen und Spielen. */
function StuffPart() {
  const { local, reload } = useLocalSources();
  const [mappings, setMappings] = useState<LearnMappings>(loadLearnMappings);
  const [mappingFor, setMappingFor] = useState<{ source: LearnSource; nt: AnkiNotetype } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const classLevel = useClassLevel();
  const [filter, setFilterState] = useState<TopicFilter>(() => loadFilter(classLevel));
  const [offline, setOffline] = useState<{ subject: string; state: 'busy' | 'done' | 'failed' } | null>(null);
  const [selected, setSelected] = useState<string>(rememberedDeck);
  const [dialogOpen, setDialogOpen] = useState(false);
  const wide = useWide(SIDE_DETAIL_QUERY);
  const setFilter = (patch: Partial<TopicFilter>) => {
    const next = { ...filter, ...patch };
    // Ein anderes Fach hat andere Klassen: die Klasse nur behalten, wenn es sie dort gibt.
    if (patch.subject !== undefined && patch.subject !== filter.subject && !all.some((t) => (!patch.subject || t.subject === patch.subject) && t.grade === next.grade)) next.grade = '';
    setFilterState(next);
    saveFilter(next);
  };
  const level = filter.level || null;
  const list = useTopicList(local, mappings, level);
  const all = useMemo(() => list.topics ?? [], [list.topics]);
  const subjects = [...new Set(all.map((t) => t.subject))];
  const inSubject = all.filter((t) => !filter.subject || t.subject === filter.subject);
  const grades = [...new Set(inSubject.map((t) => t.grade).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
  // Eine gemerkte Klasse, die es (im Fach) nicht gibt, filtert nicht alles weg.
  const grade = list.topics === null || filter.grade === '-' || grades.includes(filter.grade) ? filter.grade : '';
  const effective = { ...filter, grade };
  // Titel durchsucht die Liste sofort; die Einträge erst, wenn ein Fach gewählt ist (nur dessen Pakete werden geladen).
  const searching = filter.query.trim() !== '';
  const content = useFullTopics(searching && filter.subject ? inSubject : null, mappings, level, false);
  const hits = useMemo(() => (content.full && searching ? new Set(filterTopics(content.full, { ...NO_FILTER, query: filter.query }).map((t) => t.key)) : undefined), [content.full, searching, filter.query]);
  const shown = filterTopics(all, effective, hits);
  const groups = [...new Set(shown.map(topicGroup))];
  const topic = shown.find((t) => t.key === selected) ?? (wide ? shown[0] : undefined);
  const subjectPaths = filter.subject ? inSubject.flatMap(officialPaths) : [];
  const keepOffline = async () => {
    const subject = filter.subject;
    setOffline({ subject, state: 'busy' });
    setOffline({ subject, state: (await saveForOffline(subjectPaths)) ? 'done' : 'failed' });
  };
  const offlineState = offline?.subject === filter.subject ? offline.state : null;
  const foreignTypes = (source: LearnSource) => {
    const used = new Set(source.col.notes.map((n) => n.mid));
    return source.col.notetypes.filter((nt) => used.has(nt.id) && !BUB_LEARN_NOTETYPES.some((b) => b.id === nt.id) && !nt.name.startsWith('Brett & Blatt:'));
  };
  const adopt = async (entry: TopicSummary) => {
    let added = 0;
    let updated = 0;
    for (const pfad of officialPaths(entry)) {
      const loaded = await loadOfficialPack(pfad);
      if (!loaded) return setNotice('Das Paket ließ sich nicht laden.');
      const { col, log } = adoptContentPack(loadCollection(), readContentPack(loaded.text, pfad));
      saveCollection(col);
      added += log.new;
      updated += log.updated;
    }
    setNotice(`In den Karteikasten übernommen: ${added} neu, ${updated} aktualisiert.`);
    reload();
  };
  const pick = (entry: TopicSummary) => {
    setSelected(entry.key);
    rememberDeck(entry.key);
    if (!wide) setDialogOpen(true);
  };
  const detail = topic ? <TopicDetail key={topic.key} topic={topic} mappings={mappings} level={level} onAdopt={() => void adopt(topic)} /> : null;
  return (
    <>
      {notice && (
        <KnsBanner title={notice} onClose={() => setNotice(null)}>
          Unter „Erstellen“ und in „Meine Pakete“ lässt sich der Stoff jetzt bearbeiten.
        </KnsBanner>
      )}
      <KnsSection title="Filter">
        <KnsChoiceRow
          label="Fach"
          value={filter.subject}
          choices={[{ value: '', label: 'Alle' }, ...subjects.map((s) => ({ value: s, label: s }))]}
          onChange={(subject) => setFilter({ subject })}
          search={subjects.length > 6 ? 'Fach suchen' : undefined}
        />
        <KnsChoiceRow
          label="Klasse"
          value={grade}
          choices={[{ value: '', label: 'Alle' }, ...grades.map((g) => ({ value: g, label: g })), ...(inSubject.some((t) => !t.grade) ? [{ value: '-', label: 'ohne Angabe' }] : [])]}
          onChange={(grade) => setFilter({ grade })}
        />
        <KnsChoiceRow label="Niveau" hint="Einträge ohne Niveau gelten für alle." value={filter.level} choices={(['', 'g', 'm', 'e'] as const).map((l) => ({ value: l, label: LEVEL_NAMES[l]! }))} onChange={(level) => setFilter({ level })} mode="inline" />
        <KnsTextRow
          label="Suchen"
          hint={filter.subject ? 'Sucht in Titeln und Einträgen.' : 'Sucht in Titeln. Für die Suche in den Einträgen zuerst ein Fach wählen.'}
          value={filter.query}
          onChange={(query) => setFilterState((f) => ({ ...f, query }))}
          placeholder="Thema oder Begriff"
          type="search"
        />
        {subjectPaths.length > 0 && (
          <KnsActionRow
            label={`${filter.subject} ohne Netz`}
            hint={offlineState === 'done' ? 'Gespeichert.' : offlineState === 'failed' ? 'Das hat nicht geklappt.' : 'Alle Themen dieses Fachs auf dem Gerät speichern.'}
            action={offlineState === 'busy' ? '…' : '📥 Speichern'}
            disabled={offlineState === 'busy'}
            onAction={() => void keepOffline()}
          />
        )}
      </KnsSection>
      {list.topics === null && <KnsEmpty icon="⏳" title="Lädt …" />}
      {content.loading && <KnsEmpty icon="⏳" title="Die Einträge werden durchsucht …" />}
      {(list.failed || content.failed) && (
        <p role="alert">
          Offizielle Lernpakete fehlen, sie ließen sich nicht laden. <KnsButton onClick={list.failed ? list.reload : content.retry}>Erneut versuchen</KnsButton>
        </p>
      )}
      {list.topics !== null && all.length === 0 && <KnsEmpty icon="📚" title="Noch kein Lernstoff." text="Unter „Erstellen“ legst du Fragen an oder liest ein Anki-Paket ein." />}
      {all.length > 0 && shown.length === 0 && (
        <KnsEmpty icon="🔎" title="Kein Thema passt zum Filter." text="Fach und Klasse kommen aus den Schlagwörtern fach:: und klasse:: oder aus dem Stapelnamen, z. B. „Religion 5::Advent“." />
      )}
      <div className="kns-topics" data-side={wide && topic ? 'true' : undefined}>
        <div className="kns-topics-list">
          {groups.map((group) => (
            <KnsSection key={group} title={group} hint={`${shown.filter((t) => topicGroup(t) === group).length} Themen`}>
              <KnsList>
                {shown
                  .filter((t) => topicGroup(t) === group)
                  .map((entry) => (
                    <KnsListItem
                      key={entry.key}
                      className={entry.key === topic?.key ? 'kns-topic-selected' : undefined}
                      focusId={`thema:${entry.key}`}
                      leading={entry.nr ? <span className="kns-topic-nr">{entry.nr}</span> : undefined}
                      title={entry.topic}
                      meta={`${kindBadges(entry.direct)} · ${topicSources(entry).join(' + ')}`}
                      trailing={
                        <span className="kns-topic-tags">
                          {entry.levels.length > 0 && <span>Niveau {entry.levels.map((l) => l.toUpperCase()).join(' · ')}</span>}
                          {entry.own && <span className="kns-topic-own">im Karteikasten</span>}
                        </span>
                      }
                      onActivate={() => pick(entry)}
                      label={`${entry.topic}, ${group}: ${kindBadges(entry.direct)}. Thema zeigen`}
                    />
                  ))}
              </KnsList>
            </KnsSection>
          ))}
        </div>
        {wide && detail && <aside className="kns-topics-detail">{detail}</aside>}
      </div>
      {!wide && dialogOpen && topic && (
        <KnsDialog title={topic.topic} onClose={() => setDialogOpen(false)}>
          {detail}
        </KnsDialog>
      )}
      {local
        ?.filter((source) => !source.key.startsWith('bub:') && foreignTypes(source).length > 0)
        .map((source) => (
          <KnsSection key={source.key} title={`Was ist was? ${source.group}`} hint="Fremde Notiztypen einer Lernart zuordnen, damit die Spiele sie verstehen.">
            {foreignTypes(source).map((nt) => (
              <KnsActionRow key={nt.id} label={nt.name} hint={mappingHint(mappings[nt.id] ?? suggestMapping(nt))} action="Zuordnen" onAction={() => setMappingFor({ source, nt })} />
            ))}
          </KnsSection>
        ))}
      <KnsSection title="Klasse">
        <KnsLinkRow label="🏫 Pakete der Klasse" hint="Geteilte Pakete und Lernstand der Klasse." href={paths.classes} />
      </KnsSection>
      {mappingFor && (
        <MappingDialog
          nt={mappingFor.nt}
          initial={mappings[mappingFor.nt.id] ?? suggestMapping(mappingFor.nt)}
          onClose={() => setMappingFor(null)}
          onSave={(mapping) => {
            const next = { ...mappings, [mappingFor.nt.id]: mapping };
            saveLearnMappings(next);
            setMappings(next);
            setMappingFor(null);
          }}
        />
      )}
    </>
  );
}

/** Das gewählte Thema: Einträge je Lernart, Quellen, passende Spiele und der Weg in die Runde. */
function TopicDetail({ topic, mappings, level, onAdopt }: { topic: TopicSummary; mappings: LearnMappings; level: TopicFilter['level'] | null; onAdopt: () => void }) {
  const full = useFullTopic(topic, mappings, level || null);
  const derived = full.entry?.derived;
  const fitting = derived
    ? learnGamesList()
        .map((game) => ({ game, fit: gameFit(game.learn, derived) }))
        .filter(({ fit }) => fit.fits)
    : [];
  const start = (game: GameInfo) => {
    setPendingLearnChoice(topic.key);
    navigate(paths.setup(game.id, { einrichten: '1' }));
  };
  const official = topic.parts.some((p) => p.source.key.startsWith('bub:'));
  const serlo = serloLinkForSources(topic.parts.map((p) => p.source.key));
  return (
    <KnsSection title={topicLabel(topic)} hint={topicGroup(topic)}>
      <div className="kns-topic-counts">
        {LEARN_KINDS.filter((k) => (topic.direct[k] ?? 0) > 0).map((k) => (
          <div key={k} className="kns-topic-count">
            <strong>{topic.direct[k]}</strong>
            <span>{topic.direct[k] === 1 ? LEARN_KIND_LABELS[k].one : LEARN_KIND_LABELS[k].many}</span>
          </div>
        ))}
      </div>
      <KnsInfoRow label="Quellen" value={topicSources(topic).join(' + ')} />
      {topic.levels.length > 0 && <KnsInfoRow label="Niveau" value={topic.levels.map((l) => l.toUpperCase()).join(' · ')} />}
      {serlo && <KnsLinkRow label="📖 Erklärt bei Serlo" hint={`${serlo.name} · Serlo, CC BY-SA 4.0`} href={serlo.url} external />}
      <KnsList aria-label="Passende Spiele">
        {fitting.map(({ game, fit }) => (
          <KnsListItem key={game.id} leading={<span aria-hidden="true">{game.emoji}</span>} title={game.name} meta={fitText(fit)} onActivate={() => start(game)} label={`${game.name} mit ${topic.topic}: ${fitText(fit)}`} />
        ))}
      </KnsList>
      {full.loading && <KnsEmpty icon="⏳" title="Passende Spiele werden gesucht …" />}
      {full.failed && (
        <p role="alert">
          Das Thema ließ sich nicht laden. <KnsButton onClick={full.retry}>Erneut versuchen</KnsButton>
        </p>
      )}
      {derived && fitting.length === 0 &&
        (topic.calm ? (
          <KnsEmpty icon="🕯️" title="Nur zum ruhigen Lernen." text="Dieses Thema gibt es im Karteikasten, nicht in Wettspielen mit Punkten." />
        ) : (
          <KnsEmpty icon="🎲" title="Noch zu wenig Stoff für ein Spiel." />
        ))}
      <div className="kns-topic-actions">
        {!topic.calm && (
          <KnsButton
            variant="primary"
            onClick={() => {
              rememberDeck(topic.key);
              navigate(paths.learnHub('spielen'));
            }}
          >
            Runde starten
          </KnsButton>
        )}
        {topic.own ? <KnsButton onClick={() => navigate(paths.learn)}>Karteikasten</KnsButton> : official ? <KnsButton onClick={onAdopt}>In den Karteikasten</KnsButton> : null}
      </div>
    </KnsSection>
  );
}

const mappingHint = (m: LearnMapping | null | undefined): string => (m ? `Gelesen als ${LEARN_KIND_LABELS[m.kind].many}.` : 'Noch nicht zugeordnet.');

const MAPPABLE: readonly LearnKind[] = ['pair', 'choice', 'estimate', 'event', 'term', 'poll'];

/** „Was ist was?“: Lernart eines fremden Notiztyps und je Rolle das Feld. Wird auf diesem Gerät gemerkt. */
function MappingDialog({ nt, initial, onClose, onSave }: { nt: AnkiNotetype; initial: LearnMapping | null; onClose: () => void; onSave: (mapping: LearnMapping) => void }) {
  const [kind, setKind] = useState<LearnKind>(initial?.kind && MAPPABLE.includes(initial.kind) ? initial.kind : 'pair');
  const [fields, setFields] = useState<Partial<Record<string, number>>>(initial?.kind === kind ? initial.fields : {});
  const fieldChoices = [{ value: '-1', label: '– keins –' }, ...nt.flds.map((f, i) => ({ value: String(i), label: f.name }))];
  return (
    <KnsDialog
      title={`Was ist was? ${nt.name}`}
      onClose={onClose}
      actions={
        <KnsButton variant="primary" onClick={() => onSave({ kind, fields })}>
          Übernehmen
        </KnsButton>
      }
    >
      <KnsSection hint="So lesen die Spiele diesen Notiztyp. Die Zuordnung gilt auf diesem Gerät für alle Stapel mit diesem Notiztyp.">
        <KnsChoiceRow
          label="Lernart"
          value={kind}
          choices={MAPPABLE.map((k) => ({ value: k, label: LEARN_KIND_LABELS[k].one }))}
          onChange={(k) => {
            setKind(k);
            setFields(k === initial?.kind ? initial.fields : {});
          }}
          mode="dialog"
        />
        {learnRoles(kind).map((role) => (
          <KnsChoiceRow
            key={role}
            label={LEARN_ROLE_LABELS[role] ?? role}
            value={String(fields[role] ?? -1)}
            choices={fieldChoices}
            onChange={(v) => setFields((f) => ({ ...f, [role]: Number(v) < 0 ? undefined : Number(v) }))}
            mode="dialog"
          />
        ))}
      </KnsSection>
    </KnsDialog>
  );
}

// ---------------------------------------------------------------- Erstellen

const CREATE_KINDS = ['choice', 'cloze', 'task', 'estimate', 'event', 'term', 'pair'] as const;
type CreateKind = (typeof CREATE_KINDS)[number];

const NOTETYPE_OF: Record<CreateKind, string> = {
  choice: 'Brett & Blatt: Quizfrage',
  cloze: 'Brett & Blatt: Merkkasten',
  task: 'Brett & Blatt: Aufgabenvorlage',
  estimate: 'Brett & Blatt: Schätzfrage',
  event: 'Brett & Blatt: Ereignis',
  term: 'Brett & Blatt: Begriff',
  pair: 'Einfach',
};

/** Legt die Lernstoff-Notiztypen in der eigenen Sammlung an, falls sie fehlen. */
export function withLearnNotetypes(col: AnkiCollection): AnkiCollection {
  const missing = BUB_LEARN_NOTETYPES.filter((nt) => !col.notetypes.some((x) => x.id === nt.id));
  const next = missing.length ? { ...col, notetypes: [...col.notetypes, ...missing] } : col;
  return withNewFields(next);
}

/**
 * Ältere gespeicherte Notiztypen von Brett & Blatt bekommen neue Felder, die hinten angehängt wurden (z. B. „Bild“ und „Beispiel-Bild“
 * der Aufgabenvorlage, #1190), samt den Vorlagen; ihre Notizen werden mit leeren Feldern aufgefüllt. Nur wenn die alten Felder
 * unverändert vorn stehen, sonst bleibt der Notiztyp, wie er ist.
 */
function withNewFields(col: AnkiCollection): AnkiCollection {
  const grown = new Map<number, number>();
  const notetypes = col.notetypes.map((nt) => {
    const builtIn = BUB_LEARN_NOTETYPES.find((x) => x.id === nt.id);
    if (!builtIn || builtIn.flds.length <= nt.flds.length || !nt.flds.every((f, i) => builtIn.flds[i]?.name === f.name)) return nt;
    grown.set(nt.id, builtIn.flds.length);
    return { ...nt, flds: builtIn.flds, tmpls: builtIn.tmpls };
  });
  if (grown.size === 0) return col;
  const notes = col.notes.map((n) => {
    const size = grown.get(n.mid);
    return size && n.fields.length < size ? { ...n, fields: [...n.fields, ...Array<string>(size - n.fields.length).fill('')] } : n;
  });
  return { ...col, notetypes, notes };
}

/** Leere Medien: Die Vorschau zeigt nur erzeugte Bilder der Aufgabenvorlagen (#1190). */
const NO_MEDIA = new Map<string, Uint8Array>();

const escapeField = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

function CreatePart() {
  const [col, setCol] = useState(() => withLearnNotetypes(loadCollection()));
  const [kind, setKind] = useState<CreateKind>('choice');
  const nt = col.notetypes.find((x) => x.name === NOTETYPE_OF[kind]) ?? emptyCollection().notetypes[0]!;
  const [values, setValues] = useState<Record<string, string>>({});
  const decks = col.decks.filter((d) => d.id !== 1 || col.notes.some((n) => n.did === 1));
  // Vorgabe: ein neuer Stapel „Mein Stoff“; nach dem ersten Speichern bleibt der gewählte Stapel.
  const [deckId, setDeckId] = useState<string>('neu');
  const [newDeck, setNewDeck] = useState('');
  const [dialog, setDialog] = useState<'import' | 'ai' | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fieldNames = nt.flds.map((f) => f.name);
  // Aufgabenvorlage (#1127): Beispiel und Beispiel-Lösung rechnet Brett & Blatt selbst aus, damit die Karte auch in Anki etwas zeigt.
  const taskSource = kind === 'task' ? { prompt: values.Vorlage ?? '', variables: values.Variablen ?? '', solution: values['Lösung'] ?? '', format: values.Format ?? '', conditions: values.Bedingungen ?? '', errors: values.Fehler ?? '', figure: values.Bild ?? '', tool: values.Werkzeug ?? '' } : null;
  const taskError = taskSource && taskSource.prompt.trim() ? templateProblem(taskSource, Rng.fromSeed('vorschau', 'vorlage')) : null;
  const example = taskSource && !taskError && taskSource.prompt.trim() ? templateExample(taskSource, Rng.fromSeed(taskSource.prompt, 'beispiel')) : null;
  const shown = example ? { ...values, Beispiel: example.prompt, 'Beispiel-Lösung': example.answer } : values;
  // Beispiel-Bild (#1190): Verweis auf das erzeugte Bild als Anki-Medium, nicht als Text maskiert.
  const exampleFile = example?.figure ? figureFileName(example.figure) : null;
  const fieldValue = (name: string) => (kind === 'task' && name === 'Beispiel-Bild' ? (exampleFile ? `<img src="${exampleFile}">` : '') : escapeField(shown[name] ?? ''));
  const note: AnkiNote = { id: 1, guid: 'vorschau', mid: nt.id, did: 1, mod: 0, tags: [], fields: fieldNames.map(fieldValue) };
  const media = useMediaResolver(NO_MEDIA);
  const filled = (values[fieldNames[0]!] ?? '').trim() !== '' && !taskError;
  const save = () => {
    let next = col;
    let target = Number(deckId);
    if (deckId === 'neu') {
      const name = newDeck.trim() || 'Mein Stoff';
      const existing = next.decks.find((d) => d.name === name);
      if (existing) target = existing.id;
      else {
        target = Date.now();
        next = { ...next, decks: [...next.decks, { ...next.decks[0]!, id: target, name, mod: Math.floor(Date.now() / 1000) }] };
      }
    }
    next = addNote(next, { notetypeId: nt.id, deckId: target, fields: note.fields }).col;
    saveCollection(next);
    setCol(next);
    setDeckId(String(target));
    setValues({});
    setSaved(`Gespeichert in „${next.decks.find((d) => d.id === target)?.name ?? ''}“.`);
  };
  const prompt = AI_LEARN_PROMPTS[kind];
  return (
    <>
      <KnsSection title="Neue Karte" hint="Lernart wählen, Felder ausfüllen, speichern. Die Vorschau zeigt die Karte wie in Anki.">
        <KnsChoiceRow
          label="Lernart"
          value={kind}
          choices={CREATE_KINDS.map((k) => ({ value: k, label: k === 'cloze' ? 'Merkkasten (Lückentext)' : LEARN_KIND_LABELS[k].one }))}
          onChange={(k) => {
            setKind(k);
            setValues({});
            setSaved(null);
          }}
          mode="dialog"
        />
        <KnsChoiceRow
          label="Stapel"
          value={deckId}
          choices={[...decks.map((d) => ({ value: String(d.id), label: d.name })), { value: 'neu', label: '＋ Neuer Stapel' }]}
          onChange={setDeckId}
          mode="dialog"
        />
        {deckId === 'neu' && <KnsTextRow label="Name des neuen Stapels" value={newDeck} onChange={setNewDeck} maxLength={60} />}
        {fieldNames
          .filter((name) => kind !== 'task' || (name !== 'Beispiel' && name !== 'Beispiel-Lösung' && name !== 'Beispiel-Bild'))
          .map((name) => (
            <KnsTextRow key={name} label={name} hint={kind === 'task' && name === 'Bild' ? 'Optional, z. B. uhr(h; m) oder zahlenstrahl(0; 100; 10; a)' : undefined} value={values[name] ?? ''} onChange={(v) => setValues((old) => ({ ...old, [name]: v }))} maxLength={600} />
          ))}
        {taskError && <KnsBanner tone="warning">Vorlage: {taskError}</KnsBanner>}
        {example && (
          <KnsBanner>
            Beispiel: {math(example.prompt)} = {math(example.answer)}
            {example.figure && <LearnFigure code={example.figure} />}
          </KnsBanner>
        )}
        <KnsActionRow label="Karte speichern" hint={saved ?? undefined} action="💾 Speichern" variant="primary" disabled={!filled} onAction={save} />
      </KnsSection>
      {filled && (
        <KnsSection title="Vorschau">
          <CardPreview collection={col} note={note} ord={0} media={media} />
        </KnsSection>
      )}
      <KnsSection title="Viele auf einmal">
        <KnsActionRow label="✨ Mit KI erzeugen" hint="Thema eingeben, die KI schreibt die Karten, du prüfst sie. Mit deinem eigenen Schlüssel von Anthropic, Google oder OpenAI." action="✨ Erzeugen" variant="primary" onAction={() => setDialog('ai')} />
        <KnsActionRow label="Tabelle einfügen" hint="Aus Excel, Google Sheets oder einer KI: eine Karte je Zeile, Spalten mit Tabulator." action="📋 Einfügen" onAction={() => setDialog('import')} />
        <KnsActionRow
          label={`KI-Vorlage: ${prompt.label}`}
          hint={`Kopiert eine Anweisung für ein KI-Werkzeug. Beim Einfügen den Notiztyp „${prompt.notetype}“ wählen. Prüfe die Fragen selbst.`}
          action={copied ? '✓ Kopiert' : '📄 Kopieren'}
          onAction={() => {
            void navigator.clipboard?.writeText(prompt.prompt).then(() => setCopied(true));
          }}
        />
        <KnsLinkRow label="📥 Lernpaket einlesen" hint="Anki, Kahoot, Blooket, Quizlet, Moodle, QTI, Respondus: unter „Meine Pakete“ die Datei wählen." href={paths.library} />
        <KnsLinkRow label="✏️ Alle Notizen bearbeiten" href={paths.collection('meine')} />
      </KnsSection>
      {dialog === 'ai' && (
        <ConsoleAiCreate
          withNotetypes={withLearnNotetypes}
          onClose={() => {
            setDialog(null);
            setCol(withLearnNotetypes(loadCollection()));
          }}
        />
      )}
      {dialog === 'import' && (
        <ConsoleTextImport
          onClose={() => {
            setDialog(null);
            setCol(withLearnNotetypes(loadCollection()));
          }}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------- Spielen

/** Spiele mit eigenem Paar-Paket (Option `pack`, #101): Sie lesen Paare aus der eigenen Sammlung und aus Anki-Paketen. */
const PAIR_GAMES = ['pairs', 'bingo', 'black-peter'];

function PlayPart() {
  const { local } = useLocalSources();
  const [mappings] = useState<LearnMappings>(loadLearnMappings);
  const list = useTopicList(local, mappings);
  const entries = list.topics ?? [];
  const [key, setKey] = useState(rememberedDeck);
  const entry = entries.find((e) => e.key === key);
  const full = useFullTopic(entry, mappings);
  const derived = full.entry?.derived;
  // Spiele mit Lernstoff aus der Bibliothek und die Quiz-Hüllen (#796), die nur hier erscheinen.
  const learnGames = learnGamesList();
  const pairGames = games.filter((g) => PAIR_GAMES.includes(g.id));
  const start = (game: GameInfo) => {
    if (!entry) return;
    setPendingLearnChoice(entry.key);
    navigate(paths.setup(game.id, { einrichten: '1' }));
  };
  return (
    <>
      <KnsSection title="1. Stoff">
        {entries.length > 0 ? (
          <KnsChoiceRow
            label="Thema"
            value={entry ? key : ''}
            choices={[{ value: '', label: 'Bitte wählen …' }, ...entries.map((e) => ({ value: e.key, label: `${topicLabel(e)} (${topicGroup(e)})`, searchText: `${e.subject} ${e.grade} ${e.topic}` }))]}
            onChange={(k) => {
              setKey(k);
              rememberDeck(k);
            }}
            mode="dialog"
            search="Thema suchen"
          />
        ) : (
          <KnsEmpty icon="⏳" title={list.topics === null ? 'Lädt …' : 'Noch kein Lernstoff.'} />
        )}
        {entry && <KnsInfoRow label="Enthält" value={kindBadges(entry.direct)} />}
      </KnsSection>
      {entry && (
        <KnsSection title="2. Spiel" hint="Lernarten werden passend umgewandelt, z. B. Paare in Auswahlfragen mit Falschantworten aus dem Stapel.">
          {full.loading && <KnsEmpty icon="⏳" title="Thema wird geladen …" />}
          {full.failed && (
            <p role="alert">
              Das Thema ließ sich nicht laden. <KnsButton onClick={full.retry}>Erneut versuchen</KnsButton>
            </p>
          )}
          <KnsList>
            {(derived ? learnGames : []).map((game) => {
              const fit = gameFit(game.learn, derived!);
              return (
                <KnsListItem
                  key={game.id}
                  leading={<span aria-hidden="true">{game.emoji}</span>}
                  title={game.name}
                  meta={fitText(fit)}
                  disabled={!fit.fits}
                  onActivate={fit.fits ? () => start(game) : undefined}
                  label={`${game.name}: ${fitText(fit)}`}
                />
              );
            })}
            {entry.parts.some((p) => p.source.own || p.source.key.startsWith('apkg:'))
              ? pairGames.map((game) => (
                  <KnsListItem
                    key={game.id}
                    leading={<span aria-hidden="true">{game.emoji}</span>}
                    title={game.name}
                    meta={entry.direct.pair ? `${entry.direct.pair} Paare – in der Einrichtung unter „Eigenes Paket“ wählen` : 'braucht Paare'}
                    disabled={!entry.direct.pair}
                    href={entry.direct.pair ? paths.setup(game.id) : undefined}
                  />
                ))
              : null}
          </KnsList>
        </KnsSection>
      )}
      <MathPart />
      <KnsSection title="3. Runde" hint="Allein oder am Tisch: Das Spiel öffnet die Einrichtung mit dem Stapel, dort „Los“. Mit der Klasse online: Tisch eröffnen, Spiel wählen und in der Lobby den Stapel wählen; nur der Server kennt die Lösungen. Am Beamer: der Tisch-Bildschirm des Tisches.">
        <KnsLinkRow label="🌐 Tisch für die Klasse öffnen" href={paths.online} />
        <KnsLinkRow label="📺 Tisch-Bildschirm und Turnier" href={paths.tournaments} />
      </KnsSection>
    </>
  );
}

// ---------------------------------------------------------------- Mathe ohne Stapel (#1131)

/** Mathe-Spiele mit eigenem Aufgabenerzeuger: Thema wählen, Spiel mit Voreinstellung öffnen. */
function MathPart() {
  const [topicId, setTopicId] = useState(MATH_TOPICS[0]!.id);
  const [adopted, setAdopted] = useState(() => loadCollection().notes.some((n) => n.guid.startsWith('bub:mathe:art-')));
  const [notice, setNotice] = useState<string | null>(null);
  const topic = MATH_TOPICS.find((t) => t.id === topicId) ?? MATH_TOPICS[0]!;
  const adopt = async () => {
    const loaded = await loadOfficialPack(MATH_ARTS_PACK);
    if (!loaded) return setNotice('Das Paket ließ sich nicht laden.');
    const { col } = adoptContentPack(loadCollection(), readContentPack(loaded.text, MATH_ARTS_PACK));
    saveCollection(col);
    setAdopted(true);
    setNotice('Übernommen: Die Mathe-Spiele zählen jetzt im Karteikasten mit.');
  };
  return (
    <KnsSection title="Mathe ohne Stapel" hint="Diese Spiele erzeugen ihre Aufgaben selbst. Thema wählen, Spiel antippen: Die Einrichtung öffnet mit passenden Einstellungen.">
      <KnsChoiceRow label="Thema" value={topic.id} choices={MATH_TOPICS.map((t) => ({ value: t.id, label: `${t.name} (Kl. ${t.grades})` }))} onChange={setTopicId} mode="dialog" />
      <KnsList>
        {topic.games.map((preset) => {
          const game = gameInfos.find((g) => g.id === preset.gameId);
          return game ? (
            <KnsListItem key={`${preset.gameId}-${preset.label}`} leading={<span aria-hidden="true">{game.emoji}</span>} title={game.name} meta={preset.label} href={paths.setup(game.id, { ...preset.options, einrichten: '1' })} />
          ) : null;
        })}
      </KnsList>
      {!adopted && (
        <KnsActionRow
          label="Lernstand der Mathe-Spiele"
          hint="Übernimmt das Paket „Mathe – Aufgabenarten“ in die eigene Sammlung; danach zählen Enten-Rallye, Rechenmauer, Zielzahl und Teiler-Duell im Karteikasten mit."
          action="📥 Übernehmen"
          onAction={() => void adopt()}
        />
      )}
      {notice && <KnsInfoRow label="Hinweis" value={notice} />}
    </KnsSection>
  );
}

// ---------------------------------------------------------------- Klasse

function ClassPart() {
  return (
    <>
      <KnsSection title="Mit der Klasse lernen" hint="Lernstoff teilen, gemeinsam spielen und den Lernstand der Klasse sehen (nur mit Zustimmung der Kinder, Ende-zu-Ende verschlüsselt).">
        <KnsLinkRow label="🏫 Klassen" hint="Klasse anlegen, Pakete in die Klasse legen, Lernstand ansehen." href={paths.classes} />
        <KnsLinkRow label="📦 Paket teilen" hint="In „Meine Pakete“ ein Paket mit der Klasse teilen." href={paths.library} />
        <KnsLinkRow label="🌐 Klassenspiel starten" hint="Tisch eröffnen, Quiz-Spiel wählen, in der Lobby den Stapel wählen; die Kinder kommen per Code oder QR." href={paths.online} />
      </KnsSection>
      <ClassTasksOverview />
    </>
  );
}

// ---------------------------------------------------------------- Auswertung

function StatsPart() {
  const data = useMemo(() => {
    const col = loadCollection();
    const book = loadLearnBook();
    const cards = learnCards(col, book);
    const byNote = new Map(col.notes.map((n) => [n.id, n]));
    const seen = cards.filter((c) => c.reps > 0);
    const hard = [...seen].filter((c) => c.lapses > 0).sort((a, b) => b.lapses - a.lapses).slice(0, 10);
    const traps = Object.entries(loadTraps())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    return {
      traps,
      total: cards.length,
      fresh: cards.length - seen.length,
      learned: seen.filter((c) => c.ivl >= 21).length,
      hard: hard.map((c) => ({ id: c.id, lapses: c.lapses, text: stripHtml(byNote.get(c.nid)?.fields[0] ?? '').slice(0, 80) })),
    };
  }, []);
  return (
    <>
      <ClassStatsOverview />
      <KnsSection title="Mein Lernstand" hint="Aus deinem Karteikasten und den Lernspielen (Gut/Schwer je Antwort).">
        <KnsInfoRow label="Karten" value={String(data.total)} />
        <KnsInfoRow label="Noch nie gelernt" value={String(data.fresh)} />
        <KnsInfoRow label="Sicher (Abstand ab 3 Wochen)" value={String(data.learned)} />
      </KnsSection>
      <KnsSection title="Schwere Karten" hint="Am häufigsten vergessen.">
        {data.hard.length > 0 ? (
          <KnsList>
            {data.hard.map((h) => (
              <KnsListItem key={h.id} title={h.text || '(ohne Text)'} meta={`${h.lapses}× vergessen`} />
            ))}
          </KnsList>
        ) : (
          <KnsEmpty icon="🌱" title="Noch keine schweren Karten." />
        )}
      </KnsSection>
      {data.traps.length > 0 && (
        <KnsSection title="Typische Fehler" hint="Welche falschen Antworten in Mathe-Aufgaben gewählt wurden (Fehlerregeln der Aufgabenvorlagen).">
          <KnsList>
            {data.traps.map(([rule, n]) => (
              <KnsListItem key={rule} title={errorRuleLabel(rule)} meta={`${n}×`} />
            ))}
          </KnsList>
        </KnsSection>
      )}
      <KnsSection title="Klasse">
        <KnsLinkRow label="🏫 Lernstand der Klasse" hint="In der Klasse unter „Lernstand“ (nur für die Leitung)." href={paths.classes} />
      </KnsSection>
    </>
  );
}

// ---------------------------------------------------------------- Ausgeben

function ExportPart() {
  const [col] = useState(loadCollection);
  const [official, setOfficial] = useState<OfficialPackEntry[] | null>(null);
  const [dialog, setDialog] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { local } = useLocalSources();
  const [mappings] = useState<LearnMappings>(loadLearnMappings);
  const entries = useTopicList(local, mappings).topics ?? [];
  useEffect(() => {
    let cancelled = false;
    officialPackIndex().then((list) => !cancelled && setOfficial(list), () => !cancelled && setOfficial([]));
    return () => {
      cancelled = true;
    };
  }, []);
  const decks = col.decks.filter((d) => col.notes.some((n) => n.did === d.id));
  const apkg = async (deckId: number, name: string) => {
    setBusy(true);
    try {
      const bytes = await exportApkg({ collection: withLearnNotetypes(col), deckId }, { scheduling: false, media: false });
      downloadFile(`${name.replace(/[^\p{L}\p{N} _-]+/gu, '_')}.apkg`, bytes as BlobPart, 'application/octet-stream');
    } finally {
      setBusy(false);
    }
  };
  const base = `${import.meta.env.BASE_URL}inhalte/`;
  return (
    <>
      <KnsSection title="Meine Stapel" hint="Als Anki-Paket für Anki-Desktop, AnkiDroid oder AnkiMobile, mit den Notiztypen von Brett & Blatt.">
        {decks.length > 0 ? (
          decks.map((d) => <KnsActionRow key={d.id} label={d.name} action={busy ? '…' : '⬇️ .apkg'} disabled={busy} onAction={() => void apkg(d.id, d.name)} />)
        ) : (
          <KnsEmpty icon="📝" title="Noch keine eigenen Karten." />
        )}
        <KnsActionRow label="Als Anki-Text" hint="Text mit Tabulatoren, z. B. für Tabellen." action="📄 Text" onAction={() => setDialog(true)} />
        <KnsActionRow label="In einem anderen Format" hint="Kahoot, Blooket, Quizlet, Moodle, QTI, CSV u. a." action="📤 Ausgeben" onAction={() => setExportOpen(true)} />
      </KnsSection>
      <KnsSection title="Offizielle Pakete" hint="CC BY-SA 4.0. Anki-Paket (.apkg) oder Anki-Text (.txt).">
        {official === null ? (
          <KnsEmpty icon="⏳" title="Lädt …" />
        ) : official.length === 0 ? (
          <KnsEmpty icon="📦" title="Nicht erreichbar." text="Die Pakete liegen neben der App; ohne Netz fehlen sie." />
        ) : (
          official.map((o) => <KnsLinkRow key={o.pfad} label={o.stapel.replace(/^Brett & Blatt::/, '')} hint={`${o.notizen} Notizen · ${o.notiztyp}`} href={`${base}${o.pfad}.apkg`} value=".apkg" external />)
        )}
      </KnsSection>
      <PrintSection entries={entries} mappings={mappings} />
      <ExamSection entries={entries} mappings={mappings} />
      {dialog && <ConsoleTextExport onClose={() => setDialog(false)} />}
      {exportOpen && <ConsoleLearnExport onClose={() => setExportOpen(false)} />}
    </>
  );
}
