import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';

/*
 * Mutschelbach in reiner Kenney-Optik (#2101): Maße und gemeinsame Typen. Alle Längen sind Meter, x nach Osten, z nach
 * Süden (Norden ist −z), y nach oben. Die Stadt rechnet im Quadratraster `CELL`, das Umland im Hexraster `HEX_W`;
 * beides sind getrennte Ringe mit eigenem Maßstab (siehe docs/spiele/mutschelbach-kenney-masse.md).
 */

export const WELT_ID = 'mutschelbach';
export const WELT_SEED = 'mutschelbach-1';

/** Meter je Kenney-Einheit in der Stadt (Wandplatte 1 Einheit → 2,4 m, wie im Dorf). */
export const CELL = 2.4;
/** Halbe Seitenlänge der Stadtmauer in Zellen (Mauer um ein Quadrat von 2·N Zellen). */
export const STADT_HALB = 24;
/** Halbe Seitenlänge der Stadt in Metern. */
export const STADT_R = STADT_HALB * CELL;

/** Breite einer Hexkachel (Kante zu Kante) in Metern; Modellbreite 1, Spitze zu Spitze 1,155. */
export const HEX_W = 40;
/** Halbe Seite der begehbaren und gezeichneten Welt um die Stadtmitte; die Küste davor ist verrauscht (`kranz.ts`). */
export const WELT_R = 3000;
/** Radius der früheren Welt (auch die Reichweite des Bauens): Danach richten sich `altesRelief` und der Bauboden. */
export const WELT_ALT = 1400;

/** Ab hier (nach Osten) liegen die Nebenwelten (#2258); Stadt und fernes Land enden weit davor. */
export const NEBEN_AB_X = 3400;
/** Bodenhöhe der Stadt und des begehbaren Tals. */
export const GROUND_Y = 0;
/** Start am Brunnen auf dem Markt, frei stehend (südlich vom Brunnen). */
export const SPAWN: readonly [number, number] = [0, 5.4];

/** Ein Teil der Welt: Kenney-Platzierung, Herkunft und ob es für Figuren fest ist. */
export interface WeltTeil extends KenneyPlacement {
  from: string;
  solid?: boolean;
  /** Höhe, aus der die Kennung im Welt-Editor entsteht, falls sie nicht `pos[1]` ist (Bäume, `grund.ts`). */
  kennungY?: number;
  /** Erzeugt, aber hier unter Wasser: wird nicht gezeichnet, die Kennung bleibt bekannt. */
  versunken?: boolean;
}

/** Achsparalleler Block auf dem Boden in Metern (Kollision der Figur im Grundriss). */
export interface Blocker {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  from: string;
  /** Unter- und Oberkante in Metern (Welt-y), wenn bekannt; für die Physik (Springen, Klettern, Draufstehen). */
  y0?: number;
  y1?: number;
}
