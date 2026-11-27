/*
 * Jahreszeiten im Dorfbild (#846): Brezelbach „blüht“ mit der echten Jahreszeit. Rein optisch, ohne Einfluss auf den
 * Ertrag. Meteorologische Jahreszeiten der Nordhalbkugel nach dem Datum des Geräts, ohne Ortsabfrage.
 */

export type Season = 'fruehling' | 'sommer' | 'herbst' | 'winter';

export const SEASONS: readonly Season[] = ['fruehling', 'sommer', 'herbst', 'winter'];

/** Jahreszeit eines Datums: März–Mai Frühling, Juni–August Sommer, September–November Herbst, sonst Winter. */
export function seasonFor(date: Date): Season {
  const month = date.getMonth();
  if (month >= 2 && month <= 4) return 'fruehling';
  if (month >= 5 && month <= 7) return 'sommer';
  if (month >= 8 && month <= 10) return 'herbst';
  return 'winter';
}
