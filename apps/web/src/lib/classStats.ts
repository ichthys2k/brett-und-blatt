import type { ProgressPayload } from './classLearning';

/*
 * Klassensicht des Lernstands (#1176, H8b): rechnet die Stände, die die Leitung ohnehin entschlüsseln darf (Einwilligung je Mitglied,
 * Ende-zu-Ende verschlüsselt, `loadMemberProgress`), zu einer Übersicht über die ganze Klasse zusammen. Es entstehen keine neuen Daten
 * und nichts geht an den Server; gerechnet wird nur im Browser der Leitung.
 */

export interface ClassPackStats {
  /** Kennung des Klassenpakets. */
  id: string;
  /** Mitglieder, die dieses Paket übernommen haben und deren Stand bekannt ist. */
  members: number;
  /** Anteil gelernter Karten über alle diese Mitglieder, 0–100. */
  learnedPercent: number;
  /** Fällige Karten im Mittel je Mitglied (gerundet). */
  dueAverage: number;
  /** Antworten der letzten sieben Tage insgesamt. */
  answers7: number;
  /** Mitglieder mit Antworten in den letzten sieben Tagen. */
  active: number;
}

export interface ClassWeakCard {
  packId: string;
  /** Notiz-Kennung (guid) der Karte. */
  guid: string;
  /** Wie viele Mitglieder die Karte schon vergessen haben. */
  kids: number;
  /** Wie oft insgesamt vergessen. */
  lapses: number;
}

export interface ClassStats {
  /** Mitglieder mit lesbarem Stand. */
  members: number;
  packs: ClassPackStats[];
  /** Schwerste Karten der Klasse: erst nach Zahl der Mitglieder, dann nach Vergessen. */
  weak: ClassWeakCard[];
}

/** Karten, die nur ein Mitglied vergessen hat, zeigt die Klassensicht nicht (sonst wäre es wieder der Stand eines einzelnen Kindes). */
export const WEAK_MIN_KIDS = 2;

export function classStats(payloads: readonly (ProgressPayload | null | undefined)[], limit = 10): ClassStats {
  const states = payloads.filter((p): p is ProgressPayload => !!p);
  const packs = new Map<string, { members: number; cards: number; learned: number; due: number; answers7: number; active: number }>();
  const weak = new Map<string, ClassWeakCard>();
  for (const state of states) {
    for (const p of state.packs) {
      const sum = packs.get(p.id) ?? { members: 0, cards: 0, learned: 0, due: 0, answers7: 0, active: 0 };
      sum.members += 1;
      sum.cards += p.cards;
      sum.learned += p.learned;
      sum.due += p.due;
      sum.answers7 += p.answers7;
      if (p.answers7 > 0) sum.active += 1;
      packs.set(p.id, sum);
      for (const [guid, , , lapses] of p.weak) {
        if (lapses <= 0) continue;
        const key = `${p.id}:${guid}`;
        const card = weak.get(key) ?? { packId: p.id, guid, kids: 0, lapses: 0 };
        card.kids += 1;
        card.lapses += lapses;
        weak.set(key, card);
      }
    }
  }
  return {
    members: states.length,
    packs: [...packs.entries()].map(([id, s]) => ({ id, members: s.members, learnedPercent: s.cards > 0 ? Math.round((s.learned / s.cards) * 100) : 0, dueAverage: Math.round(s.due / s.members), answers7: s.answers7, active: s.active })),
    weak: [...weak.values()].filter((c) => c.kids >= WEAK_MIN_KIDS).sort((a, b) => b.kids - a.kids || b.lapses - a.lapses).slice(0, limit),
  };
}

/** Stand einer Klassenaufgabe über alle Mitglieder mit Zustimmung (#1902). */
export interface ClassTaskStats {
  id: string;
  /** Mitglieder, die zur Aufgabe etwas gemeldet haben. */
  members: number;
  /** Davon mit erreichtem Ziel (nur bei Aufgaben mit Anzahl). */
  reached: number;
  /** Richtige Antworten im Mittel je Mitglied (gerundet). */
  average: number;
  /** Mitglieder mit mindestens einer richtigen Antwort. */
  started: number;
}

export function classTaskStats(payloads: readonly (ProgressPayload | null | undefined)[], tasks: readonly { id: string; count?: number }[]): ClassTaskStats[] {
  const states = payloads.filter((p): p is ProgressPayload => !!p);
  return tasks.map((task) => {
    const answers = states.flatMap((s) => s.tasks?.filter(([id]) => id === task.id).map(([, n]) => n) ?? []);
    const sum = answers.reduce((a, b) => a + b, 0);
    return {
      id: task.id,
      members: answers.length,
      reached: task.count ? answers.filter((n) => n >= task.count!).length : 0,
      average: answers.length ? Math.round(sum / answers.length) : 0,
      started: answers.filter((n) => n > 0).length,
    };
  });
}

/** Fehlerart der Klasse (#1902): Kennung, Summe der Fehler und Zahl der Kinder, bei denen sie vorkam. */
export interface ClassTrapStats {
  rule: string;
  total: number;
  kids: number;
}

/** Die häufigsten Fehlerarten über alle Mitglieder mit Zustimmung, nach Anzahl der Kinder und Summe. */
export function classTrapStats(payloads: readonly (ProgressPayload | null | undefined)[], limit = 5): ClassTrapStats[] {
  const map = new Map<string, ClassTrapStats>();
  for (const p of payloads) {
    for (const [rule, n] of p?.traps ?? []) {
      if (typeof rule !== 'string' || !Number.isFinite(n) || n <= 0) continue;
      const e = map.get(rule) ?? { rule, total: 0, kids: 0 };
      e.total += n;
      e.kids += 1;
      map.set(rule, e);
    }
  }
  return [...map.values()].sort((a, b) => b.kids - a.kids || b.total - a.total || a.rule.localeCompare(b.rule)).slice(0, limit);
}

/** Ein Kind im Überblick (#1902): Antworten der letzten 7 Tage, erreichte Aufgabenziele und seine häufigsten Fehlerarten. */
export interface ClassKidStats {
  name: string;
  answers7: number;
  /** Aufgaben mit Ziel, die das Kind erreicht hat, und alle Aufgaben mit Ziel. */
  goalsReached: number;
  goalsTotal: number;
  /** Höchstens `limit` Fehlerarten, die häufigste zuerst: [Kennung, Anzahl]. */
  traps: [string, number][];
}

/** Überblick je Kind, nach Namen sortiert; Kinder ohne Meldung stehen mit Nullen darin, damit die Leitung sieht, wer fehlt. */
export function classKidStats(members: readonly { name: string; data: ProgressPayload | null | undefined }[], tasks: readonly { id: string; count?: number }[], limit = 3): ClassKidStats[] {
  const goals = tasks.filter((t): t is { id: string; count: number } => typeof t.count === 'number' && t.count > 0);
  return [...members]
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map(({ name, data }) => ({
      name,
      answers7: (data?.packs ?? []).reduce((sum, p) => sum + (Number.isFinite(p.answers7) ? p.answers7 : 0), 0),
      goalsReached: goals.filter((g) => (data?.tasks ?? []).some(([id, n]) => id === g.id && n >= g.count)).length,
      goalsTotal: goals.length,
      traps: (data?.traps ?? [])
        .filter(([rule, n]) => typeof rule === 'string' && Number.isFinite(n) && n > 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limit),
    }));
}
