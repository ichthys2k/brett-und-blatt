import { ID_PATTERN } from './merge';
import { chainProblem, type LockChain } from './lock';
import { QUEST_SEASONS, easterSunday, firstAdvent, nextSeason, seasonQuest, seasonQuestFromId, seasonQuests, seasonsAt, seasonWindow, type QuestSeason } from './calendar';
import { QUEST_TEMPLATES, TIMED_BACKZEIT_MAX, dayKey, isTimedQuest, periodKey, periodWindow, templateQuest, templateQuestFromId, timedOffers, type QuestTemplate, type RngFactory } from './templates';
import { HOME_QUEST_PREFIX } from './home';
import { customDefProblem, customProblem, customShareProblem, customQuestDef, decodeCustomQuest, encodeCustomQuest, type CustomQuest } from './custom';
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
      name: 'Eigene Quests belohnen nur mit einem festen Stempel oder wenig Backzeit, Kinder nur mit Stempeln',
      run() {
        for (const d of defs) {
          if (d.source !== 'custom' && d.source !== 'family') continue;
          const problem = customDefProblem(d) ?? (d.source === 'family' && !(d.binding?.by === 'family' && d.id.startsWith(`${HOME_QUEST_PREFIX}:`)) ? 'Quests von zu Hause sind von den Eltern gekennzeichnet und heißen heim:…' : null);
          if (problem) fail(`Quest „${d.id}“: ${problem}`);
        }
      },
    },
    {
      name: 'Tages-, Wochen- und Festquests haben ein Fenster und belohnen nur fest mit einem Stempel oder wenig Backzeit',
      run() {
        for (const d of defs) {
          if (!isTimedQuest(d)) continue;
          const w = d.window;
          if (!w || w.from === undefined || w.until === undefined || w.from >= w.until) fail(`Quest „${d.id}“: braucht ein Fenster mit Anfang und Ende`);
          if (d.rewardChoice) fail(`Quest „${d.id}“: keine Wahl bei zeitgebundenen Quests`);
          const rewards = d.rewards ?? [];
          if (rewards.length > 1) fail(`Quest „${d.id}“: höchstens eine feste Belohnung`);
          for (const r of rewards) {
            if (r.kind === 'figurePart') fail(`Quest „${d.id}“: Teile der Spielfigur gibt es nur aus einmaligen Quests`);
            if (r.kind === 'backzeit' && r.minutes > TIMED_BACKZEIT_MAX) fail(`Quest „${d.id}“: Backzeit ${r.minutes} Minuten (höchstens ${TIMED_BACKZEIT_MAX})`);
            if (r.kind === 'stamp' && (r.name.trim().length === 0 || r.name.length > 40)) fail(`Quest „${d.id}“: Stempelname leer oder länger als 40 Zeichen`);
          }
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

const TEMPLATE_ID = /^[a-z0-9-]{1,24}$/;

/**
 * Vertragsprüfungen für Vorlagen und Kalender (Q7, #1659): gültige Kennungen und Ziele, keine Drucktexte, deterministisch aus Pass-Kennung
 * und Datum, an jedem Tag genau eine ausstehende Quest ohne Verlust und ohne Streak, Festzeiten mit gültigen Zeiträumen und Quests, die
 * selbst die Prüfungen von `questContractChecks` bestehen. `rng` ist die Seed-Funktion der Engine (`Rng.fromSeed`).
 * Ausführen mit `for (const check of templateContractChecks(rng)) it(check.name, check.run)`.
 */
export function templateContractChecks(rng: RngFactory, templates: readonly QuestTemplate[] = QUEST_TEMPLATES, seasons: readonly QuestSeason[] = QUEST_SEASONS): { name: string; run: () => void }[] {
  const start = new Date(2026, 0, 1).getTime();
  const days = Array.from({ length: 800 }, (_, i) => new Date(2026, 0, 1 + i, 12).getTime());
  const generated = (): QuestDef[] => {
    const out: QuestDef[] = [];
    for (const seed of ['pass-a', 'pass-b']) {
      for (const at of days.slice(0, 400)) {
        for (const scope of ['day', 'week'] as const) out.push(...timedOffers(templates, scope, seed, at, rng, {}));
      }
    }
    return out;
  };
  return [
    {
      name: 'Vorlagen: gültige Kennungen, Ziele und Werte',
      run() {
        const seen = new Set<string>();
        for (const t of templates) {
          if (!TEMPLATE_ID.test(t.id)) fail(`Vorlage „${t.id}“: ungültige Kennung`);
          if (seen.has(`${t.scope}/${t.id}`)) fail(`Vorlage „${t.scope}/${t.id}“ doppelt`);
          seen.add(`${t.scope}/${t.id}`);
          if (t.targets.length === 0) fail(`Vorlage „${t.id}“: keine Soll-Werte`);
          t.targets.forEach((n, i) => {
            if (!Number.isInteger(n) || n < 1) fail(`Vorlage „${t.id}“: Soll ${n} < 1`);
            if (i > 0 && n <= t.targets[i - 1]!) fail(`Vorlage „${t.id}“: Soll-Werte müssen aufsteigen`);
          });
          if (!t.goalText[0].includes('{n}') || !t.goalText[1].includes('{n}')) fail(`Vorlage „${t.id}“: Zieltext braucht {n}`);
        }
        for (const scope of ['day', 'week'] as const) if (templates.filter((t) => t.scope === scope).length < 3) fail(`Zu wenige Vorlagen für ${scope}`);
      },
    },
    {
      name: 'Erzeugte Tages- und Wochenquests bestehen die Quest-Prüfungen und machen keinen Druck',
      run() {
        const defs = generated();
        const unique = [...new Map(defs.map((d) => [d.id, d])).values()];
        for (const check of questContractChecks(unique)) check.run();
        for (const t of templates) for (const text of [t.title, t.text, ...t.goalText]) if (pressureWords(text).length > 0) fail(`Vorlage „${t.id}“: Druckwort in „${text}“`);
      },
    },
    {
      name: 'Die Auswahl ist deterministisch aus Pass-Kennung und Datum (kein Math.random)',
      run() {
        const original = Math.random;
        Math.random = () => fail('Math.random verwendet');
        try {
          const a = generated();
          const b = generated();
          if (JSON.stringify(a) !== JSON.stringify(b)) fail('Zwei Läufe mit gleichem Seed ergeben verschiedene Quests');
        } finally {
          Math.random = original;
        }
        const same = days.slice(0, 40).filter((at) => timedOffers(templates, 'day', 'pass-a', at, rng, {})[0]!.id === timedOffers(templates, 'day', 'pass-b', at, rng, {})[0]!.id);
        if (same.length === 40) fail('Verschiedene Pässe bekommen immer dieselbe Quest');
      },
    },
    {
      name: 'Jeden Tag gibt es eine ausstehende Quest, ohne Verlust und ohne Streak',
      run() {
        for (const at of days.slice(0, 200)) {
          for (const scope of ['day', 'week'] as const) {
            const offers = timedOffers(templates, scope, 'pass-a', at, rng, {});
            if (offers.length !== 1) fail(`${dayKey(at)}: ohne Fertige genau ein Angebot erwartet`);
            const w = offers[0]!.window!;
            if (at < w.from! || at > w.until!) fail(`${offers[0]!.id}: Fenster passt nicht zum Tag`);
            // Ist alles Bisherige geschafft, kommt die nächste Quest; Gestriges ist weder fällig noch Voraussetzung.
            const done: Record<string, number> = {};
            const pool = templates.filter((t) => t.scope === scope).length;
            let rounds = 0;
            for (; rounds <= pool; rounds++) {
              const open = timedOffers(templates, scope, 'pass-a', at, rng, done).filter((d) => done[d.id] === undefined);
              if (open.length > 1) fail('Mehr als eine ausstehende Quest');
              if (open.length === 0) break;
              done[open[0]!.id] = at;
            }
            if (rounds !== pool) fail(`Nach ${rounds} statt ${pool} Quests ist nichts mehr ausstehend`);
          }
        }
        // Versäumte Tage ändern nichts: Das Angebot von heute hängt nicht vom Stand gestriger Quests ab.
        const today = days[10]!;
        const base = timedOffers(templates, 'day', 'pass-a', today, rng, {}).map((d) => d.id);
        const withOld = timedOffers(templates, 'day', 'pass-a', today, rng, { 'tag:2026-01-05:partie': 1 }).map((d) => d.id);
        if (JSON.stringify(base) !== JSON.stringify(withOld)) fail('Frühere Quests verändern das Angebot von heute');
      },
    },
    {
      name: 'Tages- und Wochenquests lassen sich aus ihrer ID wieder aufbauen (Fertige bleiben im Buch)',
      run() {
        for (const scope of ['day', 'week'] as const) {
          for (const at of days.slice(0, 100)) {
            const def = timedOffers(templates, scope, 'pass-b', at, rng, {})[0]!;
            if (JSON.stringify(templateQuestFromId(def.id, templates, 'pass-b', rng)) !== JSON.stringify(def)) fail(`${def.id}: Wiederaufbau ergibt eine andere Quest`);
          }
        }
        const key = periodKey('day', days[3]!);
        if (!periodWindow('day', key) || periodWindow('day', '2026-13-40')) fail('Tagesfenster falsch');
        if (templateQuest(templates[0]!, 'unsinn', 'x', rng) !== null) fail('Ungültiger Schlüssel muss abgelehnt werden');
      },
    },
    {
      name: 'Festzeiten: gültige Zeiträume, Kennungen, feste Stempel und keine Druckwörter',
      run() {
        const ids = new Set<string>();
        for (const s of seasons) {
          if (!TEMPLATE_ID.test(s.id) || ids.has(s.id)) fail(`Festzeit „${s.id}“: Kennung ungültig oder doppelt`);
          ids.add(s.id);
          if (s.quests.length === 0) fail(`Festzeit „${s.id}“ ohne Quests`);
          for (const text of [s.name, s.text]) if (pressureWords(text).length > 0) fail(`Festzeit „${s.id}“: Druckwort`);
          for (let year = 2024; year <= 2040; year++) {
            const w = seasonWindow(s, year);
            if (!(w.from < w.until)) fail(`Festzeit „${s.id}“ ${year}: Ende vor Anfang`);
            const days = (w.until - w.from) / 86_400_000;
            if (days < 3 || days > 70) fail(`Festzeit „${s.id}“ ${year}: Länge ${Math.round(days)} Tage unplausibel`);
          }
          const keys = new Set<string>();
          for (const q of s.quests) {
            if (!TEMPLATE_ID.test(q.key) || keys.has(q.key)) fail(`Festzeit „${s.id}“: Quest-Schlüssel „${q.key}“ ungültig oder doppelt`);
            keys.add(q.key);
            if (q.reward.kind !== 'stamp') fail(`Festzeit „${s.id}“: nur Stempel`);
            const def = seasonQuest(s, 2026, q);
            if (JSON.stringify(seasonQuestFromId(def.id, seasons)) !== JSON.stringify(def)) fail(`${def.id}: nicht wieder aufbaubar`);
          }
        }
        const all = seasons.flatMap((s) => s.quests.map((q) => seasonQuest(s, 2026, q)));
        for (const check of questContractChecks(all)) check.run();
      },
    },
    {
      name: 'Festzeiten sind nur Anzeige und zusätzliche Quests im Zeitraum',
      run() {
        for (const s of seasons) {
          const w = seasonWindow(s, 2026);
          const inside = seasonQuests(w.from + 1000, seasons).filter((d) => d.id.startsWith(`fest:${s.id}-2026:`));
          if (inside.length !== s.quests.length) fail(`Festzeit „${s.id}“: im Zeitraum fehlen Quests`);
          const after = seasonQuests(w.until + 1000, seasons).filter((d) => d.id.startsWith(`fest:${s.id}-2026:`));
          if (after.length > 0) fail(`Festzeit „${s.id}“: nach dem Zeitraum darf nichts mehr angeboten werden`);
          if (!seasonsAt(w.from, seasons).some((x) => x.season.id === s.id)) fail(`Festzeit „${s.id}“: Anfang nicht erkannt`);
        }
        if (nextSeason(start, seasons) === null) fail('Es sollte immer eine nächste Festzeit geben');
        const [, m, d] = firstAdvent(2026);
        if (new Date(2026, m - 1, d).getDay() !== 0) fail('Der erste Advent ist ein Sonntag');
        const [, em, ed] = easterSunday(2026);
        if (em !== 4 || ed !== 5) fail('Ostern 2026 ist am 5. April');
      },
    },
  ];
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (typeof v === 'object' && v !== null) {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/**
 * Vertragsprüfungen für eigene Quests (Q6, #1658): gültig, eindeutige IDs, ihre Definitionen bestehen `questContractChecks` (Belohnungsgrenzen,
 * keine Drucktexte), Kinder vergeben nur Stempel, Teilen und Einlesen ergeben dieselbe Quest.
 * Ausführen mit `for (const check of customContractChecks(quests)) it(check.name, check.run)`.
 */
export function customContractChecks(quests: readonly CustomQuest[]): { name: string; run: () => void }[] {
  return [
    {
      name: 'Eigene Quests sind gültig und eindeutig',
      run() {
        const seen = new Set<string>();
        for (const q of quests) {
          const problem = customProblem(q);
          if (problem) fail(`Eigene Quest „${q.id}“: ${problem}`);
          if (seen.has(q.id)) fail(`Doppelte eigene Quest „${q.id}“`);
          seen.add(q.id);
        }
      },
    },
    {
      name: 'Eigene Quests bestehen die Quest-Prüfungen (Belohnungsgrenzen, keine Drucktexte)',
      run() {
        for (const check of questContractChecks(quests.map((q) => customQuestDef(q)))) check.run();
      },
    },
    {
      name: 'Kinder vergeben nur Stempel und keine gemeinsamen Quests',
      run() {
        for (const q of quests) {
          if (q.by !== 'child') continue;
          if (q.reward && q.reward.kind !== 'stamp') fail(`Eigene Quest „${q.id}“: Kinder vergeben nur Stempel`);
          if (q.coop) fail(`Eigene Quest „${q.id}“: Kinder legen keine gemeinsamen Quests an`);
        }
      },
    },
    {
      name: 'Teilen und Einlesen ergeben dieselbe Quest',
      run() {
        for (const q of quests) {
          const code = encodeCustomQuest(q, q.coop === 'class');
          if (code === null) {
            // Nicht teilbar ist nur, was ausdrücklich privat bleibt (Freitext von Kindern); zu lang gibt es nicht.
            if (customShareProblem(q) === null) fail(`Eigene Quest „${q.id}“ lässt sich nicht teilen`);
            continue;
          }
          if (canonical(decodeCustomQuest(code)) !== canonical(q)) fail(`Eigene Quest „${q.id}“: Einlesen ergibt eine andere Quest`);
        }
      },
    },
  ];
}
