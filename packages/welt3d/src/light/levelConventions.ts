/*
 * Reine Level-Namenskonventionen & Leistungsbudgets für Blender-GLBs (#1611, W2 #1614).
 * Frei von three.js, React, Rapier und DOM-APIs.
 */
import type { Vec3 } from './types';

export const LEVEL_LIGHT_BUDGET = 4;
export const LEVEL_TRIANGLE_BUDGET = 150_000;
export const LEVEL_DRAWCALL_BUDGET = 100;

export type LevelNodeRole = 'col_box' | 'col_mesh' | 'spawn' | 'goal' | 'trigger' | 'platform' | 'deco' | 'light' | 'visual';

export type LevelTriggerKind = 'goal' | 'checkpoint' | 'spring' | 'hazard' | 'gate' | 'collectible' | 'trigger';

export type ParsedLevelNodeName =
  | { role: 'col_box'; tag: string }
  | { role: 'col_mesh'; tag: string }
  | { role: 'spawn'; tag: string }
  | { role: 'goal'; tag: string }
  | { role: 'trigger'; triggerKind: LevelTriggerKind; rawType: string; tag: string }
  | { role: 'platform'; pathKind: string; tag: string }
  | { role: 'deco'; tag: string }
  | { role: 'light'; tag: string }
  | { role: 'visual'; tag: string };

const TRIGGER_KIND_ALIASES: Readonly<Record<string, LevelTriggerKind>> = {
  goal: 'goal',
  ziel: 'goal',
  checkpoint: 'checkpoint',
  sicherung: 'checkpoint',
  spring: 'spring',
  sprungfeder: 'spring',
  feder: 'spring',
  hazard: 'hazard',
  gefahr: 'hazard',
  wasser: 'hazard',
  grube: 'hazard',
  collectible: 'collectible',
  sammel: 'collectible',
  stern: 'collectible',
  muenze: 'collectible',
  gate: 'gate',
  lerntor: 'gate',
  raetseltor: 'gate',
  tor: 'gate',
};

/** Wertet Objektnamen aus Blender-GLBs (inkl. `.001`-Suffix) nach festen Konventionen aus. */
export function parseLevelNodeName(rawName: string): ParsedLevelNodeName {
  const clean = rawName.trim().replace(/\.\d{3,}$/, '');
  const lower = clean.toLowerCase();

  if (lower === 'col_box' || lower.startsWith('col_box_')) {
    return { role: 'col_box', tag: clean.slice(8) || clean };
  }
  if (lower === 'col_mesh' || lower.startsWith('col_mesh_')) {
    return { role: 'col_mesh', tag: clean.slice(9) || clean };
  }
  if (lower === 'spawn' || lower.startsWith('spawn_')) {
    return { role: 'spawn', tag: clean.slice(6) || 'haupt' };
  }
  if (lower === 'goal' || lower.startsWith('goal_')) {
    return { role: 'goal', tag: clean.slice(5) || 'ziel' };
  }
  if (lower === 'trigger' || lower.startsWith('trigger_')) {
    const rest = clean.slice(8);
    const parts = rest.split('_').filter(Boolean);
    const rawType = (parts[0] ?? 'trigger').toLowerCase();
    const triggerKind = TRIGGER_KIND_ALIASES[rawType] ?? 'trigger';
    const tag = parts.slice(1).join('_') || clean;
    return { role: 'trigger', triggerKind, rawType, tag };
  }
  if (lower === 'plat' || lower.startsWith('plat_')) {
    const rest = clean.slice(5);
    const parts = rest.split('_').filter(Boolean);
    const pathKind = (parts[0] ?? 'pingpong').toLowerCase();
    const tag = parts.slice(1).join('_') || clean;
    return { role: 'platform', pathKind, tag };
  }
  if (lower === 'deco' || lower.startsWith('deco_')) {
    return { role: 'deco', tag: clean.slice(5) || clean };
  }
  if (lower === 'light' || lower.startsWith('light_')) {
    return { role: 'light', tag: clean.slice(6) || clean };
  }
  return { role: 'visual', tag: clean };
}

export interface LevelBoxCollider {
  id: string;
  tag: string;
  position: Vec3;
  half: Vec3;
  yaw: number;
}

export interface LevelMeshCollider {
  id: string;
  tag: string;
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface LevelSpawn {
  id: string;
  tag: string;
  position: Vec3;
  yaw: number;
}

export interface LevelTrigger {
  id: string;
  kind: LevelTriggerKind;
  tag: string;
  position: Vec3;
  half: Vec3;
  yaw: number;
}

export interface LevelPlatform {
  id: string;
  pathKind: string;
  tag: string;
  position: Vec3;
  size: Vec3;
}

export interface LevelLight {
  id: string;
  tag: string;
  position: Vec3;
  active: boolean;
}

/** Bewegungsprofil eines Levels (#1759 M0); entspricht `CharacterProfileId` der Physik, bleibt hier ohne Abhängigkeit. */
export type LevelCharacterProfile = 'precise' | 'soft';

/**
 * Liest das Bewegungsprofil aus den Zusatzdaten der Szene (Blender: eigene Eigenschaft `characterProfile`
 * bzw. `profil` an der Szene). Fehlt sie oder ist sie unbekannt, gilt das Standardprofil `precise`.
 */
export function parseLevelCharacterProfile(userData: unknown): LevelCharacterProfile {
  if (userData && typeof userData === 'object') {
    const d = userData as Record<string, unknown>;
    const v = d.characterProfile ?? d.profil;
    if (v === 'soft' || v === 'precise') return v;
  }
  return 'precise';
}

export interface ParsedLevelMeta {
  /** Bewegungsprofil des Levels; Standard `precise` (optional im Level). */
  characterProfile?: LevelCharacterProfile;
  boxColliders: LevelBoxCollider[];
  meshColliders: LevelMeshCollider[];
  spawns: LevelSpawn[];
  triggers: LevelTrigger[];
  platforms: LevelPlatform[];
  decoIds: string[];
  lights: LevelLight[];
  activeLightCount: number;
  droppedLightCount: number;
  triangles: number;
  drawCalls: number;
  warnings: string[];
}

export interface LevelBudgetLimits {
  lights?: number;
  triangles?: number;
  drawCalls?: number;
}

/** Prüft das eingelesene Level gegen die Richtwerte (`PERF_BUDGET`). */
export function checkLevelBudget(
  meta: Pick<ParsedLevelMeta, 'triangles' | 'drawCalls' | 'lights' | 'activeLightCount'>,
  limits: LevelBudgetLimits = {},
): string[] {
  const maxLights = limits.lights ?? LEVEL_LIGHT_BUDGET;
  const maxTriangles = limits.triangles ?? LEVEL_TRIANGLE_BUDGET;
  const maxCalls = limits.drawCalls ?? LEVEL_DRAWCALL_BUDGET;
  const warnings: string[] = [];

  if (meta.lights.length > maxLights) {
    warnings.push(`${meta.lights.length} Lichter im Level überschreiten Budget von ${maxLights} (nur ${meta.activeLightCount} aktiv)`);
  }
  if (meta.triangles > maxTriangles) {
    warnings.push(`${meta.triangles} Dreiecke überschreiten Budget von ${maxTriangles}`);
  }
  if (meta.drawCalls > maxCalls) {
    warnings.push(`${meta.drawCalls} Zeichenaufrufe überschreiten Budget von ${maxCalls}`);
  }
  return warnings;
}
