import type { BotLevel, GoalMatch, QuestDef, QuestEvent, QuestGoal, QuestReward, QuestState, QuestView } from './types';

/** Höchstzahl gemerkter Spiele je Ziel (auch Grenze beim Zusammenführen). */
export const MAX_SEEN = 100;

const BOT_RANK: Record<BotLevel, number> = { easy: 0, medium: 1, hard: 2 };

export function emptyQuestState(): QuestState {
  return { version: 1, progress: {}, done: {}, claimed: {} };
}

/** Zählt das Ereignis für dieses Ziel? (Reine Frage nach der Art; Verfügbarkeit prüft `applyQuestEvent`.) */
export function goalMatches(match: GoalMatch, event: QuestEvent): boolean {
  if (match.kind !== event.kind) return false;
  switch (match.kind) {
    case 'gameFinished': {
      const e = event as Extract<QuestEvent, { kind: 'gameFinished' }>;
      if (match.gameIds && !match.gameIds.includes(e.gameId)) return false;
      if (match.modes && !match.modes.includes(e.mode)) return false;
      if (match.outcome === 'win' && e.outcome !== 'win') return false;
      if (match.rated === true && !e.rated) return false;
      if (match.minBotLevel) {
        if (!e.botLevel || BOT_RANK[e.botLevel] < BOT_RANK[match.minBotLevel]) return false;
      }
      return true;
    }
    case 'answerCorrect': {
      const e = event as Extract<QuestEvent, { kind: 'answerCorrect' }>;
      if (match.packId !== undefined && match.packId !== e.packId) return false;
      if (match.topic !== undefined && match.topic !== e.topic) return false;
      if (match.topics && (!e.topic || !match.topics.includes(e.topic))) return false;
      if (match.gameIds && (!e.gameId || !match.gameIds.includes(e.gameId))) return false;
      return true;
    }
    case 'worldEvent': {
      const e = event as Extract<QuestEvent, { kind: 'worldEvent' }>;
      if (match.worldId !== undefined && match.worldId !== e.worldId) return false;
      // Namensmuster (#1841): ein Ziel `mined` zählt auch `mined:stein` und `mined:holz` (Präfix vor dem Doppelpunkt).
      return match.name === e.name || e.name.startsWith(`${match.name}:`);
    }
    case 'familyConfirmed':
      return true;
    case 'lockOpened': {
      const e = event as Extract<QuestEvent, { kind: 'lockOpened' }>;
      return match.chainId === e.chainId && (match.lock === undefined || match.lock === e.lock);
    }
    case 'customerServed': {
      const e = event as Extract<QuestEvent, { kind: 'customerServed' }>;
      return match.stand === e.stand;
    }
    case 'animalCame': {
      const e = event as Extract<QuestEvent, { kind: 'animalCame' }>;
      return match.meadow === e.meadow;
    }
  }
}

function goalN(state: QuestState, questId: string, goalId: string): number {
  return state.progress[questId]?.[goalId]?.n ?? 0;
}

/** Sind alle Vorgänger fertig? */
function requiresMet(def: QuestDef, state: QuestState): boolean {
  return (def.requires ?? []).every((id) => state.done[id] !== undefined);
}

/** Passt der Zeitpunkt zum Fenster? Ein fehlendes Fenster passt immer. */
function inWindow(def: QuestDef, at: number): boolean {
  const w = def.window;
  if (!w) return true;
  if (w.from !== undefined && at < w.from) return false;
  if (w.until !== undefined && at > w.until) return false;
  return true;
}

/** Zählt ein Ereignis für ein Ziel; gibt den neuen Zähler zurück oder `null`, wenn nichts zählt. */
function countGoal(goal: QuestGoal, event: QuestEvent, prev: { n: number; seen?: string[] }): { n: number; seen?: string[] } | null {
  if (prev.n >= goal.target) return null;
  if (!goalMatches(goal.match, event)) return null;
  if (goal.distinct === 'gameId' && event.kind === 'gameFinished') {
    const seen = prev.seen ?? [];
    if (seen.includes(event.gameId) || seen.length >= MAX_SEEN) return null;
    return { n: prev.n + 1, seen: [...seen, event.gameId] };
  }
  if (goal.distinct === 'topic' && event.kind === 'answerCorrect') {
    // Ohne Thema lässt sich nicht sagen, ob es ein neues ist: dann zählt die Antwort für dieses Ziel nicht.
    if (!event.topic) return null;
    const seen = prev.seen ?? [];
    if (seen.includes(event.topic) || seen.length >= MAX_SEEN) return null;
    return { n: prev.n + 1, seen: [...seen, event.topic] };
  }
  // Welten melden mehrere gleiche Taten auf einmal.
  const count = event.kind === 'worldEvent' && Number.isSafeInteger(event.count) && event.count! > 0 ? event.count! : 1;
  const n = Math.min(goal.target, prev.n + count);
  return prev.seen ? { n, seen: prev.seen } : { n };
}

/**
 * Schlüssel eines Themas (Paketname) für Quests: nur Kleinbuchstaben, Ziffern und Bindestriche, höchstens 40 Zeichen
 * (passt zu `ID_PATTERN`). Der Name selbst wird nie gespeichert. Leer (`null`), wenn nichts Brauchbares übrig bleibt.
 */
export function topicKey(name: string): string | null {
  const plain = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return plain || null;
}

/**
 * Zählt ein Ereignis für alle offenen, verfügbaren Quests. Rein funktional: liefert einen neuen Stand
 * und die Quests, die dadurch fertig wurden. Nichts wird je verringert.
 */
export function applyQuestEvent(state: QuestState, defs: readonly QuestDef[], event: QuestEvent): { state: QuestState; completed: string[] } {
  const progress: QuestState['progress'] = { ...state.progress };
  const done = { ...state.done };
  const completed: string[] = [];
  const current: QuestState = { ...state, done };

  // Ein Ereignis zählt für einen Nachfolger mit, wenn es den Vorgänger gerade abschließt. Damit das nicht von der Reihenfolge der Liste
  // abhängt, laufen die Durchgänge, bis nichts Neues mehr dazukommt (PKG-8); jede Quest sieht das Ereignis höchstens einmal.
  const seen = new Set<string>();
  for (let again = true; again; ) {
    again = false;
    for (const def of defs) {
      if (done[def.id] !== undefined || seen.has(def.id)) continue;
      if (!requiresMet(def, current) || !inWindow(def, event.at)) continue;
      seen.add(def.id);
      // Eine Bestätigung von zu Hause gilt nur der Quest, für die sie gegeben wurde.
      if (event.kind === 'familyConfirmed' && event.questId !== def.id) continue;

      const goals = { ...(progress[def.id] ?? {}) };
      let changed = false;
      // Bei `sequence` zählt nur das erste unerfüllte Ziel.
      const first = def.order === 'sequence' ? def.goals.find((g) => (goals[g.id]?.n ?? 0) < g.target) : undefined;
      for (const goal of def.goals) {
        if (def.order === 'sequence' && goal !== first) continue;
        const next = countGoal(goal, event, goals[goal.id] ?? { n: 0 });
        if (!next) continue;
        goals[goal.id] = next;
        changed = true;
      }
      if (changed) progress[def.id] = goals;

      if (def.goals.length > 0 && def.goals.every((g) => (goals[g.id]?.n ?? 0) >= g.target)) {
        done[def.id] = event.at;
        completed.push(def.id);
      }
      if (done[def.id] !== undefined) again = true;
    }
  }
  return { state: { ...state, progress, done }, completed };
}

/** Anzeige einer Quest. `expired-offer` nur für nicht abgeschlossene Quests nach `window.until`. */
export function questView(def: QuestDef, state: QuestState, now: number): QuestView {
  const goals = def.goals.map((g) => ({ id: g.id, text: g.text, n: Math.min(goalN(state, def.id, g.id), g.target), target: g.target }));
  if (state.done[def.id] !== undefined) return { status: 'done', goals };
  if (def.window?.until !== undefined && now > def.window.until) return { status: 'expired-offer', goals };
  if (!requiresMet(def, state) || (def.window?.from !== undefined && now < def.window.from)) return { status: 'locked', goals };
  return { status: 'open', goals };
}

/**
 * Wählt bei einer abgeschlossenen Quest mit `rewardChoice` die Belohnung mit Index `index` (Q2.2, #1665).
 * Eine eingebaute Quest mit genau einer festen Belohnung (ohne `rewardChoice`) holt das Kind mit Index 0 ab (Q2.3, #1666);
 * andere Quellen zahlen ihre Belohnung selbst aus. Die Wahl gilt nur einmal: Ist die Quest nicht fertig, schon
 * gewählt oder der Index ungültig, kommt `null` und der Stand bleibt unberührt. Die Auszahlung selbst ist Sache der App.
 */
export function claimQuestReward(state: QuestState, def: Pick<QuestDef, 'id' | 'rewards' | 'rewardChoice' | 'source'>, index: number): { state: QuestState; reward: QuestReward } | null {
  if (!def.rewards) return null;
  if (def.rewardChoice !== true && !((def.source === 'builtin' || def.source === 'custom' || def.source === 'family') && def.rewards.length === 1)) return null;
  if (!Number.isInteger(index) || index < 0 || index >= def.rewards.length) return null;
  if (state.done[def.id] === undefined || state.claimed[def.id] !== undefined) return null;
  return { state: { ...state, claimed: { ...state.claimed, [def.id]: index } }, reward: def.rewards[index]! };
}
