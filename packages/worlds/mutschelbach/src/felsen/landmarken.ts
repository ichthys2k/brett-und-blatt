/*
 * Große Felsen, wo sie hingehören: einzelne Massive in vier Ländern und der Felskranz aus Weißem Jura
 * an der Wand unter dem Schlösschen. Wie alle Zierde (`biome.ts`): nichts wird gespeichert, Gebautes hat Vorrang, und
 * Wege, Wasser und Orte bleiben frei. Die Kenney-Namen hier sind nur Kästen; gezeichnet wird aus `form.ts`. Rein.
 */
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { Ort, OrtTeil } from '../biome';
import { felsKante } from '../albtrauf';

/** Feste Plätze je Land (Welt), so gewählt, dass nichts anderes dort steht: x, z, Höhe, Turm (1) oder Block (0). */
const PLAETZE: readonly (readonly [land: string, x: number, z: number, hoch: number, turm: 0 | 1])[] = [
  ['savanne', -604, 1569, 9, 0],
  ['savanne', -489, 1661, 12, 0],
  ['savanne', -604, 1799, 9, 0],
  ['savanne', 17, 2213, 10, 0],
  ['savanne', 247, 2420, 10, 0],
  ['savanne', -282, 2213, 10, 0],
  ['bambusberge', -1722, 59, 25, 1],
  ['bambusberge', -1285, -171, 18, 1],
  ['bambusberge', -1561, -631, 21, 1],
  ['bambusberge', -1239, -355, 21, 1],
  ['bambusberge', -1607, -286, 18, 1],
  ['bambusberge', -1400, 36, 23, 1],
  ['regenwald', -352, -1537, 10, 0],
  ['regenwald', 16, -1882, 7, 0],
  ['regenwald', -7, -1353, 10, 0],
  ['regenwald', 200, -1284, 12, 0],
  ['regenwald', -490, -1882, 7, 0],
  ['regenwald', -191, -1376, 11, 0],
];

export const MASSIVE: readonly Ort[] = PLAETZE.map(([land, x, z, h, turm], i): Ort => {
  const b = turm ? Math.min(12, h * 0.6) : Math.min(13, h * 1.1);
  const dreh = ((i * 97) % 360) as KenneyRotY;
  const basis = [x, z] as const;
  // rock_tallA ist 1 hoch und 0,98 × 0,68 breit, rock_largeB 0,43 hoch und 0,77 × 1,02 breit.
  const teile: OrtTeil[] = turm
    ? [
        { model: 'rock_tallA', x, z, basis, dy: -1.2, rotY: dreh, scale: [b, h, b * 1.15], kern: [b * 0.3, h * 0.8, b * 0.3] },
        { model: 'rock_tallA', x: x + b * 0.45, z: z + b * 0.25, basis, dy: -1.2, rotY: (dreh + 70) % 360, scale: [b * 0.65, h * 0.6, b * 0.75] },
      ]
    : [
        { model: 'rock_largeB', x, z, basis, dy: -0.8, rotY: dreh, scale: [b, h * 1.2, b], kern: [b * 0.28, h * 0.35, b * 0.35] },
        { model: 'rock_largeB', x: x + 0.6, z: z - 0.4, basis, dy: h * 0.3, rotY: (dreh + 110) % 360, scale: [b * 0.6, h, b * 0.55] },
      ];
  teile.push({ model: 'rock_largeC', x: x - b * 0.55, z: z + b * 0.3, basis, dy: -0.4, rotY: (dreh + 200) % 360, scale: b * 0.35 });
  return { id: `${land}${i}`, flaeche: [x - b * 0.6, z - b * 0.6, x + b * 0.6, z + b * 0.6], teile, weichtGanz: true };
});

/**
 * Felskranz unter dem Schlösschen: abwechselnd hohe Kalkpfeiler bis zur Kante und niedrigere Bastionen, am Fuß
 * Schutt. Westlich von x 282 bleibt die Wand für den Aufstieg frei. Je Abschnitt ein Ort, damit Gebautes nur dort
 * Vorrang bekommt.
 */
export const FELSKRANZ: readonly Ort[] = [282, 291, 300, 309, 318, 327, 336, 345, 354, 363].map((x, i): Ort => {
  const kante = felsKante(x);
  const basis = [x, kante - 8] as const;
    // Abwechselnd hohe Pfeiler bis zur Kante und niedrigere Bastionen; breit genug, dass sie ineinandergreifen.
  // Der erste Pfeiler bleibt unter dem Sockel des Schlösschens.
  const hoch = i === 0 ? 29 : i % 2 === 0 ? 34 - (i % 3) * 1.5 : 21 + (i % 3) * 3;
  const breit = i % 2 === 0 ? 11 : 13;
  // stone_largeB ist 0,43 hoch und 0,77 × 1,02 breit: gestreckt wird daraus ein gerundeter Pfeiler aus Massenkalk.
  const teile: OrtTeil[] = [
    { model: 'stone_largeB', x, z: kante - 2.5, basis, dy: -1.5, rotY: (i % 2) * 180, scale: [breit / 0.77, (hoch + 1.5) / 0.43, 7], kern: [breit * 0.36, hoch * 0.85, 2.6] },
    { model: 'rock_largeC', x: x + 2, z: kante - 7.5, basis, dy: -0.4, rotY: (i * 47) % 360, scale: 4.5, kern: [1.6, 1, 1.6] },
    { model: 'rock_smallA', x: x - 3, z: kante - 9, basis, dy: -0.2, rotY: (i * 83) % 360, scale: 5 },
  ];
  return { id: `felskranz${i}`, flaeche: [x - 2, kante - 4, x + 2, kante - 1], teile, weichtGanz: true };
});
