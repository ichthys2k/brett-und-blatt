import { coopSum, sanitizeQuestState, type QuestDef, type QuestState } from '@brett-und-blatt/quests';
import type { ClassView } from '@brett-und-blatt/online';
import { classAct } from './classes';
import { passBook } from './passes';
import { classCoopQuests, loadCustom, customQuestDefs, setClassCoops, setGroupSum } from './questCustom';
import { loadQuests, QUESTS_KEY, updateQuestsFor } from './questStore';

/*
 * Gemeinsame Quests (Q6, #1658): Die Gruppe hat ein Ziel (Summe der Beiträge); angezeigt wird nur die Summe, nie ein Beitrag je Kind.
 *
 * Klasse: Die Leitung gibt die Quest an die Klasse (`classAct 'coop'`). Jedes Mitglied zählt wie bei jeder Quest auf dem eigenen Gerät
 * und meldet nur seine eigene Gesamtzahl (`coopReport`: reine Zahl, ohne Namen, der Server behält das Maximum). Die Ansicht der Klasse
 * liefert die Summe zurück. Familie: Es gibt keinen Server-Weg für Familien; die Summe ist die der Pässe auf diesem Gerät (jeder Pass
 * zählt für sich, hier werden die Zähler addiert). Andere Geräte der Familie zählen nicht mit, bis es einen Familienweg gibt.
 * Sobald die Summe das Soll erreicht, gilt die Quest als geschafft (`done` wächst nur).
 */

const GOAL = 'ziel';
const own = (state: QuestState, def: QuestDef): number => Math.min(def.goals[0]!.target, state.progress[def.id]?.[GOAL]?.n ?? 0);

function markDone(passId: string | null, def: QuestDef, at: number): void {
  updateQuestsFor(passId, (state) => (state.done[def.id] !== undefined ? state : { ...state, done: { ...state.done, [def.id]: at } }));
}

/** Zähler aller Pässe dieses Geräts für eine Familien-Quest (ohne Gäste); der aktive Pass liest den lebenden Stand. */
function familyContributions(def: QuestDef): { passId: string; n: number; done: boolean }[] {
  const out: { passId: string; n: number; done: boolean }[] = [];
  const active = passBook.activeId();
  for (const entry of passBook.list()) {
    if (entry.guest) continue;
    let state: QuestState;
    if (entry.id === active) state = loadQuests();
    else {
      try {
        const raw = passBook.exportPass(entry.id)?.data[QUESTS_KEY];
        state = sanitizeQuestState(raw ? JSON.parse(raw) : null);
      } catch {
        continue;
      }
    }
    out.push({ passId: entry.id, n: own(state, def), done: state.done[def.id] !== undefined });
  }
  return out;
}

/** Familien-Quests: Summe der Pässe dieses Geräts, bei erreichtem Soll für alle Pässe geschafft. */
export function syncFamily(now = Date.now()): void {
  for (const stored of loadCustom()) {
    if (stored.quest.coop !== 'family') continue;
    const def = customQuestDefs().find((d) => d.id === `eigen:${stored.quest.id}`);
    if (!def) continue;
    const parts = familyContributions(def);
    const sum = coopSum(parts.map((p) => p.n), stored.quest.n);
    setGroupSum(def.id, sum);
    if (sum < stored.quest.n) continue;
    const active = passBook.activeId();
    for (const part of parts) if (!part.done) markDone(part.passId === active ? null : part.passId, def, now);
  }
}

const reported = new Map<string, number>();

/** Gemeinsame Quests der Klassen: eigene Zahl melden, Summe aus der Antwort übernehmen, bei erreichtem Soll geschafft. */
export async function syncClasses(now = Date.now()): Promise<void> {
  if (passBook.activeIsGuest()) return;
  for (const { code, def, coop } of classCoopQuests()) {
    const state = loadQuests();
    const mine = own(state, def);
    let sum = coop.sum;
    const key = `${passBook.activeId() ?? ''}|${code}|${coop.id}`;
    if (mine > (reported.get(key) ?? 0)) {
      reported.set(key, mine);
      const reply = await classAct(code, 'coopReport', { id: coop.id, n: mine });
      if (reply.ok) {
        const fresh = reply.view.coop?.find((c) => c.id === coop.id);
        if (fresh) sum = Math.max(sum, fresh.sum);
        setClassCoops(code, reply.view.me && !reply.view.lead ? (reply.view.coop ?? null) : null);
      } else if (reply.status === 0) reported.delete(key); // ohne Verbindung später noch einmal
    }
    setGroupSum(def.id, Math.max(sum, mine));
    if (Math.max(sum, mine) >= def.goals[0]!.target) markDone(null, def, now);
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let again = false;

export async function syncCoop(): Promise<void> {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    syncFamily();
    await syncClasses();
  } catch {
    // Quests sind eine Zugabe und dürfen nie stören.
  } finally {
    running = false;
    if (again) {
      again = false;
      syncCoopSoon();
    }
  }
}

/** Gleicht bald ab (mehrere Anstöße kurz hintereinander werden zu einem). */
export function syncCoopSoon(delay = 400): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncCoop();
  }, delay);
}

/**
 * Merkt die gemeinsamen Quests einer Klasse aus ihrer Ansicht (`useClass`, Hintergrundabgleich). Die Leitung bekommt sie nicht als
 * Quests, nur Mitglieder; die Summe kommt aus der Ansicht.
 */
export function noteClassCoop(code: string, view: Pick<ClassView, 'me' | 'lead' | 'coop'> | null): void {
  if (!view) return;
  setClassCoops(code, view.me && !view.lead ? (view.coop ?? null) : null);
  syncCoopSoon();
}
