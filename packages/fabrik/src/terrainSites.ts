/**
 * Die Bauplätze der Fabrik im Gelände (#2577, Etappe D4) an einer Stelle. Kennungen, Kacheln und Größen stehen in
 * Spielständen (Werkort: Gebiete, Fabrik und Anker; Kern: Werkorte): **Sie ändern sich nie** und werden nie neu vergeben.
 * Ein weiterer Platz bekommt eine neue Nummer und ein neues Gebiet.
 */
import type { SiteId } from './types';

/** Kennung dieser Fabrik unter den Fabriken eines Werkorts. */
export const TERRAIN_PLANT = 'albtrauf';

export interface TerrainSite {
  /** Werkort im Rechenkern. Ab 101, getrennt von den Werkorten aus `WORK_SITES`. */
  id: SiteId;
  /** Kennung des Gebiets im Gelände. */
  region: string;
  /** Kacheln des Gebiets. */
  tx: number;
  tz: number;
  tw: number;
  th: number;
  /** Kantenlänge der Baufläche in Baufeldern. */
  side: number;
}

export const HANG_SITE: TerrainSite = { id: 101, region: 'fabrik-hang', tx: 11, tz: 15, tw: 2, th: 2, side: 120 };
export const TAL_SITE: TerrainSite = { id: 102, region: 'fabrik-tal', tx: 11, tz: 13, tw: 1, th: 1, side: 56 };
