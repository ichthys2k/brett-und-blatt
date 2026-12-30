/* Grundflächen der Kartenorte (`kartenorte.ts`); eigenes Modul, damit der Server ohne die Karten auskommt. */

/** Hier wächst nichts, niemand baut oder gräbt. */
export const KARTEN_SPERREN = [
  { x0: -1121, z0: -921, x1: -1059, z1: -863, name: 'Altstadt' },
  { x0: 275, z0: 1006, x1: 333, z1: 1077, name: 'Burg Lichtenstein' },
  { x0: -562, z0: -36, x1: -510, z1: 30, name: 'Schule' },
] as const;

export const aufKartenOrt = (x: number, z: number): boolean => KARTEN_SPERREN.some((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);
