import type { Aenderung } from './ops';
import type { AufgeloestesTeil } from './types';

/*
 * Hexkacheln des Umlands tauschen (E3). Maße wie `umland.ts` in Mutschelbach: Kachel reicht `UNTER` Meter unter den Boden,
 * ihre Höhe über dem Boden ist `oben`; nicht begehbare Kacheln (Wasser, Hügel, Berge) sind fest.
 */

/** Modellhöhe der Kacheln, wie `MODELL_H` in Mutschelbach (für gleiches Aussehen wie erzeugte Kacheln). */
const MODELL_H: Record<string, number> = { grass: 0.2, dirt: 0.2, sand: 0.2, water: 0.1, 'grass-hill': 0.8, 'stone-hill': 0.64, 'stone-mountain': 1.09 };
export const HEX_UNTER = 2;

export interface HexArt {
  id: string;
  name: string;
  oben: number;
  flach: boolean;
}

export const HEX_ARTEN: readonly HexArt[] = [
  { id: 'grass', name: 'Wiese', oben: 0, flach: true },
  { id: 'dirt', name: 'Acker', oben: 0, flach: true },
  { id: 'sand', name: 'Sand', oben: 0, flach: true },
  { id: 'water', name: 'Wasser', oben: -0.5, flach: false },
  { id: 'grass-hill', name: 'Hügel', oben: 12, flach: false },
  { id: 'stone-hill', name: 'Felshügel', oben: 28, flach: false },
  { id: 'stone-mountain', name: 'Berg', oben: 45, flach: false },
];

export function istHexKachel(t: Pick<AufgeloestesTeil, 'kit' | 'model'>): boolean {
  return t.kit === 'hexagon-kit' && t.model in MODELL_H;
}

/** Änderung, die aus einer Kachel die gewünschte Art macht; `null`, wenn es keine Kachel ist. */
export function hexTauschen(t: AufgeloestesTeil, artId: string): Aenderung | null {
  const art = HEX_ARTEN.find((a) => a.id === artId);
  if (!art || !istHexKachel(t)) return null;
  const breite = typeof t.scale === 'number' ? t.scale : (t.scale?.[0] ?? 40);
  const h = MODELL_H[artId]!;
  return { model: artId, pos: [t.pos[0], -HEX_UNTER, t.pos[2]], scale: [breite, (art.oben + HEX_UNTER) / h, breite], solid: !art.flach };
}
