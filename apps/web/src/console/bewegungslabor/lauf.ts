import type { CharacterProfileId } from '@brett-und-blatt/physik3d/character';
import { parseStoredRun, runStorageKey, type RunConfig, type StoredRun } from '@brett-und-blatt/physik3d/run';
import { LABOR_SENSORS, LABOR_SPAWN } from './laborCourse';

/*
 * Speedrun im Bewegungslabor (#1765, M6): Strecken-Kennung, Zeitnahme-Daten und lokale Bestzeit. Die Rechnung steht in
 * `packages/physik3d/src/runLight.ts`, die Klassenliste in `packages/online/src/speedrun.ts`.
 */

/** Kennung der Strecke je Bewegungsprofil (weich und präzise laufen nicht gegeneinander). Der Server kennt dieselben Namen. */
export const laborLevelId = (profile: CharacterProfileId): string => `bewegungslabor-${profile}`;

/**
 * Checkpoints in Streckenreihenfolge ohne den Startpunkt; das Ziel zählt erst, wenn alle erreicht sind. Checkpoints hinter
 * dem Ziel (Bonus Wasser und Luft, #1823) gehören nicht zur gewerteten Strecke.
 */
const GOAL_X = LABOR_SENSORS.find((s) => s.kind === 'goal')!.position[0];
export const LABOR_RUN_CHECKPOINTS: readonly string[] = LABOR_SENSORS.filter((s) => s.kind === 'checkpoint' && s.tag !== 'start' && s.position[0] < GOAL_X).map((s) => s.id);

export const LABOR_RUN_CONFIG: RunConfig = { checkpoints: LABOR_RUN_CHECKPOINTS, startRadius: 0.5 };

export const LABOR_RUN_START = LABOR_SPAWN;

export function loadBestRun(level: string): StoredRun | null {
  try {
    return parseStoredRun(typeof localStorage === 'undefined' ? null : localStorage.getItem(runStorageKey(level)));
  } catch {
    return null;
  }
}

export function saveBestRun(level: string, run: StoredRun): void {
  try {
    localStorage.setItem(runStorageKey(level), JSON.stringify(run));
  } catch {
    // Speicher voll oder gesperrt: die Bestzeit gilt dann nur für diese Sitzung.
  }
}

/** Ergebnis eines gültig beendeten Laufs. */
export interface LaborRunResult {
  level: string;
  ms: number;
  respawns: number;
  replay: string;
  ghost: string;
  checkpoints: readonly string[];
}
