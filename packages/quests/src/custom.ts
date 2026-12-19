import { b64, unb64 } from './lock';
import { pressureWords } from './contract';
import type { GoalMatch, QuestDef, QuestReward } from './types';

/*
 * Eigene Quests aus Vorlagen (Q6, #1658): Lehrkräfte, Eltern und Kinder wählen eine Vorlage (Ziel), ein Soll, einen Titel und eine
 * Belohnung aus einer festen Liste. Reine Logik: Prüfung, Umwandlung in eine `QuestDef`, Teilen als kurzer Text (`1q~…`).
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

export interface CustomTemplate {
  id: string;
  /** Vorschlag für den Titel. */
  title: string;
  /** Zieltext je Soll: [bei 1, sonst], `{n}` steht für das Soll. */
  goalText: readonly [one: string, many: string];
  match: GoalMatch;
  distinct?: 'gameId' | 'topic';
  min: number;
  max: number;
  /** Vorgeschlagenes Soll. */
  suggest: number;
  /** Braucht Spielen an einem Gerät oder Lernstoff: Hinweis für die Oberfläche. */
  hint?: string;
}

/** Die Vorlagen: nur Ereignisse, die es schon gibt; nichts zählt Zeit, Tage oder Fehler. */
export const CUSTOM_TEMPLATES: readonly CustomTemplate[] = [
  { id: 'partien', title: 'Spielt eine Runde', goalText: ['Spiele {n} Partie zu Ende', 'Spiele {n} Partien zu Ende'], match: { kind: 'gameFinished' }, min: 1, max: 50, suggest: 3 },
  { id: 'siege', title: 'Gut gespielt', goalText: ['Gewinne {n} Partie', 'Gewinne {n} Partien'], match: { kind: 'gameFinished', outcome: 'win' }, min: 1, max: 30, suggest: 2 },
  { id: 'vielfalt', title: 'Mal etwas anderes', goalText: ['Spiele {n} verschiedene Spiele', 'Spiele {n} verschiedene Spiele'], match: { kind: 'gameFinished' }, distinct: 'gameId', min: 2, max: 20, suggest: 3 },
  { id: 'gemeinsam', title: 'Gemeinsam am Tisch', goalText: ['Spiele {n} Partie mit anderen Menschen', 'Spiele {n} Partien mit anderen Menschen'], match: { kind: 'gameFinished', modes: ['hotseat', 'online'] }, min: 1, max: 30, suggest: 2 },
  { id: 'antworten', title: 'Kluge Antworten', goalText: ['Beantworte {n} Frage richtig', 'Beantworte {n} Fragen richtig'], match: { kind: 'answerCorrect' }, min: 1, max: 500, suggest: 20, hint: 'Zählt in Spielen mit eigenem Lernstoff.' },
  { id: 'themen', title: 'Neue Themen', goalText: ['Beantworte Fragen aus {n} Thema richtig', 'Beantworte Fragen aus {n} verschiedenen Themen richtig'], match: { kind: 'answerCorrect' }, distinct: 'topic', min: 1, max: 30, suggest: 3, hint: 'Zählt in Spielen mit eigenem Lernstoff.' },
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

export type CustomReward = { kind: 'stamp'; name: string } | { kind: 'backzeit'; minutes: number };

export interface CustomQuest {
  v: 1;
  /** Kleinbuchstaben, Ziffern, `-`, 3 bis 24 Zeichen. */
  id: string;
  /** Kennung der Vorlage (`CUSTOM_TEMPLATES`). */
  tpl: string;
  /** Soll (bei einer gemeinsamen Quest: das Soll der ganzen Gruppe). */
  n: number;
  title: string;
  text?: string;
  by: CustomAuthor;
  /** Name nach „von“ (z. B. „Frau Meier“), freiwillig. */
  from?: string;
  reward?: CustomReward;
  /** Gemeinsames Ziel: Klasse (nur von der Lehrkraft) oder Familie (nur von zu Hause). */
  coop?: CustomCoop;
}

export const customTemplate = (id: string): CustomTemplate | undefined => CUSTOM_TEMPLATES.find((t) => t.id === id) ?? HOME_TEMPLATES.find((t) => t.id === id);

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

/** Findet das Problem einer eigenen Quest (für die Oberfläche in Worten), sonst `null`. */
export function customProblem(q: CustomQuest): string | null {
  if (!q || typeof q !== 'object' || q.v !== 1) return 'Unbekannte Fassung.';
  if (typeof q.id !== 'string' || !CUSTOM_ID.test(q.id)) return 'Ungültige Kennung.';
  const tpl = typeof q.tpl === 'string' ? customTemplate(q.tpl) : undefined;
  if (!tpl) return 'Diese Vorlage gibt es nicht.';
  if (HOME_TEMPLATES.includes(tpl) && q.by !== 'family') return 'Diese Vorlage gibt es nur für Quests von zu Hause.';
  if (!Number.isInteger(q.n) || q.n < tpl.min || q.n > Math.min(tpl.max, CUSTOM_TARGET_MAX)) return `Das Soll liegt zwischen ${tpl.min} und ${tpl.max}.`;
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

/** Die Quest-Definition zu einer eigenen Quest; `idPrefix` trennt gemeinsame Quests einer Klasse (`koop:<Klasse>`) von lokalen (`eigen`). */
export function customQuestDef(q: CustomQuest, idPrefix = 'eigen'): QuestDef {
  const tpl = customTemplate(q.tpl)!;
  const label = customLabel(q);
  const rewards: QuestReward[] | undefined = q.reward ? [q.reward.kind === 'stamp' ? { kind: 'stamp', name: q.reward.name } : { kind: 'backzeit', minutes: q.reward.minutes }] : undefined;
  return {
    id: `${idPrefix}:${q.id}`,
    title: q.title,
    text: q.text ?? '',
    giver: label,
    source: 'custom',
    ...(q.by === 'child' ? {} : { binding: { by: q.by === 'teacher' ? ('teacher' as const) : ('family' as const), label } }),
    goals: [{ id: 'ziel', text: tpl.goalText[q.n === 1 ? 0 : 1].replace('{n}', String(q.n)), match: structuredClone(tpl.match), target: q.n, ...(tpl.distinct ? { distinct: tpl.distinct } : {}) }],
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
  if (def.goals.length !== 1) return 'genau ein Ziel';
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
  if (q.coop === 'class') return 'Gemeinsame Quests der Klasse gibt die Lehrkraft über die Klasse weiter.';
  return null;
}

/** Die Quest als kurzer Text für Link und QR-Code (`1q~…`); `null`, wenn sie ungültig, nicht teilbar oder zu lang ist. `forClass`: für die Klasse (Leitung gibt sie über den Server weiter). */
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
  const code = `1q~${b64(JSON.stringify(compact))}`;
  return code.length <= CUSTOM_ENCODED_MAX ? code : null;
}

/** Liest den Text eines Links; `null` bei Kaputtem, Unbekanntem oder Unzulässigem (alles geht durch `customProblem`). */
export function decodeCustomQuest(code: string): CustomQuest | null {
  if (typeof code !== 'string' || code.length > CUSTOM_ENCODED_MAX || !code.startsWith('1q~')) return null;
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
    const q: CustomQuest = { v: 1, id: o.i, tpl: o.p, n: o.n, title: o.t, ...(o.x ? { text: o.x as string } : {}), by, ...(o.f ? { from: o.f as string } : {}), ...(reward ? { reward } : {}), ...(coop ? { coop } : {}) };
    return customProblem(q) === null && (q.coop === 'class' || customShareProblem(q) === null) ? q : null;
  } catch {
    return null;
  }
}

/** Passt der Text noch sicher in einen QR-Code? (Alles unter `CUSTOM_ENCODED_MAX` ist gut lesbar.) */
export const customFitsQr = (encoded: string): boolean => encoded.length <= CUSTOM_ENCODED_MAX;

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
