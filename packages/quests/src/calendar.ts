import { TIMED_PREFIX } from './templates';
import type { GoalMatch, QuestDef, QuestReward } from './types';

/*
 * Quest-Kalender (Q7, #1659): Festzeiten als Daten. Eine Festzeit ist nur eine Anzeige („Zeit der Feste“) und bringt für ihren
 * Zeitraum zusätzliche Quests mit. Nichts verfällt: Nach dem Zeitraum verschwindet eine nicht begonnene Quest aus dem Angebot,
 * eine fertige bleibt im Buch. Jahr für Jahr gibt es die Quests neu (Kennung mit Jahr); die Belohnung ist ein fester Stempel.
 * Die Zeiten sind keine amtlichen Ferientermine (die sind je Land verschieden), sondern ruhige, feste Näherungen.
 */

/** Ein Kalendertag als [Jahr, Monat 1–12, Tag]; Ortszeit. */
export type CalendarDay = readonly [year: number, month: number, day: number];

export interface SeasonQuestSpec {
  /** `/^[a-z0-9-]{1,20}$/`, eindeutig in der Festzeit. */
  key: string;
  title: string;
  text: string;
  giver: string;
  goalText: string;
  match: GoalMatch;
  distinct?: 'gameId' | 'topic';
  target: number;
  /** Fester Stempel (reine Anzeige), nie Zufall. */
  reward: Extract<QuestReward, { kind: 'stamp' }>;
}

export interface QuestSeason {
  /** `/^[a-z0-9-]{1,20}$/`. */
  id: string;
  name: string;
  emoji: string;
  text: string;
  /** Erster und letzter Tag (einschließlich) im Jahr `year`; das Ende darf im Folgejahr liegen. */
  range(year: number): { from: CalendarDay; until: CalendarDay };
  quests: readonly SeasonQuestSpec[];
}

/** Ostersonntag nach dem Verfahren von Meeus/Jones/Butcher (gregorianisch). */
export function easterSunday(year: number): CalendarDay {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [year, month, day];
}

/** Verschiebt einen Kalendertag um `days` Tage (auch negativ). */
export function shiftDay([y, m, d]: CalendarDay, days: number): CalendarDay {
  const date = new Date(y, m - 1, d + days);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()];
}

const msOf = ([y, m, d]: CalendarDay): number => new Date(y, m - 1, d).getTime();

/** Zeitfenster einer Festzeit im Jahr `year` in ms (Anfang 0 Uhr des ersten, Ende 23:59:59.999 des letzten Tages). */
export function seasonWindow(season: QuestSeason, year: number): { from: number; until: number } {
  const { from, until } = season.range(year);
  return { from: msOf(from), until: msOf(shiftDay(until, 1)) - 1 };
}

/** Sonntag des ersten Advents im Jahr `year` (der vierte Advent ist der Sonntag vor oder am 24. Dezember). */
export function firstAdvent(year: number): CalendarDay {
  const christmasEve = new Date(year, 11, 24);
  return shiftDay([year, 12, 24], -christmasEve.getDay() - 21);
}

const gans = 'Bäckerin Gans';

export const QUEST_SEASONS: readonly QuestSeason[] = [
  {
    id: 'advent',
    name: 'Adventszeit',
    emoji: '🕯️',
    text: 'Vier Wochen vor dem Weihnachtsfest wird es in Mutschelland gemütlich. Spielt gern zusammen und trinkt dabei etwas Warmes.',
    range: (year) => ({ from: firstAdvent(year), until: [year, 12, 24] }),
    quests: [
      { key: 'spiele', title: 'Lichter im Advent', text: 'Bäckerin Gans backt Plätzchen und freut sich über Besuch am Spieltisch. Spiel in der Adventszeit ein paar Partien, in deinem Tempo.', giver: gans, goalText: 'Spiele 4 Partien zu Ende', match: { kind: 'gameFinished' }, target: 4, reward: { kind: 'stamp', name: 'Adventsstempel' } },
      { key: 'gemeinsam', title: 'Zusammen am Kerzenlicht', text: 'Der Hofnarr mag es, wenn man zu mehreren spielt. Spielt in der Adventszeit gemeinsam an einem Gerät oder über das Netz.', giver: 'Der Hofnarr', goalText: 'Spiele 2 Partien mit anderen Menschen', match: { kind: 'gameFinished', modes: ['hotseat', 'online'] }, target: 2, reward: { kind: 'stamp', name: 'Kerzenstempel' } },
    ],
  },
  {
    id: 'winterfest',
    name: 'Winterfest',
    emoji: '❄️',
    text: 'Von Weihnachten bis zum Dreikönigstag ist Zeit zum Ausruhen und zum gemeinsamen Spielen.',
    range: (year) => ({ from: [year, 12, 25], until: [year + 1, 1, 6] }),
    quests: [
      { key: 'vielfalt', title: 'Zwischen den Jahren', text: 'Imker Igel hat Zeit für etwas Neues. Probiere in diesen Tagen ein paar verschiedene Spiele aus.', giver: 'Imker Igel', goalText: 'Spiele 3 verschiedene Spiele', match: { kind: 'gameFinished' }, distinct: 'gameId', target: 3, reward: { kind: 'stamp', name: 'Winterstempel' } },
    ],
  },
  {
    id: 'ostern',
    name: 'Osterzeit',
    emoji: '🐣',
    text: 'Von Palmsonntag bis Ostermontag steckt Mutschelland voller bunter Eier. Du musst keins suchen, aber spielen darfst du immer.',
    range: (year) => {
      const easter = easterSunday(year);
      return { from: shiftDay(easter, -7), until: shiftDay(easter, 1) };
    },
    quests: [
      { key: 'spiele', title: 'Bunte Eier, bunte Spiele', text: 'Der Ausrufer verkündet das Frühlingsfest. Spiel in der Osterzeit ein paar Partien, in deinem Tempo.', giver: 'Der Ausrufer', goalText: 'Spiele 3 Partien zu Ende', match: { kind: 'gameFinished' }, target: 3, reward: { kind: 'stamp', name: 'Osterstempel' } },
      { key: 'antworten', title: 'Frühlingsklug', text: 'Schreiberin Eule sammelt kluge Antworten wie Frühlingsblumen. Spiel ein Spiel mit eigenem Lernstoff.', giver: 'Schreiberin Eule', goalText: 'Beantworte 10 Fragen richtig', match: { kind: 'answerCorrect' }, target: 10, reward: { kind: 'stamp', name: 'Frühlingsstempel' } },
    ],
  },
  {
    id: 'sommer',
    name: 'Sommerzeit',
    emoji: '☀️',
    text: 'Im Sommer ist viel Zeit zum Spielen, drinnen wie draußen. Das sind keine amtlichen Ferientermine, denn die sind in jedem Land anders.',
    range: (year) => ({ from: [year, 7, 1], until: [year, 8, 31] }),
    quests: [
      { key: 'spiele', title: 'Ein langer Sommerabend', text: 'Müller Dachs sitzt gern abends am Bach. Spiel in der Sommerzeit ein paar Partien, wann immer du magst.', giver: 'Müller Dachs', goalText: 'Spiele 6 Partien zu Ende', match: { kind: 'gameFinished' }, target: 6, reward: { kind: 'stamp', name: 'Sommerstempel' } },
      { key: 'welt', title: 'Draußen in der Welt', text: 'Baumeister Biber baut im Sommer am liebsten. Setze im Klötzchenland Blöcke, so schön du magst.', giver: 'Baumeister Biber', goalText: 'Setze 20 Blöcke im Klötzchenland', match: { kind: 'worldEvent', worldId: 'kloetzchenland', name: 'placed' }, target: 20, reward: { kind: 'stamp', name: 'Strandstempel' } },
    ],
  },
  {
    id: 'ernte',
    name: 'Erntezeit',
    emoji: '🍂',
    text: 'Im Oktober ist Erntezeit: Die Mühle läuft und der Ofen duftet nach frischem Brot.',
    range: (year) => ({ from: [year, 10, 1], until: [year, 10, 31] }),
    quests: [
      { key: 'vielfalt', title: 'Eine bunte Ernte', text: 'Krämerin Fuchs wiegt gern, was zusammenkommt. Probiere im Herbst verschiedene Spiele aus.', giver: 'Krämerin Fuchs', goalText: 'Spiele 4 verschiedene Spiele', match: { kind: 'gameFinished' }, distinct: 'gameId', target: 4, reward: { kind: 'stamp', name: 'Erntestempel' } },
    ],
  },
];

/** Die Quest einer Festzeit für ein Jahr: Kennung `fest:<festzeit>-<jahr>:<schlüssel>`, Fenster = Zeitraum, feste Belohnung. */
export function seasonQuest(season: QuestSeason, year: number, spec: SeasonQuestSpec): QuestDef {
  return {
    id: `${TIMED_PREFIX.season}:${season.id}-${year}:${spec.key}`,
    title: spec.title,
    text: spec.text,
    giver: spec.giver,
    source: 'builtin',
    goals: [{ id: 'ziel', text: spec.goalText, match: structuredClone(spec.match), target: spec.target, ...(spec.distinct ? { distinct: spec.distinct } : {}) }],
    window: seasonWindow(season, year),
    rewards: [{ ...spec.reward }],
  };
}

export interface SeasonSpan {
  season: QuestSeason;
  year: number;
  from: number;
  until: number;
}

/** Alle Festzeiten, die `at` umfassen (meist keine oder eine). */
export function seasonsAt(at: number, seasons: readonly QuestSeason[] = QUEST_SEASONS): SeasonSpan[] {
  const year = new Date(at).getFullYear();
  const out: SeasonSpan[] = [];
  for (const season of seasons) {
    for (const y of [year - 1, year]) {
      const w = seasonWindow(season, y);
      if (at >= w.from && at <= w.until) out.push({ season, year: y, ...w });
    }
  }
  return out;
}

/** Die nächste Festzeit, die nach `at` beginnt (nur zur Anzeige, ohne Zählwerk); `null`, wenn keine in Sicht ist. */
export function nextSeason(at: number, seasons: readonly QuestSeason[] = QUEST_SEASONS): SeasonSpan | null {
  const year = new Date(at).getFullYear();
  let best: SeasonSpan | null = null;
  for (const season of seasons) {
    for (const y of [year, year + 1]) {
      const w = seasonWindow(season, y);
      if (w.from > at && (!best || w.from < best.from)) best = { season, year: y, ...w };
    }
  }
  return best;
}

/** Die Quests aller Festzeiten, die jetzt laufen. */
export function seasonQuests(at: number, seasons: readonly QuestSeason[] = QUEST_SEASONS): QuestDef[] {
  return seasonsAt(at, seasons).flatMap((span) => span.season.quests.map((spec) => seasonQuest(span.season, span.year, spec)));
}

/** Baut eine Festquest aus ihrer ID wieder auf (für Fertige aus früheren Jahren, die im Buch bleiben); sonst `null`. */
export function seasonQuestFromId(id: string, seasons: readonly QuestSeason[] = QUEST_SEASONS): QuestDef | null {
  const m = /^fest:([a-z0-9]+(?:-[a-z0-9]+)*)-(\d{4}):([a-z0-9-]+)$/.exec(id);
  if (!m) return null;
  const season = seasons.find((s) => s.id === m[1]);
  const spec = season?.quests.find((q) => q.key === m[3]);
  return season && spec ? seasonQuest(season, Number(m[2]), spec) : null;
}
