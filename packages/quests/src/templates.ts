import type { GoalMatch, QuestDef, QuestReward } from './types';

/*
 * Vorlagen für Tages- und Wochenquests (Q7, #1659). Aus einer Vorlage, einer Periode (Tag oder Woche) und der Pass-Kennung
 * als Seed entsteht deterministisch genau eine Quest: gleicher Pass, gleicher Tag, gleiche Quest; kein `Math.random`.
 * Ohne Verlust: Nichts verfällt und nichts wird abgezogen. Eine Tagesquest ist ein Angebot für heute; wer sie nicht spielt,
 * verpasst nichts (kein Streak, kein Zähler über Tage), und morgen gibt es einfach eine neue. Fertige bleiben im Buch.
 * Der Zufall kommt als Funktion von außen (`RngFactory`, in der App `Rng.fromSeed` der Engine), damit das Paket keine
 * Abhängigkeit zur Engine braucht.
 */

/** Das, was die Auswahl vom Zufallsgenerator der Engine braucht (`Rng` erfüllt es). */
export interface SeedRng {
  int(maxExclusive: number): number;
  shuffle<T>(items: readonly T[]): T[];
}

/** Macht aus einem Seed-Text einen Zufallsgenerator; gleicher Text, gleiche Folge. */
export type RngFactory = (seed: string) => SeedRng;

export type TimedScope = 'day' | 'week';

/** ID-Vorsätze der zeitgebundenen Quests; `fest` gehört zum Kalender (`calendar.ts`). */
export const TIMED_PREFIX = { day: 'tag', week: 'woche', season: 'fest' } as const;

export interface QuestTemplate {
  /** `/^[a-z0-9-]{1,24}$/`, eindeutig je Geltungsbereich. */
  id: string;
  scope: TimedScope;
  title: string;
  text: string;
  /** Auftraggeber, ein Bewohner von Brezelbach. */
  giver: string;
  /** Zieltext je Soll: [bei 1, sonst], `{n}` steht für das Soll. */
  goalText: readonly [one: string, many: string];
  match: GoalMatch;
  distinct?: 'gameId' | 'topic';
  /** Erlaubte Soll-Werte, aufsteigend, jeder mindestens 1; der Seed wählt einen. */
  targets: readonly number[];
  /** Feste Belohnung, vorab bekannt: ein Stempel oder Backzeit bis `TIMED_BACKZEIT_MAX`. Nie eine Wahl, nie Zufall. */
  reward?: QuestReward;
}

/** Höchstens so viele Minuten Backzeit gibt eine zeitgebundene Quest (die Tagesration deckelt ohnehin). */
export const TIMED_BACKZEIT_MAX = 15;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Ein Tag als Schlüssel `JJJJ-MM-TT` (Ortszeit). */
export function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const dayNumber = (d: Date): number => (d.getDay() + 6) % 7; // Montag = 0

/** Eine Kalenderwoche nach ISO 8601 als Schlüssel `JJJJ-wWW` (Ortszeit; Wochen beginnen am Montag). */
export function weekKey(at: number): string {
  const d = new Date(at);
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - dayNumber(d));
  const year = thursday.getFullYear();
  const jan1 = new Date(year, 0, 1);
  const days = Math.round((thursday.getTime() - jan1.getTime()) / 86_400_000);
  return `${year}-w${pad(Math.floor(days / 7) + 1)}`;
}

/** Schlüssel des Tages oder der Woche, in die `at` fällt. */
export function periodKey(scope: TimedScope, at: number): string {
  return scope === 'day' ? dayKey(at) : weekKey(at);
}

/** Zeitfenster eines Schlüssels (Anfang und Ende einschließlich, in ms); `null` bei einem ungültigen Schlüssel. */
export function periodWindow(scope: TimedScope, key: string): { from: number; until: number } | null {
  if (scope === 'day') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const start = new Date(y, mo - 1, d);
    if (start.getFullYear() !== y || start.getMonth() !== mo - 1 || start.getDate() !== d) return null;
    return { from: start.getTime(), until: new Date(y, mo - 1, d + 1).getTime() - 1 };
  }
  const m = /^(\d{4})-w(\d{2})$/.exec(key);
  if (!m) return null;
  const [y, w] = [Number(m[1]), Number(m[2])];
  if (w < 1 || w > 53) return null;
  const jan4 = new Date(y, 0, 4);
  const monday = new Date(y, 0, 4 - dayNumber(jan4) + (w - 1) * 7);
  if (weekKey(monday.getTime()) !== key) return null;
  const from = monday.getTime();
  return { from, until: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7).getTime() - 1 };
}

const PREFIX_SCOPE: Record<string, TimedScope> = { tag: 'day', woche: 'week' };

/** Gehört die Quest zu den zeitgebundenen (Tag, Woche, Fest)? Nach dem ID-Vorsatz. */
export function isTimedQuest(def: Pick<QuestDef, 'id'>): boolean {
  const prefix = def.id.split(':')[0] ?? '';
  return prefix === TIMED_PREFIX.day || prefix === TIMED_PREFIX.week || prefix === TIMED_PREFIX.season;
}

/** Die Quest einer Vorlage für eine Periode und einen Seed (die Pass-Kennung). Rein und deterministisch. */
export function templateQuest(template: QuestTemplate, key: string, seed: string, rng: RngFactory): QuestDef | null {
  const window = periodWindow(template.scope, key);
  if (!window || template.targets.length === 0) return null;
  const target = template.targets[rng(`${seed}/${key}/${template.id}`).int(template.targets.length)]!;
  const text = template.goalText[target === 1 ? 0 : 1].replace('{n}', String(target));
  return {
    id: `${TIMED_PREFIX[template.scope]}:${key}:${template.id}`,
    title: template.title,
    text: template.text,
    giver: template.giver,
    source: 'builtin',
    goals: [{ id: 'ziel', text, match: structuredClone(template.match), target, ...(template.distinct ? { distinct: template.distinct } : {}) }],
    window,
    ...(template.reward ? { rewards: [{ ...template.reward }] } : {}),
  };
}

/**
 * Das Angebot für `at`: Die Quest des Tages bzw. der Woche und, solange alle bisherigen schon geschafft sind, die nächste
 * (so gibt es immer eine ausstehende Quest, solange Vorlagen übrig sind; nichts davon ist Pflicht). `done` ist der Stand des
 * Passes (`QuestState.done`). Geschaffte stehen mit in der Liste, damit sie im Buch bleiben.
 */
export function timedOffers(templates: readonly QuestTemplate[], scope: TimedScope, seed: string, at: number, rng: RngFactory, done: Readonly<Record<string, number>>): QuestDef[] {
  const key = periodKey(scope, at);
  const pool = templates.filter((t) => t.scope === scope);
  const out: QuestDef[] = [];
  for (const template of rng(`${seed}/${key}/${scope}/reihenfolge`).shuffle(pool)) {
    const def = templateQuest(template, key, seed, rng);
    if (!def) continue;
    out.push(def);
    if (done[def.id] === undefined) break;
  }
  return out;
}

/** Baut eine Tages- oder Wochenquest aus ihrer ID wieder auf (für Fertige aus früheren Tagen, die im Buch bleiben); sonst `null`. */
export function templateQuestFromId(id: string, templates: readonly QuestTemplate[], seed: string, rng: RngFactory): QuestDef | null {
  const [prefix, key, templateId, ...rest] = id.split(':');
  const scope = prefix ? PREFIX_SCOPE[prefix] : undefined;
  if (!scope || !key || !templateId || rest.length > 0) return null;
  const template = templates.find((t) => t.scope === scope && t.id === templateId);
  return template ? templateQuest(template, key, seed, rng) : null;
}

const WEEK_BACKZEIT: QuestReward = { kind: 'backzeit', minutes: 10 };

/*
 * Die Vorlagen. Täglich keine Belohnung (sonst läge jeden Tag eine Abholung im Buch); die Woche schenkt eine feste Backzeit.
 * Auftraggeber sind Bewohner von Brezelbach. Nur Ereignisse, die es schon gibt; nichts zählt Zeit, Tage oder Fehler.
 */
export const QUEST_TEMPLATES: readonly QuestTemplate[] = [
  { id: 'partie', scope: 'day', title: 'Eine Runde für heute', text: 'Der Ausrufer fragt, ob du heute Lust auf eine Partie hast. Such dir ein Spiel aus und spiel es in deinem Tempo zu Ende.', giver: 'Der Ausrufer', goalText: ['Spiele {n} Partie zu Ende', 'Spiele {n} Partien zu Ende'], match: { kind: 'gameFinished' }, targets: [1, 2, 3] },
  { id: 'sieg', scope: 'day', title: 'Ein Sieg für heute', text: 'Bäckerin Gans drückt dir die Daumen. Gewinne eine Partie, gegen Bots oder gegen Mitspielende.', giver: 'Bäckerin Gans', goalText: ['Gewinne {n} Partie', 'Gewinne {n} Partien'], match: { kind: 'gameFinished', outcome: 'win' }, targets: [1] },
  { id: 'vielfalt', scope: 'day', title: 'Mal etwas anderes', text: 'Imker Igel mag Abwechslung. Probiere heute verschiedene Spiele aus.', giver: 'Imker Igel', goalText: ['Spiele {n} verschiedene Spiele', 'Spiele {n} verschiedene Spiele'], match: { kind: 'gameFinished' }, distinct: 'gameId', targets: [2, 3] },
  { id: 'gemeinsam', scope: 'day', title: 'Gemeinsam am Tisch', text: 'Der Hofnarr spielt am liebsten mit Gesellschaft. Spielt zusammen an einem Gerät oder über das Netz.', giver: 'Der Hofnarr', goalText: ['Spiele {n} Partie mit anderen Menschen', 'Spiele {n} Partien mit anderen Menschen'], match: { kind: 'gameFinished', modes: ['hotseat', 'online'] }, targets: [1, 2] },
  { id: 'bot', scope: 'day', title: 'Ein Gegner mit Köpfchen', text: 'Müller Dachs kennt einen Bot, der gut mitdenkt. Miss dich mit ihm, wenn du magst.', giver: 'Müller Dachs', goalText: ['Spiele {n} Partie gegen einen Bot der Stufe mittel oder schwer', 'Spiele {n} Partien gegen Bots der Stufe mittel oder schwer'], match: { kind: 'gameFinished', minBotLevel: 'medium' }, targets: [1] },
  { id: 'antworten', scope: 'day', title: 'Kluge Antworten', text: 'Schreiberin Eule sammelt richtige Antworten. Spiel ein Spiel mit eigenem Lernstoff; jede richtige Antwort zählt.', giver: 'Schreiberin Eule', goalText: ['Beantworte {n} Frage richtig', 'Beantworte {n} Fragen richtig'], match: { kind: 'answerCorrect' }, targets: [5, 8, 10] },
  { id: 'karteikasten', scope: 'day', title: 'Ein paar Karten', text: 'Müller Dachs ordnet gern Karten. Wiederhole im Karteikasten ein paar, die fällig sind.', giver: 'Müller Dachs', goalText: ['Wiederhole {n} Karte im Karteikasten richtig', 'Wiederhole {n} Karten im Karteikasten richtig'], match: { kind: 'answerCorrect', packId: 'karteikasten' }, targets: [5, 8] },
  { id: 'schuerfen', scope: 'day', title: 'Material für den Biber', text: 'Baumeister Biber braucht Material. Bau im Klötzchenland Blöcke ab, wie es dir gefällt.', giver: 'Baumeister Biber', goalText: ['Baue {n} Block im Klötzchenland ab', 'Baue {n} Blöcke im Klötzchenland ab'], match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'mined' }, targets: [10, 15, 20] },
  { id: 'bauen', scope: 'day', title: 'Ein bisschen bauen', text: 'Bäckerin Gans träumt von einer Backstube. Setze im Klötzchenland Blöcke, so schön du magst.', giver: 'Bäckerin Gans', goalText: ['Setze {n} Block im Klötzchenland', 'Setze {n} Blöcke im Klötzchenland'], match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'placed' }, targets: [5, 8, 10] },
  { id: 'sterne', scope: 'day', title: 'Sterne am Wegesrand', text: 'Krämerin Fuchs zählt gern Glitzerndes. Sammle im Gipfelhüpfer ein paar Sterne.', giver: 'Krämerin Fuchs', goalText: ['Sammle {n} Stern im Gipfelhüpfer', 'Sammle {n} Sterne im Gipfelhüpfer'], match: { kind: 'worldEvent', worldId: 'gipfelhuepfer', name: 'star' }, targets: [3, 5] },

  { id: 'partien', scope: 'week', title: 'Spielwoche', text: 'Der Ausrufer erzählt gern, was in der Woche so gespielt wurde. Spiel, wann es dir passt.', giver: 'Der Ausrufer', goalText: ['Spiele {n} Partie zu Ende', 'Spiele {n} Partien zu Ende'], match: { kind: 'gameFinished' }, targets: [5, 8], reward: WEEK_BACKZEIT },
  { id: 'vielfalt', scope: 'week', title: 'Eine bunte Woche', text: 'Imker Igel mag Abwechslung. Probiere in dieser Woche verschiedene Spiele aus.', giver: 'Imker Igel', goalText: ['Spiele {n} verschiedene Spiele', 'Spiele {n} verschiedene Spiele'], match: { kind: 'gameFinished' }, distinct: 'gameId', targets: [4, 5], reward: WEEK_BACKZEIT },
  { id: 'gemeinsam', scope: 'week', title: 'Eine Woche zu mehreren', text: 'Der Hofnarr freut sich über jede gemeinsame Partie, am Gerät oder im Netz.', giver: 'Der Hofnarr', goalText: ['Spiele {n} Partien mit anderen Menschen', 'Spiele {n} Partien mit anderen Menschen'], match: { kind: 'gameFinished', modes: ['hotseat', 'online'] }, targets: [2, 3], reward: WEEK_BACKZEIT },
  { id: 'siege', scope: 'week', title: 'Gut gespielt', text: 'Bäckerin Gans freut sich, wenn dir Partien gelingen. Gewinnen darfst du gegen Bots oder Mitspielende.', giver: 'Bäckerin Gans', goalText: ['Gewinne {n} Partien', 'Gewinne {n} Partien'], match: { kind: 'gameFinished', outcome: 'win' }, targets: [2, 3], reward: WEEK_BACKZEIT },
  { id: 'antworten', scope: 'week', title: 'Eine kluge Woche', text: 'Schreiberin Eule füllt ihr Büchlein mit richtigen Antworten. Zähle mit Lernstoff in deinem Tempo mit.', giver: 'Schreiberin Eule', goalText: ['Beantworte {n} Fragen richtig', 'Beantworte {n} Fragen richtig'], match: { kind: 'answerCorrect' }, targets: [20, 30], reward: WEEK_BACKZEIT },
  { id: 'basteln', scope: 'week', title: 'Etwas Eigenes basteln', text: 'Müller Dachs zeigt gern, wie aus Funden etwas Neues wird. Bastle im Klötzchenland etwas.', giver: 'Müller Dachs', goalText: ['Bastle {n} Rezept im Klötzchenland', 'Bastle {n} Rezepte im Klötzchenland'], match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'crafted' }, targets: [1, 2], reward: WEEK_BACKZEIT },
];
