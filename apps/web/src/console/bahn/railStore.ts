/* Was Bedienfeld (DOM) und Zeichenfläche gemeinsam über die Bahn wissen. Rein, ohne three und DOM-Zeichnung. */
import { MAX_RAILS, UP_MOST, evenOut, readRails, storageKey, type Peg, type Rail } from './railModel';
import { MAX_POINTS } from '@brett-und-blatt/bahn';
import type { Works } from '../fabrikGelaende/works';

export interface RailState {
  rails: readonly Rail[];
  planning: boolean;
  pegs: readonly Peg[];
  /** Gewählter Pflock, -1 = keiner. */
  chosen: number;
  camera: { x: number; z: number; height: number };
  /** Fläche, die Finger und Maus annimmt. */
  surface: HTMLElement | null;
}

export function createRailStore(scope: string, works: () => Works | null) {
  const read = (): string | null => {
    try {
      return localStorage.getItem(storageKey(scope));
    } catch {
      return null;
    }
  };
  let state: RailState = { rails: readRails(read()), planning: false, pegs: [], chosen: -1, camera: { x: 748, z: 938, height: 200 }, surface: null };
  const listeners = new Set<() => void>();
  const set = (next: Partial<RailState>): void => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  const keep = (rails: readonly Rail[]): void => {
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
    open: (): void => set({ planning: true, pegs: [], chosen: -1 }),
    close: (): void => set({ planning: false, pegs: [], chosen: -1 }),
    surface: (surface: HTMLElement | null): void => set({ surface }),
    /** Antippen: einen Pflock wählen oder einen neuen anhängen. Er bleibt, wo man tippt, damit das Gleis neben dem Lager enden kann. */
    tap: (x: number, z: number): void => {
      const near = state.pegs.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 4);
      if (near >= 0) {
        set({ chosen: near });
        return;
      }
      if (state.pegs.length >= MAX_POINTS || state.rails.length >= MAX_RAILS) return;
      set({ pegs: [...state.pegs, { x, z, up: 0, build: 'earth' }], chosen: state.pegs.length });
    },
    change: (index: number, patch: Partial<Peg>): void => {
      set({ pegs: state.pegs.map((p, i) => (i === index ? { ...p, ...patch, up: clamp(patch.up ?? p.up, -UP_MOST, UP_MOST) } : p)) });
    },
    even: (): void => {
      const w = works();
      if (w && state.pegs.length > 2) set({ pegs: evenOut(w, state.pegs) });
    },
    choose: (chosen: number): void => set({ chosen }),
    removePeg: (index: number): void => set({ pegs: state.pegs.filter((_, i) => i !== index), chosen: Math.min(index, state.pegs.length - 2) }),
    pan: (dx: number, dz: number): void => {
      const c = state.camera;
      set({ camera: { ...c, x: clamp(c.x + dx, 600, 940), z: clamp(c.z + dz, 760, 1120) } });
    },
    zoom: (factor: number): void => {
      const c = state.camera;
      set({ camera: { ...c, height: clamp(c.height * factor, 50, 320) } });
    },
    add: (rail: Rail): void => {
      set({ planning: false, pegs: [], chosen: -1 });
      keep([...state.rails, rail]);
    },
    remove: (index: number): void => keep(state.rails.filter((_, i) => i !== index)),
  };
}

export type RailStore = ReturnType<typeof createRailStore>;
