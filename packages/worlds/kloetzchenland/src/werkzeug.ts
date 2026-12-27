import {
  BLOCK_BRICK,
  BLOCK_COBBLE,
  BLOCK_DIRT,
  BLOCK_GRASS,
  BLOCK_HALF_TIMBER,
  BLOCK_ORE,
  BLOCK_PLANKS,
  BLOCK_SAND,
  BLOCK_SNOW,
  BLOCK_STONE,
  BLOCK_WERKBANK,
  BLOCK_BRENNOFEN,
  BLOCK_BACKOFEN,
  BLOCK_WOOD,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_TREPPE_PLANKEN,
  BLOCK_HALBSTUFE_PFLASTER,
  BLOCK_TREPPE_PFLASTER,
  BLOCK_HALBSTUFE_DUNKELHOLZ,
  BLOCK_TREPPE_DUNKELHOLZ,
  BLOCK_HALBSTUFE_BACKSTEIN,
  BLOCK_TREPPE_BACKSTEIN,
  BLOCK_ZAUN_HOLZ,
  BLOCK_ZAUNTOR_HOLZ,
  BLOCK_TUER_HOLZ,
  BLOCK_FALLTUER_HOLZ,
  BLOCK_KISTE,
} from '@brett-und-blatt/welt3d/light';

/*
 * Werkzeuge und Werkbank von Klötzchenland (Welten-Ausbau 3.D, #1841). Reine Daten und Rechnung ohne three, React und DOM.
 * Drei Gartengeräte (Spitzhacke, Axt, Schaufel) in drei Stufen (Holz, Stein, Erz); Faktor auf die Schlagkraft nur für die
 * passende Blockgruppe. Abnutzung ist nur eine Anzeige: sie macht nichts langsamer, nichts zerbricht und nichts geht
 * verloren; an der Werkbank wird jedes Werkzeug ohne Kosten wieder wie neu (Entscheidung Cornelius, 18.12.2026).
 */

export type ToolKind = 'spitzhacke' | 'axt' | 'schaufel';
export type ToolTier = 'holz' | 'stein' | 'erz';
export type ToolKey = `${ToolKind}-${ToolTier}`;

export const TOOL_KINDS: readonly ToolKind[] = ['spitzhacke', 'axt', 'schaufel'];
export const TOOL_TIERS: readonly ToolTier[] = ['holz', 'stein', 'erz'];
export const TOOL_KEYS: readonly ToolKey[] = TOOL_KINDS.flatMap((k) => TOOL_TIERS.map((t) => `${k}-${t}` as ToolKey));

/** Faktor auf die Schlagkraft: Hand 1, Holz 1,5, Stein 2, Erz 3. */
export const TOOL_FACTOR: Readonly<Record<ToolTier, number>> = { holz: 1.5, stein: 2, erz: 3 };

/** Wie viel schneller das passende Werkzeug abbaut (wie in Minecraft deutlich je Stufe); `TOOL_FACTOR` gilt für Treffer. */
export const MINE_FACTOR: Readonly<Record<ToolTier, number>> = { holz: 1.6, stein: 2.5, erz: 4 };
/** Gestein gibt der Hand (und dem falschen Werkzeug) nur langsam nach. */
export const HAND_ON_ROCK = 0.6;

export const TOOL_KIND_NAMES: Readonly<Record<ToolKind, string>> = { spitzhacke: 'Spitzhacke', axt: 'Axt', schaufel: 'Schaufel' };
export const TOOL_TIER_NAMES: Readonly<Record<ToolTier, string>> = { holz: 'Holz', stein: 'Stein', erz: 'Erz' };
/** Farbe des Werkzeugkopfes je Stufe (Hand-Modell und Symbol). */
export const TOOL_TIER_COLORS: Readonly<Record<ToolTier, string>> = { holz: '#b98a52', stein: '#8e949b', erz: '#d6a834' };

/** Kennung der Werkbank als Station im Rezept (`RecipeDef.station`) und Reichweite in Blöcken. */
export const STATION_WERKBANK = 'werkbank';
/** Ausgebaute Werkbank (#1802): zusätzliche Stationen für neue Rezepte. */
export const STATION_WERKBANK_2 = 'werkbank-2';
export const STATION_WERKBANK_3 = 'werkbank-3';
export const STATION_RADIUS = 3;

const GROUPS: Readonly<Record<number, ToolKind>> = {
  [BLOCK_STONE]: 'spitzhacke',
  [BLOCK_COBBLE]: 'spitzhacke',
  [BLOCK_ORE]: 'spitzhacke',
  [BLOCK_BRICK]: 'spitzhacke',
  [BLOCK_WOOD]: 'axt',
  [BLOCK_PLANKS]: 'axt',
  [BLOCK_HALF_TIMBER]: 'axt',
  [BLOCK_WERKBANK]: 'axt',
  [BLOCK_BRENNOFEN]: 'spitzhacke',
  [BLOCK_BACKOFEN]: 'spitzhacke',
  // Formblöcke (#1843) nach Material
  [BLOCK_HALBSTUFE_PFLASTER]: 'spitzhacke',
  [BLOCK_TREPPE_PFLASTER]: 'spitzhacke',
  [BLOCK_HALBSTUFE_BACKSTEIN]: 'spitzhacke',
  [BLOCK_TREPPE_BACKSTEIN]: 'spitzhacke',
  [BLOCK_HALBSTUFE_PLANKEN]: 'axt',
  [BLOCK_TREPPE_PLANKEN]: 'axt',
  [BLOCK_HALBSTUFE_DUNKELHOLZ]: 'axt',
  [BLOCK_TREPPE_DUNKELHOLZ]: 'axt',
  [BLOCK_ZAUN_HOLZ]: 'axt',
  [BLOCK_ZAUNTOR_HOLZ]: 'axt',
  [BLOCK_TUER_HOLZ]: 'axt',
  [BLOCK_FALLTUER_HOLZ]: 'axt',
  [BLOCK_KISTE]: 'axt',
  [BLOCK_GRASS]: 'schaufel',
  [BLOCK_DIRT]: 'schaufel',
  [BLOCK_SAND]: 'schaufel',
  [BLOCK_SNOW]: 'schaufel',
};

/** Welches Werkzeug zu einem Block gehört; `null`, wenn die Hand genügt (Laub, Glas, Eis, Bänder …). */
export function toolGroupOf(blockId: number): ToolKind | null {
  return GROUPS[blockId] ?? null;
}

export function isToolKey(key: string): key is ToolKey {
  return (TOOL_KEYS as readonly string[]).includes(key);
}

export function toolParts(key: ToolKey): { kind: ToolKind; tier: ToolTier } {
  const [kind, tier] = key.split('-') as [ToolKind, ToolTier];
  return { kind, tier };
}

/** Name wie „Holz-Spitzhacke“. */
export function toolName(key: ToolKey): string {
  const { kind, tier } = toolParts(key);
  return `${TOOL_TIER_NAMES[tier]}-${TOOL_KIND_NAMES[kind]}`;
}

/** Abbautempo für diesen Block: der Stufenfaktor bei passender Gruppe, sonst 1 (Hand), auf Gestein langsamer. */
export function toolFactor(tool: ToolKey | null | undefined, blockId: number): number {
  const group = toolGroupOf(blockId);
  if (tool) {
    const { kind, tier } = toolParts(tool);
    if (group === kind) return MINE_FACTOR[tier];
  }
  return group === 'spitzhacke' ? HAND_ON_ROCK : 1;
}

/** Ob das Werkzeug an diesem Block hilft (und sich dabei abnutzt). */
export function toolFitsBlock(tool: ToolKey | null | undefined, blockId: number): boolean {
  return toolFactor(tool, blockId) > 1;
}

/** Bestes Werkzeug der passenden Art im Beutel (höchste Stufe zuerst); `null`, wenn keins passt oder vorhanden ist. */
export function autoTool(beutel: Readonly<Partial<Record<string, number>>>, blockId: number): ToolKey | null {
  const kind = toolGroupOf(blockId);
  if (!kind) return null;
  for (const tier of [...TOOL_TIERS].reverse()) {
    const key = `${kind}-${tier}` as ToolKey;
    if ((beutel[key] ?? 0) > 0) return key;
  }
  return null;
}

/** Automatische Werkzeugwahl: standardmäßig an; aus mit `?werkzeug=0` oder gespeichert `0` unter `brett-und-blatt:werkzeug`. */
export function autoToolEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('werkzeug');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return !(v === '0' || v === 'aus');
}

/* ---------- Abnutzung: nur Anzeige, nie Verlust ---------- */

/** Schläge je Stufe; ab der letzten bleibt es dabei („braucht Pflege“), das Werkzeug arbeitet unverändert weiter. */
export const WEAR_STAGE_SWINGS: readonly number[] = [0, 150, 400, 800];
export const WEAR_MAX = WEAR_STAGE_SWINGS[WEAR_STAGE_SWINGS.length - 1]!;
export const WEAR_LABELS: readonly string[] = ['wie neu', 'gebraucht', 'abgenutzt', 'braucht Pflege'];

/**
 * Ausrüstung des Überlebensmodus (#2230, Etappe 2) in denselben drei Stufen; Kräfte und Reichweiten stehen in `ausruestung.ts`.
 * Der Schlüssel `schild` gehört schon dem Schild mit Text, deshalb heißt der Schild zum Schützen `schutzschild`.
 */
export type GearKind = 'schwert' | 'schlaegel' | 'speer' | 'bogen' | 'schutzschild';
export type GearKey = `${GearKind}-${ToolTier}`;
export const GEAR_KINDS: readonly GearKind[] = ['schwert', 'schlaegel', 'speer', 'bogen', 'schutzschild'];
export const GEAR_KEYS: readonly GearKey[] = GEAR_KINDS.flatMap((k) => TOOL_TIERS.map((t) => `${k}-${t}` as GearKey));
export const GEAR_KIND_NAMES: Readonly<Record<GearKind, string>> = { schwert: 'Schwert', schlaegel: 'Schlägel', speer: 'Speer', bogen: 'Bogen', schutzschild: 'Schutzschild' };

export function isGearKey(key: string | null | undefined): key is GearKey {
  return typeof key === 'string' && (GEAR_KEYS as readonly string[]).includes(key);
}

export function gearParts(key: GearKey): { kind: GearKind; tier: ToolTier } {
  const [kind, tier] = key.split('-') as [GearKind, ToolTier];
  return { kind, tier };
}

/** Name wie „Stein-Schwert“. */
export function gearName(key: GearKey): string {
  const { kind, tier } = gearParts(key);
  return `${TOOL_TIER_NAMES[tier]}-${GEAR_KIND_NAMES[kind]}`;
}

/** Abnutzung gibt es für die neun Werkzeuge, die Ausrüstung und den Wasser-Eimer (3.W2; leer und voll teilen einen Zähler). */
export type WearKey = ToolKey | GearKey | 'eimer';
export type WearMap = Partial<Record<WearKey, number>>;
/** Gegenstände, die zum Eimer gehören (leer und voll). */
export const BUCKET_ITEMS: readonly string[] = ['eimer', 'eimer-wasser'];

export function isWearKey(key: string): key is WearKey {
  return key === 'eimer' || isToolKey(key) || isGearKey(key);
}

/** Ob die Abnutzung zu etwas gehört, das im Beutel liegt (der Eimer in beiden Zuständen). */
export function wearOwned(key: WearKey, beutel: Readonly<Partial<Record<string, number>>>): boolean {
  return key === 'eimer' ? BUCKET_ITEMS.some((i) => (beutel[i] ?? 0) > 0) : (beutel[key] ?? 0) > 0;
}

/** 0 (wie neu) bis 3 (braucht Pflege). */
export function wearStageOf(swings: number): 0 | 1 | 2 | 3 {
  let stage = 0;
  WEAR_STAGE_SWINGS.forEach((from, i) => {
    if (swings >= from) stage = i;
  });
  return stage as 0 | 1 | 2 | 3;
}

/** Ein Schlag mehr; wächst höchstens bis `WEAR_MAX`. */
export function wearAfterSwing(wear: WearMap, tool: WearKey): WearMap {
  const now = wear[tool] ?? 0;
  return now >= WEAR_MAX ? wear : { ...wear, [tool]: now + 1 };
}

/** Das Werkzeug mit Zustand, z. B. „Holz-Spitzhacke (gebraucht)“. */
export function toolLabel(tool: WearKey, wear: WearMap): string {
  return `${tool === 'eimer' ? 'Eimer' : isGearKey(tool) ? gearName(tool) : toolName(tool)} (${WEAR_LABELS[wearStageOf(wear[tool] ?? 0)]})`;
}

/** Ob irgendein Werkzeug Pflege braucht, also eine Reparatur etwas ändert. */
export function needsRepair(wear: WearMap, beutel: Readonly<Partial<Record<string, number>>>): boolean {
  return ([...TOOL_KEYS, ...GEAR_KEYS, 'eimer'] as const).some((k) => wearOwned(k, beutel) && (wear[k] ?? 0) > 0);
}

/**
 * Stationen in Reichweite: sucht in einem Würfel um die Füße nach Werkbänken (Abstand höchstens `STATION_RADIUS`). Die höchste
 * Stufe in der Nähe zählt (`werkbaenke` nach Ort, #1802).
 */
export function stationsAround(getBlock: (x: number, y: number, z: number) => number, pos: readonly [number, number, number], werkbaenke: Readonly<Record<string, number>> = {}): string[] {
  const r = STATION_RADIUS;
  const cx = Math.floor(pos[0]);
  const cy = Math.floor(pos[1]);
  const cz = Math.floor(pos[2]);
  let level = 0;
  for (let dx = -r; dx <= r; dx += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        if (dx * dx + dy * dy + dz * dz > r * r) continue;
        if (getBlock(cx + dx, cy + dy, cz + dz) === BLOCK_WERKBANK) level = Math.max(level, werkbaenke[`${cx + dx},${cy + dy},${cz + dz}`] ?? 1);
      }
    }
  }
  return [STATION_WERKBANK, STATION_WERKBANK_2, STATION_WERKBANK_3].slice(0, level);
}
