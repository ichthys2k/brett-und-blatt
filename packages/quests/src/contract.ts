import { ID_PATTERN } from './merge';
import { chainProblem, type LockChain } from './lock';
import type { QuestDef } from './types';

/** Wörter, die Druck machen und in Quest-Texten nichts verloren haben (Kleinschreibung, Teilstring). */
export const PRESSURE_WORDS = ['nur noch', 'verlierst', 'verpasst', 'letzte chance', 'beeil', 'verfällt', 'verfaellt', 'countdown', 'zeit läuft', 'tickt', 'abgelaufen', 'game over', 'versagt'] as const;

/** Findet Druckwörter in einem Text. */
export function pressureWords(text: string): string[] {
  const t = text.toLowerCase();
  return PRESSURE_WORDS.filter((w) => t.includes(w));
}

function fail(message: string): never {
  throw new Error(message);
}

/** Eine Bewohner-Quest (Welten-Ausbau 3.G): eingebaut, ein Ziel meldet `npc:<bewohner>…` aus einer Welt. */
export function isResidentQuest(def: Pick<QuestDef, 'source' | 'goals'>): boolean {
  return def.source === 'builtin' && def.goals.some((g) => g.match.kind === 'worldEvent' && g.match.name.startsWith('npc:'));
}

/** Höchstens so viele Minuten Backzeit gibt eine Bewohner-Quest (die Tagesration deckelt ohnehin). */
export const RESIDENT_BACKZEIT_MAX = 15;

/**
 * Was für Belohnungen einer Bewohner-Quest gilt, oder `null`: nur vorhandene Währungen (Backzeit, Laden-Teil, Stempel), vorher
 * festgelegt (nie Zufall, keine Wahrscheinlichkeiten), entweder eine feste Stempel-Belohnung oder die Wahl aus drei
 * verschiedenen Arten (Backzeit, Teil, Stempel).
 */
export function residentRewardProblem(def: QuestDef): string | null {
  const rewards = def.rewards ?? [];
  if (rewards.length === 0) return null;
  for (const r of rewards) {
    if (r.kind === 'backzeit' && r.minutes > RESIDENT_BACKZEIT_MAX) return `Backzeit ${r.minutes} Minuten (höchstens ${RESIDENT_BACKZEIT_MAX})`;
    if (r.kind === 'stamp' && (r.name.trim().length === 0 || r.name.length > 40)) return 'Stempelname leer oder länger als 40 Zeichen';
  }
  if (!def.rewardChoice) return rewards.length === 1 && rewards[0]!.kind === 'stamp' ? null : 'ohne Wahl nur ein Stempel';
  if (rewards.length !== 3) return `Wahl mit ${rewards.length} statt 3 Belohnungen`;
  const kinds = new Set(rewards.map((r) => r.kind));
  if (kinds.size !== 3) return 'die Wahl braucht drei verschiedene Arten (Backzeit, Teil, Stempel)';
  return null;
}

/** Alle Quest-Texte mit Fundort, für die Druckprüfung. */
function textsOf(def: QuestDef): { where: string; text: string }[] {
  return [
    { where: `${def.id}.title`, text: def.title },
    { where: `${def.id}.text`, text: def.text },
    ...def.goals.map((g) => ({ where: `${def.id}.${g.id}.text`, text: g.text })),
  ];
}

/** Gibt die Quest-ID zurück, die in einem Kreis von `requires` liegt, sonst `null`. */
function findCycle(defs: readonly QuestDef[]): string | null {
  const byId = new Map(defs.map((d) => [d.id, d]));
  const state = new Map<string, 1 | 2>(); // 1 = auf dem Weg, 2 = fertig
  const visit = (id: string): string | null => {
    const s = state.get(id);
    if (s === 2) return null;
    if (s === 1) return id;
    state.set(id, 1);
    for (const r of byId.get(id)?.requires ?? []) {
      if (!byId.has(r)) continue;
      const hit = visit(r);
      if (hit) return hit;
    }
    state.set(id, 2);
    return null;
  };
  for (const d of defs) {
    const hit = visit(d.id);
    if (hit) return hit;
  }
  return null;
}

/**
 * Vertragsprüfungen für eine Liste von Quests (Leitplanken aus `docs/spiele/quests.md`).
 * Ausführen mit `for (const check of questContractChecks(defs)) it(check.name, check.run)`.
 */
export function questContractChecks(defs: readonly QuestDef[]): { name: string; run: () => void }[] {
  return [
    {
      name: 'Quest-IDs sind gültig und eindeutig',
      run() {
        const seen = new Set<string>();
        for (const d of defs) {
          if (!ID_PATTERN.test(d.id)) fail(`Ungültige Quest-ID „${d.id}“`);
          if (seen.has(d.id)) fail(`Doppelte Quest-ID „${d.id}“`);
          seen.add(d.id);
        }
      },
    },
    {
      name: 'Jede Quest hat mindestens ein Ziel',
      run() {
        for (const d of defs) if (d.goals.length === 0) fail(`Quest „${d.id}“ hat keine Ziele`);
      },
    },
    {
      name: 'Ziel-IDs sind gültig und je Quest eindeutig',
      run() {
        for (const d of defs) {
          const seen = new Set<string>();
          for (const g of d.goals) {
            if (!ID_PATTERN.test(g.id)) fail(`Quest „${d.id}“: ungültige Ziel-ID „${g.id}“`);
            if (seen.has(g.id)) fail(`Quest „${d.id}“: doppelte Ziel-ID „${g.id}“`);
            seen.add(g.id);
          }
        }
      },
    },
    {
      name: 'Jedes Ziel hat ein Soll von mindestens 1',
      run() {
        for (const d of defs) {
          for (const g of d.goals) {
            if (!Number.isInteger(g.target) || g.target < 1) fail(`Quest „${d.id}“, Ziel „${g.id}“: target ${g.target} < 1`);
          }
        }
      },
    },
    {
      name: 'distinct passt zur Art des Ziels (Spiele bei gameFinished, Themen bei answerCorrect)',
      run() {
        for (const d of defs) {
          for (const g of d.goals) {
            if (g.distinct === 'gameId' && g.match.kind !== 'gameFinished') fail(`Quest „${d.id}“, Ziel „${g.id}“: distinct gameId nur bei gameFinished`);
            if (g.distinct === 'topic' && g.match.kind !== 'answerCorrect') fail(`Quest „${d.id}“, Ziel „${g.id}“: distinct topic nur bei answerCorrect`);
          }
        }
      },
    },
    {
      name: 'requires nennt nur bekannte andere Quests',
      run() {
        const ids = new Set(defs.map((d) => d.id));
        for (const d of defs) {
          for (const r of d.requires ?? []) {
            if (r === d.id) fail(`Quest „${d.id}“ verlangt sich selbst`);
            if (!ids.has(r)) fail(`Quest „${d.id}“ verlangt unbekannte Quest „${r}“`);
          }
        }
      },
    },
    {
      name: 'requires bildet keinen Kreis',
      run() {
        const hit = findCycle(defs);
        if (hit) fail(`Kreis in requires bei Quest „${hit}“`);
      },
    },
    {
      name: 'rewardChoice nur mit 2 bis 3 Belohnungen',
      run() {
        for (const d of defs) {
          if (!d.rewardChoice) continue;
          const n = d.rewards?.length ?? 0;
          if (n < 2 || n > 3) fail(`Quest „${d.id}“: rewardChoice mit ${n} Belohnungen (erlaubt 2–3)`);
        }
      },
    },
    {
      name: 'Ohne rewardChoice höchstens eine Belohnung',
      run() {
        for (const d of defs) {
          if (!d.rewardChoice && (d.rewards?.length ?? 0) > 1 && d.source === 'builtin') fail(`Quest „${d.id}“: mehrere Belohnungen ohne rewardChoice`);
        }
      },
    },
    {
      name: 'Backzeit liegt zwischen 1 und 60 Minuten',
      run() {
        for (const d of defs) {
          for (const r of d.rewards ?? []) {
            if (r.kind === 'backzeit' && (!Number.isInteger(r.minutes) || r.minutes < 1 || r.minutes > 60)) {
              fail(`Quest „${d.id}“: Backzeit ${r.minutes} Minuten (erlaubt 1–60)`);
            }
          }
        }
      },
    },
    {
      name: 'Bewohner-Quests belohnen nur mit festen Auswahlen aus vorhandenen Währungen',
      run() {
        for (const d of defs) {
          if (!isResidentQuest(d)) continue;
          const problem = residentRewardProblem(d);
          if (problem) fail(`Quest „${d.id}“: ${problem}`);
        }
      },
    },
    {
      name: 'Texte machen keinen Druck',
      run() {
        for (const d of defs) {
          for (const { where, text } of textsOf(d)) {
            const hits = pressureWords(text);
            if (hits.length > 0) fail(`${where}: Druckwort „${hits[0]}“`);
          }
        }
      },
    },
  ];
}

/** Alle Texte einer Rätselkette mit Fundort (Titel, Szenen, Aufgaben), für die Druckprüfung. */
function chainTexts(chain: LockChain): { where: string; text: string }[] {
  return [
    { where: `${chain.id}.title`, text: chain.title },
    { where: `${chain.id}.text`, text: chain.text ?? '' },
    ...chain.locks.flatMap((lock, i) => [
      { where: `${chain.id}.schloss${i + 1}.title`, text: lock.title },
      { where: `${chain.id}.schloss${i + 1}.text`, text: lock.text ?? '' },
      ...lock.tasks.map((task, j) => ({ where: `${chain.id}.schloss${i + 1}.aufgabe${j + 1}`, text: task.prompt })),
    ]),
  ];
}

/**
 * Vertragsprüfungen für Rätselketten (#1770): gültig, eindeutige IDs, keine Drucktexte (kein Zeitdruck, keine Strafen),
 * kein Feld für Fehlversuche. Ausführen mit `for (const check of chainContractChecks(chains)) it(check.name, check.run)`.
 */
export function chainContractChecks(chains: readonly LockChain[]): { name: string; run: () => void }[] {
  return [
    {
      name: 'Ketten sind gültig und eindeutig',
      run() {
        const seen = new Set<string>();
        for (const c of chains) {
          const problem = chainProblem(c);
          if (problem) fail(`Kette „${c.id}“: ${problem}`);
          if (seen.has(c.id)) fail(`Doppelte Kette „${c.id}“`);
          seen.add(c.id);
        }
      },
    },
    {
      name: 'Ketten machen keinen Druck',
      run() {
        for (const c of chains) {
          for (const { where, text } of chainTexts(c)) {
            const hits = pressureWords(text);
            if (hits.length > 0) fail(`${where}: Druckwort „${hits[0]}“`);
          }
        }
      },
    },
  ];
}
