/*
 * Große Felsen, wo sie hingehören: einzelne Massive in vier Ländern und der Felskranz aus Weißem Jura
 * an der Wand unter dem Schlösschen. Wie alle Zierde (`biome.ts`): nichts wird gespeichert, Gebautes hat Vorrang, und
 * Wege, Wasser und Orte bleiben frei. Die Kenney-Namen hier sind nur Kästen; gezeichnet wird aus `form.ts`. Rein.
 */
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { Ort, OrtTeil } from '../biome';
import { felsKante } from '../albtrauf';
import { LAGEN } from '../lage';
import { TRAUF_STELLEN } from '../trauf';

/** Feste Plätze je Land (Welt), so gewählt, dass nichts anderes dort steht: x, z, Höhe, Turm (1) oder Block (0). */
const PLAETZE: readonly (readonly [land: string, x: number, z: number, hoch: number, turm: 0 | 1])[] = [
  ['savanne', -560, 1712, 9, 0],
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

export const MASSIVE: readonly Ort[] = PLAETZE.map(([land, x, z0, h, turm], i): Ort => {
  // Die Plätze der Savanne ziehen mit ihr nach Süden (`lage.ts`).
  const z = land === 'savanne' ? z0 + 400 + LAGEN.savanne.dz : z0;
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

/*
 * Orte am Albtrauf (27.12.): gespaltener Fels zum Durchgehen, ein Steinbruch in Stufen, Trockenmauern und eine Reihe
 * Streuobstbäume im Vorland. Alle weichen allem Gebauten.
 */
const KALK = [320, 310, 284] as const;
/** Gebrochener und behauener Stein: etwas wärmer als der gewachsene Fels. */
const WERKSTEIN = [270, 258, 228] as const;

/** Gespaltener Fels: zwei hohe Hälften mit einem gut zwei Meter breiten Spalt. */
function spalt(x: number, z: number): Ort {
  const teile: OrtTeil[] = [
    { model: 'rock_tallA', x: x - 3.6, z, dy: -0.8, scale: [5.4, 15, 9], farbe: KALK, kern: [2.4, 13, 2.9] },
    { model: 'rock_tallA', x: x + 3.6, z: z + 0.6, dy: -0.8, rotY: 180, scale: [5.4, 12.5, 9], farbe: KALK, kern: [2.4, 11, 2.9] },
    { model: 'rock_largeC', x: x - 8, z: z - 2, dy: -0.3, rotY: 40, scale: 3.4, farbe: KALK, kern: [1.2, 0.8, 1.2] },
    { model: 'rock_smallA', x: x + 7.5, z: z - 3, rotY: 110, scale: 5, farbe: KALK },
  ];
  return { id: 'felsspalt', flaeche: [x - 7, z - 4, x + 7, z + 4], teile, weichtGanz: true };
}

/** Steinbruch: drei Sohlen aus Quadern, nach Süden offen, davor gebrochene Blöcke. */
function steinbruch(x: number, z: number): Ort {
  const teile: OrtTeil[] = [];
  for (let stufe = 0; stufe < 3; stufe += 1) {
    for (let i = -2; i <= 2; i += 1) {
      const hoch = 2.6 * (stufe + 1) + ((i + stufe * 2 + 6) % 3) * 0.4;
      const teil: OrtTeil = { model: 'cliff_block_rock', x: x + i * 5 + stufe * 0.7, z: z + stufe * 3.6 - Math.abs(i) * Math.abs(i) * 0.9, scale: [5.2, hoch, 3.8], farbe: WERKSTEIN, kern: [2.5, hoch * 0.95, 1.8] };
      teile.push(teil);
    }
  }
  [[-7, -7, 1.7], [-3.5, -8.5, 1.1], [4, -7.5, 2], [8, -9, 1.3]].forEach(([dx, dz, s], i) =>
    teile.push({ model: 'cliff_block_rock', x: x + dx!, z: z + dz!, rotY: (i * 90) as KenneyRotY, scale: [s! * 1.5, s!, s!], farbe: WERKSTEIN, kern: [s! * 0.6, s!, s! * 0.6] }),
  );
  return { id: 'steinbruch', flaeche: [x - 13, z - 10, x + 13, z + 9], teile, weichtGanz: true };
}

/** Trockenmauer in Ost-West-Richtung: zwei versetzte Lagen Lesesteine und lose Decksteine. */
function mauer(id: string, x: number, z: number, lang: number): Ort {
  const teile: OrtTeil[] = [];
  for (let lage = 0; lage < 3; lage += 1) {
    for (let a = lage * 0.4; a < lang; a += 0.95) {
      const k = Math.round(a * 7 + lage * 3);
      if (lage === 2 && k % 4 === 0) continue;
      teile.push({ model: 'rock_smallA', x: x + a, z: z + ((k % 3) - 1) * 0.08, dy: lage * 0.36, rotY: ((k * 47) % 360) as KenneyRotY, scale: [3 + (k % 3) * 0.3, 2.6, 2.4], farbe: KALK });
    }
  }
  for (let a = 1.5; a < lang; a += 3) teile[Math.round(a)]!.kern = [1.55, 1.1, 0.4];
  return { id, flaeche: [x - 0.5, z - 0.8, x + lang + 0.5, z + 0.8], teile, weichtGanz: true };
}

/** Streuobst: versetzte Reihen alter Bäume. */
function obstwiese(x: number, z: number): Ort {
  const teile: OrtTeil[] = [];
  for (let i = 0; i < 10; i += 1) {
    const s = 3.4 + (i % 3) * 0.5;
    teile.push({ model: i % 3 === 0 ? 'tree_fat' : 'tree_default', x: x + i * 7 + (i % 2) * 2, z: z + (i % 2) * 9 + ((i * 5) % 3), rotY: ((i * 67) % 360) as KenneyRotY, scale: s, kern: [0.3, 3, 0.3] });
  }
  return { id: 'trauf-obst', flaeche: [x - 2, z - 2, x + 68, z + 13], teile, weichtGanz: true };
}

/** Aussichtsfels: ein freistehender Kalkklotz vor der Wand, oben auf der Kante eine Bank und ein Steinmännchen. */
function aussicht(id: string, { x, kante }: { x: number; kante: number }): Ort {
  const fuss = [x, kante - 19] as const;
  const teile: OrtTeil[] = [
    { model: 'cliff_block_rock', x, z: kante - 19, dy: -2, scale: [8, 29, 7], farbe: KALK, kern: [3.6, 27, 3.1] },
    { model: 'rock_largeB', x, z: kante - 19, basis: fuss, dy: 25.5, rotY: 70, scale: [8.5, 6, 7.5], farbe: KALK },
    { model: 'rock_tallA', x: x + 5.5, z: kante - 17, basis: fuss, dy: -2, rotY: 130, scale: [4.5, 21, 5], farbe: KALK, kern: [1.5, 19, 1.6] },
    { kit: 'fantasy-town-kit', model: 'stall-bench', x: x - 3, z: kante + 5, dy: 0.25, rotY: 180, scale: 1.6 },
    { model: 'rock_smallA', x: x + 3, z: kante + 4, scale: 4, farbe: KALK },
    { model: 'rock_smallA', x: x + 3, z: kante + 4, dy: 0.5, rotY: 90, scale: 2.8, farbe: KALK },
    { model: 'rock_smallA', x: x + 3, z: kante + 4, dy: 0.85, rotY: 200, scale: 1.8, farbe: KALK },
  ];
  return { id, flaeche: [x - 5, kante + 2, x + 5, kante + 7], teile, weichtGanz: true };
}

/** Quadermauer am Steinbruch: behauene Kalksteine im Verband, oben unvollendet. */
function quader(x: number, z: number): Ort {
  const teile: OrtTeil[] = [];
  for (let lage = 0; lage < 4; lage += 1) {
    for (let i = 0; i < 9 - lage; i += 1) {
      if (lage === 3 && i % 3 === 1) continue;
      teile.push({ model: 'cliff_block_rock', x: x + i * 1.45 + lage * 0.72, z, dy: lage * 0.6 - 0.1, scale: [1.38, 0.58, 0.8], farbe: WERKSTEIN });
    }
  }
  for (let i = 0; i < 9; i += 2) teile[i]!.kern = [1.45, 2.2, 0.45];
  // Zwei Werksteine liegen noch davor.
  teile.push({ model: 'cliff_block_rock', x: x + 3, z: z - 2.4, rotY: 20, scale: [1.5, 0.6, 0.8], farbe: WERKSTEIN, kern: [0.8, 0.6, 0.5] });
  teile.push({ model: 'cliff_block_rock', x: x + 8, z: z - 3, rotY: 110, scale: [1.3, 0.55, 0.75], farbe: WERKSTEIN, kern: [0.5, 0.55, 0.7] });
  return { id: 'quadermauer', flaeche: [x - 1, z - 4, x + 13, z + 1], teile, weichtGanz: true };
}

/** Steintreppe im Steig auf die Alb: flache Stufen im Gelände, man läuft einfach darüber. */
function treppe({ x, kante }: { x: number; kante: number }): Ort[] {
  return Array.from({ length: 12 }, (_, abschnitt): Ort => {
    const z0 = kante - 112 + abschnitt * 9;
    const teile: OrtTeil[] = Array.from({ length: 8 }, (_, i): OrtTeil => {
      const k = abschnitt * 8 + i;
      return { model: 'cliff_block_rock', x: x + Math.sin(k * 0.11) * 2.2, z: z0 + i * 1.12, dy: -0.45, scale: [2.6 + (k % 3) * 0.25, 0.65, 0.78], farbe: WERKSTEIN };
    });
    return { id: `treppe${abschnitt}`, flaeche: [x - 2, z0, x + 2, z0 + 8], teile, weichtGanz: true };
  });
}

const S = TRAUF_STELLEN;
export const TRAUF_ORTE: readonly Ort[] = [
  quader(...S.quader),
  ...treppe(S.treppe),
  aussicht('aussicht-west', S.aussichtWest),
  aussicht('aussicht-ost', S.aussichtOst),
  spalt(...S.spalt),
  steinbruch(...S.steinbruch),
  mauer('mauer-a', ...S.mauerA, 14),
  mauer('mauer-b', ...S.mauerB, 11),
  obstwiese(...S.obst),
];
