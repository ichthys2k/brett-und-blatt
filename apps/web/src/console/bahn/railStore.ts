/* Was Bedienfeld (DOM) und Zeichenfläche gemeinsam über die Bahn wissen. Rein, ohne three und DOM-Zeichnung. */
import { GRADE, MAX_PLANS, MAX_RAILS, RADIUS, UP_MOST, endNear, evenOut, pegsOf, planKey, radiusOf, readRailPlans, readRails, planRail, storageKey, suggestJob, type Peg, type Rail, type RailPlan } from './railModel';
import { dockAt } from './railGuide';
import { createAim, createSight } from './railAim';
import { MAX_POINTS, type Track } from '@brett-und-blatt/bahn';
import { MAX_SHARED_POINTS, railsWithout } from '@brett-und-blatt/fabrik-gelaende/rails';
import { begrenze } from '@brett-und-blatt/world-mutschelbach';
import { refOf } from '@brett-und-blatt/fabrik-gelaende/railPlans';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import type { RailEarth } from './railEarth';
import type { SuggestJob } from './railSuggest';

/** Lager weiter weg (Meter) gehören zu einer anderen Gegend. */
const NEARBY = 400;

/** Ausschnitt, der alle Lager um `(x, z)` zeigt; ohne eines bleibt er am Standort. */
export function frame(stores: readonly { x: number; z: number }[], x: number, z: number): { x: number; z: number; height: number } {
  const near = stores.filter((s) => Math.hypot(s.x - x, s.z - z) < NEARBY);
  if (near.length === 0) return { x, z, height: 160 };
  const [xs, zs] = [near.map((s) => s.x), near.map((s) => s.z)];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, height: Math.min(240, Math.max(90, Math.max(x1 - x0, z1 - z0) * 1.15)) };
}

export interface RailState {
  rails: readonly Rail[];
  /** Gespeicherte, noch nicht gebaute Strecken; in der gemeinsamen Stadt die aller (`works.plans`). */
  plans: readonly RailPlan[];
  /** Planung, die gerade geändert wird, -1 = keine. */
  editing: number;
  planning: boolean;
  /** Steckt die Figur die Strecke selbst ab (Fadenkreuz)? Sonst der Blick von oben. */
  figur: boolean;
  pegs: readonly Peg[];
  /** Gewählter Pflock, -1 = keiner. */
  chosen: number;
  /** Bogenhalbmesser (Meter) und größte Steigung (Promille) der Strecke, die gerade abgesteckt wird. */
  radius: number;
  grade: number;
  /** „Weg vorschlagen“: läuft gerade bzw. hat nichts gefunden; gilt nur für die jetzigen Pflöcke und Grenzen. */
  seek: 'busy' | 'none' | null;
  /** Blick beim Abstecken; `null`, bis er am eigenen Standort beginnt. */
  camera: { x: number; z: number; height: number } | null;
  /** Fläche, die Finger und Maus annimmt. */
  surface: HTMLElement | null;
}

/** Rechnet einen Vorschlag und meldet ihn an `done`; zurück kommt der Abbruch. */
export type Seek = (job: SuggestJob, done: (track: Track | null) => void) => () => void;

const seekInWorker: Seek = (job, done) => {
  if (typeof Worker === 'undefined') {
    done(null);
    return () => undefined;
  }
  const worker = new Worker(new URL('./railSuggest.worker.ts', import.meta.url), { type: 'module' });
  const finish = (track: Track | null): void => {
    worker.terminate();
    done(track);
  };
  worker.onmessage = (e: MessageEvent<Track | null>) => finish(e.data);
  worker.onerror = () => finish(null);
  worker.postMessage(job, [job.cm.buffer, job.top.buffer, job.tabu.buffer]);
  return () => worker.terminate();
};

/** `earth`: Führen Arbeiter den Erdbau aus, zählen Höhen und Sperren ihres Bodens. `shared`: Die Gleise gehören einer Gruppe und stehen in `works.rails`; dieses Gerät schreibt nichts, `sync` holt sie. */
export function createRailStore(scope: string, works: () => Works | null, shared = false, seek: Seek = seekInWorker, earth: () => RailEarth | null = () => null) {
  const read = (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  let state: RailState = { rails: shared ? [] : readRails(read(storageKey(scope))), plans: shared ? [] : readRailPlans(read(planKey(scope))), editing: -1, planning: false, figur: false, pegs: [], chosen: -1, radius: RADIUS, grade: GRADE, seek: null, camera: null, surface: null };
  const listeners = new Set<() => void>();
  let stop: (() => void) | null = null;
  const set = (next: Partial<RailState>): void => {
    // Wer Pflöcke oder Grenzen ändert, will den alten Vorschlag nicht mehr.
    const stale = (['pegs', 'radius', 'grade'] as const).some((key) => next[key] !== undefined && next[key] !== state[key]);
    if (stale) {
      stop?.();
      stop = null;
    }
    state = { ...state, ...(stale ? { seek: null } : {}), ...next };
    for (const listener of listeners) listener();
  };
  const write = (key: string, value: unknown): void => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ohne Speicher bleibt die Bahn bis zum Neuladen.
    }
  };
  const keep = (rails: readonly Rail[]): void => {
    if (shared) return;
    write(storageKey(scope), rails);
    set({ rails });
  };
  const keepPlans = (plans: readonly RailPlan[]): void => {
    if (shared) return;
    write(planKey(scope), plans);
    set({ plans });
  };
  const rules = (): RailEarth | null => {
    const now = earth();
    return now?.ordering ? now : null;
  };
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  const aim = createAim();
  const sight = createSight();
  /** Der Pflock, den ein Antippen bei `(x, z)` setzt; eine Zahl: dort steht schon der Pflock; `null`: Mehr geht nicht. */
  const pegAt = (x: number, z: number): Peg | number | null => {
    const w = works();
    const end = w && endNear(w, state.rails, x, z, rules()?.shown);
    const near = state.pegs.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 4 || (!!end && Math.hypot(p.x - end.x, p.z - end.z) < 4));
    if (near >= 0) return near;
    if (state.pegs.length >= (shared ? MAX_SHARED_POINTS : MAX_POINTS) || state.rails.length >= MAX_RAILS) return null;
    return { ...(end ?? { ...((w && dockAt(w, state.pegs, x, z, rules()?.site.blocked)) ?? { x, z }), up: 0 }), build: 'earth' };
  };
  let quiet = false;
  /** Sucht vom ersten zum letzten Pflock einen Weg; `unasked`: ohne Fund bleibt es still bei der eigenen Strecke. */
  const suggest = (unasked = false): void => {
    const w = works();
    const [from, to] = [state.pegs[0], state.pegs.at(-1)];
    if (!w || !from || !to || from === to) return;
    if (state.seek === 'busy') {
      // Wer während der stillen Suche selbst fragt, bekommt auch eine Antwort.
      quiet &&= unasked;
      return;
    }
    quiet = unasked;
    set({ seek: 'busy' });
    stop = seek(suggestJob(w, from, to, state, rules()?.siteAlong(from, to)), (track) => {
      stop = null;
      if (!track) return set({ seek: quiet ? null : 'none' });
      const pegs = pegsOf(w, track, rules()?.shown);
      set({ pegs, chosen: pegs.length - 1, seek: null });
    });
  };
  /** Führt die gerade Strecke von Lager zu Lager, passt aber nicht, wird gleich ein Weg gesucht. */
  const findWay = (): void => {
    const w = works();
    if (!w || state.pegs.length !== 2) return;
    const { from, to, problems } = planRail(w, state.pegs, { radius: state.radius, grade: state.grade, earth: rules() });
    if (from && to && from.area !== to.area && problems.length > 0) suggest(true);
  };
  const tap = (x: number, z: number): void => {
    const at = pegAt(x, z);
    aim.set(null);
    if (typeof at === 'number') return set({ chosen: at });
    if (!at) return;
    set({ pegs: [...state.pegs, at], chosen: state.pegs.length });
    findWay();
  };
  return {
    shared,
    /** Wohin die Strecke gerade zeigt; für sich, damit nicht bei jeder Mausbewegung die ganze Bahn nachrechnet. */
    aim,
    /** Was die Figur mit dem Fadenkreuz trifft. */
    sight,
    pegAt,
    /** Gewählte Ware je Strecke (`refOf`), bis der Boden fertig ist. Nur für diesen Besuch; danach fragt das Bedienfeld. */
    wishes: new Map<string, number>(),
    /** Materialbestellung je Strecke (`refOf`), nur für diesen Besuch; nach dem Laden findet `railGoods.ts` sie wieder. */
    orders: new Map<string, number>(),
    get: (): RailState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    open: (): void => (aim.set(null), set({ planning: true, figur: false, pegs: [], chosen: -1, editing: -1, radius: RADIUS, grade: GRADE, camera: null })),
    close: (): void => set({ planning: false, pegs: [], chosen: -1, editing: -1 }),
    surface: (surface: HTMLElement | null): void => set({ surface }),
    /**
     * Antippen: einen Pflock wählen oder einen neuen anhängen. Nah am Ende einer gebauten Strecke rastet er dort ein, sonst rückt
     * er am Anfang und Ende neben das angetippte Lager (`dockAt`). Passt der zweite Punkt am Lager nicht, wird ein Weg gesucht.
     */
    tap,
    /** „Punkt hier setzen“: dasselbe an der Stelle unter dem Fadenkreuz der Figur. */
    tapHere: (): void => {
      const at = sight.at();
      if (at) tap(at.x, at.z);
    },
    /** Wechselt zwischen Figur und Blick von oben; der beginnt wieder dort, wo man steht. */
    view: (figur: boolean): void => (aim.set(null), set(figur ? { figur } : { figur, camera: null })),
    change: (index: number, patch: Partial<Peg>): void => {
      set({ pegs: state.pegs.map((p, i) => (i === index ? { ...p, ...patch, up: clamp(patch.up ?? p.up, -UP_MOST, UP_MOST) } : p)) });
    },
    even: (): void => {
      const w = works();
      if (w && state.pegs.length > 2) set({ pegs: evenOut(w, state.pegs, rules()?.shown) });
    },
    choose: (chosen: number): void => set({ chosen }),
    curve: (radius: number): void => set({ radius }),
    steepest: (grade: number): void => set({ grade }),
    replace: (pegs: readonly Peg[]): void => set({ pegs }),
    /** Sucht vom ersten zum letzten Pflock einen Weg; findet sich einer, ersetzt er die Pflöcke. */
    suggest: (): void => suggest(),
    removePeg: (index: number): void => set({ pegs: state.pegs.filter((_, i) => i !== index), chosen: Math.min(index, state.pegs.length - 2) }),
    /** Der Blick von oben beginnt so, dass die Lager in der Nähe (wo man gerade steht) alle zu sehen sind. */
    look: (x: number, z: number): void => {
      const w = works();
      if (!state.camera) set({ camera: frame(w ? w.stores().map((s) => w.centre(s.ref)) : [], x, z) });
    },
    pan: (dx: number, dz: number): void => {
      const c = state.camera;
      if (!c) return;
      const [x, z] = begrenze(c.x + dx, c.z + dz);
      set({ camera: { ...c, x, z } });
      aim.set({ x, z });
    },
    zoom: (factor: number): void => {
      const c = state.camera;
      if (c) set({ camera: { ...c, height: clamp(c.height * factor, 50, 320) } });
    },
    sync: (rails: readonly Rail[], plans: readonly RailPlan[] = []): void => {
      if (rails === state.rails && plans === state.plans) return;
      // Andere planen auch: Die Planung, die man gerade ändert, kann verrutscht oder verschwunden sein.
      const old = state.plans[state.editing];
      const editing = old ? plans.findIndex((plan) => plan === old || refOf(plan) === refOf(old)) : -1;
      set({ rails, plans, editing });
    },
    /** Die abgesteckte Strecke liegt als Planung in der Stadt. */
    drafted: (): void => set({ pegs: [], chosen: -1, editing: -1 }),
    /** `planned`: die Planung, aus der die Strecke gebaut wurde; sie ist damit erledigt. */
    add: (rail: Rail, planned = -1): void => {
      set({ planning: false, pegs: [], chosen: -1, editing: -1 });
      keep([...state.rails, rail]);
      if (planned >= 0) keepPlans(state.plans.filter((_, i) => i !== planned));
    },
    /** Auf fertigem Boden ist aus der Planung ein Gleis geworden; was gerade abgesteckt wird, bleibt. */
    settle: (rail: Rail, planned: number): void => {
      if (planned === state.editing) set({ pegs: [], chosen: -1, editing: -1 });
      else if (planned < state.editing) set({ editing: state.editing - 1 });
      keep([...state.rails, rail]);
      keepPlans(state.plans.filter((_, i) => i !== planned));
    },
    /** Legt die abgesteckte Strecke ab bzw. ersetzt die Planung, die gerade geändert wird. */
    savePlan: (plan: RailPlan): void => {
      const { editing, plans } = state;
      if (shared || (editing < 0 && plans.length >= MAX_PLANS)) return;
      set({ pegs: [], chosen: -1, editing: -1 });
      keepPlans(editing < 0 ? [...plans, plan] : plans.map((old, i) => (i === editing ? plan : old)));
    },
    editPlan: (index: number): void => {
      const w = works();
      const plan = state.plans[index];
      if (!w || !plan) return;
      const pegs = pegsOf(w, plan.track, rules()?.shown);
      set({ pegs, chosen: pegs.length - 1, editing: index, radius: radiusOf(plan.track), grade: GRADE, camera: frame(pegs, pegs[0]!.x, pegs[0]!.z) });
    },
    dropPlan: (index: number): void => {
      const { editing } = state;
      if (index === editing) set({ pegs: [], chosen: -1, editing: -1 });
      else if (index < editing) set({ editing: editing - 1 });
      keepPlans(state.plans.filter((_, i) => i !== index));
    },
    remove: (index: number): void => keep(state.rails.filter((_, i) => i !== index)),
    /** Der Bauplatz mit dieser Nummer ist entfernt. */
    forget: (area: number): void => keep(railsWithout(state.rails, area)),
  };
}

export type RailStore = ReturnType<typeof createRailStore>;
