/*
 * Deterministische Festzeitschritt-Schleife für Echtzeit-Welten (#1611, W0 #1612).
 * Rein und ohne Laufzeit-Abhängigkeiten, damit 60-Hz-Web/Handy und 72-Hz-VR identisch simuliert werden können.
 */

export const FIXED_DT_WEB = 1 / 60;
export const FIXED_DT_XR = 1 / 72;
export const DEFAULT_MAX_SUBSTEPS = 5;
export const DEFAULT_MAX_FRAME_DT = 0.25;

export interface FixedLoopConfig {
  /** Schrittdauer in Sekunden (Standard `FIXED_DT_WEB`). */
  fixedDt?: number;
  /** Höchstens so viele Simulationsschritte je Renderbild (Spiral-of-Death-Schutz). */
  maxSubsteps?: number;
  /** Begrenzt lange Bildpausen (z. B. nach Tab-Wechsel), in Sekunden. */
  maxFrameDt?: number;
}

export interface FixedLoopState {
  accumulator: number;
  tick: number;
  elapsed: number;
}

export interface FixedLoopTickResult {
  loop: FixedLoopState;
  /** Anzahl ausgeführter fester Simulationsschritte. */
  steps: number;
  /** Restanteil im Akkumulator `[0, 1)` für visuelle Interpolation. */
  alpha: number;
  /** `true`, falls der Akkumulator wegen `maxSubsteps` gekappt werden musste. */
  dropped: boolean;
}

export function createFixedLoop(): FixedLoopState {
  return { accumulator: 0, tick: 0, elapsed: 0 };
}

/**
 * Führt auf Basis der vergangenen Bildzeit `frameDt` (Sekunden) eine begrenzte Anzahl fester
 * Simulationsschritte aus und gibt den neuen Schleifenzustand plus Interpolationsanteil zurück.
 */
export function advanceFixedLoop(
  loop: FixedLoopState,
  frameDt: number,
  onStep: (fixedDt: number, tickIndex: number) => void,
  config: FixedLoopConfig = {},
): FixedLoopTickResult {
  const fixedDt = config.fixedDt !== undefined && Number.isFinite(config.fixedDt) && config.fixedDt > 0 ? config.fixedDt : FIXED_DT_WEB;
  const maxSubsteps = config.maxSubsteps !== undefined && Number.isInteger(config.maxSubsteps) && config.maxSubsteps >= 1 ? config.maxSubsteps : DEFAULT_MAX_SUBSTEPS;
  const maxFrameDt = config.maxFrameDt !== undefined && Number.isFinite(config.maxFrameDt) && config.maxFrameDt > 0 ? config.maxFrameDt : DEFAULT_MAX_FRAME_DT;

  const safeFrameDt = Number.isFinite(frameDt) && frameDt > 0 ? Math.min(frameDt, maxFrameDt) : 0;
  let accumulator = (Number.isFinite(loop.accumulator) && loop.accumulator > 0 ? loop.accumulator : 0) + safeFrameDt;
  let tick = loop.tick;
  let elapsed = loop.elapsed;
  let steps = 0;

  while (accumulator + 1e-12 >= fixedDt && steps < maxSubsteps) {
    onStep(fixedDt, tick);
    accumulator = Math.max(0, accumulator - fixedDt);
    tick += 1;
    elapsed += fixedDt;
    steps += 1;
  }

  let dropped = false;
  if (accumulator >= fixedDt) {
    // Akkumulator kappen, falls ein langsames Gerät hinterherhinkt, damit keine Endlosaufholung entsteht.
    accumulator = accumulator % fixedDt;
    dropped = true;
  }

  const alpha = Math.max(0, Math.min(1 - Number.EPSILON, accumulator / fixedDt));
  return {
    loop: { accumulator, tick, elapsed },
    steps,
    alpha,
    dropped,
  };
}
