import type { Animal } from './tiere';
import { bewohnerInReach } from './bewohner';
import type { Riding } from './reiten';
import { TamedHerd, type TameState } from './zaehmen';

/*
 * Brücke zwischen Bühne, Tier-Zeichnung und Ereignisband (3.G, #1846): rein, ohne three, React und DOM. Die Zeichnung
 * (`ui/WorldAnimals.tsx`) schreibt je Bild die sichtbaren Tiere hinein, die Bühne sucht daraus das Tier vor der Figur
 * und zeigt dafür Knöpfe (Füttern, Folgen, Bleib hier …).
 */

export interface LifeShared {
  /** Zähmen an (`?zaehmen=1`). */
  taming: boolean;
  /** Aktueller Stand der gezähmten Tiere (aus dem Dokument). */
  state: () => TameState | undefined;
  /** Lage eines Besitzers (eigene Figur oder Fernfigur) oder `null`, wenn er gerade nicht da ist. */
  ownerPos: (owner: string) => { x: number; z: number } | null;
  /** Ist gerade Nacht? (nur mit Tag und Nacht, `?tag=1`) */
  night: () => boolean;
  herd: TamedHerd;
  /** Worauf die eigene Figur gerade reitet (nur lokal); `null` = zu Fuß. */
  riding: Riding;
  /** Je Bild neu: die gezeichneten Tiere. */
  visible: Animal[];
}

export function createLifeShared(partial: Partial<LifeShared> = {}): LifeShared {
  return {
    taming: false,
    state: () => undefined,
    ownerPos: () => null,
    night: () => false,
    herd: new TamedHerd(),
    riding: null,
    visible: [],
    ...partial,
  };
}

/** So nah (Blöcke) muss ein Tier sein, damit man es füttern oder ansprechen kann. */
export const ANIMAL_REACH = 2.6;

/**
 * Das Tier vor der Figur: innerhalb von `reach`, ungefähr in Blickrichtung (oder ganz nah, dann egal wohin man schaut);
 * bei mehreren das nächste.
 */
export function animalInFront(pos: readonly [number, number, number], yaw: number, animals: readonly Animal[], reach = ANIMAL_REACH): Animal | null {
  // Blickrichtung wie bei der Kamera: vorwärts ist (-sin yaw, -cos yaw).
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let best: Animal | null = null;
  let bestD = Infinity;
  for (const a of animals) {
    const dx = a.x - pos[0];
    const dz = a.z - pos[2];
    const d = Math.hypot(dx, dz);
    if (d > reach || Math.abs(a.y - pos[1]) > 2) continue;
    const facing = d < 1.2 || (dx * fx + dz * fz) / Math.max(1e-6, d) > 0.35;
    if (facing && d < bestD) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

/**
 * Ziel fürs Ereignisband als kurzer Schlüssel: `tier:<id>:<art>` (Tier vor der Figur) oder `bewohner:<id>` (Bewohner in
 * Sprechweite), sonst `null`. Ein Text statt eines Objekts, damit sich die Anzeige nur bei einem Wechsel erneuert.
 */
export function lifeTargetKey(life: LifeShared, pos: readonly [number, number, number], yaw: number, withBewohner: boolean): string | null {
  if (!life.taming) return null;
  const a = animalInFront(pos, yaw, life.visible);
  if (a) return `tier:${a.id}:${a.kind}`;
  const b = withBewohner ? bewohnerInReach(pos[0], pos[2], life.night()) : null;
  return b ? `bewohner:${b.id}` : null;
}

export type LifeTarget = { kind: 'tier'; id: string; animal: string } | { kind: 'bewohner'; id: string };

export function parseLifeTarget(key: string | null): LifeTarget | null {
  if (!key) return null;
  const [kind, id, animal] = key.split(':');
  if (kind === 'tier' && id && animal) return { kind: 'tier', id, animal };
  if (kind === 'bewohner' && id) return { kind: 'bewohner', id };
  return null;
}
