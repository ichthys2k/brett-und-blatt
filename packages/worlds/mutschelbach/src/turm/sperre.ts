/** Grundfläche des Turmplatzes in Metern; ohne weitere Abhängigkeit, weil auch der Spieleserver sie liest (`bausperren.ts`). */
export const TURM_ORT = { x: 88, z: 0 } as const;
const HALB = 16;
/** Nach Süden knapper: Dort steht eine in der Baustelle gebaute Mauer mit Ecktürmen (ab z = 9,45), die bearbeitbar bleibt. */
const SUED = 9.25;
export const TURMPLATZ = { x0: TURM_ORT.x - HALB, x1: TURM_ORT.x + HALB, z0: TURM_ORT.z - HALB, z1: TURM_ORT.z + SUED } as const;
