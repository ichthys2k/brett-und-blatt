/*
 * Öfen und Werkbankstufen in den Welten (Plan „Inventar und Crafting“, Etappe 5, #1802). Reine Logik ohne Anbieterbindung,
 * gemeinsam für Gerät (allein) und Server (Raum): Rezepte der Öfen, Kosten der Werkbankstufen, Zustand je Ort und Buchung.
 *
 * - Fertig wird nach Zeitstempeln (`ready`), nichts muss laufen: Der Ofen arbeitet weiter, wenn man weggeht oder die Seite
 *   schließt. Nichts verbrennt und nichts verfällt.
 * - Im Raum bucht der Server mit seiner Uhr (wie die Kreiskiste): Über die Leitung gehen nur Restzeiten (`left`), nie fremde
 *   Uhrzeiten. Allein rechnet das Gerät mit der eigenen Uhr.
 * - Zutaten nimmt der Client vorher aus dem Beutel (`ofenCost`) und bekommt sie bei Ablehnung zurück; Gewinne (Abholen,
 *   Abbrechen, Ausbau zurücknehmen) liegen als Anteil beim Server, bis das Mitglied sie bestätigt.
 * - Unbekannte Rezepte (neuerer Stand) bleiben gespeichert und werden nie verworfen.
 */

export type OfenArt = 'brennofen' | 'backofen';

export interface OfenStack {
  item: string;
  count: number;
}

export interface OfenRezept {
  id: string;
  art: OfenArt;
  name: string;
  needs: readonly OfenStack[];
  makes: OfenStack;
  /** Dauer eines Stücks Arbeit in Sekunden. */
  seconds: number;
}

export const OFEN_RECIPES: readonly OfenRezept[] = [
  { id: 'br-stein', art: 'brennofen', name: 'Stein', needs: [{ item: 'pflaster', count: 2 }], makes: { item: 'stein', count: 2 }, seconds: 20 },
  { id: 'br-glas', art: 'brennofen', name: 'Ofenglas', needs: [{ item: 'sand', count: 4 }], makes: { item: 'glas', count: 4 }, seconds: 30 },
  { id: 'br-ziegel', art: 'brennofen', name: 'Ofenbackstein', needs: [{ item: 'erde', count: 3 }], makes: { item: 'backstein', count: 4 }, seconds: 30 },
  { id: 'bk-mutschel', art: 'backofen', name: 'Mutschel', needs: [{ item: 'gras', count: 3 }, { item: 'holz', count: 1 }], makes: { item: 'brezel', count: 2 }, seconds: 60 },
  { id: 'bk-gebaeck', art: 'backofen', name: 'Beerengebäck aus dem Ofen', needs: [{ item: 'broesel', count: 2 }, { item: 'beere', count: 2 }], makes: { item: 'gebaeck', count: 2 }, seconds: 45 },
];

/** Stufen einer Werkbank: ohne Eintrag Stufe 1; `WERKBANK_UPGRADES[n]` kostet der Ausbau von n − 1 auf n. */
export type WerkbankStufe = 2 | 3;
export const WERKBANK_MAX_STUFE = 3;
export const WERKBANK_UPGRADES: Readonly<Record<WerkbankStufe, readonly OfenStack[]>> = {
  2: [{ item: 'planken', count: 12 }, { item: 'pflaster', count: 8 }],
  3: [{ item: 'backstein', count: 10 }, { item: 'erz', count: 4 }],
};

export const OFEN_JOBS_MAX = 4;
export const OFEN_TIMES_MAX = 8;
export const OEFEN_MAX = 48;
export const WERKBAENKE_MAX = 48;
export const OFEN_OP_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;
const KEY_PATTERN = /^-?\d{1,5},-?\d{1,5},-?\d{1,5}$/;
const RECIPE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const OP_CACHE_MAX = 128;

/** Ein Auftrag im Ofen; `ready` ist der Zeitpunkt (ms, eigene Uhr), ab dem er fertig ist. Aufträge laufen nacheinander. */
export interface OfenJob {
  id: string;
  r: string;
  n: number;
  ready: number;
}

export type Oefen = Readonly<Record<string, readonly OfenJob[]>>;
export type Werkbaenke = Readonly<Record<string, WerkbankStufe>>;
export interface OfenStand {
  oefen: Oefen;
  werkbaenke: Werkbaenke;
}

export const emptyOfenStand = (): OfenStand => ({ oefen: {}, werkbaenke: {} });

/** Auftrag, wie er über die Leitung geht: Restzeit statt Uhrzeit. */
export interface OfenJobWire {
  id: string;
  r: string;
  n: number;
  left: number;
}
export type OefenWire = Record<string, OfenJobWire[]>;

export interface OfenView {
  /** Hat die Leitung den Stand ihrer Welt schon gemeldet? Vorher ist der Stand des Servers nicht maßgeblich. */
  seeded: boolean;
  oefen: OefenWire;
  werkbaenke: Record<string, WerkbankStufe>;
}

export type OfenAction =
  | { act: 'add'; pos: string; r: string; n: number }
  | { act: 'cancel'; pos: string; job: string }
  | { act: 'collect'; pos: string }
  | { act: 'up'; pos: string; to: WerkbankStufe }
  | { act: 'down'; pos: string };

export type OfenClientAction =
  | OfenAction
  | { act: 'seed'; oefen: OefenWire; werkbaenke: Record<string, WerkbankStufe> }
  | { act: 'sync' }
  | { act: 'ack'; grant: string };

export type OfenWhy = 'full' | 'missing' | 'done' | 'empty' | 'notReady' | 'forbidden' | 'tooFast' | 'seeded';

export interface OfenResult {
  op: string;
  ok: boolean;
  why?: OfenWhy;
}

export interface OfenGrant {
  op: string;
  stacks: OfenStack[];
}

export const ofenRecipe = (id: string): OfenRezept | undefined => OFEN_RECIPES.find((r) => r.id === id);
const isTimes = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= OFEN_TIMES_MAX;
export const isOfenKey = (v: unknown): v is string => typeof v === 'string' && KEY_PATTERN.test(v);
const isJobId = (v: unknown): v is string => typeof v === 'string' && OFEN_OP_PATTERN.test(v);
const isStufe = (v: unknown): v is WerkbankStufe => v === 2 || v === 3;
const isRecipeId = (v: unknown): v is string => typeof v === 'string' && RECIPE_PATTERN.test(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Dauer eines Auftrags in ms; unbekanntes Rezept: `null`. */
function durationOf(r: string, n: number): number | null {
  const recipe = ofenRecipe(r);
  return recipe ? recipe.seconds * n * 1000 : null;
}

const scaled = (stacks: readonly OfenStack[], n: number): OfenStack[] => stacks.map((s) => ({ item: s.item, count: s.count * n }));

/** Was der Client vor dem Vorgang aus dem Beutel nimmt (leer: nichts). */
export function ofenCost(action: OfenAction): OfenStack[] {
  if (action.act === 'add') {
    const recipe = ofenRecipe(action.r);
    return recipe && isTimes(action.n) ? scaled(recipe.needs, action.n) : [];
  }
  if (action.act === 'up') return isStufe(action.to) ? scaled(WERKBANK_UPGRADES[action.to], 1) : [];
  return [];
}

export type OfenOutcome = { ok: true; stand: OfenStand; gain: OfenStack[] } | { ok: false; why: OfenWhy };

/** Ein Vorgang, alles oder nichts. `op` ist zugleich die Kennung eines neuen Auftrags. */
export function applyOfenAction(stand: OfenStand, action: OfenAction, op: string, now: number): OfenOutcome {
  const fail = (why: OfenWhy): OfenOutcome => ({ ok: false, why });
  if (!isOfenKey(action.pos)) return fail('missing');
  const jobs = stand.oefen[action.pos] ?? [];
  const withJobs = (next: readonly OfenJob[]): OfenStand => {
    const { [action.pos]: _old, ...rest } = stand.oefen;
    void _old;
    return { ...stand, oefen: next.length > 0 ? { ...rest, [action.pos]: next } : rest };
  };
  switch (action.act) {
    case 'add': {
      if (!isTimes(action.n) || !isJobId(op)) return fail('missing');
      const duration = durationOf(action.r, action.n);
      if (duration === null) return fail('missing');
      if (jobs.length >= OFEN_JOBS_MAX || (jobs.length === 0 && Object.keys(stand.oefen).length >= OEFEN_MAX)) return fail('full');
      const start = Math.max(now, jobs.length > 0 ? jobs[jobs.length - 1]!.ready : now);
      return { ok: true, stand: withJobs([...jobs, { id: op, r: action.r, n: action.n, ready: start + duration }]), gain: [] };
    }
    case 'cancel': {
      const i = jobs.findIndex((j) => j.id === action.job);
      if (i < 0) return fail('missing');
      const job = jobs[i]!;
      if (job.ready <= now) return fail('done');
      const recipe = ofenRecipe(job.r);
      if (!recipe) return fail('missing');
      // Die Zeit, die dieser Auftrag noch gebraucht hätte, rücken die folgenden auf.
      const rest = job.ready - Math.max(now, i > 0 ? jobs[i - 1]!.ready : now);
      const next = jobs.filter((_, k) => k !== i).map((j, k) => (k >= i ? { ...j, ready: j.ready - rest } : j));
      return { ok: true, stand: withJobs(next), gain: scaled(recipe.needs, job.n) };
    }
    case 'collect': {
      const done = jobs.filter((j) => j.ready <= now && ofenRecipe(j.r));
      if (done.length === 0) return fail('empty');
      const gain = new Map<string, number>();
      for (const j of done) {
        const makes = ofenRecipe(j.r)!.makes;
        gain.set(makes.item, (gain.get(makes.item) ?? 0) + makes.count * j.n);
      }
      return { ok: true, stand: withJobs(jobs.filter((j) => !done.includes(j))), gain: [...gain].map(([item, count]) => ({ item, count })) };
    }
    case 'up': {
      const level: number = stand.werkbaenke[action.pos] ?? 1;
      if (!isStufe(action.to) || action.to !== level + 1) return fail('done');
      if (level === 1 && Object.keys(stand.werkbaenke).length >= WERKBAENKE_MAX) return fail('full');
      return { ok: true, stand: { ...stand, werkbaenke: { ...stand.werkbaenke, [action.pos]: action.to } }, gain: [] };
    }
    case 'down': {
      const level = stand.werkbaenke[action.pos];
      if (!level) return fail('empty');
      const { [action.pos]: _old, ...rest } = stand.werkbaenke;
      void _old;
      return { ok: true, stand: { ...stand, werkbaenke: level === 3 ? { ...rest, [action.pos]: 2 } : rest }, gain: scaled(WERKBANK_UPGRADES[level], 1) };
    }
  }
}

/**
 * Liest Aufträge aus Unbekanntem; Unlesbares fällt weg. Mit `now` werden Zeitpunkte begrenzt: nie später, als alle Aufträge
 * davor und dieser zusammen dauern (eine zurückgestellte Uhr sperrt keinen Ofen, niemand schreibt ferne Zeiten hinein).
 */
export function parseOefen(raw: unknown, now?: number): Oefen {
  if (!isObj(raw)) return {};
  const out: Record<string, OfenJob[]> = {};
  for (const [key, list] of Object.entries(raw)) {
    if (Object.keys(out).length >= OEFEN_MAX) break;
    if (!isOfenKey(key) || !Array.isArray(list)) continue;
    const jobs: OfenJob[] = [];
    let cap = now ?? Number.POSITIVE_INFINITY;
    for (const j of list.slice(0, OFEN_JOBS_MAX) as unknown[]) {
      if (!isObj(j) || !isJobId(j.id) || !isRecipeId(j.r) || !isTimes(j.n) || typeof j.ready !== 'number' || !Number.isFinite(j.ready) || j.ready < 0) continue;
      cap += durationOf(j.r, j.n) ?? 0;
      const ready = Math.max(Math.min(j.ready, cap), jobs.length > 0 ? jobs[jobs.length - 1]!.ready : 0);
      jobs.push({ id: j.id, r: j.r, n: j.n, ready });
    }
    if (jobs.length > 0) out[key] = jobs;
  }
  return out;
}

export function parseWerkbaenke(raw: unknown): Werkbaenke {
  if (!isObj(raw)) return {};
  const out: Record<string, WerkbankStufe> = {};
  for (const [key, level] of Object.entries(raw)) {
    if (Object.keys(out).length >= WERKBAENKE_MAX) break;
    if (isOfenKey(key) && isStufe(level)) out[key] = level;
  }
  return out;
}

export function oefenToWire(oefen: Oefen, now: number): OefenWire {
  const out: OefenWire = {};
  for (const [key, jobs] of Object.entries(oefen)) out[key] = jobs.map((j) => ({ id: j.id, r: j.r, n: j.n, left: Math.max(0, Math.round(j.ready - now)) }));
  return out;
}

export function oefenFromWire(raw: unknown, now: number): Oefen {
  if (!isObj(raw)) return {};
  const absolute: Record<string, unknown> = {};
  for (const [key, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    absolute[key] = list.map((j: unknown) => (isObj(j) && typeof j.left === 'number' && Number.isFinite(j.left) ? { ...j, ready: now + Math.max(0, j.left) } : null));
  }
  return parseOefen(absolute, now);
}

/** Aktion aus einer Netznachricht, nur bekannte Felder; `null` bei falscher Form. */
export function cleanOfenAction(v: unknown): OfenClientAction | null {
  if (!isObj(v)) return null;
  if (v.act === 'sync') return { act: 'sync' };
  if (v.act === 'ack') return isJobId(v.grant) ? { act: 'ack', grant: v.grant } : null;
  if (v.act === 'seed') return isObj(v.oefen) && isObj(v.werkbaenke) ? { act: 'seed', oefen: v.oefen as OefenWire, werkbaenke: { ...parseWerkbaenke(v.werkbaenke) } } : null;
  if (!isOfenKey(v.pos)) return null;
  if (v.act === 'add') return isRecipeId(v.r) && isTimes(v.n) ? { act: 'add', pos: v.pos, r: v.r, n: v.n } : null;
  if (v.act === 'cancel') return isJobId(v.job) ? { act: 'cancel', pos: v.pos, job: v.job } : null;
  if (v.act === 'collect' || v.act === 'down') return { act: v.act, pos: v.pos };
  if (v.act === 'up') return isStufe(v.to) ? { act: 'up', pos: v.pos, to: v.to } : null;
  return null;
}

export interface OfenBookSnapshot {
  seeded: boolean;
  oefen: Oefen;
  werkbaenke: Werkbaenke;
  grants: Record<string, OfenGrant[]>;
  ops: [string, OfenResult][];
}

/** Stand eines Welt-Raums auf dem Server. */
export class OfenBook {
  stand: OfenStand = emptyOfenStand();
  seeded = false;
  private grants = new Map<string, OfenGrant[]>();
  private ops = new Map<string, OfenResult>();

  get used(): boolean {
    return this.seeded || this.grants.size > 0;
  }

  view(now: number): OfenView {
    return { seeded: this.seeded, oefen: oefenToWire(this.stand.oefen, now), werkbaenke: { ...this.stand.werkbaenke } };
  }

  private remember(key: string, result: OfenResult): OfenResult {
    this.ops.set(key, result);
    while (this.ops.size > OP_CACHE_MAX) this.ops.delete(this.ops.keys().next().value as string);
    return result;
  }

  /**
   * Stand der Welt, den die Leitung mitbringt: gilt nur einmal und ersetzt nie etwas, das hier schon steht. `true`, wenn er
   * übernommen wurde.
   */
  seed(oefen: OefenWire, werkbaenke: Werkbaenke, now: number): boolean {
    if (this.seeded) return false;
    this.seeded = true;
    this.stand = { oefen: { ...oefenFromWire(oefen, now), ...this.stand.oefen }, werkbaenke: { ...parseWerkbaenke(werkbaenke), ...this.stand.werkbaenke } };
    return true;
  }

  /** Ein Vorgang. Dieselbe `op` desselben Mitglieds liefert die erste Antwort noch einmal, ohne zweite Buchung. */
  act(memberId: string, op: string, action: OfenAction, now: number): { result: OfenResult; changed: boolean; grant?: OfenGrant } {
    const key = `${memberId}\u0000${op}`;
    const known = this.ops.get(key);
    if (known) return { result: known, changed: false };
    if (!this.seeded) return { result: { op, ok: false, why: 'notReady' }, changed: false };
    const out = applyOfenAction(this.stand, action, op, now);
    if (!out.ok) return { result: this.remember(key, { op, ok: false, why: out.why }), changed: false };
    this.stand = out.stand;
    const result = this.remember(key, { op, ok: true });
    if (out.gain.length === 0) return { result, changed: true };
    const grant: OfenGrant = { op, stacks: out.gain };
    this.grants.set(memberId, [...(this.grants.get(memberId) ?? []), grant]);
    return { result, changed: true, grant };
  }

  pendingGrants(memberId: string): OfenGrant[] {
    return [...(this.grants.get(memberId) ?? [])];
  }

  ackGrant(memberId: string, op: string): boolean {
    const list = this.grants.get(memberId);
    if (!list || !list.some((g) => g.op === op)) return false;
    const rest = list.filter((g) => g.op !== op);
    if (rest.length === 0) this.grants.delete(memberId);
    else this.grants.set(memberId, rest);
    return true;
  }

  removeMember(memberId: string): boolean {
    const had = this.grants.delete(memberId);
    for (const k of this.ops.keys()) if (k.startsWith(`${memberId}\u0000`)) this.ops.delete(k);
    return had;
  }

  /** Neue Welt: Öfen und Stufen entfallen; was schon jemandem gehört, bleibt. */
  reset(): void {
    this.stand = emptyOfenStand();
    this.seeded = true;
  }

  toJSON(): OfenBookSnapshot {
    return { seeded: this.seeded, oefen: this.stand.oefen, werkbaenke: this.stand.werkbaenke, grants: Object.fromEntries(this.grants), ops: [...this.ops] };
  }

  static restore(raw: unknown): OfenBook {
    const book = new OfenBook();
    if (!isObj(raw)) return book;
    book.seeded = raw.seeded === true;
    book.stand = { oefen: parseOefen(raw.oefen), werkbaenke: parseWerkbaenke(raw.werkbaenke) };
    if (isObj(raw.grants)) {
      for (const [id, list] of Object.entries(raw.grants)) {
        if (!Array.isArray(list)) continue;
        const clean = (list as OfenGrant[]).filter((g) => g && isJobId(g.op) && Array.isArray(g.stacks) && g.stacks.every((s) => s && isRecipeId(s.item) && Number.isInteger(s.count) && s.count > 0));
        if (clean.length > 0) book.grants.set(id, clean);
      }
    }
    if (Array.isArray(raw.ops)) for (const e of raw.ops.slice(-OP_CACHE_MAX) as [string, OfenResult][]) if (Array.isArray(e) && typeof e[0] === 'string' && isObj(e[1])) book.ops.set(e[0], e[1]);
    return book;
  }
}

const OFEN_ITEM = /"(brennofen|backofen)"/;
/** Blöcke 58 (Brennofen) und 59 (Backofen) in Klötzchenland; die unteren 8 Bit eines Zellwerts sind die Kennung. */
const isOfenBlock = (cell: unknown): boolean => typeof cell === 'number' && cell >= 0 && ((cell & 255) === 58 || (cell & 255) === 59);

/**
 * Enthält dieses gespeicherte Welt-Dokument etwas, das eine ältere App-Fassung beim Speichern wegwerfen würde (Ofen als
 * Block oder in einer Kiste, Aufträge, ausgebaute Werkbank)? Solche Welten liegen unter einem eigenen Schlüssel.
 */
export function hasOfenContent(doc: { oefen?: unknown; werkbaenke?: unknown; kisten?: unknown; chunks?: unknown; deltas?: unknown }): boolean {
  const filled = (v: unknown): boolean => Boolean(v) && typeof v === 'object' && Object.keys(v as object).length > 0;
  if (filled(doc.oefen) || filled(doc.werkbaenke)) return true;
  if (doc.kisten && OFEN_ITEM.test(JSON.stringify(doc.kisten))) return true;
  if (Array.isArray(doc.deltas) && doc.deltas.some((d) => Array.isArray(d) && isOfenBlock(d[4]))) return true;
  // Chunk-Abbilder sind Paare aus Länge und Zellwert.
  return Object.values((doc.chunks ?? {}) as Record<string, unknown>).some((runs) => Array.isArray(runs) && runs.some((v, i) => i % 2 === 1 && isOfenBlock(v)));
}
