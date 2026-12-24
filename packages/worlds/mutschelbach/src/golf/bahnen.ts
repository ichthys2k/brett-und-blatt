/*
 * Minigolf-Park von Mutschelbach (#2112): die neun Bahnen als Daten. Jede Bahn ist eine Folge von Teilen aus Kenneys
 * Minigolf-Kit (CC0), die aneinanderstecken: Jedes Teil hat einen Eingang und einen Ausgang, die Lage ergibt sich von
 * selbst. Gezeichnet wird dieselbe Liste, auf der auch der Ball rollt (`netz.ts`).
 *
 * Maße: eine Kachel ist `KACHEL` Meter breit. Alle Lagen einer Bahn stehen in Metern von ihrem Abschlag aus (Kachelmitte,
 * Unterkante der Bahn), gedreht wird nur um rechte Winkel – so bleibt die Rechnung auf jedem Gerät bitgleich.
 */
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { RollVec } from '@brett-und-blatt/physik3d/roll';

export const KACHEL = 2;
export const KIT = 'minigolf-kit';
/** Höhe des Filzes über der Unterkante eines Teils (Kachelmaß 0,0633). */
export const FILZ = 0.0633 * KACHEL;
export const BALL_R = 0.035 * KACHEL;
export const LOCH_R = 0.0675 * KACHEL;
/** Der Filz der Halbröhren liegt tiefer; danach geht es um dieses Maß (Kacheln) tiefer weiter. */
const RINNE = 0.035;

export type Winkel = 0 | 90 | 180 | 270;

/** Anschluss eines Teils im Modellraum (Kacheln): Eingang mit Laufrichtung `a`, Ausgang mit Laufrichtung `b`. */
interface Teil {
  model: string;
  ein: RollVec;
  a: Winkel;
  aus: RollVec;
  b: Winkel;
  /** Streckung in Höhe und Länge (nur Looping). */
  eng?: number;
}

const gerade = (model: string, steigt = 0, halb = 0.5): Teil => ({ model, ein: [0, 0, -halb], a: 0, aus: [0, steigt, halb], b: 0 });
const umkehr = (t: Teil): Teil => ({ ...t, ein: t.aus, aus: t.ein, a: ((t.b + 180) % 360) as Winkel, b: ((t.a + 180) % 360) as Winkel });
const kurve = (model: string): Teil => ({ model, ein: [0, 0, -0.5], a: 0, aus: [-0.5, 0, 0], b: 270 });
const links = umkehr;

const TEILE = {
  /** Abschlag mit Bande im Rücken: Der Ball rollt nicht hinten hinaus. */
  start: umkehr(gerade('end')),
  gerade: gerade('straight'),
  buckel: gerade('bump-walls'),
  mulde: gerade('bump-down-walls'),
  rinne: gerade('crest'),
  huegel: gerade('hill-round'),
  schanze: gerade('ramp-sharp'),
  engRund: gerade('narrow-round'),
  engEckig: gerade('narrow-square'),
  mittelblock: gerade('obstacle-block'),
  windmuehle: gerade('windmill'),
  burg: gerade('castle'),
  tunnel: gerade('tunnel-wide'),
  tunnelEng: gerade('tunnel-narrow'),
  rampe: gerade('ramp-low', 0.1),
  steil: gerade('ramp-high', 0.5),
  auf: gerade('ramp-large', 0.5, 1),
  ab: umkehr(gerade('ramp-large', 0.5, 1)),
  rechts: kurve('round-corner-c'),
  links: links(kurve('round-corner-c')),
  rechtsGross: { model: 'round-large-corner', ein: [0.5, 0, -1], a: 0, aus: [-1, 0, 0.5], b: 270 },
  linksGross: umkehr({ model: 'round-large-corner', ein: [0.5, 0, -1], a: 0, aus: [-1, 0, 0.5], b: 270 }),
  berg: { model: 'spline-default-straight-hill-complete', ein: [0, -1, 0], a: 0, aus: [0, 0, 4], b: 0 },
  tal: umkehr({ model: 'spline-default-straight-hill-complete', ein: [0, -1, 0], a: 0, aus: [0, 0, 4], b: 0 }),
  rutsche: { model: 'spline-concave-corner-small-ramp', ein: [-2, 0, 2], a: 90, aus: [0, -1, 0], b: 180 },
  looping: { model: 'spline-default-looping', ein: [0, -1, 0], a: 0, aus: [-1, -1, 0], b: 0, eng: 0.42 },
  loch: gerade('hole-round'),
  lochEckig: gerade('hole-square'),
} as const satisfies Record<string, Teil>;

export type TeilName = keyof typeof TEILE;

/** Teil eines freien Felds: Modell, Kacheln nach rechts und nach vorn vom Anschluss aus, Drehung zur Laufrichtung. */
export type FeldTeil = readonly [model: string, rechts: number, vor: number, dreh: Winkel];

export type Schritt =
  | TeilName
  /** Stufe hinunter in Kacheln (die Bahn geht tiefer weiter). */
  | { tiefer: number }
  /** Lücke: so viele Kacheln ohne Bahn, darunter Wasser. */
  | { wasser: number }
  | { feld: readonly FeldTeil[] };

export interface Bewegt {
  /** `fluegel`: Windmühlenflügel; `schieber`: Block, der quer über die Bahn gleitet. */
  art: 'fluegel' | 'schieber';
  /** Schritt der Bahn, an dem das Teil steht. */
  schritt: number;
  /** Sekunden je Runde. */
  dauer: number;
}

export interface BahnPlan {
  nr: number;
  name: string;
  tipp: string;
  par: number;
  /** Abschlag im Park: Kachelmitte in Kacheln ab der Nordwestecke und Laufrichtung (90 = Osten, 180 = Norden). */
  ort: readonly [number, number];
  blick: Winkel;
  teile: readonly Schritt[];
  bewegt?: readonly Bewegt[];
}

/** 3 × 4 Feld mit Bande; Eingang unten Mitte. */
const FINALE_FELD: readonly FeldTeil[] = [
  ['round-corner-c', -1, 0, 90],
  ['open', 0, 0, 0],
  ['round-corner-c', 1, 0, 180],
  ['side', -1, 1, 0],
  ['obstacle-diamond', 0, 1, 0],
  ['side', 1, 1, 180],
  ['side', -1, 2, 0],
  ['hole-open', 0, 2, 0],
  ['side', 1, 2, 180],
  ['round-corner-c', -1, 3, 0],
  ['side', 0, 3, 270],
  ['round-corner-c', 1, 3, 270],
];

export const BAHNEN: readonly BahnPlan[] = [
  { nr: 1, name: 'Kleiner Buckel', tipp: 'Geradeaus, aber mit Schwung über den Buckel.', par: 2, ort: [24.5, 17.5], blick: 270, teile: ['start', 'gerade', 'buckel', 'gerade', 'loch'] },
  { nr: 2, name: 'Um die Ecke', tipp: 'Die runde Bande trägt den Ball um die Ecke.', par: 2, ort: [17.5, 17.5], blick: 270, teile: ['start', 'gerade', 'gerade', 'rechts', 'gerade', 'engRund', 'loch'] },
  { nr: 3, name: 'Berg und Tal', tipp: 'Erst über den Hügel, dann durch die Mulde.', par: 3, ort: [11.5, 17.5], blick: 270, teile: ['start', 'huegel', 'gerade', 'mulde', 'rinne', 'loch'] },
  {
    nr: 4,
    name: 'Windmühle',
    tipp: 'Warte, bis kein Flügel vor dem Tor steht.',
    par: 3,
    ort: [2.5, 17.5],
    blick: 180,
    teile: ['start', 'gerade', 'windmuehle', 'gerade', 'rechts', 'gerade', 'loch'],
    bewegt: [{ art: 'fluegel', schritt: 2, dauer: 9 }],
  },
  { nr: 5, name: 'Hohe Brücke', tipp: 'Kräftig hinauf, sonst rollt er zurück.', par: 3, ort: [2.5, 11.5], blick: 90, teile: ['start', 'gerade', 'berg', 'gerade', 'tal', 'gerade', 'lochEckig'] },
  {
    nr: 6,
    name: 'Burgtor',
    tipp: 'Erst am Schieber vorbei, dann durchs Tor.',
    par: 3,
    ort: [18.5, 11.5],
    blick: 90,
    teile: ['start', 'gerade', 'gerade', 'engEckig', 'burg', 'gerade', 'links', 'loch'],
    bewegt: [{ art: 'schieber', schritt: 2, dauer: 5 }],
  },
  { nr: 7, name: 'Looping', tipp: 'Volle Kraft: Oben braucht der Ball noch Tempo.', par: 3, ort: [25.5, 5.5], blick: 270, teile: ['start', 'gerade', 'gerade', 'looping', 'gerade', 'gerade', 'loch'] },
  { nr: 8, name: 'Rutsche', tipp: 'Hinauf, durch die Rinne und in die Röhre.', par: 3, ort: [16.5, 2.5], blick: 270, teile: ['start', 'auf', 'auf', 'gerade', 'rutsche', { tiefer: RINNE }, 'tunnel', 'tunnelEng', 'loch'] },
  {
    nr: 9,
    name: 'Sprung über den Teich',
    tipp: 'Über die Schanze springen, dann am Stein vorbei.',
    par: 4,
    ort: [2, 1],
    blick: 0,
    teile: ['start', 'gerade', 'rampe', 'rampe', { wasser: 1 }, { tiefer: 0.2 }, { feld: FINALE_FELD }],
  },
];

export interface BahnTeil {
  model: string;
  /** Lage vom Abschlag aus in Metern (Modellursprung). */
  pos: RollVec;
  rot: Winkel;
  scale: RollVec;
}

export interface BahnBewegt {
  art: Bewegt['art'];
  model: string;
  pos: RollVec;
  rot: Winkel;
  dauer: number;
  scale: number;
}

export interface Bahn {
  plan: BahnPlan;
  teile: BahnTeil[];
  bewegt: BahnBewegt[];
  /** Ruhelage des Balls am Abschlag. */
  abschlag: RollVec;
  /** Mitte des Lochs auf Höhe des Filzes. */
  loch: RollVec;
  /** Wasserflächen (Mitte, Kantenlänge) unter Lücken. */
  teiche: { pos: RollVec; breite: number; laenge: number }[];
  /** Stützen: Fußpunkt und Höhe. */
  stuetzen: { pos: RollVec; hoehe: number }[];
  /** Mittellinie vom Abschlag zum Loch (Anschlüsse der Teile, Höhe des Filzes). */
  linie: RollVec[];
  /** Achsenbox des Grundrisses [x0, z0, x1, z1] in Metern vom Abschlag aus. */
  box: [number, number, number, number];
}

/** Dreht (x, z) um einen rechten Winkel wie three.js um die Hochachse. */
export function dreh(rot: number, x: number, z: number): [number, number] {
  switch (((rot % 360) + 360) % 360) {
    case 90:
      return [z, -x];
    case 180:
      return [-x, -z];
    case 270:
      return [-z, x];
    default:
      return [x, z];
  }
}

const norm = (w: number): Winkel => ((((w % 360) + 360) % 360) as Winkel);

export function baueBahn(plan: BahnPlan): Bahn {
  const teile: BahnTeil[] = [];
  const bewegt: BahnBewegt[] = [];
  const teiche: Bahn['teiche'] = [];
  const stuetzen: Bahn['stuetzen'] = [];
  const linie: RollVec[] = [[0, FILZ, 0]];
  let loch: RollVec = [0, 0, 0];
  // Der Anschluss läuft mit: Ort (Kacheln) und Laufrichtung. Der Abschlag liegt in der Mitte der ersten Kachel.
  const [sx, sz] = dreh(plan.blick, 0, -0.5);
  let ort: RollVec = [sx, 0, sz];
  let kurs: Winkel = plan.blick;
  const setze = (model: string, x: number, y: number, z: number, rot: Winkel, eng = 1) =>
    teile.push({ model, pos: [x * KACHEL, y * KACHEL, z * KACHEL], rot, scale: [KACHEL, KACHEL * eng, KACHEL * eng] });
  plan.teile.forEach((schritt, nr) => {
    if (typeof schritt === 'object') {
      if ('tiefer' in schritt) ort = [ort[0], ort[1] - schritt.tiefer, ort[2]];
      else if ('wasser' in schritt) {
        const [mx, mz] = dreh(kurs, 0, schritt.wasser / 2);
        teiche.push({ pos: [(ort[0] + mx) * KACHEL, 0, (ort[2] + mz) * KACHEL], breite: 2.2 * KACHEL, laenge: (schritt.wasser + 0.1) * KACHEL });
        ort = [ort[0] + mx * 2, ort[1], ort[2] + mz * 2];
        linie.push([ort[0] * KACHEL, ort[1] * KACHEL + FILZ, ort[2] * KACHEL]);
      } else {
        for (const [model, rechts, vor, d] of schritt.feld) {
          const [fx, fz] = dreh(kurs, -rechts, vor + 0.5);
          setze(model, ort[0] + fx, ort[1], ort[2] + fz, norm(kurs + d));
          if (model.startsWith('hole')) loch = [(ort[0] + fx) * KACHEL, ort[1] * KACHEL + FILZ, (ort[2] + fz) * KACHEL];
        }
      }
      return;
    }
    const t: Teil = TEILE[schritt];
    const eng = t.eng ?? 1;
    const rot = norm(kurs - t.a);
    const [ex, ez] = dreh(rot, t.ein[0], t.ein[2] * eng);
    const mitte: RollVec = [ort[0] - ex, ort[1] - t.ein[1] * eng, ort[2] - ez];
    // Eine enge Schleife steht mit dickerer Unterkante auf: Filz bleibt auf Bahnhöhe.
    const anheben = eng === 1 ? 0 : 0.0633 * (1 - eng);
    setze(t.model, mitte[0], mitte[1] + anheben, mitte[2], rot, eng);
    if (t.model.startsWith('hole')) loch = [mitte[0] * KACHEL, mitte[1] * KACHEL + FILZ, mitte[2] * KACHEL];
    for (const b of plan.bewegt ?? []) {
      if (b.schritt !== nr) continue;
      if (b.art === 'fluegel') bewegt.push({ art: b.art, model: `${t.model}.blades`, pos: [mitte[0] * KACHEL, mitte[1] * KACHEL, mitte[2] * KACHEL], rot, dauer: b.dauer, scale: KACHEL });
      else bewegt.push({ art: b.art, model: 'block', pos: [mitte[0] * KACHEL, mitte[1] * KACHEL, mitte[2] * KACHEL], rot, dauer: b.dauer, scale: KACHEL });
    }
    const [ax, az] = dreh(rot, t.aus[0], t.aus[2] * eng);
    ort = [mitte[0] + ax, mitte[1] + t.aus[1] * eng, mitte[2] + az];
    kurs = norm(rot + t.b);
    if (!t.model.startsWith('hole')) linie.push([ort[0] * KACHEL, ort[1] * KACHEL + FILZ, ort[2] * KACHEL]);
    if (ort[1] > 0.3) stuetzen.push({ pos: [ort[0] * KACHEL, 0, ort[2] * KACHEL], hoehe: ort[1] * KACHEL });
  });
  linie.push(loch);
  // Unterste Kachel auf Höhe null (Bahnen mit Stufe hinunter beginnen etwas höher).
  const tief = Math.min(...teile.map((t) => (t.model.startsWith('spline') ? 0 : t.pos[1])));
  const heb = (p: RollVec): RollVec => [p[0], p[1] - tief, p[2]];
  for (const t of teile) t.pos = heb(t.pos);
  for (const b of bewegt) b.pos = heb(b.pos);
  for (const s of stuetzen) s.hoehe -= tief;
  const box: Bahn['box'] = [Infinity, Infinity, -Infinity, -Infinity];
  const auf = (x: number, z: number) => {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], z);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], z);
  };
  for (const t of teile) {
    const g = GRUNDRISS[t.model] ?? [-0.5, -0.5, 0.5, 0.5];
    for (const [x, z] of [[g[0], g[1]], [g[2], g[3]]] as const) {
      const [dx, dz] = dreh(t.rot, x * t.scale[0], z * t.scale[2]);
      auf(t.pos[0] + dx, t.pos[2] + dz);
    }
  }
  return { plan, teile, bewegt, abschlag: [0, FILZ + BALL_R - tief, 0], loch: heb(loch), linie: linie.map(heb), teiche, stuetzen, box };
}

/** Grundrisse der großen Teile im Modellraum (Kacheln); alle anderen sind eine Kachel groß. */
export const GRUNDRISS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  'ramp-large': [-0.5, -1, 0.5, 1],
  'round-large-corner': [-1, -1, 1, 1],
  'spline-default-straight-hill-complete': [-0.5, 0, 0.5, 4],
  'spline-concave-corner-small-ramp': [-2, 0, 0.5, 2.5],
  'spline-default-looping': [-1.5, -2, 0.5, 2],
};

export const ALLE_BAHNEN: readonly Bahn[] = BAHNEN.map(baueBahn);
export const LOECHER = ALLE_BAHNEN.length;
export const PAR_GESAMT = BAHNEN.reduce((n, b) => n + b.par, 0);
/** Danach ist die Bahn vorbei und zählt mit diesem Wert. */
export const HOECHSTENS = 8;

export function bahn(nr: number): Bahn | undefined {
  return ALLE_BAHNEN[nr - 1];
}

/** Alle benutzten Modelle des Kits (für das Manifest und die Rollflächen). */
export function benutzteModelle(): string[] {
  return [...new Set(ALLE_BAHNEN.flatMap((b) => [...b.teile, ...b.bewegt].map((t) => t.model.replace(/\.blades$/, ''))))].sort();
}

/** Teile einer Bahn als Kenney-Platzierungen, verschoben an ihren Platz in der Welt. */
export function platzierungen(b: Bahn, x: number, y: number, z: number): KenneyPlacement[] {
  // Die Flügel der Windmühle drehen sich und werden eigens gezeichnet.
  return b.teile.map((t) => ({ kit: KIT, model: t.model, ...(t.model === 'windmill' ? { ohne: 'blades' } : {}), pos: [x + t.pos[0], y + t.pos[1], z + t.pos[2]], rotY: t.rot, scale: t.scale }));
}
