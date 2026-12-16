/*
 * Vertragsprüfungen für Echtzeit-2D/3D-Welten (#1611, W0 #1612), angelehnt an `gameContractChecks`
 * in `@brett-und-blatt/engine/testing`. Verwendung im Test einer Welt:
 *
 *   for (const check of worldContractChecks(worldModule)) it(check.name, check.run);
 */
import { canonicalJson, sameValue } from '@brett-und-blatt/engine';
import { FIXED_DT_WEB } from './loop';
import {
  WORLD_CAMERA_MODES,
  WORLD_CONTEXT_OBJECT_KINDS,
  WORLD_GENRES,
  clampWorldInput,
  emptyWorldInput,
  type AnyWorldModule,
  type WorldInput,
} from './types';

export interface WorldContractCheck {
  name: string;
  run: () => void | Promise<void>;
}

export interface WorldContractOptions {
  /** Welche Spielerzahlen geprüft werden (Standard: Minimum und Maximum). */
  seatCounts?: readonly number[];
  /** Anzahl simulierter Festzeitschritte pro Lauf (Standard: 120). */
  steps?: number;
  /** Fester Zeitschritt für die Vertragsprüfung (Standard: `1 / 60`). */
  dt?: number;
  /** Fester Start-Seed. */
  seed?: string;
  /** Zusätzliche Optionssätze zum Durchprüfen. */
  extraOptions?: readonly Record<string, string>[];
}

const WORLD_ID_PATTERN = /^[a-z0-9-]+$/;

function fail(message: string): never {
  throw new Error(message);
}

function assert(condition: boolean, message: string): void {
  if (!condition) fail(message);
}

/** Prüft rekursiv, dass keine Zahl `NaN` oder `±Infinity` ist (inkl. TypedArrays). */
export function assertFiniteValue(value: unknown, path = 'root', seen = new Set<object>()): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail(`Ungültige Zahl (${value}) unter ${path}`);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);

  if (ArrayBuffer.isView(value)) {
    if (value instanceof Uint8Array || value instanceof Int8Array || value instanceof Uint16Array || value instanceof Int16Array || value instanceof Uint32Array || value instanceof Int32Array || value instanceof Float32Array || value instanceof Float64Array) {
      for (let i = 0; i < value.length; i += 1) {
        if (!Number.isFinite(value[i]!)) fail(`Ungültige Zahl (${value[i]}) unter ${path}[${i}]`);
      }
    }
    return;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) assertFiniteValue(value[i], `${path}[${i}]`, seen);
    return;
  }

  for (const [key, entry] of Object.entries(value)) {
    assertFiniteValue(entry, `${path}.${key}`, seen);
  }
}

/** Deterministische Eingabesequenz für Vertrags- und Wiederholbarkeitstests. */
export function syntheticWorldInput(stepIndex: number): WorldInput {
  const phase = stepIndex % 20;
  if (phase < 4) return emptyWorldInput();
  if (phase < 9) {
    return {
      ...emptyWorldInput(),
      move: [0, 1],
      jumpHeld: phase === 5 || phase === 6,
      jumpPressed: phase === 5,
    };
  }
  if (phase < 14) {
    return clampWorldInput({
      move: [1, 1], // absichtlich unnormiert → clampWorldInput prüft Normierung
      lookDelta: [0.05, -0.02],
      lookYaw: stepIndex * 0.05,
      sprintHeld: true,
      primaryPressed: phase === 11,
    });
  }
  return {
    ...emptyWorldInput(),
    move: [-0.8, 0.2],
    secondaryPressed: phase === 16,
    emote: phase === 18 ? 'winken' : null,
  };
}

function buildInputMap(seats: number, stepIndex: number): Map<string, WorldInput> {
  const map = new Map<string, WorldInput>();
  for (let s = 0; s < seats; s += 1) {
    map.set(`p${s}`, syntheticWorldInput(stepIndex + s * 3));
  }
  return map;
}

/**
 * Die fünf Vertragsprüfungen, die jede Echtzeit-Welt unter `packages/worlds/*` bestehen muss.
 */
export function worldContractChecks(module: AnyWorldModule, options: WorldContractOptions = {}): WorldContractCheck[] {
  const seatCounts = options.seatCounts ? [...options.seatCounts] : [...new Set([module.info.players.min, module.info.players.max])];
  const steps = options.steps ?? 120;
  const dt = options.dt ?? FIXED_DT_WEB;
  const seed = options.seed ?? 'welt-vertrag';
  const optionSets = options.extraOptions?.length ? options.extraOptions : [{}];

  const forEachSetup = (fn: (seats: number, opts: Record<string, string>, label: string) => void) => {
    for (const seats of seatCounts) {
      for (const opts of optionSets) fn(seats, opts, `${seats} Spieler, ${canonicalJson(opts)}`);
    }
  };

  return [
    {
      name: 'Metadaten (WorldInfo) sind vollständig und gültig',
      run() {
        const { info } = module;
        assert(WORLD_ID_PATTERN.test(info.id), `Ungültige Welt-id: "${info.id}"`);
        assert(info.name.trim().length > 0, 'WorldInfo.name fehlt');
        assert(info.description.trim().length > 0, 'WorldInfo.description fehlt');
        assert((WORLD_GENRES as readonly string[]).includes(info.genre), `Unbekanntes Genre: "${info.genre}"`);
        assert(Number.isInteger(info.players.min) && info.players.min >= 1 && info.players.min <= info.players.max, 'Spielerzahl (players.min/max) ungültig');
        assert(info.cameras.length > 0, 'Mindestens eine Kamera in WorldInfo.cameras erforderlich');
        for (const cam of info.cameras) {
          assert((WORLD_CAMERA_MODES as readonly string[]).includes(cam), `Unbekannter Kameramodus: "${cam}"`);
        }
        assert((WORLD_CAMERA_MODES as readonly string[]).includes(info.vrCamera), `Unbekannte vrCamera: "${info.vrCamera}"`);
        assert(info.howToPlay.length > 0 && info.howToPlay.every((line) => line.trim().length > 0), 'Kurzanleitung (howToPlay) fehlt');
      },
    },
    {
      name: 'Simulation ist deterministisch und verändert frühere Spielstände nicht',
      run() {
        forEachSetup((seats, opts, label) => {
          const s0a = module.setup(seats, opts, `${seed}/${label}`);
          const s0b = module.setup(seats, opts, `${seed}/${label}`);
          assert(sameValue(module.snapshot(s0a), module.snapshot(s0b)), `${label}: setup ist nicht wiederholbar`);

          let stateA = s0a;
          let stateB = s0b;
          for (let i = 0; i < steps; i += 1) {
            const inputs = buildInputMap(seats, i);
            const snapBefore = canonicalJson(module.snapshot(stateA));
            const resA = module.step(stateA, inputs, dt);
            assert(canonicalJson(module.snapshot(stateA)) === snapBefore, `${label}: step hat den vorherigen Zustand in Schritt ${i} mutiert`);
            const resB = module.step(stateB, inputs, dt);
            assert(sameValue(resA.events, resB.events), `${label}: Ereignisse in Schritt ${i} nicht deterministisch`);
            stateA = resA.state;
            stateB = resB.state;
          }
          assert(sameValue(module.snapshot(stateA), module.snapshot(stateB)), `${label}: Endzustand nach ${steps} Schritten weicht ab`);
        });
      },
    },
    {
      name: 'Snapshot und Restore sind reines JSON, verlustfrei und frei von NaN/Infinity',
      run() {
        forEachSetup((seats, opts, label) => {
          let state = module.setup(seats, opts, `${seed}/snap/${label}`);
          for (let i = 0; i < Math.min(steps, 60); i += 1) {
            state = module.step(state, buildInputMap(seats, i), dt).state;
          }
          const snap = module.snapshot(state);
          assertFiniteValue(snap, 'snapshot');
          const roundtrippedSnap = JSON.parse(JSON.stringify(snap));
          assert(sameValue(roundtrippedSnap, snap), `${label}: Snapshot ist kein reines JSON`);
          const restored = module.restore(roundtrippedSnap);
          assertFiniteValue(module.snapshot(restored), 'restored');
          assert(sameValue(module.snapshot(restored), snap), `${label}: restore(snapshot(state)) weicht ab`);

          const nextInputs = buildInputMap(seats, steps + 1);
          const nextOrig = module.step(state, nextInputs, dt).state;
          const nextRestored = module.step(restored, nextInputs, dt).state;
          assert(sameValue(module.snapshot(nextOrig), module.snapshot(nextRestored)), `${label}: Zustand läuft nach Restore anders weiter`);
        });
      },
    },
    {
      name: 'Szenenkontext (contextOf) ist reines JSON mit gültigen Werten',
      run() {
        forEachSetup((seats, opts, label) => {
          let state = module.setup(seats, opts, `${seed}/ctx/${label}`);
          for (let i = 0; i < Math.min(steps, 20); i += 1) {
            state = module.step(state, buildInputMap(seats, i), dt).state;
          }
          const ctx = module.contextOf(state, 'p0');
          assertFiniteValue(ctx, 'context');
          assert(sameValue(JSON.parse(JSON.stringify(ctx)), ctx), `${label}: contextOf liefert kein reines JSON`);
          assert(ctx.worldId === module.info.id, `${label}: contextOf.worldId stimmt nicht mit info.id überein`);
          assert((WORLD_CAMERA_MODES as readonly string[]).includes(ctx.camera), `${label}: ungültige Kamera im Kontext`);
          assert(Number.isInteger(ctx.tick) && ctx.tick >= 0, `${label}: ungültiger tick im Kontext`);
          for (const obj of ctx.nearbyObjects) {
            assert(obj.id.length > 0, `${label}: Objekt ohne id im Kontext`);
            assert((WORLD_CONTEXT_OBJECT_KINDS as readonly string[]).includes(obj.kind), `${label}: unbekannte Objektart ${obj.kind}`);
            assert(obj.dist >= 0, `${label}: negative Distanz in nearbyObjects`);
          }
        });
      },
    },
    {
      name: 'Rand- und Extrem-Eingaben bringen die Simulation nicht aus dem Tritt',
      run() {
        forEachSetup((seats, opts, label) => {
          let state = module.setup(seats, opts, `${seed}/edge/${label}`);
          const empty = new Map<string, WorldInput>();
          state = module.step(state, empty, dt).state;
          assertFiniteValue(module.snapshot(state), `edge-empty(${label})`);

          const extreme = new Map<string, WorldInput>();
          extreme.set(
            'p0',
            clampWorldInput({
              move: [999, Number.NaN],
              lookDelta: [Number.POSITIVE_INFINITY, -999],
              lookYaw: Number.NaN,
              jumpHeld: true,
              jumpPressed: true,
              primaryPressed: true,
              secondaryPressed: true,
              sprintHeld: true,
              emote: 'winken',
            }),
          );
          state = module.step(state, extreme, dt).state;
          assertFiniteValue(module.snapshot(state), `edge-extreme(${label})`);
        });
      },
    },
  ];
}
