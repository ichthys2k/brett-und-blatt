import { ANIMAL_KINDS, TAMED_STAY_RADIUS, hashText, hashUnit, stepAnimal, type Animal, type SurfaceAt } from './tiere';
import type { ItemKey } from './hud';

/*
 * Tiere zähmen (Welten-Ausbau 3.G, #1846): reine Regeln ohne three, React und DOM. Wilde Tiere rechnet jedes Gerät selbst
 * (`tiere.ts`, Kennung aus Seed und Chunk); nur die **gezähmten** haben einen kleinen gemeinsamen Zustand: wem sie gehören,
 * ob sie folgen oder an einem Platz bleiben, ihr Name (nur aus der festen Liste `ANIMAL_NAMES`, nie Freitext) und ihr Platz.
 * Füttern mit passenden Funden; nach `TAME_FEEDINGS` Mal ist ein Tier zahm (feste Zahl, kein Zufall). Gewaltfrei: Tiere werden
 * nie verletzt, eingesperrt oder weggenommen – fremde gezähmte Tiere kann man nur streicheln.
 *
 * Im Raum entscheidet die Raumleitung (`applyTierAction`), Gäste schicken ihren Wunsch als Ereignis `tier` an sie, sie
 * antwortet allen mit dem neuen Stand `tiere`. Allein wendet das Gerät die Regel selbst an. Der Stand liegt im Dokument
 * (`KloetzchenDocument.tiere`, fehlt ohne gezähmte Tiere) und im Schnappschuss für Nachzügler.
 */

/** So oft füttern, bis ein Tier zahm ist. */
export const TAME_FEEDINGS = 3;
/** Höchstens so viele gezähmte Tiere je Spieler. */
export const MAX_TAMED_PER_PLAYER = 3;
/** Höchstens so viele gezähmte Tiere im ganzen Raum (hält den Stand unter einer Nachricht). */
export const MAX_TAMED_ROOM = 48;
/** Höchstens so viele angefangene Fütterungen merkt sich der Stand (die ältesten fallen heraus). */
export const MAX_FEEDING_PROGRESS = 32;
/** Höchstens so viele Tiere meldet ein Lage-Ereignis `tierlage` (die eigenen folgenden). */
export const MAX_TIERLAGE = MAX_TAMED_PER_PLAYER;

/** Feste Namensliste für gezähmte Tiere; ein Name ist immer ein Eintrag daraus (nie Freitext, Kinderregel). */
export const ANIMAL_NAMES: readonly string[] = [
  'Flocke',
  'Krümel',
  'Hoppel',
  'Wolke',
  'Pünktchen',
  'Socke',
  'Bommel',
  'Keks',
  'Lotte',
  'Mo',
  'Tupfen',
  'Wuschel',
  'Bohne',
  'Fips',
  'Nele',
  'Schnuffel',
];

/** Deutsche Namen der Tierarten (Kennungen aus `ANIMAL_KINDS`). */
export const ANIMAL_KIND_NAMES: Readonly<Record<string, string>> = {
  hase: 'Hase',
  schaf: 'Schaf',
  kuh: 'Kuh',
  schwein: 'Schwein',
  ente: 'Ente',
  hahn: 'Hahn',
  taube: 'Taube',
  eichhoernchen: 'Eichhörnchen',
  ziege: 'Ziege',
  fuchs: 'Fuchs',
};

/** Was ein Tier gern frisst (Fundstücke aus `hud.ts`); das erste ist der Vorschlag. */
const FOOD: Readonly<Record<string, readonly ItemKey[]>> = {
  hase: ['gras', 'laub'],
  schaf: ['gras', 'laub'],
  kuh: ['gras', 'laub'],
  ziege: ['laub', 'gras'],
  schwein: ['erde', 'gras'],
  ente: ['gras', 'sand'],
  hahn: ['gras', 'sand'],
  taube: ['gras', 'sand'],
  eichhoernchen: ['zweig', 'laub'],
  fuchs: ['laub', 'gras'],
};

export function foodOf(kind: string): readonly ItemKey[] {
  return FOOD[kind] ?? ['gras'];
}

export function animalKindName(kind: string): string {
  return ANIMAL_KIND_NAMES[kind] ?? 'Tier';
}

export type TierAction = 'fuettern' | 'folgen' | 'bleiben' | 'name' | 'freilassen';
export const TIER_ACTIONS: readonly TierAction[] = ['fuettern', 'folgen', 'bleiben', 'name', 'freilassen'];

export type TierPos = readonly [number, number, number];

export interface TamedAnimal {
  kind: string;
  owner: string;
  /** Folgt dem Besitzer (`true`) oder bleibt an `at` („bleib hier“). */
  follow: boolean;
  /** Index in `ANIMAL_NAMES`. */
  name: number;
  /** Platz des Tiers (zuletzt gemeldet bzw. wo es bleiben soll). */
  at: TierPos;
}

export interface TameState {
  /** Angefangene Fütterungen wilder Tiere: wer zuletzt gefüttert hat und wie oft. */
  fed: Readonly<Record<string, { by: string; n: number }>>;
  tamed: Readonly<Record<string, TamedAnimal>>;
}

export const EMPTY_TAME_STATE: TameState = { fed: {}, tamed: {} };

/** Wunsch eines Spielers an ein Tier (an die Raumleitung bzw. allein direkt angewendet). */
export interface TierEvent {
  type: 'tier';
  id: string;
  action: TierAction;
  /** Platz des Tiers beim Füttern bzw. bei „bleib hier“. */
  at?: TierPos;
  /** Neuer Name (Index in `ANIMAL_NAMES`) bei `name`. */
  name?: number;
  by: string;
}

/** Neuer Stand von der Raumleitung an alle. */
export interface TiereEvent {
  type: 'tiere';
  state: TameState;
  by: string;
}

/** Lage der eigenen folgenden Tiere (der Besitzer rechnet sie und meldet sie etwa einmal je Sekunde). */
export interface TierlageEvent {
  type: 'tierlage';
  /** Je Tier `[id, x, y, z]`. */
  l: (readonly [string, number, number, number])[];
  by: string;
}

export type TierNetEvent = TierEvent | TiereEvent | TierlageEvent;

/** Kennung eines Tiers aus `animalsOfChunk`: `t<cx>_<cz>_<i>`. */
const ANIMAL_ID = /^t(-?\d{1,3})_(-?\d{1,3})_([01])$/;

export function parseAnimalId(id: string): { cx: number; cz: number; index: number } | null {
  const m = typeof id === 'string' ? ANIMAL_ID.exec(id) : null;
  return m ? { cx: Number(m[1]), cz: Number(m[2]), index: Number(m[3]) } : null;
}

/**
 * Art des Tiers mit dieser Kennung in einer Welt mit diesem Seed, oder `null`, wenn es dort kein solches Tier gibt. Dieselbe
 * Rechnung wie `animalsOfChunk` (Zahl und Art hängen nur von Seed und Chunk ab, nicht vom Gelände).
 */
export function animalKindOfId(seed: string, id: string): string | null {
  const p = parseAnimalId(id);
  if (!p) return null;
  const s = hashText(seed);
  const roll = hashUnit(s, p.cx, p.cz, 1);
  const count = roll < 0.45 ? 0 : roll < 0.85 ? 1 : 2;
  if (p.index >= count) return null;
  return ANIMAL_KINDS[Math.floor(hashUnit(s, p.cx, p.cz, 30 + p.index) * ANIMAL_KINDS.length)]!;
}

/** Vorschlag für den ersten Namen: fest aus der Kennung (gleich auf allen Geräten). */
export function defaultNameIndex(id: string): number {
  return hashText(id) % ANIMAL_NAMES.length;
}

export function tamedName(t: Pick<TamedAnimal, 'name'>): string {
  return ANIMAL_NAMES[t.name] ?? ANIMAL_NAMES[0]!;
}

/** Nächster Name der Liste (für „Anderer Name“). */
export function nextNameIndex(current: number): number {
  return (((current + 1) % ANIMAL_NAMES.length) + ANIMAL_NAMES.length) % ANIMAL_NAMES.length;
}

export function tamedOf(state: TameState | undefined, owner: string): string[] {
  if (!state) return [];
  return Object.keys(state.tamed).filter((id) => state.tamed[id]!.owner === owner).sort();
}

export type TierResult =
  | { ok: true; state: TameState; kind: 'gefuettert'; n: number }
  | { ok: true; state: TameState; kind: 'zahm' | 'folgt' | 'bleibt' | 'benannt' | 'frei' | 'freut-sich' }
  | { ok: false; reason: string };

const KEINES = 'Dieses Tier gibt es hier nicht.';
export const TIER_NOT_YOURS = 'Dieses Tier hat schon ein Zuhause bei jemand anderem. Streicheln geht immer.';
export const TIER_TOO_MANY = `Du hast schon ${MAX_TAMED_PER_PLAYER} Tierfreunde. Lass einen frei, dann ist wieder Platz.`;
export const TIER_ROOM_FULL = 'In dieser Welt haben schon sehr viele Tiere ein Zuhause.';

const isActor = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Grob innerhalb der größten Welt (±32 Chunks waagerecht, Höhe bis 64). */
function isTierPos(v: unknown): v is TierPos {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    v.every(isFiniteNumber) &&
    Math.abs(v[0] as number) <= 2048 &&
    Math.abs(v[2] as number) <= 2048 &&
    (v[1] as number) >= 0 &&
    (v[1] as number) <= 64
  );
}
const roundPos = (p: TierPos): TierPos => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, Math.round(p[2] * 100) / 100];

/**
 * Wendet einen Wunsch auf den Stand an (Raumleitung bzw. allein). Gleiche Eingabe, gleiches Ergebnis; nichts Zufälliges.
 * Füttern zählt je Tier für die Person, die zuletzt gefüttert hat; füttert jemand anderes, beginnt die Zählung für sie neu.
 */
export function applyTierAction(state: TameState | undefined, ev: TierEvent, seed: string): TierResult {
  const cur = state ?? EMPTY_TAME_STATE;
  const kind = animalKindOfId(seed, ev.id);
  if (!kind) return { ok: false, reason: KEINES };
  const tamed = cur.tamed[ev.id];

  if (ev.action === 'fuettern') {
    if (tamed) {
      if (tamed.owner !== ev.by) return { ok: false, reason: TIER_NOT_YOURS };
      return { ok: true, state: cur, kind: 'freut-sich' };
    }
    const prev = cur.fed[ev.id];
    const n = prev && prev.by === ev.by ? prev.n + 1 : 1;
    const { [ev.id]: _gone, ...restFed } = cur.fed;
    void _gone;
    if (n < TAME_FEEDINGS) {
      const fed = trimFed({ ...restFed, [ev.id]: { by: ev.by, n } });
      return { ok: true, state: { fed, tamed: cur.tamed }, kind: 'gefuettert', n };
    }
    if (tamedOf(cur, ev.by).length >= MAX_TAMED_PER_PLAYER) return { ok: false, reason: TIER_TOO_MANY };
    if (Object.keys(cur.tamed).length >= MAX_TAMED_ROOM) return { ok: false, reason: TIER_ROOM_FULL };
    const at = ev.at && isTierPos(ev.at) ? roundPos(ev.at) : ([0, 0, 0] as const);
    return {
      ok: true,
      kind: 'zahm',
      state: { fed: restFed, tamed: { ...cur.tamed, [ev.id]: { kind, owner: ev.by, follow: true, name: defaultNameIndex(ev.id), at } } },
    };
  }

  // Alles Weitere darf nur, wem das Tier gehört.
  if (!tamed) return { ok: false, reason: 'Dieses Tier ist noch nicht zahm. Füttere es erst.' };
  if (tamed.owner !== ev.by) return { ok: false, reason: TIER_NOT_YOURS };
  const put = (next: TamedAnimal): TameState => ({ fed: cur.fed, tamed: { ...cur.tamed, [ev.id]: next } });
  switch (ev.action) {
    case 'folgen':
      return { ok: true, kind: 'folgt', state: put({ ...tamed, follow: true }) };
    case 'bleiben':
      return { ok: true, kind: 'bleibt', state: put({ ...tamed, follow: false, at: ev.at && isTierPos(ev.at) ? roundPos(ev.at) : tamed.at }) };
    case 'name':
      if (!Number.isInteger(ev.name) || ev.name! < 0 || ev.name! >= ANIMAL_NAMES.length) return { ok: false, reason: 'Diesen Namen gibt es nicht.' };
      return { ok: true, kind: 'benannt', state: put({ ...tamed, name: ev.name! }) };
    case 'freilassen': {
      const { [ev.id]: _gone, ...rest } = cur.tamed;
      void _gone;
      return { ok: true, kind: 'frei', state: { fed: cur.fed, tamed: rest } };
    }
  }
  return { ok: false, reason: KEINES };
}

function trimFed(fed: Record<string, { by: string; n: number }>): Record<string, { by: string; n: number }> {
  const keys = Object.keys(fed);
  if (keys.length <= MAX_FEEDING_PROGRESS) return fed;
  // Einfügereihenfolge = älteste zuerst; die ältesten angefangenen Fütterungen fallen heraus.
  return Object.fromEntries(keys.slice(keys.length - MAX_FEEDING_PROGRESS).map((k) => [k, fed[k]!]));
}

/** Kurzer, freundlicher Text zum Ergebnis (für das Ereignisband; nie Drucksprache). */
export function tierResultText(result: TierResult, animal: { kind: string; name?: number }): string {
  if (!result.ok) return result.reason;
  const art = animalKindName(animal.kind);
  const name = animal.name !== undefined ? (ANIMAL_NAMES[animal.name] ?? art) : art;
  switch (result.kind) {
    case 'gefuettert': {
      const rest = TAME_FEEDINGS - result.n;
      return `${art}: lecker! Noch ${rest} Mal füttern, dann ist es dein Freund.`;
    }
    case 'zahm':
      return `${art} ist jetzt dein Freund und heißt ${name}. Es folgt dir.`;
    case 'folgt':
      return `${name} folgt dir.`;
    case 'bleibt':
      return `${name} bleibt hier.`;
    case 'benannt':
      return `Dein Tier heißt jetzt ${name}.`;
    case 'frei':
      return `${name} ist wieder frei und bleibt in der Gegend.`;
    case 'freut-sich':
      return `${name} freut sich.`;
  }
}

/** Prüft ein Wunsch-Ereignis `tier` (Form, Absender). Ob es erlaubt ist, entscheidet `applyTierAction`. */
export function isValidTierEvent(ev: Record<string, unknown>, senderId: string): boolean {
  if (!isActor(ev.by) || ev.by !== senderId) return false;
  if (ev.type !== 'tier') return false;
  if (typeof ev.id !== 'string' || !parseAnimalId(ev.id)) return false;
  if (typeof ev.action !== 'string' || !(TIER_ACTIONS as readonly string[]).includes(ev.action)) return false;
  if (ev.at !== undefined && !isTierPos(ev.at)) return false;
  if (ev.name !== undefined && (!Number.isInteger(ev.name) || (ev.name as number) < 0 || (ev.name as number) >= ANIMAL_NAMES.length)) return false;
  return true;
}

/** Prüft ein Lage-Ereignis `tierlage`: höchstens drei Tiere, Kennungen und Lagen in Form. */
export function isValidTierlageEvent(ev: Record<string, unknown>, senderId: string): boolean {
  if (!isActor(ev.by) || ev.by !== senderId || ev.type !== 'tierlage') return false;
  const l = ev.l;
  return (
    Array.isArray(l) &&
    l.length >= 1 &&
    l.length <= MAX_TIERLAGE &&
    l.every((e) => Array.isArray(e) && e.length === 4 && typeof e[0] === 'string' && parseAnimalId(e[0]) !== null && isTierPos(e.slice(1)))
  );
}

/** Prüft einen Stand (aus Netz oder Speicher) streng. */
export function isValidTameState(raw: unknown): raw is TameState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const s = raw as Record<string, unknown>;
  if (!s.fed || typeof s.fed !== 'object' || Array.isArray(s.fed)) return false;
  if (!s.tamed || typeof s.tamed !== 'object' || Array.isArray(s.tamed)) return false;
  const fed = Object.entries(s.fed as Record<string, unknown>);
  const tamed = Object.entries(s.tamed as Record<string, unknown>);
  if (fed.length > MAX_FEEDING_PROGRESS || tamed.length > MAX_TAMED_ROOM) return false;
  for (const [id, f] of fed) {
    if (!parseAnimalId(id) || !f || typeof f !== 'object') return false;
    const e = f as Record<string, unknown>;
    if (!isActor(e.by) || !Number.isInteger(e.n) || (e.n as number) < 1 || (e.n as number) >= TAME_FEEDINGS) return false;
  }
  const perOwner = new Map<string, number>();
  for (const [id, t] of tamed) {
    if (!parseAnimalId(id) || !t || typeof t !== 'object') return false;
    const e = t as Record<string, unknown>;
    if (typeof e.kind !== 'string' || !ANIMAL_KINDS.includes(e.kind)) return false;
    if (!isActor(e.owner) || typeof e.follow !== 'boolean' || !isTierPos(e.at)) return false;
    if (!Number.isInteger(e.name) || (e.name as number) < 0 || (e.name as number) >= ANIMAL_NAMES.length) return false;
    const n = (perOwner.get(e.owner) ?? 0) + 1;
    if (n > MAX_TAMED_PER_PLAYER) return false;
    perOwner.set(e.owner, n);
  }
  return true;
}

/** Stand aus dem Speicher: Ungültiges ergibt `undefined` (ein altes Dokument ohne Tiere lädt unverändert). */
export function parseTameState(raw: unknown): TameState | undefined {
  if (!isValidTameState(raw)) return undefined;
  const clean = structuredClone(raw) as TameState;
  return Object.keys(clean.tamed).length > 0 || Object.keys(clean.fed).length > 0 ? clean : undefined;
}

/** Feld fürs Dokument: fehlt, solange kein Tier zahm ist und niemand gerade füttert. */
export function tiereField(state: TameState | undefined): { tiere?: TameState } {
  return state && (Object.keys(state.tamed).length > 0 || Object.keys(state.fed).length > 0) ? { tiere: state } : {};
}

/**
 * Die gezähmten Tiere als bewegte Figuren (jedes Gerät rechnet sie selbst aus dem gemeinsamen Stand): Ein folgendes Tier
 * läuft zur Lage seines Besitzers (eigene Figur bzw. Fernfigur), ein bleibendes um seinen Platz. Der Besitzer meldet die
 * Lage seiner folgenden Tiere etwa einmal je Sekunde (`tierlage`); die anderen Geräte gleichen damit ab (`correct`).
 */
export class TamedHerd {
  private readonly animals = new Map<string, Animal>();
  private readonly atKey = new Map<string, string>();
  /** Das Tier, auf dem der Besitzer gerade reitet (Reiten 3.G): es folgt dem Reiter und rechnet keinen eigenen Schritt. */
  ridden: string | null = null;

  /** Stand übernehmen: neue Tiere erscheinen an ihrem Platz, freigelassene verschwinden (wieder als wildes Tier). */
  sync(state: TameState | undefined, surfaceAt: SurfaceAt): void {
    const tamed = state?.tamed ?? {};
    for (const id of [...this.animals.keys()]) {
      if (!tamed[id]) {
        this.animals.delete(id);
        this.atKey.delete(id);
      }
    }
    for (const [id, t] of Object.entries(tamed)) {
      const key = `${t.at[0]},${t.at[1]},${t.at[2]}:${t.follow ? 1 : 0}`;
      const have = this.animals.get(id);
      if (have) {
        if (this.atKey.get(id) !== key && !t.follow) {
          // „Bleib hier“: der neue Platz wird das Zuhause.
          this.animals.set(id, { ...have, homeX: t.at[0], homeZ: t.at[2] });
        }
        this.atKey.set(id, key);
        continue;
      }
      const y = surfaceAt(t.at[0], t.at[2]) ?? t.at[1];
      this.animals.set(id, {
        id,
        kind: t.kind,
        x: t.at[0],
        y,
        z: t.at[2],
        yaw: hashUnit(hashText(id), 7) * Math.PI * 2,
        vx: 0,
        vz: 0,
        homeX: t.at[0],
        homeZ: t.at[2],
        phase: 0,
        timer: 1,
        walking: false,
      });
      this.atKey.set(id, key);
    }
  }

  step(dt: number, surfaceAt: SurfaceAt, state: TameState | undefined, opts: { night?: boolean; ownerPos: (owner: string) => { x: number; z: number } | null }): void {
    for (const [id, a] of this.animals) {
      const t = state?.tamed[id];
      if (!t || id === this.ridden) continue;
      const target = t.follow ? opts.ownerPos(t.owner) : null;
      this.animals.set(id, stepAnimal(a, dt, surfaceAt, target ? { follow: target } : { night: opts.night ?? false, homeRadius: TAMED_STAY_RADIUS }));
    }
  }

  /** Lage vom Besitzer: weit daneben springt das Tier hin, sonst rückt es halb heran. */
  correct(id: string, x: number, y: number, z: number): void {
    const a = this.animals.get(id);
    if (!a) return;
    const far = Math.hypot(a.x - x, a.z - z) > 3;
    this.animals.set(id, far ? { ...a, x, y, z, homeX: x, homeZ: z } : { ...a, x: (a.x + x) / 2, z: (a.z + z) / 2, y: Math.max(a.y, y) });
  }

  /** Das Tier unter den Reiter setzen (Füße des Tiers, Blickrichtung des Reiters); das Zuhause rückt mit. */
  place(id: string, x: number, y: number, z: number, yaw: number): void {
    const a = this.animals.get(id);
    if (!a) return;
    this.animals.set(id, { ...a, x, y, z, yaw, homeX: x, homeZ: z, vx: 0, vz: 0 });
  }

  /** Lage der folgenden Tiere eines Besitzers fürs Ereignis `tierlage`. */
  followingOf(state: TameState | undefined, owner: string): [string, number, number, number][] {
    const out: [string, number, number, number][] = [];
    for (const id of tamedOf(state, owner)) {
      const a = this.animals.get(id);
      if (a && state!.tamed[id]!.follow) out.push([id, Math.round(a.x * 100) / 100, Math.round(a.y * 100) / 100, Math.round(a.z * 100) / 100]);
    }
    return out.slice(0, MAX_TIERLAGE);
  }

  get(id: string): Animal | undefined {
    return this.animals.get(id);
  }

  list(): Animal[] {
    return [...this.animals.values()];
  }
}

/** Zähmen ist standardmäßig an (seit 19.12.2026); aus mit `?zaehmen=0` (Adresse oder Hash) oder gespeichert `0` unter `brett-und-blatt:zaehmen`. */
export const TAMING_SWITCH_KEY = 'brett-und-blatt:zaehmen';

export function tamingEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('zaehmen');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

/** Alle festen Texte dieses Moduls (für die Drucktext-Prüfung in den Tests). */
export function tamingTexts(): string[] {
  return [KEINES, TIER_NOT_YOURS, TIER_TOO_MANY, TIER_ROOM_FULL];
}
