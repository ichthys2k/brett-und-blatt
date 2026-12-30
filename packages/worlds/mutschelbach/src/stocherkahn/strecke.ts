/*
 * Die Strecke an der Tübinger Neckarbrücke: Anlegesteg unterhalb der Brücke, flussauf an der Neckarfront mit dem
 * Hölderlinturm vorbei, an der Neckarinsel entlang und durch den Seitenarm zurück. Dazu, wo die Strömung zieht, was man
 * unterwegs erzählt bekommt und der Stocherer, der die Rundfahrt fährt.
 */
import { NECKAR, NECKAR_ARM } from '../geo/heimat';
import { glaetten } from '../greifen';
import { WASSER_Y } from '../relief';
import type { Welt } from '../welt';
import { HEBEN, winkel, type Kahn, type Lenken, type Wasser } from './stochern';

type Punkt = readonly [number, number];

/** Liegeplatz längs am Steg, Bug flussauf; der Steg selbst führt vom Ostufer ins Wasser. */
export const LIEGEPLATZ = { x: -1122.6, z: -822, yaw: Math.PI } as const;
export const STEG = { x0: -1121.6, x1: -1114.5, z: -822, breit: 2.2, oben: 0.35 } as const;
export const KAHN_REICHWEITE = 3.5;
/** Brückenpfeiler im Wasser (die Durchfahrt liegt dazwischen). */
export const PFEILER: readonly Punkt[] = [[-1146.8, -858], [-1130.2, -858]];

const HIN: readonly Punkt[] = [[-1123, -826], [-1129, -836], [-1137, -846], [-1139, -858], [-1139, -874]];

export type Tour = 'kurz' | 'gross';

const WEGE: Record<Tour, readonly Punkt[]> = {
  // Bis hinter den Hölderlinturm, dort drehen und zurück.
  kurz: [...HIN, [-1142, -884], [-1144, -894], [-1139, -899], [-1135, -891], [-1136, -876], [-1139, -858], [-1137, -844], [-1129, -833], [-1123, -823]],
  // Um die Neckarinsel: flussauf im Hauptarm, zurück durch den Seitenarm.
  gross: [
    ...HIN, [-1143, -893], [-1180, -929], [-1240, -984], [-1340, -1055], [-1400, -1096], [-1430, -1115],
    [-1446, -1127], [-1449, -1134], [-1443, -1136], [-1438, -1128], [-1434, -1110], [-1424, -1092], [-1408, -1065], [-1366, -1022], [-1290, -962], [-1226, -916], [-1181, -904], [-1150, -895],
    [-1140, -880], [-1139, -858], [-1137, -844], [-1129, -833], [-1123, -823],
  ],
};

export interface Weg {
  punkte: readonly Punkt[];
  /** Weg in Metern bis zu jedem Punkt. */
  weg: readonly number[];
  laenge: number;
}

function baueWeg(roh: readonly Punkt[]): Weg {
  const punkte = glaetten(roh, 1);
  const weg = [0];
  for (let i = 1; i < punkte.length; i += 1) weg.push(weg[i - 1]! + Math.hypot(punkte[i]![0] - punkte[i - 1]![0], punkte[i]![1] - punkte[i - 1]![1]));
  return { punkte, weg, laenge: weg[weg.length - 1]! };
}

export const TOUREN: Record<Tour, Weg> = { kurz: baueWeg(WEGE.kurz), gross: baueWeg(WEGE.gross) };

export function punktAuf(w: Weg, s: number): Punkt {
  const ziel = Math.max(0, Math.min(w.laenge, s));
  let i = 1;
  while (i < w.weg.length - 1 && w.weg[i]! < ziel) i += 1;
  const [a, b] = [w.punkte[i - 1]!, w.punkte[i]!];
  const t = (ziel - w.weg[i - 1]!) / Math.max(1e-6, w.weg[i]! - w.weg[i - 1]!);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Rückt den Fortschritt auf den nächsten Punkt des Wegs vor (nie zurück, höchstens 12 m auf einmal). */
export function fortschritt(w: Weg, s: number, x: number, z: number): number {
  let best = s;
  let abstand = Infinity;
  for (let t = s; t <= Math.min(w.laenge, s + 12); t += 0.5) {
    const [px, pz] = punktAuf(w, t);
    const d = Math.hypot(px - x, pz - z);
    if (d < abstand) [best, abstand] = [t, d];
  }
  return best;
}

/** Der Stocherer der Rundfahrt: liest Kahn und Weg und bedient Stange und Ruder wie ein Mensch. */
export function stocherer(k: Kahn, w: Weg, s: number): Lenken {
  const [zx, zz] = punktAuf(w, s + 7);
  const fehler = winkel(Math.atan2(zx - k.x, zz - k.z) - k.yaw);
  const rest = w.laenge - s;
  // Vor engen Kurven und dem Steg langsamer.
  const soll = rest < 14 ? 0.35 + rest * 0.06 : Math.abs(fehler) > 0.5 ? 0.8 : 1.7;
  let stossen = false;
  if (k.phase === 'ruht') stossen = k.v < soll;
  else if (k.phase === 'ziehen') stossen = k.t > 0.9 && k.v < soll - 0.25;
  else if (k.phase === 'heben') stossen = k.t < HEBEN + 1;
  else if (k.phase === 'fallen') stossen = true;
  else if (k.phase === 'druecken') stossen = k.neigung < 0.68 && k.v < soll + 0.15;
  return { stossen, ruder: -fehler * 2.2, bremsen: k.v > soll + 0.3 };
}

/** Wasser für den Rumpf: tief genug, nichts hineingebaut und kein Brückenpfeiler. */
export function neckarWasser(welt: Welt): Wasser {
  return (x, z) =>
    welt.relief.y(x, z) < WASSER_Y - 0.3 &&
    !welt.kollision.blockedAt(x, z, 0.1, WASSER_Y) &&
    PFEILER.every(([px, pz]) => Math.abs(x - px) > 0.7 || Math.abs(z - pz) > 3.2);
}

/** Strömung in m/s: entlang des nächsten Flussstücks, flussab (in der Reihenfolge der Linie). */
export function stroemung(x: number, z: number): [number, number] {
  let best: [number, number] = [0, 0];
  let abstand = 30;
  for (const linie of [NECKAR, NECKAR_ARM]) {
    for (let i = 1; i < linie.length; i += 1) {
      const [ax, az] = linie[i - 1]!;
      const [dx, dz] = [linie[i]![0] - ax, linie[i]![1] - az];
      const len = Math.hypot(dx, dz);
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < abstand) [best, abstand] = [[(dx / len) * 0.12, (dz / len) * 0.12], d];
    }
  }
  return best;
}

export interface Sehenswert {
  id: string;
  x: number;
  z: number;
  r: number;
  satz: string;
}

export const SEHENSWERT: readonly Sehenswert[] = [
  { id: 'bruecke', x: -1139, z: -856, r: 8, satz: 'Die Neckarbrücke. Eigentlich heißt sie Eberhardsbrücke, aber so nennt sie in Tübingen kaum jemand.' },
  { id: 'front', x: -1137, z: -872, r: 8, satz: 'Rechts die Neckarfront: schmale, bunte Häuser dicht am Wasser. So kennt man Tübingen von Postkarten.' },
  { id: 'turm', x: -1140, z: -886, r: 9, satz: 'Der gelbe Hölderlinturm: Der Dichter Friedrich Hölderlin wohnte hier 36 Jahre lang.' },
  { id: 'insel', x: -1215, z: -962, r: 22, satz: 'Die Neckarinsel mit ihrer Platanenallee.' },
  { id: 'rennen', x: -1340, z: -1052, r: 22, satz: 'Jedes Jahr an Fronleichnam ist in Tübingen Stocherkahnrennen rund um die Neckarinsel.' },
  { id: 'arm', x: -1290, z: -962, r: 18, satz: 'Zurück geht es durch den schmalen Seitenarm. Hier ist es still.' },
];

/** Steht man so nah am Liegeplatz oder auf dem Steg, dass man einsteigen kann? */
export function amKahn(x: number, z: number): boolean {
  if (x >= STEG.x0 - 0.5 && x <= STEG.x1 + 0.5 && Math.abs(z - STEG.z) <= KAHN_REICHWEITE) return true;
  return Math.hypot(x - LIEGEPLATZ.x, z - LIEGEPLATZ.z) <= KAHN_REICHWEITE;
}
