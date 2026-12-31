/* Was Bedienfeld (DOM) und Zeichenfläche gemeinsam über die Bahn wissen. Rein, ohne three und DOM-Zeichnung. */
import { GRADE, MAX_RAILS, RADIUS, UP_MOST, endNear, evenOut, readRails, storageKey, type Peg, type Rail } from './railModel';
import { dockAt } from './railGuide';
import { MAX_POINTS } from '@brett-und-blatt/bahn';
import { MAX_SHARED_POINTS, railsWithout } from '@brett-und-blatt/fabrik-gelaende/rails';
import { begrenze } from '@brett-und-blatt/world-mutschelbach';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';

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
  planning: boolean;
  pegs: readonly Peg[];
  /** Gewählter Pflock, -1 = keiner. */
  chosen: number;
  /** Bogenhalbmesser (Meter) und größte Steigung (Promille) der Strecke, die gerade abgesteckt wird. */
  radius: number;
  grade: number;
  /** Blick beim Abstecken; `null`, bis er am eigenen Standort beginnt. */
  camera: { x: number; z: number; height: number } | null;
  /** Fläche, die Finger und Maus annimmt. */
  surface: HTMLElement | null;
}

/** `shared`: Die Gleise gehören einer Gruppe und stehen in `works.rails`; dieses Gerät schreibt nichts, `sync` holt sie. */
export function createRailStore(scope: string, works: () => Works | null, shared = false) {
  const read = (): string | null => {
    try {
      return localStorage.getItem(storageKey(scope));
    } catch {
      return null;
    }
  };
  let state: RailState = { rails: shared ? [] : readRails(read()), planning: false, pegs: [], chosen: -1, radius: RADIUS, grade: GRADE, camera: null, surface: null };
  const listeners = new Set<() => void>();
  const set = (next: Partial<RailState>): void => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  const keep = (rails: readonly Rail[]): void => {
    if (shared) return;
    try {
      localStorage.setItem(storageKey(scope), JSON.stringify(rails));
    } catch {
      // Ohne Speicher bleibt die Bahn bis zum Neuladen.
    }
    set({ rails });
  };
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  return {
    get: (): RailState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    open: (): void => set({ planning: true, pegs: [], chosen: -1, radius: RADIUS, grade: GRADE, camera: null }),
    close: (): void => set({ planning: false, pegs: [], chosen: -1 }),
    surface: (surface: HTMLElement | null): void => set({ surface }),
    /**
     * Antippen: einen Pflock wählen oder einen neuen anhängen. Nah am Ende einer gebauten Strecke rastet er dort ein, sonst rückt
     * er am Anfang und Ende neben das angetippte Lager (`dockAt`).
     */
    tap: (x: number, z: number): void => {
      const w = works();
      const end = w && endNear(w, state.rails, x, z);
      const near = state.pegs.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 4 || (!!end && Math.hypot(p.x - end.x, p.z - end.z) < 4));
      if (near >= 0) {
        set({ chosen: near });
        return;
      }
      if (state.pegs.length >= (shared ? MAX_SHARED_POINTS : MAX_POINTS) || state.rails.length >= MAX_RAILS) return;
      const at = end ?? { ...((w && dockAt(w, state.pegs, x, z)) ?? { x, z }), up: 0 };
      set({ pegs: [...state.pegs, { ...at, build: 'earth' }], chosen: state.pegs.length });
    },
    change: (index: number, patch: Partial<Peg>): void => {
      set({ pegs: state.pegs.map((p, i) => (i === index ? { ...p, ...patch, up: clamp(patch.up ?? p.up, -UP_MOST, UP_MOST) } : p)) });
    },
    even: (): void => {
      const w = works();
      if (w && state.pegs.length > 2) set({ pegs: evenOut(w, state.pegs) });
    },
    choose: (chosen: number): void => set({ chosen }),
    curve: (radius: number): void => set({ radius }),
    steepest: (grade: number): void => set({ grade }),
    replace: (pegs: readonly Peg[]): void => set({ pegs }),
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
    },
    zoom: (factor: number): void => {
      const c = state.camera;
      if (c) set({ camera: { ...c, height: clamp(c.height * factor, 50, 320) } });
    },
    sync: (rails: readonly Rail[]): void => {
      if (rails !== state.rails) set({ rails });
    },
    add: (rail: Rail): void => {
      set({ planning: false, pegs: [], chosen: -1 });
      keep([...state.rails, rail]);
    },
    remove: (index: number): void => keep(state.rails.filter((_, i) => i !== index)),
    /** Der Bauplatz mit dieser Nummer ist entfernt. */
    forget: (area: number): void => keep(railsWithout(state.rails, area)),
  };
}

export type RailStore = ReturnType<typeof createRailStore>;
