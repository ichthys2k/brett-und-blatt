import { figureLabel, figureNeeds, type CrestProgress } from '@brett-und-blatt/engine';
import { emptyQuestState, questView, type QuestDef, type QuestReward, type QuestState, type QuestView } from '@brett-und-blatt/quests';
import type { ClassView } from '@brett-und-blatt/online';
import type { BrezelbachState, SeasonEvent } from '@brett-und-blatt/brezelbach';
import { useMemo, useSyncExternalStore } from 'react';
import { classTaskText } from './classTaskText';
import { startClassTask } from './classTasks';
import { brezelbachAllowed, onClassFlags } from './classes';
import { heraldToday, type HeraldToday } from './heraldToday';
import { loadBrezelbach, useBrezelbach } from './brezelbachStore';
import { crestProgress, useCrest } from './crestStore';
import { gameInfos } from './modules';
import { EXTERNAL_SOURCES, registerQuestSource } from './questCatalog';
import { groupSumOf, useCustomVersion } from './questCustom';
import { questDefsNow, useQuests } from './questStore';
import { currentSeasonEvent } from './seasonEvent';

/*
 * Vorhandenes als Quests (Vorhaben #1648, Q1.3): Ausrufer, Klassenaufgaben und Ehrengaben der Spielfigur erscheinen als
 * `QuestEntry`, ohne dass sich ihre Regeln oder Belohnungen ändern. Ihren Fortschritt rechnen die drei Systeme weiter selbst
 * (`external`); der Quest-Stand wird dafür nicht beschrieben, und der Recorder zählt diese Quests nicht (`EXTERNAL_SOURCES` im Katalog).
 * Das Quest-Buch (Q1.4) liest alles über `useQuestEntries()`.
 */

/** Eine Quest samt Anzeige; bei `external` kommt der Fortschritt aus dem bestehenden System. */
export interface QuestEntry {
  def: QuestDef;
  view: QuestView;
  external?: { progress: number; target: number; done: boolean };
  /** Öffnet die Quest dort, wo man sie erfüllt (nur Klassenaufgaben). */
  start?: () => Promise<string | null> | void;
}

/** Ziel, das nie von einem Ereignis gezählt wird (Platzhalter für Quests mit fremdem Fortschritt). */
const NEVER = { kind: 'worldEvent', name: 'extern' } as const;

function externalEntry(def: QuestDef, now: number, external: NonNullable<QuestEntry['external']>, start?: QuestEntry['start']): QuestEntry {
  const base = questView(def, emptyQuestState(), now);
  const status = external.done ? 'done' : base.status;
  const goals = base.goals.map((goal, i) => (i === 0 ? { ...goal, n: Math.min(external.progress, external.target), target: external.target } : goal));
  return { def, view: { status, goals }, external, ...(start ? { start } : {}) };
}

// ------------------------------------------------------------------ Ausrufer

/** Der Tagesauftrag als Quest `herald:<Tag>`; `null`, solange der Ausrufer nicht freigeschaltet oder Brezelbach nicht erlaubt ist. */
export function heraldEntry(today: HeraldToday | null, now: number): QuestEntry | null {
  if (!today) return null;
  const done = today.paid || today.progress.complete;
  const def: QuestDef = {
    id: `herald:${today.day}`,
    title: 'Auftrag des Ausrufers',
    text: today.order.text,
    giver: 'Der Ausrufer',
    source: 'herald',
    goals: [{ id: 'auftrag', text: today.order.task, match: NEVER, target: Math.max(1, today.progress.need) }],
    rewards: [{ kind: 'stamp', name: 'Festmutschel' }],
  };
  return externalEntry(def, now, { progress: done ? Math.max(1, today.progress.need) : today.progress.done, target: Math.max(1, today.progress.need), done });
}

// ------------------------------------------------------------------ Klassenaufgaben

/** Aufgaben einer Klasse als Quests `class:<Code>:<id>` für ein Mitglied (die Leitung bekommt keine). */
export function classTaskEntries(code: string, view: Pick<ClassView, 'me' | 'lead' | 'tasks' | 'packs'>, now: number, gameName: (id: string) => string): QuestEntry[] {
  if (!view.me || view.lead) return [];
  return view.tasks.map((task) => {
    const pack = view.packs.find((p) => p.id === task.pack);
    const game = gameName(task.game);
    const def: QuestDef = {
      id: `class:${code.toLowerCase()}:${task.id}`.slice(0, 60),
      title: `${game} mit „${pack?.name ?? 'Paket'}“`,
      // Die Frist steht im Text (ruhig, ohne Zählwerk); nach Fristende ist das Angebot ohnehin aus dem Buch.
      text: `${task.note ?? `Deine Lehrkraft schlägt ${game} mit diesem Paket vor.`}${task.due > now ? ` (${classTaskText({ due: task.due }, now)})` : ''}`,
      giver: 'Deine Lehrkraft',
      source: 'class',
      binding: { by: 'teacher', label: 'Von deiner Lehrkraft' },
      goals: [{ id: 'spielen', text: `Spiele ${game} mit „${pack?.name ?? 'dem Paket'}“`, match: NEVER, target: 1 }],
      window: { until: task.due },
    };
    return externalEntry(def, now, { progress: 0, target: 1, done: false }, () => startClassTask(code, pack, task.game));
  });
}

const classViews = new Map<string, ClassView>();
const classListeners = new Set<() => void>();
let classVersion = 0;

/** Merkt die zuletzt geladene Ansicht einer Klasse (`useClass` ruft das nach jedem Laden); `null` vergisst sie. */
export function feedClassView(code: string, view: ClassView | null): void {
  if (view) classViews.set(code, view);
  else classViews.delete(code);
  classVersion++;
  for (const listener of classListeners) listener();
}

function onClassFeed(listener: () => void): () => void {
  classListeners.add(listener);
  return () => classListeners.delete(listener);
}

const gameNameOf = (id: string): string => gameInfos.find((g) => g.id === id)?.name ?? id;

// ------------------------------------------------------------------ Ehrengaben

/** Kleingeschriebene Kennungen der Zähler für die Quest-IDs. */
const STAT_SLUGS: Readonly<Record<keyof CrestProgress, string>> = {
  stamps: 'stamps',
  trophies: 'trophies',
  wins: 'wins',
  played: 'played',
  tournamentWins: 'tournament-wins',
  categoriesComplete: 'categories',
};

/** Teile hängen an einem Platz (`hut:pirat`); der Name kommt aus den Beschriftungen der Figur. */
function partName(id: string): string {
  const [slot = '', form = ''] = id.split(':');
  return figureLabel(slot, form);
}

/** Sammel-Quests `honor:<Zähler>-<Schwelle>` aus den Ehrengaben der Spielfigur; je Zähler und Schwelle eine Quest. */
export function honorEntries(progress: CrestProgress, now: number): QuestEntry[] {
  const groups = new Map<string, { stat: keyof CrestProgress; min: number; text: string; ids: string[] }>();
  for (const need of figureNeeds()) {
    const key = `${STAT_SLUGS[need.stat]}-${need.min}`;
    const group = groups.get(key) ?? { stat: need.stat, min: need.min, text: need.text, ids: [] };
    group.ids.push(need.id);
    groups.set(key, group);
  }
  return [...groups.entries()]
    .sort(([, a], [, b]) => a.stat.localeCompare(b.stat) || a.min - b.min)
    .map(([key, group]) => {
      const names = group.ids.map(partName).join(', ');
      const goalText = `${group.min} ${group.text}`;
      const rewards: QuestReward[] = group.ids.map((part) => ({ kind: 'figurePart', part }));
      const def: QuestDef = {
        id: `honor:${key}`,
        title: `${goalText} sammeln`,
        text: `Sammle ${goalText}, dann wird für deine Spielfigur frei: ${names}.`,
        source: 'honor',
        goals: [{ id: 'sammeln', text: `Sammle ${goalText}`, match: NEVER, target: group.min }],
        rewards,
      };
      const have = progress[group.stat];
      return externalEntry(def, now, { progress: have, target: group.min, done: have >= group.min });
    });
}

// ------------------------------------------------------------------ Quellen anmelden

function currentHerald(now: number, state: BrezelbachState = loadBrezelbach(), season: SeasonEvent | null = currentSeasonEvent()): HeraldToday | null {
  return brezelbachAllowed() ? heraldToday(state, now, season) : null;
}

function entriesNow(now: number, state: BrezelbachState, season: SeasonEvent | null, progress: CrestProgress): QuestEntry[] {
  const herald = heraldEntry(currentHerald(now, state, season), now);
  const classes = [...classViews].flatMap(([code, view]) => classTaskEntries(code, view, now, gameNameOf));
  return [...(herald ? [herald] : []), ...classes, ...honorEntries(progress, now)];
}

const defsOf = (entries: QuestEntry[]): QuestDef[] => entries.map((e) => e.def);

/** Zählt die Aufträge, die Bauende in Mutschelbach aufstellen (#2116). Wie diese selbst belohnt sie nur mit einem Stempel. */
export const STADT_QUEST: QuestDef = {
  id: 'stadt:auftraege',
  title: 'Unterwegs in Mutschelbach',
  text: 'Wer in Mutschelbach baut, stellt auch Aufträge auf: Rundgänge, Verstecke, Botengänge und ein Huhn, das gern wegläuft. Erledige ein paar davon, wann du magst.',
  giver: 'Der Ausrufer',
  source: 'builtin',
  goals: [{ id: 'auftrag', text: 'Schaffe 3 Aufträge in Mutschelbach', match: { kind: 'worldEvent', worldId: 'mutschelbach', name: 'auftrag' }, target: 3 }],
  rewards: [{ kind: 'stamp', name: 'Stadthelfer' }],
};
registerQuestSource(() => [STADT_QUEST]);

registerQuestSource((now) => {
  const herald = heraldEntry(currentHerald(now), now);
  return herald ? [herald.def] : [];
});
registerQuestSource((now) => defsOf([...classViews].flatMap(([code, view]) => classTaskEntries(code, view, now, gameNameOf))));
registerQuestSource((now) => defsOf(honorEntries(crestProgress(), now)));

// ------------------------------------------------------------------ Sortierung und Hook

const RANK: Record<QuestView['status'], number> = { open: 1, locked: 1, 'expired-offer': 2, done: 3 };

/** Verbindliche zuerst, dann offene, dann Angebote, die vorbei sind, dann fertige; sonst bleibt die Reihenfolge der Quellen. */
export function sortQuestEntries(entries: readonly QuestEntry[]): QuestEntry[] {
  const group = (e: QuestEntry) => (e.view.status === 'done' || e.view.status === 'expired-offer' ? RANK[e.view.status] : e.def.binding ? 0 : 1);
  return entries.map((entry, i) => ({ entry, i })).sort((a, b) => group(a.entry) - group(b.entry) || a.i - b.i).map(({ entry }) => entry);
}

/** Die Anzeige einer Quest aus dem Quest-Stand (eingebaute und Familien-Quests), mit Zeit `now`. */
export function ownEntry(def: QuestDef, state: QuestState, now: number): QuestEntry {
  const view = questView(def, state, now);
  if (!def.coop) return { def, view };
  // Gemeinsame Quest (Q6, #1658): Angezeigt wird die Summe der Gruppe (mindestens der eigene Beitrag), nie ein Beitrag je Kind.
  const goal = def.goals[0];
  const sum = groupSumOf(def.id);
  if (!goal || sum === undefined) return { def, view };
  const shown = Math.min(goal.target, Math.max(view.goals[0]?.n ?? 0, sum));
  return { def, view: { status: view.status === 'open' && shown >= goal.target ? 'done' : view.status, goals: view.goals.map((g, i) => (i === 0 ? { ...g, n: shown } : g)) } };
}

/** Alle Quests dieses Passes: Ausrufer, Klassenaufgaben, Ehrengaben und was sonst angemeldet ist, sortiert. */
export function questEntries(now: number, state: QuestState, rest: QuestDef[], external: QuestEntry[]): QuestEntry[] {
  const externalIds = new Set(external.map((e) => e.def.id));
  const own = rest.filter((def) => !externalIds.has(def.id) && !EXTERNAL_SOURCES.has(def.source)).map((def) => ownEntry(def, state, now));
  return sortQuestEntries([...external, ...own]);
}

/** Hook für das Quest-Buch (Q1.4): die vereinte, sortierte Liste. */
export function useQuestEntries(): QuestEntry[] {
  const state = useQuests();
  const brezelbach = useBrezelbach();
  const crest = useCrest();
  const allowed = useSyncExternalStore(onClassFlags, brezelbachAllowed, () => true);
  const version = useSyncExternalStore(onClassFeed, () => classVersion, () => classVersion);
  const customVersion = useCustomVersion();
  return useMemo(() => {
    void crest;
    void version;
    void customVersion;
    void allowed;
    const now = Date.now();
    const external = entriesNow(now, brezelbach, currentSeasonEvent(), crestProgress());
    return questEntries(now, state, questDefsNow(now, state), external);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, brezelbach, crest, version, allowed, customVersion]);
}
