import type { Vorlage } from '@brett-und-blatt/welt3d/light';
import { BAUWERKE } from './bauwerke';
import { DEKO } from './deko';
import { FIGUREN } from './figuren';
import { NATUR } from './natur';

/** Alle Bauvorlagen von Klötzchenland in der Reihenfolge der Kategorien. */
export const VORLAGEN: readonly Vorlage[] = [...NATUR, ...BAUWERKE, ...DEKO, ...FIGUREN];

export const VORLAGEN_KATEGORIEN: readonly string[] = [...new Set(VORLAGEN.map((v) => v.kategorie))];

const nachId = new Map(VORLAGEN.map((v) => [v.id, v]));

export function vorlageById(id: string): Vorlage | undefined {
  return nachId.get(id);
}
