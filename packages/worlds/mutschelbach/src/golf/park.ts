/*
 * Lage des Minigolf-Parks in der Stadtwelt (#2112): eine freie Wiese vor dem Nordtor, westlich der Nordstraße. Dort stand
 * beim Anlegen nichts – weder Erzeugtes noch Gebautes aus der gemeinsamen Baustelle (`docs/spiele/minigolf.md`). Der Park
 * ist nur Dazugestelltes: Er ändert weder das Gelände noch einen gespeicherten Eintrag, und `bausperren.ts` hält ihn frei.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d';
import { boxCenterSize, placementBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { RollVec } from '@brett-und-blatt/physik3d/roll';
import { ALLE_BAHNEN, FILZ, KACHEL, bahn, dreh, platzierungen, type Bahn } from './bahnen';
import { ZAEUNE, WALDPFORTE, parkDeko, type ParkDeko } from './deko';
import { bahnNetz } from './netz';
import { GOLFPARK } from './sperre';

export { GOLFPARK };

/** Nordwestecke des Kachelrasters der Bahnen. */
const ECKE: readonly [number, number] = [-62, -104];

type Hoehe = (x: number, z: number) => number;

/** Ankunft im Park (Schnellreise, Portal, `#/minigolf`): am ersten Abschlag, die Kamera neben dem Tor mit Blick in den Park. */
export const PARK_START = { x: -11.3, z: -69, yaw: 0 } as const;
/** Das Burgtor am Eingang, zur Nordstraße hin. */
export const EINGANG = { x: -8.2, z: -69, scale: 9 } as const;

export const imPark = (x: number, z: number, rand = 0): boolean => x > GOLFPARK.x0 - rand && x < GOLFPARK.x1 + rand && z > GOLFPARK.z0 - rand && z < GOLFPARK.z1 + rand;

/** Abschlag der Bahn in der Welt (Kachelmitte). */
export function bahnOrt(b: Bahn): [number, number] {
  return [ECKE[0] + b.plan.ort[0] * KACHEL, ECKE[1] + b.plan.ort[1] * KACHEL];
}

/** Unterkante der Bahn: knapp über dem höchsten Punkt der Wiese unter ihr, das Gelände bleibt, wie es ist. */
export function bahnHoehe(b: Bahn, y: Hoehe): number {
  const [ox, oz] = bahnOrt(b);
  let hoch = -Infinity;
  for (let x = b.box[0]; x <= b.box[2]; x += 1) for (let z = b.box[1]; z <= b.box[3]; z += 1) hoch = Math.max(hoch, y(ox + x, oz + z));
  return Math.round((hoch + 0.03) * 100) / 100;
}

/** Ursprünge aller Bahnen in der Welt; einmal je Gelände gerechnet. */
export interface ParkLage {
  /** Weltlage des Abschlags (Unterkante) je Bahn. */
  bahnen: readonly RollVec[];
}

export function parkLage(y: Hoehe): ParkLage {
  return { bahnen: ALLE_BAHNEN.map((b) => { const [x, z] = bahnOrt(b); return [x, bahnHoehe(b, y), z]; }) };
}

/** Wo die Figur vor dem Abschlag der Bahn `nr` steht, mit Kamera hinter ihr. */
export function abschlagPlatz(nr: number): { x: number; z: number; yaw: number } {
  const b = bahn(nr) ?? ALLE_BAHNEN[0]!;
  const [x, z] = bahnOrt(b);
  const [dx, dz] = dreh(b.plan.blick, 0, 1);
  return { x: x - dx * 1.7, z: z - dz * 1.7, yaw: Math.atan2(-dx, -dz) };
}

/** Bahn, an deren Abschlag man steht (sonst null). */
export function bahnAn(x: number, z: number, reichweite = 2.3): number | null {
  let best: number | null = null;
  let d = reichweite;
  for (const b of ALLE_BAHNEN) {
    const [bx, bz] = bahnOrt(b);
    const e = Math.hypot(bx - x, bz - z);
    if (e < d) {
      d = e;
      best = b.plan.nr;
    }
  }
  return best;
}

const STEIN: readonly [number, number, number] = [196, 178, 150];

/** Unterbau: Steinsockel unter jeder Kachel am Boden, damit die Bahn an Senken nicht schwebt. */
function sockel(b: Bahn, o: RollVec): KenneyPlacement[] {
  const [ox, oy, oz] = o;
  const [w, l] = [b.box[2] - b.box[0], b.box[3] - b.box[1]];
  const out: KenneyPlacement[] = [];
  const belegt = new Set<string>();
  for (const t of b.teile) {
    if (t.model.startsWith('spline') || t.pos[1] > 1) continue;
    const g = t.model === 'ramp-large' || t.model === 'round-large-corner' ? [-0.5, 0.5] : [0];
    for (const u of g) {
      const [dx, dz] = dreh(t.rot, 0, u * KACHEL);
      const key = `${Math.round(t.pos[0] + dx)}:${Math.round(t.pos[2] + dz)}`;
      if (belegt.has(key)) continue;
      belegt.add(key);
      // Knapp unter der Bahn: Beide Flächen liegen nie genau aufeinander.
      out.push({ kit: 'minigolf-kit', model: 'block', pos: [ox + t.pos[0] + dx, oy - 0.92, oz + t.pos[2] + dz], scale: [KACHEL * 1.03, 0.9 / 0.1467, KACHEL * 1.03], farbe: STEIN });
    }
  }
  return w > 0 && l > 0 ? out : [];
}

function stuetzen(b: Bahn, o: RollVec): KenneyPlacement[] {
  return b.stuetzen.map((s) => ({ kit: 'minigolf-kit', model: 'support', pos: [o[0] + s.pos[0], o[1] - 0.6, o[2] + s.pos[2]], scale: [KACHEL * 0.8, s.hoehe + 0.62, KACHEL * 0.8] }));
}

const FAHNEN = ['red', 'blue', 'green'] as const;

/** Bäume und Blumen am Rand, fern der Bahnen: Modell, x, z, Größe, Drehung. */
const GRUEN: readonly (readonly [string, number, number, number, number])[] = [
  ['tree_default', -60, -66.5, 4.2, 0],
  ['tree_oak', -47.5, -66.2, 4, 90],
  ['tree_default', -30.5, -78.5, 3.8, 180],
  ['tree_oak', -60.3, -100, 4.4, 0],
  ['tree_default', -48.4, -102.6, 3.8, 90],
  ['tree_oak', -10, -103, 4.4, 270],
  ['tree_default', -26, -86.4, 3.6, 90],
  ['flower_yellowA', -11, -66.4, 3, 0],
  ['flower_redA', -10.2, -72, 3, 90],
  ['flower_purpleA', -29.4, -70.6, 3, 0],
  ['flower_yellowA', -41, -74.6, 3, 180],
  ['flower_redA', -55, -83.6, 3, 0],
  ['flower_purpleA', -52, -90, 3, 90],
  ['flower_yellowA', -33, -84.4, 3, 0],
  ['flower_redA', -18.4, -88.4, 3, 0],
  ['flower_purpleA', -14.6, -99.6, 3, 0],
];

/** Alles Feste des Parks zum Zeichnen, samt Schmuck; `filz`: Rollflächen mit Schnittstreifen und Flor (nur optisch). */
export function parkTeile(lage: ParkLage, y: Hoehe, deko: ParkDeko = parkDeko(y), filz = false): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  ALLE_BAHNEN.forEach((b, i) => {
    const o = lage.bahnen[i]!;
    const bahnTeile = platzierungen(b, o[0], o[1], o[2]);
    out.push(...sockel(b, o), ...stuetzen(b, o), ...(filz ? bahnTeile.map((t) => ({ ...t, stoff: 'filz' as const })) : bahnTeile));
    out.push({ kit: 'minigolf-kit', model: `flag-${FAHNEN[i % 3]}`, pos: [o[0] + b.loch[0], o[1] + b.loch[1] - FILZ + 0.02, o[2] + b.loch[2]], rotY: b.plan.blick, scale: KACHEL * 1.15 });
  });
  out.push({ kit: 'minigolf-kit', model: 'structure-gate-building', pos: [EINGANG.x, y(EINGANG.x, EINGANG.z) - 0.05, EINGANG.z], rotY: 90, scale: EINGANG.scale });
  for (const [model, x, z, scale, rotY] of GRUEN) out.push({ kit: 'nature-kit', model, pos: [x, y(x, z) - 0.05, z], scale, rotY });
  out.push(...deko.teile);
  return out;
}

/** Trittplatten: der Weg vom Tor von Bahn zu Bahn, als Streckenzug in der Welt. */
export const WEGE: readonly (readonly (readonly [number, number])[])[] = [
  [[-4.2, -69], [-10.6, -69]],
  // Loch 1 → Abschlag 2 → Loch 2 → Abschlag 3.
  [[-10.6, -69], [-10.6, -71.2], [-24.8, -71.2], [-25, -69]],
  [[-36.2, -74.6], [-36.6, -71.4], [-36.6, -69]],
  [[-49, -67], [-54.6, -66.6], [-57, -66.6]],
  // Bahn 4 → 5: an der Bande entlang.
  [[-51.6, -77], [-52.6, -78.9], [-60.2, -78.9], [-60.2, -81]],
  [[-31.2, -81], [-28.8, -80.6], [-27, -81]],
  // Quer unter der Brücke hindurch.
  [[-44, -74], [-44, -86.2], [-20, -86.2], [-12.8, -86.2], [-9.2, -86.2], [-9.2, -93]],
  [[-10.6, -71.2], [-10.6, -86.2]],
  [[-23.4, -95.4], [-25.2, -98], [-26.9, -99]],
  [[-44, -86.2], [-50.6, -88.6], [-54, -92], [-54.4, -104], [-57.4, -104]],
  // Waldpforte im Norden → Querweg.
  [[WALDPFORTE.x, -105.2], [WALDPFORTE.x, -103.4], [-46.7, -101.2], [-46.8, -87.2]],
];

/** Mitten und Drehung der Trittplatten. */
export function trittplatten(y: Hoehe, abstand = 1.15): { x: number; y: number; z: number; yaw: number }[] {
  const out: { x: number; y: number; z: number; yaw: number }[] = [];
  for (const weg of WEGE)
    for (let i = 1; i < weg.length; i += 1) {
      const [a, b] = [weg[i - 1]!, weg[i]!];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(l / abstand));
      for (let k = i === 1 ? 0 : 1; k <= n; k += 1) {
        const x = a[0] + ((b[0] - a[0]) * k) / n;
        const z = a[1] + ((b[1] - a[1]) * k) / n;
        out.push({ x, y: y(x, z), z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) });
      }
    }
  return out;
}

/** Türme und Dach des Tors: Dahinter steht nie die Kamera. */
export const imTor = (x: number, z: number, y: number): boolean => Math.abs(x - EINGANG.x) < 1.5 && Math.abs(z - EINGANG.z) < 4.3 && (Math.abs(z - EINGANG.z) > 1.5 || y > 2) && y < 5.4;

/** Kollision der Spielfigur: jede Bahn als Dreiecksnetz, dazu Stützen, Tor, Bäume, Zäune und fester Schmuck als Quader. */
export function parkColliders(lage: ParkLage, y: Hoehe, deko: ParkDeko = parkDeko(y)): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [];
  ALLE_BAHNEN.forEach((b, i) => {
    const o = lage.bahnen[i]!;
    const netz = bahnNetz(b).points;
    const vertices = new Float32Array(netz.length);
    for (let k = 0; k < netz.length; k += 3) {
      vertices[k] = netz[k]! + o[0];
      vertices[k + 1] = netz[k + 1]! + o[1];
      vertices[k + 2] = netz[k + 2]! + o[2];
    }
    out.push({ kind: 'trimesh', id: `golf-bahn-${b.plan.nr}`, vertices, indices: Uint32Array.from({ length: netz.length / 3 }, (_, k) => k) });
    b.stuetzen.forEach((s, k) =>
      out.push({ kind: 'cuboid', id: `golf-stuetze-${b.plan.nr}-${k}`, position: [o[0] + s.pos[0], o[1] + s.hoehe / 2 - 0.3, o[2] + s.pos[2]], half: [0.26, Math.max(0.1, s.hoehe / 2 - 0.1), 0.26] }),
    );
  });
  // Tor: zwei Türme mit freiem Durchgang.
  const ty = y(EINGANG.x, EINGANG.z);
  for (const seite of [-1, 1]) out.push({ kind: 'cuboid', id: `golf-tor${seite}`, position: [EINGANG.x, ty + 2, EINGANG.z + seite * 2.85], half: [1.35, 2, 1.25] });
  GRUEN.forEach(([model, x, z], i) => {
    if (model.startsWith('tree')) out.push({ kind: 'cuboid', id: `golf-baum-${i}`, position: [x, y(x, z) + 1.5, z], half: [0.3, 1.5, 0.3] });
  });
  for (const r of ZAEUNE) {
    const [x, z] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
    // Die Wiese steigt nach Norden etwas an: Der Riegel reicht unten tief genug.
    const oben = Math.max(y(r.x0, r.z0), y(r.x1, r.z1)) + r.hoehe;
    out.push({ kind: 'cuboid', id: `golf-zaun-${r.id}`, position: [x, oben / 2 - 0.25, z], half: [(r.x1 - r.x0) / 2, oben / 2 + 0.25, (r.z1 - r.z0) / 2] });
  }
  deko.teile.forEach((t, i) => {
    if (!t.fest) return;
    const { center, size } = boxCenterSize(placementBox(t));
    out.push({ kind: 'cuboid', id: `golf-deko-${i}-${t.model}`, position: center, half: [size[0] / 2, size[1] / 2, size[2] / 2] });
  });
  return out;
}
