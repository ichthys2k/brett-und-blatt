/*
 * Ausstattung der Wüste (#2426): Schichtfelsen, Lehmhäuser, Sonnensegel und kleine Orte aus vorhandenen Kenney-Teilen. Alles
 * sind Teile von Orten (`biome.ts`): nichts wird gespeichert, und wo Spielende bauen, fällt der Ort weg.
 */
import type { Ort, OrtTeil } from '../biome';
import { hash2 } from '../rng';

type Farbe = readonly [number, number, number];

/** Warmer Lehm mit Rotstich: Im Schatten mischt sich Grün vom Boden-Himmelslicht dazu, gelbliche Töne wirkten dort oliv. */
export const LEHM = [
  [250, 168, 130],
  [236, 146, 112],
  [255, 196, 158],
] as const;
export const DACH = [206, 100, 72] as const;
export const HOLZ = [164, 98, 66] as const;
export const ROT = [190, 66, 50] as const;
export const BLAU = [52, 112, 168] as const;
export const TUERKIS = [54, 156, 148] as const;
export const SAFRAN = [240, 160, 58] as const;
export const TUCH = [250, 226, 188] as const;
const PALME = [140, 214, 92] as const;
const KAKTUS = [122, 180, 88] as const;
/** Blüten einfarbig hell: In den Farben des Modells wirken sie neben dem hellen Sand fast schwarz. */
export const BLUETEN = [
  [240, 96, 86],
  [255, 214, 74],
  [200, 130, 230],
] as const;
/** Gesteinsbänder von unten nach oben. */
const BAENDER = [
  [180, 84, 62],
  [226, 134, 84],
  [198, 98, 68],
  [244, 168, 108],
  [210, 112, 74],
] as const;

const viertel = (w: number): 0 | 90 | 180 | 270 => (Math.floor(w * 4) * 90) as 0 | 90 | 180 | 270;
const flaeche = (x: number, z: number, hx: number, hz = hx): Ort['flaeche'] => [x - hx, z - hz, x + hx, z + hz];

/**
 * Ein Schichtfels (Zeugenberg): übereinander gesetzte Blöcke in wechselnden Gesteinsfarben, nach oben schmaler, mit Geröll am
 * Fuß. Ein Block hat nur zwölf Dreiecke.
 */
export function schichtfels(id: string, x: number, z: number, breit: number, hoch: number): Ort {
  const n = Math.max(3, Math.round(hoch / 3.2));
  const h = hoch / n;
  const w = (i: number, k: number) => hash2(2426 + k, Math.round(x) + i, Math.round(z));
  const teile: OrtTeil[] = [];
  for (let i = 0; i < n; i += 1) {
    const b = breit * (1 - (i / n) * 0.5);
    const versatz = (k: number) => (w(i, k) - 0.5) * breit * 0.14;
    const farbe = BAENDER[i % BAENDER.length]!;
    const dy = i * h - 1.2;
    const ox = x + versatz(1);
    const oz = z + versatz(2);
    // Zwei gegeneinander verdrehte Blöcke: kein Würfel, sondern ein zerklüfteter Umriss.
    teile.push(
      { model: 'cliff_block_rock', x: ox, z: oz, basis: [x, z], dy, rotY: w(i, 3) * 40 - 20, scale: [b, h * 1.06 + 0.3, b * 0.78], farbe },
      { model: 'cliff_block_rock', x: ox, z: oz, basis: [x, z], dy, rotY: 25 + w(i, 4) * 40, scale: [b * 0.76, h * (0.86 + w(i, 5) * 0.3), b * 0.82], farbe },
    );
  }
  teile.push({ model: 'rock_largeC', x, z, basis: [x, z], dy: hoch - 1.4, rotY: viertel(w(0, 6)), scale: [breit * 0.45, breit * 0.3, breit * 0.45], farbe: BAENDER[3]! });
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + w(i, 7);
    const r = breit * 0.62 + w(i, 8) * 1.6;
    const s = 2 + w(i, 9) * 3;
    teile.push({ model: i % 2 === 0 ? 'rock_largeB' : 'rock_tallC', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, dy: -0.4, rotY: w(i, 10) * 360, scale: s, farbe: BAENDER[i % 3]! });
  }
  teile.push({ model: 'cactus_tall', x: x + breit * 0.75, z: z + breit * 0.5, scale: 4.5, farbe: KAKTUS, kern: [0.6, 2.9, 0.6] });
  // Der Kern liegt etwas innen, damit man nicht an der Luft neben den schrägen Ecken hängen bleibt.
  teile[0] = { ...teile[0]!, kern: [breit * 0.46, hoch, breit * 0.4] };
  return { id, flaeche: flaeche(x, z, breit * 0.62 + 3), teile };
}

/** Die Wand des Modells steht 0,45 × Dicke neben seinem Ursprung. */
export const DICKE = 1.2;
const VERSATZ = 0.45 * DICKE;
export type Seite = 'w' | 'o' | 'n' | 's';

/** Ein Wandstück, dessen Wand in der Ebene `(x, z)` steht; `seite` zeigt nach außen. */
export function wand(model: string, x: number, z: number, seite: Seite, lang: number, hoch: number, farbe: Farbe, mehr: Partial<OrtTeil> = {}): OrtTeil {
  const [dx, dz, rotY] = seite === 'w' ? [VERSATZ, 0, 180] : seite === 'o' ? [-VERSATZ, 0, 0] : seite === 'n' ? [0, VERSATZ, 90] : [0, -VERSATZ, 270];
  return { kit: 'fantasy-town-kit', model, x: x + dx!, z: z + dz!, rotY: rotY as 0 | 90 | 180 | 270, scale: [DICKE, hoch, lang], farbe, ...mehr };
}

interface Haus {
  x: number;
  z: number;
  /** Breite (x) und Tiefe (z) in Vielfachen von 4 m. */
  b: number;
  t: number;
  hoch: number;
  /** Seite mit der Tür. */
  tuer: Seite;
  farbe: Farbe;
  markise: Farbe;
  /** Aufbau auf dem Dach: kleiner Raum oder Turm mit Spitze. */
  aufbau?: 'raum' | 'turm';
}

/** Ein Lehmhaus mit flachem Dach, Fenstern, runder Tür und einem Tuch darüber. */
export function lehmhaus({ x, z, b, t, hoch, tuer, farbe, markise, aufbau }: Haus): OrtTeil[] {
  const basis = [x, z] as const;
  const out: OrtTeil[] = [];
  const seiten: [Seite, number, number, number][] = [
    ['w', x - b / 2, z, t],
    ['o', x + b / 2, z, t],
    ['n', x, z - t / 2, b],
    ['s', x, z + t / 2, b],
  ];
  for (const [seite, mx, mz, lang] of seiten) {
    const n = Math.round(lang / 4);
    for (let i = 0; i < n; i += 1) {
      const d = (i - (n - 1) / 2) * 4;
      const quer = seite === 'w' || seite === 'o';
      const hier = seite === tuer && i === Math.floor((n - 1) / 2);
      out.push(wand(hier ? 'wall-doorway-round' : (i + (quer ? 1 : 0)) % 2 === 0 ? 'wall-window-stone' : 'wall', quer ? mx : mx + d, quer ? mz + d : mz, seite, 4, hoch, farbe, { basis }));
      if (hier) {
        const raus = seite === 'w' ? [-1.1, 0] : seite === 'o' ? [1.1, 0] : seite === 'n' ? [0, -1.1] : [0, 1.1];
        out.push({ kit: 'fantasy-town-kit', model: 'roof-flat', x: (quer ? mx : mx + d) + raus[0]!, z: (quer ? mz + d : mz) + raus[1]!, basis, dy: hoch * 0.82, scale: quer ? [2, 1.4, 3] : [3, 1.4, 2], farbe: markise });
      }
    }
  }
  out.push({ kit: 'fantasy-town-kit', model: 'roof-flat', x, z, basis, dy: hoch - 0.05, scale: [b + 0.7, 3.2, t + 0.7], farbe: DACH, kern: [b / 2 + 0.2, hoch + 0.4, t / 2 + 0.2] });
  if (aufbau === 'raum') {
    out.push(
      { kit: 'fantasy-town-kit', model: 'wall-block', x: x - b / 4, z: z - t / 4, basis, dy: hoch + 0.3, scale: [b * 0.46, 2.2, t * 0.46], farbe },
      { kit: 'fantasy-town-kit', model: 'roof-flat', x: x - b / 4, z: z - t / 4, basis, dy: hoch + 2.45, scale: [b * 0.56, 2.4, t * 0.56], farbe: DACH },
      { model: 'pot_large', x: x + b / 4, z: z + t / 4, basis, dy: hoch + 0.4, scale: 2.2, farbe: ROT },
    );
  } else if (aufbau === 'turm') {
    out.push(
      { kit: 'fantasy-town-kit', model: 'wall-block', x: x + b / 2 - 1.3, z: z - t / 2 + 1.3, basis, dy: hoch, scale: [2.6, 4, 2.6], farbe },
      { kit: 'fantasy-town-kit', model: 'roof-point', x: x + b / 2 - 1.3, z: z - t / 2 + 1.3, basis, dy: hoch + 4, scale: [3.2, 3.4, 3.2], farbe: TUERKIS },
      { kit: 'castle-kit', model: 'flag-pennant', x: x + b / 2 - 1.3, z: z - t / 2 + 1.3, basis, dy: hoch + 5.4, scale: 2.2, farbe: SAFRAN },
    );
  }
  return out;
}

/** Ein Sonnensegel: vier Pfosten und ein Tuch. */
export function sonnensegel(x: number, z: number, b: number, t: number, farbe: Farbe, hoch = 2.8): OrtTeil[] {
  const basis = [x, z] as const;
  return [
    ...[-1, 1].flatMap((i) =>
      [-1, 1].map((j): OrtTeil => ({ kit: 'fantasy-town-kit', model: 'pillar-wood', x: x + (i * (b - 0.4)) / 2, z: z + (j * (t - 0.4)) / 2, basis, dy: -0.2, scale: [1.2, hoch + (j < 0 ? 0.5 : 0) + 0.2, 1.2], farbe: HOLZ, kern: [0.12, hoch, 0.12] })),
    ),
    // Zwei Bahnen in Stufen: hängt nach Süden ab und wirft ein Streifenmuster.
    ...[-1, 0, 1].map((k): OrtTeil => ({ kit: 'fantasy-town-kit', model: 'roof-flat', x, z: z + (k * t) / 3, basis, dy: hoch + 0.25 - k * 0.17, scale: [b + 0.5, 0.9, t / 3 + 0.12], farbe: k === 0 ? TUCH : farbe })),
  ];
}

const palme = (x: number, z: number, s: number, i = 0): OrtTeil => ({ model: ['tree_palmDetailedTall', 'tree_palmBend', 'tree_palm'][i % 3]!, x, z, rotY: viertel((i % 4) / 4), scale: s, farbe: PALME, kern: [0.4, 5, 0.4] });
const krug = (x: number, z: number, s: number, farbe: Farbe = DACH): OrtTeil => ({ model: 'pot_large', x, z, scale: s, farbe });
const teil = (kit: string, model: string, x: number, z: number, scale: number, mehr: Partial<OrtTeil> = {}): OrtTeil => ({ kit, model, x, z, scale, ...mehr });
const busch = (x: number, z: number, s: number): OrtTeil => ({ model: 'plant_bushDetailed', x, z, dy: -0.05, scale: s, farbe: PALME });

/** Das Lehmdorf östlich der Karawanserei: fünf Häuser um einen Platz mit Brunnen. */
export function lehmdorf(x: number, z: number): Ort {
  const teile: OrtTeil[] = [
    ...lehmhaus({ x: x - 11, z: z - 9, b: 8, t: 8, hoch: 3.6, tuer: 's', farbe: LEHM[0], markise: BLAU, aufbau: 'turm' }),
    ...lehmhaus({ x: x + 2, z: z - 12, b: 8, t: 4, hoch: 3.1, tuer: 's', farbe: LEHM[2], markise: ROT }),
    ...lehmhaus({ x: x + 13, z: z - 5, b: 8, t: 8, hoch: 4.2, tuer: 'w', farbe: LEHM[1], markise: SAFRAN, aufbau: 'raum' }),
    ...lehmhaus({ x: x - 13, z: z + 8, b: 4, t: 8, hoch: 3.1, tuer: 'o', farbe: LEHM[2], markise: TUERKIS }),
    ...lehmhaus({ x: x + 10, z: z + 11, b: 8, t: 4, hoch: 3.4, tuer: 'n', farbe: LEHM[0], markise: BLAU }),
    teil('fantasy-town-kit', 'fountain-round-detail', x, z, 1.5, { kern: [1.5, 0.6, 1.5] }),
    ...sonnensegel(x - 3, z + 9, 5, 4, ROT),
    teil('fantasy-town-kit', 'stall-red', x - 3, z + 9, 2.2, { kern: [1.1, 2.4, 1.1] }),
    teil('fantasy-town-kit', 'planks', x + 5.5, z + 2, 1, { dy: 0.02, scale: [3.4, 0.6, 2.4], farbe: BLAU }),
    teil('fantasy-town-kit', 'planks', x - 5.5, z - 1, 1, { dy: 0.02, scale: [2.4, 0.6, 3.4], farbe: ROT }),
    teil('fantasy-town-kit', 'cart', x + 6, z + 6, 2.4, { rotY: 30, kern: [1.1, 1.2, 1.1] }),
    teil('fantasy-town-kit', 'lantern', x - 3.6, z - 5, 1.8, { kern: [0.2, 2.8, 0.2] }),
    teil('fantasy-town-kit', 'lantern', x + 3.6, z + 4.6, 1.8, { kern: [0.2, 2.8, 0.2] }),
    ...[[-6.5, 4], [-7, 5], [7, -0.5], [7.4, 0.8], [-1, -8.6], [15, 2]].map(([dx, dz], i) => krug(x + dx!, z + dz!, 2.2 + (i % 3) * 0.6, i % 2 === 0 ? DACH : TUERKIS)),
    teil('survival-kit', 'barrel', x - 8.2, z + 2.6, 3, { kern: [0.4, 1.1, 0.4] }),
    teil('survival-kit', 'box', x - 8.4, z + 3.9, 3.4),
    palme(x - 18, z - 2, 6.2, 0),
    palme(x - 3, z - 18, 5.4, 1),
    palme(x + 19, z + 4, 5.8, 2),
    palme(x - 1, z + 17, 5, 0),
    busch(x - 16, z - 4, 4),
    busch(x + 18, z + 7, 5),
    busch(x + 5, z - 18, 4),
  ];
  return { id: 'lehmdorf', flaeche: flaeche(x, z, 20), teile };
}

/** Ein kleiner Markt vor dem Westtor der Karawanserei. */
export function markt(x: number, z: number): Ort {
  return {
    id: 'markt',
    flaeche: flaeche(x, z, 8),
    teile: [
      ...sonnensegel(x - 3.6, z, 4.4, 4, BLAU),
      ...sonnensegel(x + 3.2, z + 1.6, 4.4, 4, SAFRAN),
      teil('fantasy-town-kit', 'stall-green', x - 3.6, z, 2.2, { kern: [1.1, 2.4, 1.1] }),
      teil('fantasy-town-kit', 'stall', x + 3.2, z + 1.6, 2.2, { kern: [1.1, 0.8, 1.1], farbe: HOLZ }),
      teil('fantasy-town-kit', 'cart-high', x + 2, z - 5, 2.2, { rotY: 70, kern: [1.1, 1.6, 1.1] }),
      teil('fantasy-town-kit', 'planks', x - 1, z + 5, 1, { dy: 0.02, scale: [3, 0.6, 2], farbe: ROT }),
      krug(x - 0.6, z + 1.2, 2.6),
      krug(x + 0.2, z + 2.2, 2, TUERKIS),
      krug(x + 6.2, z - 1, 3, SAFRAN),
      teil('survival-kit', 'barrel', x - 7, z + 2.4, 3, { kern: [0.4, 1.1, 0.4] }),
      teil('survival-kit', 'box', x + 3.4, z + 4.4, 3.4),
      teil('survival-kit', 'chest', x - 5, z - 3.4, 2.6),
    ],
  };
}

/** Der Rastplatz am Ende der Sandschlucht. */
export function schluchtRast(x: number, z: number): Ort {
  return {
    id: 'schluchtrast',
    flaeche: flaeche(x, z, 8),
    teile: [
      ...sonnensegel(x, z, 6, 4.4, TUERKIS),
      teil('survival-kit', 'bedroll', x - 1.4, z, 3),
      teil('survival-kit', 'bedroll', x + 1.4, z, 3),
      teil('nature-kit', 'campfire_stones', x + 4.8, z + 0.4, 3.6),
      teil('nature-kit', 'campfire_logs', x + 4.8, z + 0.4, 3),
      teil('fantasy-town-kit', 'cart-high', x - 5.6, z - 1, 2.2, { kern: [1.1, 1.6, 1.1] }),
      teil('survival-kit', 'barrel', x - 4, z + 3, 3, { kern: [0.4, 1.1, 0.4] }),
      teil('survival-kit', 'signpost', x + 5, z - 4, 4.4, { kern: [0.2, 2, 0.2] }),
      krug(x + 2.8, z + 3, 2.4),
      palme(x - 6, z + 5.4, 5.2, 1),
      busch(x - 4.6, z + 6, 4),
      busch(x + 6, z + 5, 3.4),
    ],
  };
}

/** Alte Säulen: eine halb verfallene Halle im Sand. */
export function saeulenruine(x: number, z: number): Ort {
  const stein = LEHM[2];
  const saeule = (dx: number, dz: number, h: number): OrtTeil[] => [
    { kit: 'fantasy-town-kit', model: 'pillar-stone', x: x + dx, z: z + dz, dy: -0.3, scale: [6, h + 0.3, 6], farbe: stein, kern: [0.5, h, 0.5] },
    ...(h > 4 ? [{ kit: 'fantasy-town-kit', model: 'roof-flat', x: x + dx, z: z + dz, dy: h - 0.1, scale: [1.6, 3, 1.6], farbe: DACH } satisfies OrtTeil] : []),
  ];
  return {
    id: 'saeulen',
    flaeche: flaeche(x, z, 12),
    teile: [
      ...[5.5, 4.6, 2.2, 5.5].flatMap((h, i) => saeule(-7.5 + i * 5, -5, h)),
      ...[2.8, 5.5, 5.5, 1.4].flatMap((h, i) => saeule(-7.5 + i * 5, 5, h)),
      wand('wall-broken', x - 11, z - 2, 'w', 4, 3.4, stein, { kern: [0.6, 1.6, 2] }),
      wand('wall-broken', x - 11, z + 2, 'w', 4, 2.4, stein, { kern: [0.6, 1.2, 2] }),
      wand('wall-arch', x + 10.6, z, 'o', 6, 4.4, stein),
      { model: 'statue_obelisk', x, z, dy: -0.2, scale: 7, farbe: LEHM[1], kern: [1, 5.6, 1] },
      ...[[-4, -1], [3, 2], [6, -2.4], [-7, 1.6], [1, -3], [-2, 3.4]].map(([dx, dz], i): OrtTeil => ({ model: i % 2 === 0 ? 'stone_smallFlatA' : 'rock_smallC', x: x + dx!, z: z + dz!, rotY: i * 55, scale: i % 2 === 0 ? 5 : 3, farbe: LEHM[i % 3]! })),
      busch(x - 9, z - 7, 4),
      busch(x + 8, z + 7, 3.4),
      { model: 'cactus_short', x: x + 9, z: z - 8, scale: 4.6, farbe: KAKTUS, kern: [0.6, 2, 0.6] },
    ],
  };
}

/** Pilzfelsen: schmaler Stiel mit breiter Kappe. */
export function pilzfelsen(id: string, x: number, z: number): Ort {
  const w = (i: number, k: number) => hash2(2427 + k, Math.round(x) + i, Math.round(z));
  const teile = Array.from({ length: 5 }, (_, i): OrtTeil[] => {
    const a = (i / 5) * Math.PI * 2 + w(i, 1);
    const r = i === 0 ? 0 : 6 + w(i, 2) * 4;
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    const h = (i === 0 ? 7.5 : 3) + w(i, 3) * 3;
    const basis = [px, pz] as const;
    return [
      { model: 'rock_tallC', x: px, z: pz, basis, dy: -0.4, rotY: w(i, 4) * 360, scale: [h * 0.6, h * 1.25, h * 0.6], farbe: BAENDER[1]!, kern: [h * 0.12, h * 0.8, h * 0.12] },
      { model: 'rock_largeE', x: px, z: pz, basis, dy: h * 0.82, rotY: w(i, 5) * 360, scale: [h * 0.55, h * 0.75, h * 0.55], farbe: BAENDER[0]! },
      { model: 'rock_largeA', x: px, z: pz, basis, dy: h * 0.82 + h * 0.13, rotY: w(i, 6) * 360, scale: [h * 0.45, h * 0.6, h * 0.34], farbe: BAENDER[3]! },
    ];
  }).flat();
  return { id, flaeche: flaeche(x, z, 12), teile };
}

/** Schmuck der Karawanserei: Banner an den Außenwänden, Wimpel auf den Türmen, Palmen und Karren. */
export function karawansereiSchmuck(x: number, z: number): OrtTeil[] {
  return [
    ...[-10, 10].flatMap((d, i): OrtTeil[] => [
      wand(i === 0 ? 'banner-red' : 'banner-green', x - 18.25, z + d, 'w', 2.4, 3, i === 0 ? ROT : TUERKIS),
      wand(i === 0 ? 'banner-green' : 'banner-red', x + 18.25, z + d, 'o', 2.4, 3, i === 0 ? TUERKIS : ROT),
    ]),
    ...[-18, 18].flatMap((dx) => [-16, 16].map((dz): OrtTeil => ({ kit: 'castle-kit', model: 'flag-pennant', x: x + dx, z: z + dz, dy: 5.6, scale: 2.6, farbe: dx < 0 ? SAFRAN : TUERKIS }))),
    palme(x - 14.6, z - 13, 4.6, 2),
    palme(x + 14.6, z + 13, 4.8, 0),
    busch(x + 14.8, z - 13, 4.6),
    busch(x - 14.8, z + 13, 4),
    // Draußen an den Mauern: was die Reisenden abgestellt haben.
    teil('fantasy-town-kit', 'cart', x - 20.6, z - 12, 2.2, { rotY: 90, kern: [1.1, 1.1, 1.1] }),
    krug(x - 20, z - 8.6, 3, SAFRAN),
    krug(x - 20, z + 8, 2.6),
    krug(x - 20.4, z + 9.4, 2, TUERKIS),
  ];
}

/** Oben auf dem Tafelfels: Wimpel und ein Segel zum Rasten. */
export function gipfelSchmuck(x: number, z: number): OrtTeil[] {
  return [
    { kit: 'castle-kit', model: 'flag', x: x + 9, z: z - 7, scale: 4.4, farbe: ROT },
    { kit: 'castle-kit', model: 'flag', x: x + 9, z: z + 7, scale: 4.4, farbe: SAFRAN },
    ...sonnensegel(x - 3, z - 9, 5, 3.6, TUERKIS),
    krug(x - 5, z + 10.5, 2.6),
    busch(x - 8, z + 9, 4),
    busch(x + 10, z + 3, 3.4),
  ];
}

/** Ufergrün: ein dichter Saum aus Schilf, Blumen und Steinen. */
export function uferSaum(o: { x: number; z: number; r: number }, offen: (x: number, z: number) => boolean): OrtTeil[] {
  const n = Math.round(o.r * 2.4);
  const out: OrtTeil[] = [];
  for (let i = 0; i < n; i += 1) {
    const w = (k: number) => hash2(2428 + k, i, Math.round(o.x));
    const a = (i / n) * Math.PI * 2 + w(1) * 0.2;
    if (a > Math.PI * 1.1 && a < Math.PI * 1.4) continue;
    const r = o.r + 5 + w(2) * 9;
    const x = o.x + Math.cos(a) * r;
    const z = o.z + Math.sin(a) * r;
    if (!offen(x, z)) continue;
    const art = w(3);
    const rotY = w(4) * 360;
    if (art < 0.45) out.push({ model: 'grass_leafsLarge', x, z, rotY, scale: 6 + w(5) * 4, farbe: PALME });
    else if (art < 0.65) out.push({ model: 'plant_flatTall', x, z, rotY, scale: 5 + w(5) * 3, farbe: [176, 206, 88] });
    else if (art < 0.85) out.push({ model: ['flower_redA', 'flower_yellowA', 'flower_purpleA'][i % 3]!, x, z, rotY, scale: 5, farbe: BLUETEN[i % 3]! });
    else out.push({ model: 'rock_smallC', x, z, rotY, scale: 3 + w(5) * 3, farbe: LEHM[1] });
  }
  return out;
}

/** Ein Boot, das auf der großen Oase treibt; die Höhe gilt über dem Grund in der Mitte, wie bei den Seerosen. */
export const oasenBoot = (o: { x: number; z: number }): OrtTeil => ({ model: 'canoe', x: o.x - 6, z: o.z - 5, basis: [o.x, o.z], dy: 1.3, rotY: 35, scale: 4.5, farbe: HOLZ });
