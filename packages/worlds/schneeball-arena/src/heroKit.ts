import type { HeroId } from './heroes';

/* Grundtypen und Helfer für die Figuren (ohne Laufzeit-Importe, damit `helden/*` sie beim Laden nutzen dürfen). */

export const SLOTS = ['q', 'w', 'e', 'r'] as const;
export type SlotId = (typeof SLOTS)[number];
export type HeroRole = 'Flink' | 'Schutz' | 'Hilfe' | 'Schabernack' | 'Glück' | 'Weite' | 'Tempo' | 'Späher' | 'Anführer' | 'Aufbau' | 'Falle' | 'Baumeister' | 'Störer' | 'Retterin' | 'Trickser';

/** Wie man zielt: `selbst` sofort, `punkt` Bodenpunkt, `linie` Richtung, `kegel` Fächer nach vorn, `freund` Mitspielende. */
export type AimKind = 'selbst' | 'punkt' | 'linie' | 'kegel' | 'freund';

export interface AbilityDef {
  slot: SlotId;
  name: string;
  aim: AimKind;
  /** Reichweite in Metern (0 bei `selbst`). */
  range: number;
  /** `punkt`/`selbst`: Halbmesser der Wirkung; `linie`: ganze Breite; `kegel`: halber Winkel in Radiant. */
  size: number;
  cost: readonly number[];
  cooldown: readonly number[];
  /** Zahlen je Rang (Index 0 = Rang 1). */
  v: Readonly<Record<string, readonly number[]>>;
  /** Zuschlag je Punkt Geschick für einzelne Zahlen. */
  craft?: Readonly<Record<string, number>>;
  /** Kurzer Text mit den Zahlen dieses Rangs (höchstens 140 Zeichen). */
  describe(rank: number, craft?: number): string;
}

export interface HeroStatsBase {
  dry: number;
  dryUp: number;
  puste: number;
  pusteUp: number;
  pusteRegen: number;
  arm: number;
  armUp: number;
  guard: number;
  guardUp: number;
  speed: number;
  range: number;
  /** Sekunden zwischen zwei Würfen. */
  every: number;
  /** Trockenheit je Sekunde ohne Ofen. */
  regen: number;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  short: string;
  role: HeroRole;
  /** Ein Satz für die Auswahl. */
  line: string;
  /** Wie leicht sich die Figur spielt: 1 leicht bis 3 knifflig. */
  ease: 1 | 2 | 3;
  color: string;
  passive: { name: string; text: string };
  base: HeroStatsBase;
  abilities: Readonly<Record<SlotId, AbilityDef>>;
  /** Reihenfolge, in der Punkte von selbst verteilt werden (Stufe 1 bis 8). */
  order: readonly SlotId[];
  /** Empfohlene Ausrüstung in Kaufreihenfolge. */
  build: readonly string[];
}

/** Zahl einer Fähigkeit auf einem Rang (mit Geschick), gerundet auf Zehntel. */
export function abilityValue(def: AbilityDef, key: string, rank: number, craft = 0): number {
  const row = def.v[key];
  if (!row) return 0;
  const base = row[Math.max(0, Math.min(row.length - 1, rank - 1))]!;
  return Math.round((base + craft * (def.craft?.[key] ?? 0)) * 10) / 10;
}

type Say = (n: (key: string) => string) => string;
type Raw = Omit<AbilityDef, 'slot' | 'describe'> & { say: Say };

export function ability(slot: SlotId, raw: Raw): AbilityDef {
  const { say, ...rest } = raw;
  const def: AbilityDef = {
    slot,
    ...rest,
    describe: (rank, craft = 0) =>
      say((key) => {
        const v = abilityValue(def, key, Math.max(1, rank), craft);
        return (v >= 10 ? Math.round(v) : v).toString().replace('.', ',');
      }),
  };
  return def;
}
export const kit = (q: Raw, w: Raw, e: Raw, r: Raw): HeroDef['abilities'] => ({ q: ability('q', q), w: ability('w', w), e: ability('e', e), r: ability('r', r) });

