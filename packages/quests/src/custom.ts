import { b64, unb64 } from './lock';
import { pressureWords } from './contract';
import { topicKey } from './progress';
import type { GoalMatch, QuestDef, QuestGoal, QuestReward } from './types';

/*
 * Eigene Quests aus Vorlagen (Q6, #1658): Lehrkräfte, Eltern und Kinder wählen eine Vorlage (Ziel), ein Soll, einen Titel und eine
 * Belohnung aus einer festen Liste. Reine Logik: Prüfung, Umwandlung in eine `QuestDef`, Teilen als kurzer Text (`1q~…`).
 *
 * Genauere Quests (#1658): Eine Quest hat bis zu drei Aufgaben (alle müssen erfüllt sein); eine Aufgabe kann auf bestimmte Spiele, eine
 * 3D-Welt mit einer Tat oder ein Lernthema beschränkt sein. Diese Felder sind alle freiwillig. Quests mit ihnen werden als `2q~…`
 * geteilt, damit eine ältere App sie ablehnt, statt sie ohne die Beschränkung zu zeigen; Quests ohne sie bleiben `1q~…`.
 *
 * Leitplanken (docs/spiele/quests.md, docs/jugendschutz.md): keine Strafen, nichts verfällt, kein Zufall, nichts zu kaufen.
 * Belohnung nur ein fester Stempel aus einer Liste oder höchstens 15 Minuten Backzeit; Kinder dürfen nur Stempel vergeben.
 * Freitext gibt es nur für Titel, Beschreibung und einen Namen nach „von“, kurz und ohne Adressen, Nummern und Druckwörter. Eine
 * Quest wird nur an Bekannte weitergegeben (Link oder QR); es gibt keine Suche und keine Liste fremder Quests.
 */

export type CustomAuthor = 'teacher' | 'family' | 'child';
export type CustomCoop = 'class' | 'family';

export const CUSTOM_TITLE_MAX = 40;
export const CUSTOM_TEXT_MAX = 120;
export const CUSTOM_FROM_MAX = 24;
/** Höchstens so viele Minuten Backzeit gibt eine eigene Quest (die Tagesration deckelt ohnehin). */
export const CUSTOM_BACKZEIT_MAX = 15;
export const CUSTOM_BACKZEIT_CHOICES: readonly number[] = [5, 10, 15];
/** Die festen Stempel, aus denen eine eigene Quest einen vergibt (reine Anzeige im Quest-Buch). */
export const CUSTOM_STAMPS: readonly string[] = ['Goldstern', 'Kleeblatt', 'Sonne', 'Regenbogen', 'Blume', 'Herz', 'Daumen hoch', 'Eifriger Spieler'];
export const CUSTOM_ID = /^[a-z0-9-]{3,24}$/;
/** Längster Text einer geteilten Quest (QR-Code bleibt gut lesbar, der Server nimmt ihn für gemeinsame Quests der Klasse an). */
export const CUSTOM_ENCODED_MAX = 700;
export const CUSTOM_TARGET_MAX = 500;
/** Längster Text mit den neuen Feldern (`2q~`). Für die Klasse gilt weiter `CUSTOM_ENCODED_MAX` (der Server nimmt nicht mehr an). */
export const CUSTOM_ENCODED_LONG_MAX = 1200;
/** Aufgaben je Quest. */
export const CUSTOM_TASKS_MAX = 3;
/** Spiele, unter denen eine Aufgabe „Partien“ oder „Siege“ zählt. */
export const CUSTOM_GAMES_MAX = 6;
export const CUSTOM_TOPIC_MAX = 60;
/** Weitere Namen eines Lernpakets neben dem ersten (die Themen darin). */
export const CUSTOM_TOPIC_ALSO_MAX = 12;
const GAME_ID = /^[a-z0-9-]{1,40}$/;

export interface CustomTemplate {
  id: string;
  /** Vorschlag für den Titel. */
  title: string;
  /** Zieltext je Soll: [bei 1, sonst]; `{n}` steht für das Soll, `{about}` für „ zu „Thema““, `{in}` für „ in Spiel“ (beides sonst leer). */
  goalText: readonly [one: string, many: string];
  match: GoalMatch;
  distinct?: 'gameId' | 'topic';
  /** Auf Spiele beschränkbar: auf bis zu `CUSTOM_GAMES_MAX` (`many`) oder auf eines (`one`). */
  games?: 'many' | 'one';
  /** Auf ein Lernthema bzw. Lernpaket beschränkbar. */
  topic?: true;
  min: number;
  max: number;
  /** Vorgeschlagenes Soll. */
  suggest: number;
  /** Braucht Spielen an einem Gerät oder Lernstoff: Hinweis für die Oberfläche. */
  hint?: string;
}

/** Die Vorlagen: nur Ereignisse, die es schon gibt; nichts zählt Zeit, Tage oder Fehler. */
export const CUSTOM_TEMPLATES: readonly CustomTemplate[] = [
  { id: 'partien', title: 'Spielt eine Runde', goalText: ['Spiele {n} Partie{in} zu Ende', 'Spiele {n} Partien{in} zu Ende'], games: 'many', match: { kind: 'gameFinished' }, min: 1, max: 50, suggest: 3 },
  { id: 'siege', title: 'Gut gespielt', goalText: ['Gewinne {n} Partie{in}', 'Gewinne {n} Partien{in}'], games: 'many', match: { kind: 'gameFinished', outcome: 'win' }, min: 1, max: 30, suggest: 2 },
  { id: 'vielfalt', title: 'Mal etwas anderes', goalText: ['Spiele {n} verschiedene Spiele', 'Spiele {n} verschiedene Spiele'], match: { kind: 'gameFinished' }, distinct: 'gameId', min: 2, max: 20, suggest: 3 },
  { id: 'gemeinsam', title: 'Gemeinsam am Tisch', goalText: ['Spiele {n} Partie{in} mit anderen Menschen', 'Spiele {n} Partien{in} mit anderen Menschen'], games: 'many', match: { kind: 'gameFinished', modes: ['hotseat', 'online'] }, min: 1, max: 30, suggest: 2 },
  { id: 'antworten', title: 'Kluge Antworten', goalText: ['Beantworte {n} Frage{about}{in} richtig', 'Beantworte {n} Fragen{about}{in} richtig'], games: 'one', topic: true, match: { kind: 'answerCorrect' }, min: 1, max: 500, suggest: 20, hint: 'Zählt in Spielen mit eigenem Lernstoff.' },
  { id: 'themen', title: 'Neue Themen', goalText: ['Beantworte Fragen aus {n} Thema{in} richtig', 'Beantworte Fragen aus {n} verschiedenen Themen{in} richtig'], games: 'one', match: { kind: 'answerCorrect' }, distinct: 'topic', min: 1, max: 30, suggest: 3, hint: 'Zählt in Spielen mit eigenem Lernstoff.' },
  { id: 'karteikasten', title: 'Karten wiederholen', goalText: ['Wiederhole {n} Karte im Karteikasten richtig', 'Wiederhole {n} Karten im Karteikasten richtig'], match: { kind: 'answerCorrect', packId: 'karteikasten' }, min: 1, max: 300, suggest: 10 },
  { id: 'schuerfen', title: 'Material sammeln', goalText: ['Baue {n} Block im Klötzchenland ab', 'Baue {n} Blöcke im Klötzchenland ab'], match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'mined' }, min: 1, max: 200, suggest: 20 },
  { id: 'bauen', title: 'Ein bisschen bauen', goalText: ['Setze {n} Block im Klötzchenland', 'Setze {n} Blöcke im Klötzchenland'], match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'placed' }, min: 1, max: 200, suggest: 10 },
  { id: 'basteln', title: 'Etwas basteln', goalText: ['Bastle {n} Rezept im Klötzchenland', 'Bastle {n} Rezepte im Klötzchenland'], match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'crafted' }, min: 1, max: 50, suggest: 2 },
  { id: 'sterne', title: 'Sterne sammeln', goalText: ['Sammle {n} Stern im Gipfelhüpfer', 'Sammle {n} Sterne im Gipfelhüpfer'], match: { kind: 'worldEvent', worldId: 'gipfelhuepfer', name: 'star' }, min: 1, max: 100, suggest: 5 },
];

/**
 * Vorlagen, die es nur für Quests von zu Hause gibt (Q3, #1655). `bestaetigt`: Das Ziel ist erreicht, wenn die Eltern es am
 * Familienbildschirm bestätigen (Ereignis `familyConfirmed`); sie erscheint nie im Editor der Oberfläche.
 */
export const HOME_TEMPLATES: readonly CustomTemplate[] = [
  { id: 'bestaetigt', title: 'Eine Aufgabe von zu Hause', goalText: ['Erledige die Aufgabe, die Eltern bestätigen es', 'Erledige die Aufgabe, die Eltern bestätigen es'], match: { kind: 'familyConfirmed' }, min: 1, max: 1, suggest: 1 },
];

/** Was in einer 3D-Welt zählen kann: nur Ereignisse, die die Welt wirklich meldet (`onGameEvent` bzw. `countWorldEvent`). */
export interface CustomDeed {
  /** `<Welt>/<Ereignis>`. */
  id: string;
  worldId: string;
  world: string;
  name: string;
  /** Kurz für die Auswahl „Was zählt“. */
  label: string;
  goalText: readonly [one: string, many: string];
  max: number;
  suggest: number;
}

const deed = (worldId: string, world: string, name: string, label: string, one: string, many: string, max: number, suggest: number): CustomDeed => ({ id: `${worldId}/${name}`, worldId, world, name, label, goalText: [one, many], max, suggest });

export const CUSTOM_DEEDS: readonly CustomDeed[] = [
  deed('kloetzchenland', 'Klötzchenland', 'mined', 'Blöcke abbauen', 'Baue {n} Block im Klötzchenland ab', 'Baue {n} Blöcke im Klötzchenland ab', 200, 20),
  deed('kloetzchenland', 'Klötzchenland', 'placed', 'Blöcke setzen', 'Setze {n} Block im Klötzchenland', 'Setze {n} Blöcke im Klötzchenland', 200, 10),
  deed('kloetzchenland', 'Klötzchenland', 'crafted', 'Rezepte basteln', 'Bastle {n} Rezept im Klötzchenland', 'Bastle {n} Rezepte im Klötzchenland', 50, 2),
  deed('gipfelhuepfer', 'Gipfelhüpfer', 'star', 'Sterne sammeln', 'Sammle {n} Stern im Gipfelhüpfer', 'Sammle {n} Sterne im Gipfelhüpfer', 100, 5),
  deed('gipfelhuepfer', 'Gipfelhüpfer', 'checkpoint', 'Zwischenziele erreichen', 'Erreiche {n} Zwischenziel im Gipfelhüpfer', 'Erreiche {n} Zwischenziele im Gipfelhüpfer', 50, 3),
  deed('gipfelhuepfer', 'Gipfelhüpfer', 'goal', 'Bis ins Ziel laufen', 'Erreiche {n}-mal das Ziel im Gipfelhüpfer', 'Erreiche {n}-mal das Ziel im Gipfelhüpfer', 20, 1),
  deed('mutschelbach', 'Mutschelbach', 'auftrag', 'Aufträge schaffen', 'Schaffe {n} Auftrag in Mutschelbach', 'Schaffe {n} Aufträge in Mutschelbach', 20, 3),
  deed('mutschelbach', 'Mutschelbach', 'tisch', 'Spieltische öffnen', 'Öffne {n} Spieltisch in Mutschelbach', 'Öffne {n} Spieltische in Mutschelbach', 20, 1),
  deed('brezelbach-3d', 'Mutschelland 3D', 'built', 'Gebäude aufstellen', 'Baue {n} Gebäude in Mutschelland 3D', 'Baue {n} Gebäude in Mutschelland 3D', 100, 5),
  deed('dorf', 'Dorf Mutschelland', 'tisch', 'Tischspiele öffnen', 'Öffne {n} Tischspiel im Dorf Mutschelland', 'Öffne {n} Tischspiele im Dorf Mutschelland', 20, 1),
  deed('sammelfieber', 'Sammelfieber', 'delivered', 'Mutscheln abliefern', 'Liefere {n}-mal Mutscheln im Sammelfieber ab', 'Liefere {n}-mal Mutscheln im Sammelfieber ab', 100, 5),
  deed('farbenland', 'Farbenland', 'runde', 'Runden zu Ende spielen', 'Spiele {n} Runde Farbenland zu Ende', 'Spiele {n} Runden Farbenland zu Ende', 30, 1),
  deed('schneeball-arena', 'Schneeball-Arena', 'round', 'Runden starten', 'Starte {n} Runde in der Schneeball-Arena', 'Starte {n} Runden in der Schneeball-Arena', 30, 2),
  deed('schneegestoeber', 'Schneeball Royale', 'round', 'Runden starten', 'Starte {n} Runde in Schneeball Royale', 'Starte {n} Runden in Schneeball Royale', 30, 2),
];

export const customDeed = (id: string | undefined): CustomDeed | undefined => CUSTOM_DEEDS.find((d) => d.id === id);

/** Die Vorlage „Welt“: Welt und Tat stehen in `deed`; Zieltext, Grenzen und Ereignis kommen von dort (`customBounds`). */
export const WORLD_TEMPLATE: CustomTemplate = { id: 'welt', title: 'Ab in die 3D-Welt', goalText: ['', ''], match: { kind: 'worldEvent', name: 'welt' }, min: 1, max: 200, suggest: 5 };

export interface CustomTopic {
  /** Name des Themas, unter dem die Partie läuft (bzw. des Pakets im Karteikasten); daraus wird der Schlüssel `topicKey`. */
  name: string;
  /** Der Name stammt aus einem Paket dieses Geräts (Freitext): Quests von Kindern geben ihn nie weiter. */
  own?: true;
  /** Weitere Namen, die mitzählen: die Themen eines eigenen Pakets. */
  also?: string[];
}

/** Eine Aufgabe einer eigenen Quest. */
export interface CustomTask {
  /** Kennung der Vorlage (`CUSTOM_TEMPLATES`, `WORLD_TEMPLATE`). */
  tpl: string;
  /** Soll (bei einer gemeinsamen Quest: das Soll der ganzen Gruppe). */
  n: number;
  /** Nur in diesen Spielen. */
  games?: string[];
  /** Nur bei der Vorlage „Welt“: Kennung aus `CUSTOM_DEEDS`. */
  deed?: string;
  topic?: CustomTopic;
}

export type CustomReward = { kind: 'stamp'; name: string } | { kind: 'backzeit'; minutes: number };

export interface CustomQuest extends CustomTask {
  v: 1;
  /** Kleinbuchstaben, Ziffern, `-`, 3 bis 24 Zeichen. */
  id: string;
  /** Weitere Aufgaben neben der ersten (`tpl`, `n` …), höchstens `CUSTOM_TASKS_MAX - 1`. */
  more?: CustomTask[];
  title: string;
  text?: string;
  by: CustomAuthor;
  /** Name nach „von“ (z. B. „Frau Meier“), freiwillig. */
  from?: string;
  reward?: CustomReward;
  /** Gemeinsames Ziel: Klasse (nur von der Lehrkraft) oder Familie (nur von zu Hause). */
  coop?: CustomCoop;
}

export const customTemplate = (id: string): CustomTemplate | undefined => (id === WORLD_TEMPLATE.id ? WORLD_TEMPLATE : (CUSTOM_TEMPLATES.find((t) => t.id === id) ?? HOME_TEMPLATES.find((t) => t.id === id)));

/** Alle Aufgaben, die erste zuerst. */
export const customTasks = (q: CustomQuest): CustomTask[] => [q, ...(Array.isArray(q.more) ? q.more : [])];

/** Grenzen und Vorschlag für das Soll einer Aufgabe. */
export function customBounds(task: CustomTask): { min: number; max: number; suggest: number } {
  const tpl = customTemplate(task.tpl);
  const world = tpl?.id === WORLD_TEMPLATE.id ? customDeed(task.deed) : undefined;
  const { min, max, suggest } = { ...(tpl ?? WORLD_TEMPLATE), ...(world ? { max: world.max, suggest: world.suggest } : {}) };
  return { min, max: Math.min(max, CUSTOM_TARGET_MAX), suggest };
}

/** Nutzt die Quest Felder, die eine ältere App nicht kennt? */
export const customIsDetailed = (q: CustomQuest): boolean => q.more !== undefined || customTasks(q).some((t) => t.games !== undefined || t.deed !== undefined || t.topic !== undefined);

/** Die Rolle als Satzanfang nach „von“; sie steht immer da, auch wenn ein Name dazukommt. */
export const CUSTOM_ROLE: Readonly<Record<CustomAuthor, string>> = { teacher: 'Von der Lehrkraft', family: 'Von zu Hause', child: 'Von einem Kind' };

/** Die Kennzeichnung einer Quest: Rolle und, wenn angegeben, der Name in Klammern. */
export function customLabel(q: Pick<CustomQuest, 'by' | 'from'>): string {
  return q.from ? `${CUSTOM_ROLE[q.by]} (${q.from})` : CUSTOM_ROLE[q.by];
}

/** Räumt Freitext auf: Normalform, keine Steuerzeichen, einfache Leerzeichen, auf `max` Zeichen gekürzt. */
export function cleanFreeText(raw: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  return raw.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * Was in einem kurzen Freitext nichts verloren hat: Adressen, Kontaktwege, Nummern, Tags und Druckwörter. `null`, wenn er in Ordnung ist.
 * (Der Text bleibt auf dem Gerät des Erstellers und geht nur an Bekannte; die Prüfung ist eine zweite Sicherung, kein Filter für Fremde.)
 */
export function freeTextProblem(text: string): string | null {
  if (/[<>]/.test(text)) return 'Spitze Klammern sind nicht erlaubt.';
  if (/@|https?:|www\.|\/\/|\.(?:de|com|org|net|io|ru|xyz|ch|at|eu)\b/i.test(text)) return 'Adressen und Mailadressen gehören nicht in den Text.';
  if (/(?:\d[\s.\-/]?){7,}/.test(text)) return 'Lange Zahlenfolgen (Telefonnummern) gehören nicht in den Text.';
  const hits = pressureWords(text);
  if (hits.length > 0) return `Bitte ohne Druck formulieren („${hits[0]}“).`;
  return null;
}

/** Belohnung dieser Art von Ersteller erlaubt? `null` heißt ja. Kinder vergeben nur Stempel aus der Liste. */
export function customRewardProblem(by: CustomAuthor, reward: CustomReward | undefined): string | null {
  if (!reward) return null;
  if (reward.kind === 'stamp') return CUSTOM_STAMPS.includes(reward.name) ? null : 'Dieser Stempel steht nicht in der Liste.';
  if (by === 'child') return 'Kinder vergeben nur Stempel.';
  if (!CUSTOM_BACKZEIT_CHOICES.includes(reward.minutes)) return `Backzeit nur ${CUSTOM_BACKZEIT_CHOICES.join(', ')} Minuten.`;
  return null;
}

/** Ein Themenname: kurz, ohne Steuerzeichen, Adressen und Kontaktwege; Namen aus eigenen Paketen gelten als Freitext. */
function topicNameOk(name: unknown, own: boolean): boolean {
  if (typeof name !== 'string' || name.length === 0 || cleanFreeText(name, CUSTOM_TOPIC_MAX) !== name || topicKey(name) === null) return false;
  // Mitgelieferte Themen dürfen Zahlen enthalten („bis 1.000.000“).
  return own ? freeTextProblem(name) === null : !/[<>@]|https?:|www\./i.test(name);
}

/** Das Problem einer Aufgabe in Worten, sonst `null`. */
export function customTaskProblem(task: CustomTask, by: CustomAuthor): string | null {
  const tpl = typeof task.tpl === 'string' ? customTemplate(task.tpl) : undefined;
  if (!tpl) return 'Diese Vorlage gibt es nicht.';
  if (HOME_TEMPLATES.includes(tpl) && by !== 'family') return 'Diese Vorlage gibt es nur für Quests von zu Hause.';
  if (tpl.id === WORLD_TEMPLATE.id ? !customDeed(task.deed) : task.deed !== undefined) return 'Bitte wähle eine Welt und was dort zählt.';
  const { min, max } = customBounds(task);
  if (!Number.isInteger(task.n) || task.n < min || task.n > max) return `Das Soll liegt zwischen ${min} und ${max}.`;
  if (task.games !== undefined) {
    const limit = tpl.games === 'many' ? CUSTOM_GAMES_MAX : 1;
    if (!tpl.games) return 'Diese Aufgabe lässt sich nicht auf Spiele beschränken.';
    if (!Array.isArray(task.games) || task.games.length === 0 || task.games.length > limit) return `Höchstens ${limit} Spiele.`;
    if (task.games.some((id) => typeof id !== 'string' || !GAME_ID.test(id)) || new Set(task.games).size !== task.games.length) return 'Unbekanntes Spiel.';
  }
  if (task.topic !== undefined) {
    if (!tpl.topic) return 'Diese Aufgabe lässt sich nicht auf ein Thema beschränken.';
    const { name, own, also } = task.topic ?? {};
    if (own !== undefined && own !== true) return 'Unbekanntes Thema.';
    if (also !== undefined && (!Array.isArray(also) || also.length === 0 || also.length > CUSTOM_TOPIC_ALSO_MAX)) return 'Unbekanntes Thema.';
    if (![name, ...(also ?? [])].every((n) => topicNameOk(n, own === true))) return 'Dieser Themenname geht nicht.';
  }
  return null;
}

/** Findet das Problem einer eigenen Quest (für die Oberfläche in Worten), sonst `null`. */
export function customProblem(q: CustomQuest): string | null {
  if (!q || typeof q !== 'object' || q.v !== 1) return 'Unbekannte Fassung.';
  if (typeof q.id !== 'string' || !CUSTOM_ID.test(q.id)) return 'Ungültige Kennung.';
  if (q.more !== undefined) {
    if (!Array.isArray(q.more) || q.more.length === 0 || q.more.length >= CUSTOM_TASKS_MAX) return `Höchstens ${CUSTOM_TASKS_MAX} Aufgaben.`;
    if (q.more.some((task) => !task || typeof task !== 'object')) return 'Unbekannte Aufgabe.';
    if (q.coop !== undefined) return 'Ein gemeinsames Ziel hat nur eine Aufgabe.';
    if (customTasks(q).some((task) => HOME_TEMPLATES.some((t) => t.id === task.tpl))) return 'Diese Vorlage steht für sich allein.';
  }
  for (const task of customTasks(q)) {
    const problem = customTaskProblem(task, q.by);
    if (problem) return problem;
  }
  if (q.by !== 'teacher' && q.by !== 'family' && q.by !== 'child') return 'Unbekannter Absender.';
  if (typeof q.title !== 'string' || q.title.trim().length === 0) return 'Der Titel fehlt.';
  if (q.title.length > CUSTOM_TITLE_MAX) return `Der Titel ist länger als ${CUSTOM_TITLE_MAX} Zeichen.`;
  if (q.text !== undefined && (typeof q.text !== 'string' || q.text.length > CUSTOM_TEXT_MAX)) return `Der Text ist länger als ${CUSTOM_TEXT_MAX} Zeichen.`;
  if (q.from !== undefined && (typeof q.from !== 'string' || q.from.length > CUSTOM_FROM_MAX)) return `Der Name ist länger als ${CUSTOM_FROM_MAX} Zeichen.`;
  for (const text of [q.title, q.text ?? '', q.from ?? '']) {
    if (cleanFreeText(text, 1000) !== text) return 'Der Text enthält Sonderzeichen oder doppelte Leerzeichen.';
    const problem = freeTextProblem(text);
    if (problem) return problem;
  }
  const reward = customRewardProblem(q.by, q.reward);
  if (reward) return reward;
  if (q.coop !== undefined) {
    if (q.coop !== 'class' && q.coop !== 'family') return 'Unbekannte Gruppe.';
    if (q.coop === 'class' && q.by !== 'teacher') return 'Eine gemeinsame Quest der Klasse kommt von der Lehrkraft.';
    if (q.coop === 'family' && q.by !== 'family') return 'Eine gemeinsame Quest der Familie kommt von zu Hause.';
  }
  return null;
}

/** Namen, die die App kennt und die Quest-Logik nicht: sonst steht die Kennung da. */
export interface CustomNames {
  game(id: string): string;
}

const PLAIN_NAMES: CustomNames = { game: (id) => id };

const either = (list: readonly string[]): string => (list.length > 1 ? `${list.slice(0, -1).join(', ')} oder ${list[list.length - 1]}` : (list[0] ?? ''));

/** Die Beschriftung einer Vorlage in der Auswahl. */
export const customTemplateLabel = (tpl: CustomTemplate): string => (tpl.id === WORLD_TEMPLATE.id ? 'Etwas in einer 3D-Welt' : tpl.goalText[1].replace('{n}', '…').replace('{about}', '').replace('{in}', ''));

/** Das Ziel einer Aufgabe: Satz mit Spiel-, Welt- und Themennamen und das, was zählt. */
function taskGoal(task: CustomTask, id: string, names: CustomNames): QuestGoal {
  const tpl = customTemplate(task.tpl)!;
  const world = customDeed(task.deed);
  const topics = task.topic ? [task.topic.name, ...(task.topic.also ?? [])] : [];
  const keys = [...new Set(topics.flatMap((name) => topicKey(name) ?? []))];
  const about = task.topic ? ` zu „${task.topic.name}“` : '';
  const within = task.games ? ` in ${either(task.games.map((g) => names.game(g)))}` : '';
  const text = (world?.goalText ?? tpl.goalText)[task.n === 1 ? 0 : 1]
    .replace('{n}', () => String(task.n))
    .replace('{about}', () => about)
    .replace('{in}', () => within);
  let match: GoalMatch = world ? { kind: 'worldEvent', worldId: world.worldId, name: world.name } : structuredClone(tpl.match);
  if (task.games && (match.kind === 'gameFinished' || match.kind === 'answerCorrect')) match = { ...match, gameIds: [...task.games] };
  if (keys.length > 0 && match.kind === 'answerCorrect') match = { ...match, ...(keys.length === 1 ? { topic: keys[0]! } : { topics: keys }) };
  return { id, text, match, target: task.n, ...(tpl.distinct ? { distinct: tpl.distinct } : {}) };
}

/** Die Quest-Definition zu einer eigenen Quest; `idPrefix` trennt gemeinsame Quests einer Klasse (`koop:<Klasse>`) von lokalen (`eigen`). */
export function customQuestDef(q: CustomQuest, idPrefix = 'eigen', names: CustomNames = PLAIN_NAMES): QuestDef {
  const label = customLabel(q);
  const rewards: QuestReward[] | undefined = q.reward ? [q.reward.kind === 'stamp' ? { kind: 'stamp', name: q.reward.name } : { kind: 'backzeit', minutes: q.reward.minutes }] : undefined;
  return {
    id: `${idPrefix}:${q.id}`,
    title: q.title,
    text: q.text ?? '',
    giver: label,
    source: 'custom',
    ...(q.by === 'child' ? {} : { binding: { by: q.by === 'teacher' ? ('teacher' as const) : ('family' as const), label } }),
    // Die erste Aufgabe heißt weiter `ziel`: gespeicherte Stände bleiben gültig.
    goals: customTasks(q).map((task, i) => taskGoal(task, i === 0 ? 'ziel' : `ziel${i + 1}`, names)),
    ...(q.coop ? { coop: { scope: q.coop } } : {}),
    ...(rewards ? { rewards } : {}),
  };
}

/**
 * Vertragsprüfung einer fertigen Quest-Definition aus eigener Quelle (`source: 'custom'`): höchstens eine feste Belohnung, nie eine
 * Wahl, nie Teile; Stempel nur aus der Liste, Backzeit nur 5/10/15 Minuten; Quests ohne Kennzeichnung (von Kindern) vergeben nur Stempel;
 * gemeinsame Quests brauchen eine Kennzeichnung. `null`, wenn alles stimmt.
 */
export function customDefProblem(def: QuestDef): string | null {
  const rewards = def.rewards ?? [];
  if (def.rewardChoice) return 'keine Wahl bei eigenen Quests';
  if (rewards.length > 1) return 'höchstens eine feste Belohnung';
  const reward = rewards[0];
  if (reward?.kind === 'figurePart') return 'Teile der Spielfigur gibt es nicht aus eigenen Quests';
  if (reward?.kind === 'stamp' && !CUSTOM_STAMPS.includes(reward.name)) return `Stempel „${reward.name}“ steht nicht in der Liste`;
  if (reward?.kind === 'backzeit' && !(CUSTOM_BACKZEIT_CHOICES.includes(reward.minutes) && reward.minutes <= CUSTOM_BACKZEIT_MAX)) return `Backzeit ${reward.minutes} Minuten (erlaubt ${CUSTOM_BACKZEIT_CHOICES.join(', ')})`;
  if (reward?.kind === 'backzeit' && !def.binding) return 'Kinder vergeben nur Stempel';
  if (def.coop && !def.binding) return 'eine gemeinsame Quest braucht eine Kennzeichnung';
  if (def.window || def.requires) return 'eigene Quests haben weder Fenster noch Voraussetzungen';
  if (def.goals.length < 1 || def.goals.length > CUSTOM_TASKS_MAX) return `ein bis ${CUSTOM_TASKS_MAX} Ziele`;
  if (def.coop && def.goals.length !== 1) return 'ein gemeinsames Ziel hat genau eine Aufgabe';
  return null;
}

// ---------------------------------------------------------------- Teilen

/**
 * Darf die Quest als Link oder QR-Code weitergegeben werden? Quests von Kindern nur ohne eigenen Text: Titel aus der Vorlage, keine
 * Beschreibung, kein Name. Freitext eines Kindes bleibt auf dessen Gerät (kein Kanal zu anderen Kindern). `null` heißt ja.
 */
export function customShareProblem(q: CustomQuest): string | null {
  const problem = customProblem(q);
  if (problem) return problem;
  if (q.by === 'child' && (q.title !== customTemplate(q.tpl)!.title || q.text || q.from)) return 'Quests von Kindern mit eigenem Text bleiben auf diesem Gerät.';
  if (q.by === 'child' && customTasks(q).some((t) => t.topic?.own)) return 'Themen aus eigenen Paketen bleiben auf diesem Gerät.';
  if (q.coop === 'class') return 'Gemeinsame Quests der Klasse gibt die Lehrkraft über die Klasse weiter.';
  return null;
}

/** Die Felder einer Aufgabe, die es seit `2q~` gibt. */
const packExtras = (t: CustomTask) => ({
  ...(t.games ? { g: t.games } : {}),
  ...(t.deed ? { w: t.deed } : {}),
  ...(t.topic ? { s: [t.topic.own ? 1 : 0, t.topic.name, ...(t.topic.also ?? [])] } : {}),
});

/** Liest diese Felder wieder; `null` bei Kaputtem. */
function unpackExtras(o: Record<string, unknown>): Pick<CustomTask, 'games' | 'deed' | 'topic'> | null {
  if ((o.g !== undefined && !Array.isArray(o.g)) || (o.w !== undefined && typeof o.w !== 'string')) return null;
  let topic: CustomTopic | undefined;
  if (o.s !== undefined) {
    if (!Array.isArray(o.s) || o.s.length < 2 || (o.s[0] !== 0 && o.s[0] !== 1) || o.s.slice(1).some((n) => typeof n !== 'string')) return null;
    const [own, name, ...also] = o.s as [number, string, ...string[]];
    topic = { name, ...(own === 1 ? { own: true as const } : {}), ...(also.length > 0 ? { also } : {}) };
  }
  return { ...(o.g ? { games: o.g as string[] } : {}), ...(o.w ? { deed: o.w as string } : {}), ...(topic ? { topic } : {}) };
}

/** Die Quest als kurzer Text für Link und QR-Code (`1q~…`, mit den neuen Feldern `2q~…`); `null`, wenn sie ungültig, nicht teilbar oder zu lang ist. `forClass`: für die Klasse (Leitung gibt sie über den Server weiter). */
export function encodeCustomQuest(q: CustomQuest, forClass = false): string | null {
  if (forClass ? customProblem(q) !== null : customShareProblem(q) !== null) return null;
  const compact = {
    i: q.id,
    p: q.tpl,
    n: q.n,
    t: q.title,
    ...(q.text ? { x: q.text } : {}),
    b: q.by === 'teacher' ? 't' : q.by === 'family' ? 'f' : 'c',
    ...(q.from ? { f: q.from } : {}),
    ...(q.reward ? { r: q.reward.kind === 'stamp' ? ['s', q.reward.name] : ['b', q.reward.minutes] } : {}),
    ...(q.coop ? { k: q.coop === 'class' ? 'c' : 'f' } : {}),
  };
  const detailed = customIsDetailed(q);
  const full = detailed ? { ...compact, ...packExtras(q), ...(q.more ? { m: q.more.map((t) => ({ p: t.tpl, n: t.n, ...packExtras(t) })) } : {}) } : compact;
  const code = `${detailed ? '2q~' : '1q~'}${b64(JSON.stringify(full))}`;
  return code.length <= (detailed && !forClass ? CUSTOM_ENCODED_LONG_MAX : CUSTOM_ENCODED_MAX) ? code : null;
}

/** Liest den Text eines Links; `null` bei Kaputtem, Unbekanntem oder Unzulässigem (alles geht durch `customProblem`). */
export function decodeCustomQuest(code: string): CustomQuest | null {
  if (typeof code !== 'string') return null;
  const detailed = code.startsWith('2q~');
  if (!(detailed || code.startsWith('1q~')) || code.length > (detailed ? CUSTOM_ENCODED_LONG_MAX : CUSTOM_ENCODED_MAX)) return null;
  try {
    const o = JSON.parse(unb64(code.slice(3))) as Record<string, unknown>;
    if (typeof o !== 'object' || o === null) return null;
    const by = o.b === 't' ? 'teacher' : o.b === 'f' ? 'family' : o.b === 'c' ? 'child' : null;
    if (!by || typeof o.i !== 'string' || typeof o.p !== 'string' || typeof o.n !== 'number' || typeof o.t !== 'string') return null;
    let reward: CustomReward | undefined;
    if (o.r !== undefined) {
      if (!Array.isArray(o.r) || o.r.length !== 2) return null;
      if (o.r[0] === 's' && typeof o.r[1] === 'string') reward = { kind: 'stamp', name: o.r[1] };
      else if (o.r[0] === 'b' && typeof o.r[1] === 'number') reward = { kind: 'backzeit', minutes: o.r[1] };
      else return null;
    }
    const coop = o.k === 'c' ? 'class' : o.k === 'f' ? 'family' : undefined;
    if (o.k !== undefined && !coop) return null;
    if ((o.x !== undefined && typeof o.x !== 'string') || (o.f !== undefined && typeof o.f !== 'string')) return null;
    const extras = detailed ? unpackExtras(o) : {};
    let more: CustomTask[] | undefined;
    if (detailed && o.m !== undefined) {
      if (!Array.isArray(o.m)) return null;
      more = [];
      for (const item of o.m as unknown[]) {
        const t = item as Record<string, unknown> | null;
        const rest = t && typeof t === 'object' ? unpackExtras(t) : null;
        if (!t || !rest || typeof t.p !== 'string' || typeof t.n !== 'number') return null;
        more.push({ tpl: t.p, n: t.n, ...rest });
      }
    }
    if (!extras) return null;
    const q: CustomQuest = { v: 1, id: o.i, tpl: o.p, n: o.n, title: o.t, ...extras, ...(more ? { more } : {}), ...(o.x ? { text: o.x as string } : {}), by, ...(o.f ? { from: o.f as string } : {}), ...(reward ? { reward } : {}), ...(coop ? { coop } : {}) };
    return customProblem(q) === null && (q.coop === 'class' || customShareProblem(q) === null) ? q : null;
  } catch {
    return null;
  }
}

/** Passt der Text noch in einen QR-Code? */
export const customFitsQr = (encoded: string): boolean => encoded.length <= (encoded.startsWith('2q~') ? CUSTOM_ENCODED_LONG_MAX : CUSTOM_ENCODED_MAX);

// ---------------------------------------------------------------- Gemeinsames Ziel

/**
 * Die Summe einer gemeinsamen Quest aus den Beiträgen der Gruppe (reine Zahlen, ohne Namen) und dem Soll; mehr als das Soll zeigt
 * sich nie. Beiträge wachsen nur: Zusammenführen nimmt je Beitragsquelle das Maximum (`mergeContributions`).
 */
export function coopSum(contributions: readonly number[], target: number): number {
  const sum = contributions.reduce((acc, n) => acc + (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0), 0);
  return Math.min(Math.max(1, Math.floor(target)), sum);
}

/** Führt zwei Stände von Beiträgen je Quelle zusammen: je Quelle das Maximum. Kommutativ, idempotent, wächst nur. */
export function mergeContributions(a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) out[key] = Math.max(a[key] ?? 0, b[key] ?? 0);
  return out;
}
