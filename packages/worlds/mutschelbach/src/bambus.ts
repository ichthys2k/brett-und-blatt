import type { Rechteck } from './ferne';
import { valueNoise } from './rng';
import { umriss } from './umriss';
import type { WeltTeil } from './spec';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';

/*
 * Das zweite ferne Land (#2385): die Bambusberge westlich des Savannenkessels. Eine Schlucht führt vom Kessel hinauf in ein
 * Becken aus gestaffelten Terrassen; quer hindurch liegt die Nebelschlucht mit zwei Hängebrücken. Geändert wird nur das
 * Gelände im Rechteck `BAMBUS_GEBIET` und im Einschnitt am Westrand des Kessels (`test/bambus.test.ts` hält den Rest fest).
 * Reine Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 */

/** Begehbares Gebiet; es stößt im Osten an `FERN_GEBIET`. */
export const BAMBUS_GEBIET: Rechteck = { x0: -1500, z0: 1900, x1: -740, z1: 2860 };

/** So breit steigt der Bergrand ringsum zur alten Hochfläche an. */
const BERGRAND = 80;

/** Nebelschlucht: Mitte in x, halbe Breite von Grund und Oberkante, Tiefe; an den Enden läuft sie als Rampe aus. */
export const SCHLUCHT = { x: -1080, grund: 7, kante: 19, tiefe: 18, z0: 2000, z1: 2760, rampe: 100 } as const;

/** So weit schlängeln sich die Schluchten höchstens aus ihrer Mittellinie. */
export const BOGEN = 22;

/**
 * Versatz einer Schlucht nach Osten bei `z`: Sie schlängelt sich, nur an ihren Brücken (`bruecken`, deren z) läuft sie
 * gerade, damit sie weiter passen.
 */
export function bogen(nr: number, z: number, bruecken: readonly number[], weit: number = BOGEN): number {
  const nah = Math.min(...bruecken.map((b) => Math.abs(z - b)));
  if (nah <= 40) return 0;
  return (0.65 * Math.sin(z / 58 + nr * 2.1) + 0.7 * (valueNoise(2385 + nr, z, 0, 75) - 0.5)) * weit * smooth(40, 100, nah);
}

/** Mitte der Nebelschlucht bei `z`. */
export const schluchtX = (z: number): number => SCHLUCHT.x + bogen(0, z, HAENGEBRUECKEN);

/** Höhe der Terrasse, durch die die Schlucht schneidet (und damit beider Brückenköpfe). */
export const BRUECKEN_EBENE = 46;

/** Aussichtshügel im Westen. */
export const AUSSICHT = { x: -1350, z: 2450 } as const;

/** Die Wege: der erste führt aus dem Kessel durch die Westschlucht über die nördliche Brücke zur Aussicht. */
export const BAMBUSWEGE: readonly (readonly (readonly [number, number])[])[] = [
  [
    [-540, 2420],
    [-600, 2424],
    [-690, 2414],
    [-770, 2420],
    [-850, 2408],
    [-900, 2384],
    [-950, 2340],
    [-995, 2280],
    [-1030, 2240],
    [-1130, 2240],
    [-1190, 2290],
    [-1250, 2380],
    [-1300, 2440],
    [-1346, 2450],
  ],
  // Über die südliche Brücke zurück.
  [
    [-900, 2384],
    [-940, 2450],
    [-1020, 2520],
    [-1140, 2520],
    [-1220, 2500],
    [-1300, 2440],
  ],
];

/** Abstand zu den Wegen in Metern; weit weg nur `Infinity`. */
export function bambusWegDistance(x: number, z: number): number {
  if (x > -500 || x < -1380 || z < 2200 || z > 2560) return Infinity;
  let best = Infinity;
  for (const weg of BAMBUSWEGE) {
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [ax, az] = weg[i]!;
      const [bx, bz] = weg[i + 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  return best;
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Teehaus, Rastplatz und Sprungfelsen (`biome/bambusberge.ts`): Dort bleiben die Stufenkanten, wo sie waren. */
const ORTE_EBEN = [[-990, 2324], [-862, 2434], [-1262, 2580]] as const;

/** Terrassen von Osten (40 m) nach Westen (58 m), dazu der Aussichtshügel und in der Mitte die Schlucht. */
function terrassen(seed: number, x: number, z: number): number {
  const vonSchlucht = Math.abs(x - schluchtX(z));
  // Die Stufenkanten schwingen weit aus, nur an Wegen und Orten bleiben sie nah an ihrer Linie.
  let ruhe = smooth(6, 30, bambusWegDistance(x, z));
  for (const o of ORTE_EBEN) ruhe *= smooth(25, 60, Math.hypot(x - o[0], z - o[1]));
  const w = x + (valueNoise(seed + 71, x, z, 90) - 0.5) * 28 + (valueNoise(seed + 73, x, z, 170) - 0.5) * 110 * ruhe;
  let y = 40 + 6 * smooth(908, 924, -w) + 6 * smooth(1200, 1216, -w) + 6 * smooth(1292, 1308, -w);
  y += (valueNoise(seed + 72, x, z, 30) - 0.5) * 0.7 * smooth(40, 70, vonSchlucht);
  const a = Math.hypot(x - AUSSICHT.x, z - AUSSICHT.z);
  if (a < 62) y += 9 * (1 - smooth(16, 62, a));
  if (vonSchlucht < SCHLUCHT.kante) {
    const lang = smooth(SCHLUCHT.z0, SCHLUCHT.z0 + SCHLUCHT.rampe, z) * (1 - smooth(SCHLUCHT.z1 - SCHLUCHT.rampe, SCHLUCHT.z1, z));
    const quer = Math.min(1, (SCHLUCHT.kante - vonSchlucht) / (SCHLUCHT.kante - SCHLUCHT.grund));
    y -= SCHLUCHT.tiefe * lang * quer;
  }
  return y;
}

/** Höhe mit den Bambusbergen aus der Höhe `h` davor. */
export function bambusHoehe(seed: number, x: number, z: number, h: number): number {
  const g = BAMBUS_GEBIET;
  let y = h;
  const innen = umriss(seed, g, x, z);
  if (innen > 0) y += (terrassen(seed, x, z) - y) * smooth(0, BERGRAND, innen);
  // Westschlucht: Aus dem Kessel führt ein Einschnitt durch den Bergrand; er trägt nur ab, nie auf.
  if (x < -520 && x > -850 && z > 2340 && z < 2500) {
    const boden = 10 + 30 * Math.min(1, Math.max(0, (-600 - x) / 220));
    y = Math.min(y, boden + 1.5 * Math.max(0, bambusWegDistance(x, z) - 6));
  }
  return y;
}

// ---------- Hängebrücken ----------

/** Mitten der beiden Brücken in z. */
export const HAENGEBRUECKEN = [2240, 2520] as const;
/** Halbe Länge (über die Schlucht), halbe Breite und Durchhang. */
export const HB = { lang: 21, breit: 1.7, durchhang: 0.9, stueck: 2, dicke: 0.3, gelaender: 1.1 } as const;

export interface Bohle {
  x: number;
  lang: number;
  z: number;
  oben: number;
}

/** Eine Hängebrücke: Mitte, Höhe der Brückenköpfe und halbe Länge (sie führt nach Osten über eine Schlucht). */
export interface Haenge {
  x: number;
  z: number;
  ebene: number;
  lang: number;
}

const BRUECKEN: readonly Haenge[] = HAENGEBRUECKEN.map((z) => ({ x: SCHLUCHT.x, z, ebene: BRUECKEN_EBENE, lang: HB.lang }));

/** Die Bohlenstücke von Hängebrücken (ohne Angabe: die beiden der Nebelschlucht). */
export function haengeBohlen(bruecken: readonly Haenge[] = BRUECKEN): Bohle[] {
  return bruecken.flatMap(({ x, z, ebene, lang }) => {
    const n = Math.round((lang * 2) / HB.stueck);
    const stueck = (lang * 2) / n;
    return Array.from({ length: n }, (_, i) => {
      const d = -lang + (i + 0.5) * stueck;
      return { x: x + d, z, lang: stueck, oben: ebene + 0.08 - HB.durchhang * (1 - (d / lang) ** 2) };
    });
  });
}

const BOHLEN = haengeBohlen();

/** Oberkante einer Hängebrücke bei `(x, z)` oder `null`. */
export function haengeHoehe(x: number, z: number, bohlen: readonly Bohle[] = BOHLEN): number | null {
  return bohlen.find((b) => Math.abs(z - b.z) <= HB.breit && Math.abs(x - b.x) <= b.lang / 2)?.oben ?? null;
}

/** Feste Körper: die Bohlen und auf beiden Seiten das Halteseil. */
export function haengeColliders(bohlen: readonly Bohle[] = BOHLEN, kennung = 'haenge'): WorldStaticColliderSpec[] {
  return bohlen.flatMap((b, i) => [
    { kind: 'cuboid' as const, id: `${kennung}-${i}`, position: [b.x, b.oben - HB.dicke / 2, b.z] as [number, number, number], half: [b.lang / 2, HB.dicke / 2, HB.breit] as [number, number, number] },
    ...[-1, 1].map((seite) => ({
      kind: 'cuboid' as const,
      id: `${kennung}-${i}-seil${seite}`,
      position: [b.x, b.oben + HB.gelaender / 2, b.z + seite * (HB.breit + 0.08)] as [number, number, number],
      half: [b.lang / 2, HB.gelaender / 2, 0.08] as [number, number, number],
      wall: { noLedge: true },
    })),
  ]);
}

/** Zeichnung: Bohlen, Seile und Pfosten aus dem Fantasy-Town-Kit, an den Köpfen hohe Pfähle. */
export function haengeTeile(bruecken: readonly Haenge[] = BRUECKEN): WeltTeil[] {
  const kit = 'fantasy-town-kit';
  const teil = (model: string, x: number, y: number, z: number, scale: [number, number, number]): WeltTeil => ({ kit, model, pos: [x, y, z], scale, from: 'bruecke', solid: false });
  return haengeBohlen(bruecken).flatMap((b) => [
    teil('planks', b.x, b.oben - 0.12, b.z, [b.lang * 0.92, 2, HB.breit * 2]),
    ...[-1, 1].flatMap((seite) => {
      const z = b.z + seite * (HB.breit + 0.08);
      return [teil('planks', b.x, b.oben + HB.gelaender - 0.08, z, [b.lang, 1.4, 0.12]), teil('pillar-wood', b.x, b.oben - 0.1, z, [0.7, HB.gelaender + 0.1, 0.7])];
    }),
  ]).concat(
    bruecken.flatMap((h) =>
      [-1, 1].flatMap((ende) => [-1, 1].map((seite) => teil('pillar-wood', h.x + ende * h.lang, h.ebene - 0.2, h.z + seite * (HB.breit + 0.2), [2.2, 3.4, 2.2]))),
    ),
  );
}
