/*
 * Schlösser und Rätselketten (#1770, Plan: docs/spiele/quests.md): Ein Zahlenschloss (3–6 Ziffern) oder Wortschloss
 * (3–6 Buchstaben) öffnet sich mit einem Code, der aus mehreren Lernaufgaben entsteht – jede gelöste Aufgabe verrät eine
 * Ziffer bzw. einen Buchstaben. Eine Kette ist eine Folge von Schlössern. Reine Logik ohne Oberfläche; Quests, Belohnungen
 * und Auszahlung bleiben Sache der Quest-Oberfläche.
 *
 * Teilen per Link (`encodeChain`): In den Link kommen nur Prüfsummen der Lösungen und der Codes sowie die „versiegelten“
 * Teile, nie ein Klartext. **Das ist kein echter Schutz**: Wer den Link-Text liest und rechnen kann, probiert Antworten
 * einfach durch (kleine Zahlen sind sofort gefunden). Es soll nur verhindern, dass man die Lösung aus Versehen oder mit einem
 * Blick in die Adresse abliest. Es gibt keine Strafen und keine Zählung der Fehlversuche.
 */

export type LockKind = 'zahl' | 'wort';

export const LOCK_MIN_LENGTH = 3;
export const LOCK_MAX_LENGTH = 6;
export const CHAIN_MAX_LOCKS = 5;
export const CHAIN_MAX_PROMPT = 200;
export const CHAIN_MAX_TEXT = 300;
export const CHAIN_MAX_TITLE = 60;
/** Längste Link-Fassung, die sich noch sicher als QR-Code zeigen lässt. */
export const CHAIN_MAX_ENCODED = 1800;

export const DIGITS = '0123456789';
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ALPHABET = DIGITS + LETTERS; // 36 Zeichen für das Versiegeln

/** Die Zeichen eines Rädchens. */
export function wheelSymbols(kind: LockKind): string {
  return kind === 'zahl' ? DIGITS : LETTERS;
}

/** Dreht ein Rädchen um `delta` Rasten (umlaufend). Ein unbekanntes Zeichen zählt als erstes. */
export function turnWheel(kind: LockKind, symbol: string, delta: number): string {
  const symbols = wheelSymbols(kind);
  const at = Math.max(0, symbols.indexOf(symbol));
  const n = symbols.length;
  return symbols[(((at + Math.trunc(delta)) % n) + n) % n]!;
}

/** Ein Schloss mit lauter Anfangszeichen (000 bzw. AAA). */
export function blankCode(kind: LockKind, length: number): string {
  return wheelSymbols(kind)[0]!.repeat(clampLength(length));
}

export function clampLength(length: number): number {
  return Math.min(LOCK_MAX_LENGTH, Math.max(LOCK_MIN_LENGTH, Math.trunc(Number.isFinite(length) ? length : LOCK_MIN_LENGTH)));
}

/** Ist `part` ein gültiger Teil für diese Art (Ziffer bzw. Buchstabe A–Z)? */
export function isPart(kind: LockKind, part: string): boolean {
  return part.length === 1 && wheelSymbols(kind).includes(part);
}

// ---------------------------------------------------------------- Prüfsummen

/** Vergleichbare Form einer Eingabe: ohne Leerzeichen, klein, Dezimalkomma als Punkt, überflüssige Nullen hinter dem Komma weg. */
export function normalizeAnswer(text: string): string {
  let t = text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/(\d),(\d)/g, '$1.$2');
  if (/^-?\d+\.\d+$/.test(t)) t = t.replace(/0+$/, '').replace(/\.$/, '');
  return t;
}

/** Kleine, schnelle Prüfsumme (cyrb53) als Text aus Kleinbuchstaben und Ziffern, 10 bis 11 Zeichen. */
export function checksum(text: string, salt: string): string {
  const s = `${salt}\u0000${text}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Prüfsumme einer Antwort (nach `normalizeAnswer`). */
export const answerHash = (answer: string, salt: string): string => checksum(normalizeAnswer(answer), salt);

/** Alle erlaubten Antworten einer Aufgabe: `a|b|c`. */
export const answerAlternatives = (answer: string): string[] => answer.split('|').map((a) => a.trim()).filter(Boolean);

function shiftOf(hash: string): number {
  let n = 0;
  for (const ch of hash.slice(0, 6)) n = (n * 31 + ALPHABET.indexOf(ch) + 1) % 36;
  return n;
}

/** Versiegelt einen Teil mit der Prüfsumme der Antwort (nur Verschleierung, siehe Kopf der Datei). */
export function sealPart(part: string, hash: string): string {
  const at = ALPHABET.indexOf(part.toUpperCase());
  return at < 0 ? '' : ALPHABET[(at + shiftOf(hash)) % 36]!;
}

export function unsealPart(sealed: string, hash: string): string {
  const at = ALPHABET.indexOf(sealed);
  return at < 0 ? '' : ALPHABET[(at - shiftOf(hash) + 36) % 36]!;
}

// ---------------------------------------------------------------- Daten

export interface LockTask {
  prompt: string;
  /** Teil des Codes, den diese Aufgabe verrät (Ziffer bzw. Buchstabe). Fehlt in geteilten Ketten (dort `sealed`). */
  part?: string;
  /** Lösung im Klartext; `a|b` erlaubt mehrere gleichwertige Antworten. Fehlt in geteilten Ketten (dort `hash`). */
  answer?: string;
  /** Prüfsummen der erlaubten Antworten, durch Komma getrennt (geteilte Ketten). */
  hash?: string;
  /** Der mit der ersten Prüfsumme versiegelte Teil (geteilte Ketten). */
  sealed?: string;
}

export interface LockDef {
  kind: LockKind;
  title: string;
  /** Kurzer Text zur Szene, z. B. „Die Tür zur Vorratskammer“. */
  text?: string;
  tasks: LockTask[];
  /** Code im Klartext (eigene Ketten); in geteilten Ketten nur `codeHash`. */
  code?: string;
  codeHash?: string;
}

/** Wer die Kette gestellt hat; das gilt als Kennzeichnung („von …“). */
export interface ChainAuthor {
  by: 'teacher' | 'family' | 'self' | 'game';
  /** Anzeigename nach „von“, z. B. „Frau Meier“ (höchstens 40 Zeichen). */
  label: string;
}

export interface LockChain {
  /** Kleinbuchstaben, Ziffern, `:`/`-`, höchstens 40 Zeichen; dient auch als Salz der Prüfsummen. */
  id: string;
  title: string;
  text?: string;
  author: ChainAuthor;
  locks: LockDef[];
}

export const CHAIN_ID_PATTERN = /^[a-z0-9:-]{1,40}$/;

/** Der Code eines Schlosses aus den Teilen seiner Aufgaben (Klartext-Ketten); `null`, wenn ein Teil fehlt. */
export function lockCode(lock: LockDef): string | null {
  if (lock.code !== undefined) return lock.code;
  let code = '';
  for (const task of lock.tasks) {
    if (task.part === undefined) return null;
    code += task.part;
  }
  return code;
}

function goodText(text: string, max: number): boolean {
  return text.trim().length > 0 && text.length <= max;
}

/**
 * Prüft eine Kette auf Brauchbarkeit; liefert den ersten Fehler als freundlichen Satz oder `null`.
 * Klartext-Ketten brauchen je Aufgabe `answer` und `part`, geteilte Ketten `hash` und `sealed`.
 */
export function chainProblem(chain: LockChain): string | null {
  if (!CHAIN_ID_PATTERN.test(chain.id)) return 'Die Kennung der Kette ist ungültig.';
  if (!goodText(chain.title, CHAIN_MAX_TITLE)) return 'Gib der Kette einen Titel (höchstens 60 Zeichen).';
  if ((chain.text ?? '').length > CHAIN_MAX_TEXT) return 'Der Text der Kette ist zu lang.';
  if (chain.locks.length < 1 || chain.locks.length > CHAIN_MAX_LOCKS) return `Eine Kette hat 1 bis ${CHAIN_MAX_LOCKS} Schlösser.`;
  for (const [i, lock] of chain.locks.entries()) {
    const n = i + 1;
    if (lock.kind !== 'zahl' && lock.kind !== 'wort') return `Schloss ${n}: unbekannte Art.`;
    if (!goodText(lock.title, CHAIN_MAX_TITLE)) return `Schloss ${n}: Gib dem Schloss einen Namen.`;
    if (lock.tasks.length < LOCK_MIN_LENGTH || lock.tasks.length > LOCK_MAX_LENGTH) return `Schloss ${n}: ${LOCK_MIN_LENGTH} bis ${LOCK_MAX_LENGTH} Aufgaben (eine je Stelle des Codes).`;
    for (const [j, task] of lock.tasks.entries()) {
      const where = `Schloss ${n}, Aufgabe ${j + 1}`;
      if (!goodText(task.prompt, CHAIN_MAX_PROMPT)) return `${where}: Schreib die Aufgabe auf (höchstens ${CHAIN_MAX_PROMPT} Zeichen).`;
      if (task.answer !== undefined) {
        if (answerAlternatives(task.answer).length === 0) return `${where}: Es fehlt die Lösung.`;
        if (task.part === undefined || !isPart(lock.kind, task.part)) return `${where}: ${lock.kind === 'zahl' ? 'Der Teil muss eine Ziffer sein.' : 'Der Teil muss ein Buchstabe von A bis Z sein.'}`;
      } else if (!task.hash || !task.sealed) return `${where}: Lösung fehlt.`;
    }
    const code = lockCode(lock);
    if (code === null && lock.codeHash === undefined) return `Schloss ${n}: Der Code fehlt.`;
    if (code !== null && code.length !== lock.tasks.length) return `Schloss ${n}: Der Code hat ${code.length} Stellen, es gibt ${lock.tasks.length} Aufgaben.`;
  }
  return null;
}

/** Ist die Kette gültig? */
export const isChain = (chain: LockChain): boolean => chainProblem(chain) === null;

// ---------------------------------------------------------------- Prüfen

/**
 * Stimmt die Antwort? Mit Klartext-Lösung prüft `matches` (in der App `checkTypedAnswer` der Engine, sonst Gleichheit nach
 * `normalizeAnswer`); mit Prüfsumme gilt die Gleichheit nach `normalizeAnswer`.
 */
export function checkTaskAnswer(task: LockTask, input: string, salt: string, matches?: (input: string, answer: string) => boolean): boolean {
  if (!input.trim()) return false;
  if (task.answer !== undefined) {
    const same = matches ?? ((a: string, b: string) => normalizeAnswer(a) === normalizeAnswer(b));
    return answerAlternatives(task.answer).some((a) => same(input, a));
  }
  if (task.hash === undefined) return false;
  return task.hash.split(',').includes(answerHash(input, salt));
}

/** Der Teil, den eine richtig gelöste Aufgabe verrät; `null`, wenn die Eingabe nicht stimmt. */
export function solveTask(task: LockTask, input: string, salt: string, matches?: (input: string, answer: string) => boolean): string | null {
  if (!checkTaskAnswer(task, input, salt, matches)) return null;
  if (task.part !== undefined) return task.part;
  if (!task.hash || !task.sealed) return null;
  const part = unsealPart(task.sealed, task.hash.split(',')[0]!);
  return part || null;
}

/** Stimmt der Code am Schloss? Gleich lang, gleiche Zeichen (bei Buchstaben egal ob groß oder klein). */
export function checkCode(lock: LockDef, wheels: string, salt: string): boolean {
  const entered = lock.kind === 'wort' ? wheels.toUpperCase() : wheels;
  const plain = lockCode(lock);
  if (plain !== null) return entered === (lock.kind === 'wort' ? plain.toUpperCase() : plain);
  return lock.codeHash !== undefined && checksum(entered, salt) === lock.codeHash;
}

/**
 * Ein freundlicher Hinweis zu einem falschen Code, ohne etwas zu verraten und ohne Strafe: Wie viele Stellen wären richtig, steht
 * nicht dabei. Nur „noch nicht“ und, wenn noch Teile fehlen, der Rat, erst die Aufgaben zu lösen.
 */
export function wrongCodeHint(solvedParts: number, tasks: number): string {
  if (solvedParts < tasks) return 'Noch nicht. Löse erst alle Aufgaben, dann kennst du den ganzen Code.';
  return 'Noch nicht. Schau dir die Teile des Codes noch einmal in Ruhe an und dreh die Rädchen neu.';
}

// ---------------------------------------------------------------- Teilen

/** Macht aus einer Klartext-Kette eine teilbare: Lösungen und Codes werden zu Prüfsummen, Teile werden versiegelt. */
export function sealChain(chain: LockChain): LockChain {
  return {
    ...chain,
    locks: chain.locks.map((lock) => {
      const code = lockCode(lock);
      const tasks = lock.tasks.map((task): LockTask => {
        if (task.answer === undefined || task.part === undefined) return task;
        const hashes = answerAlternatives(task.answer).map((a) => answerHash(a, chain.id));
        return { prompt: task.prompt, hash: hashes.join(','), sealed: sealPart(task.part, hashes[0]!) };
      });
      const { code: _code, ...rest } = lock;
      return { ...rest, tasks, ...(code !== null ? { codeHash: checksum(lock.kind === 'wort' ? code.toUpperCase() : code, chain.id) } : lock.codeHash ? { codeHash: lock.codeHash } : {}) };
    }),
  };
}

export const b64 = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64 = (text: string): string => {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/**
 * Die Kette als kurzer Text für den Link (`1~…`). Es wird immer die versiegelte Fassung kodiert; Klartext-Lösungen verlassen das
 * Gerät nie. `null`, wenn die Kette ungültig ist.
 */
export function encodeChain(chain: LockChain): string | null {
  if (chainProblem(chain) !== null) return null;
  const sealed = sealChain(chain);
  const compact = {
    i: sealed.id,
    t: sealed.title,
    ...(sealed.text ? { x: sealed.text } : {}),
    b: sealed.author.by,
    l: sealed.author.label,
    k: sealed.locks.map((lock) => [lock.kind === 'zahl' ? 'z' : 'w', lock.title, lock.text ?? '', lock.codeHash ?? '', lock.tasks.map((t) => [t.prompt, t.hash ?? '', t.sealed ?? ''])]),
  };
  return `1~${b64(JSON.stringify(compact))}`;
}

const isStr = (v: unknown): v is string => typeof v === 'string';

/** Liest den Text aus dem Link; `null` bei Kaputtem, Unbekanntem oder Unmöglichem. Das Ergebnis enthält nur Prüfsummen. */
export function decodeChain(code: string): LockChain | null {
  if (!isStr(code) || code.length > 6000 || !code.startsWith('1~')) return null;
  try {
    const raw = JSON.parse(unb64(code.slice(2))) as unknown;
    if (typeof raw !== 'object' || raw === null) return null;
    const o = raw as Record<string, unknown>;
    if (!isStr(o.i) || !isStr(o.t) || !isStr(o.l) || !Array.isArray(o.k) || (o.x !== undefined && !isStr(o.x))) return null;
    if (o.b !== 'teacher' && o.b !== 'family' && o.b !== 'self') return null;
    if (o.l.length > 40) return null;
    const locks: LockDef[] = [];
    for (const k of o.k as unknown[]) {
      if (!Array.isArray(k) || k.length !== 5 || (k[0] !== 'z' && k[0] !== 'w') || !isStr(k[1]) || !isStr(k[2]) || !isStr(k[3]) || !Array.isArray(k[4])) return null;
      const tasks: LockTask[] = [];
      for (const t of k[4] as unknown[]) {
        if (!Array.isArray(t) || t.length !== 3 || !isStr(t[0]) || !isStr(t[1]) || !isStr(t[2])) return null;
        if (!/^[0-9a-z]{1,12}(,[0-9a-z]{1,12}){0,7}$/.test(t[1]) || !/^[0-9A-Z]$/.test(t[2])) return null;
        tasks.push({ prompt: t[0], hash: t[1], sealed: t[2] });
      }
      locks.push({ kind: k[0] === 'z' ? 'zahl' : 'wort', title: k[1], ...(k[2] ? { text: k[2] } : {}), tasks, codeHash: k[3] });
    }
    const chain: LockChain = { id: o.i, title: o.t, ...(o.x ? { text: o.x as string } : {}), author: { by: o.b, label: o.l }, locks };
    return chainProblem(chain) === null && locks.every((l) => /^[0-9a-z]{1,12}$/.test(l.codeHash ?? '')) ? chain : null;
  } catch {
    return null;
  }
}

/** Passt die Länge des Links noch in einen QR-Code? */
export const chainFitsQr = (encoded: string): boolean => encoded.length <= CHAIN_MAX_ENCODED;

// ---------------------------------------------------------------- Ablauf einer Kette

/** Wie weit jemand in einer Kette ist; reine Daten, kein Zeitbezug. Nichts davon wird je zurückgesetzt oder verfällt. */
export interface ChainRun {
  /** Gelöste Aufgaben als `Schloss:Aufgabe` (0-basiert) mit dem verratenen Teil. */
  parts: Record<string, string>;
  /** Anzahl der geöffneten Schlösser (die Schlösser öffnen der Reihe nach). */
  opened: number;
}

export const emptyRun = (): ChainRun => ({ parts: {}, opened: 0 });

export const partKey = (lock: number, task: number): string => `${lock}:${task}`;

/** Die schon verratenen Teile eines Schlosses in Aufgaben-Reihenfolge; `null` für noch ungelöste Aufgaben. */
export function knownParts(run: ChainRun, lock: number, tasks: number): (string | null)[] {
  return Array.from({ length: tasks }, (_, j) => run.parts[partKey(lock, j)] ?? null);
}

/** Trägt eine richtige Antwort ein; Antwort falsch oder Aufgabe schon gelöst: unverändert (`part` ist dann `null` bzw. der alte Teil). */
export function answerTask(chain: LockChain, run: ChainRun, lock: number, task: number, input: string, matches?: (input: string, answer: string) => boolean): { run: ChainRun; part: string | null } {
  const def = chain.locks[lock];
  const t = def?.tasks[task];
  if (!def || !t || lock !== run.opened) return { run, part: null };
  const key = partKey(lock, task);
  if (run.parts[key] !== undefined) return { run, part: run.parts[key]! };
  const part = solveTask(t, input, chain.id, matches);
  if (part === null) return { run, part: null };
  return { run: { ...run, parts: { ...run.parts, [key]: part } }, part };
}

/** Versucht das aktuelle Schloss mit dem Code zu öffnen. Falsch: unverändert, ohne Strafe. */
export function tryOpen(chain: LockChain, run: ChainRun, wheels: string): { run: ChainRun; opened: boolean } {
  const def = chain.locks[run.opened];
  if (!def || !checkCode(def, wheels, chain.id)) return { run, opened: false };
  return { run: { ...run, opened: run.opened + 1 }, opened: true };
}

export const chainDone = (chain: LockChain, run: ChainRun): boolean => run.opened >= chain.locks.length;

/** Liest einen gespeicherten Ablauf, ohne Unbrauchbares anzunehmen. */
export function sanitizeRun(raw: unknown, chain: LockChain): ChainRun {
  const out = emptyRun();
  if (typeof raw !== 'object' || raw === null) return out;
  const r = raw as { parts?: unknown; opened?: unknown };
  if (typeof r.opened === 'number' && Number.isInteger(r.opened)) out.opened = Math.min(chain.locks.length, Math.max(0, r.opened));
  if (typeof r.parts === 'object' && r.parts !== null) {
    for (const [key, part] of Object.entries(r.parts as Record<string, unknown>)) {
      const m = /^(\d):(\d)$/.exec(key);
      if (!m || !isStr(part) || !/^[0-9A-Z]$/.test(part)) continue;
      const lock = chain.locks[Number(m[1])];
      if (lock && Number(m[2]) < lock.tasks.length && isPart(lock.kind, part)) out.parts[key] = part;
    }
  }
  return out;
}
