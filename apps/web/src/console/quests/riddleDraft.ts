import { CHAIN_MAX_LOCKS, LOCK_MAX_LENGTH, LOCK_MIN_LENGTH, chainProblem, isPart, lockCode, type ChainAuthor, type LockChain, type LockDef, type LockKind, type LockTask } from '@brett-und-blatt/quests';

/*
 * Reine Hilfen des Rätsel-Editors (#1770): Entwurf anlegen, Stellen ändern, den Teil aus der Lösung vorschlagen. Alles auf der
 * Klartext-Fassung der Kette; die Oberfläche speichert erst, wenn `chainProblem` nichts mehr findet.
 */

/** Eine neue Kennung für eine eigene Kette (`r-` und sechs Zeichen). */
export function newChainId(random: () => number = Math.random): string {
  let s = 'r-';
  while (s.length < 8) s += Math.floor(random() * 36).toString(36);
  return s;
}

export const emptyTask = (): LockTask => ({ prompt: '', answer: '', part: '' });

export function emptyLock(kind: LockKind = 'zahl'): LockDef {
  return { kind, title: '', tasks: Array.from({ length: LOCK_MIN_LENGTH }, emptyTask) };
}

export function emptyChain(by: ChainAuthor['by'] = 'teacher', id: string = newChainId()): LockChain {
  return { id, title: '', author: { by, label: '' }, locks: [emptyLock()] };
}

const replaceAt = <T,>(list: readonly T[], at: number, next: T): T[] => list.map((item, i) => (i === at ? next : item));

export const setLock = (chain: LockChain, at: number, change: Partial<LockDef>): LockChain => ({ ...chain, locks: replaceAt(chain.locks, at, { ...chain.locks[at]!, ...change }) });

export function setTask(chain: LockChain, lock: number, task: number, change: Partial<LockTask>): LockChain {
  const def = chain.locks[lock];
  if (!def || !def.tasks[task]) return chain;
  return setLock(chain, lock, { tasks: replaceAt(def.tasks, task, { ...def.tasks[task]!, ...change }) });
}

/** Neue Lösung: ist der Teil noch leer und die Lösung eine Zahl, wird ihre letzte Ziffer als Teil vorgeschlagen (der Teil bleibt änderbar). */
export function setAnswer(chain: LockChain, lock: number, task: number, answer: string): LockChain {
  const def = chain.locks[lock];
  const current = def?.tasks[task];
  if (!def || !current) return chain;
  const suggest = def.kind === 'zahl' && !current.part && /\d/.test(answer) ? (answer.replace(/\D/g, '').slice(-1) || '') : undefined;
  return setTask(chain, lock, task, { answer, ...(suggest !== undefined && suggest !== '' ? { part: suggest } : {}) });
}

/** Der Teil einer Aufgabe, passend zur Art (Buchstaben groß, nur eine Stelle); Ungültiges wird leer. */
export function cleanPart(kind: LockKind, text: string): string {
  const last = [...text.trim()].pop()?.toUpperCase() ?? '';
  return isPart(kind, last) ? last : '';
}

/** Ändert die Art eines Schlosses: Teile, die nicht mehr passen, werden geleert. */
export function setKind(chain: LockChain, lock: number, kind: LockKind): LockChain {
  const def = chain.locks[lock];
  if (!def) return chain;
  return setLock(chain, lock, { kind, tasks: def.tasks.map((t) => ({ ...t, part: cleanPart(kind, t.part ?? '') })) });
}

/** Eine Aufgabe (eine Stelle) mehr bzw. weniger, innerhalb der Grenzen; sonst unverändert. */
export function resizeTasks(chain: LockChain, lock: number, delta: 1 | -1): LockChain {
  const def = chain.locks[lock];
  if (!def) return chain;
  const next = def.tasks.length + delta;
  if (next < LOCK_MIN_LENGTH || next > LOCK_MAX_LENGTH) return chain;
  return setLock(chain, lock, { tasks: delta > 0 ? [...def.tasks, emptyTask()] : def.tasks.slice(0, -1) });
}

export function addLock(chain: LockChain): LockChain {
  return chain.locks.length >= CHAIN_MAX_LOCKS ? chain : { ...chain, locks: [...chain.locks, emptyLock()] };
}

export function removeLock(chain: LockChain, at: number): LockChain {
  return chain.locks.length <= 1 ? chain : { ...chain, locks: chain.locks.filter((_, i) => i !== at) };
}

/** Der Code eines Schlosses als Anzeige (`·` für Fehlendes). */
export function codePreview(lock: LockDef): string {
  const code = lockCode(lock);
  return code !== null && code.length === lock.tasks.length ? code : lock.tasks.map((t) => t.part || '·').join('');
}

/** Kann der Entwurf gespeichert werden? `null` heißt ja, sonst der Hinweis. */
export const draftProblem = (chain: LockChain): string | null => chainProblem(chain);
