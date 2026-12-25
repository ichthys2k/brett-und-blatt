/*
 * Rollflächen des Minigolf-Parks (#2112): aus den Teilen einer Bahn (`bahnen.ts`) und den gerundeten Dreiecken der
 * Kenney-Teile (`netze.json`, erzeugt mit `scripts/3d/minigolf-netze.mjs`) wird je Bahn eine Rollwelt. Alles in Metern
 * vom Abschlag der Bahn aus; gerechnet wird nur mit den Grundrechenarten, damit jedes Gerät dieselben Zahlen bekommt.
 */
import { ROLL_HZ, rollWorld, type RollMaterial, type RollMesh, type RollMover, type RollVec, type RollWorld } from '@brett-und-blatt/physik3d/roll';
import { BALL_R, LOCH_R, bahn, dreh, type Bahn, type BahnBewegt } from './bahnen';
import roh from './netze.json';

interface Netz {
  v: number[];
  f: number[];
  m: string;
  o?: number[];
}

const NETZE = roh as unknown as Readonly<Record<string, Netz>>;

export const FILZ_STOFF = 0;
export const HOLZ_STOFF = 1;

const STOFFE: readonly RollMaterial[] = [
  { bounce: 0.35, drag: 0.75, dragSpeed: 0.16 },
  { bounce: 0.72, drag: 0.9, dragSpeed: 0.2 },
];

/** Flügel länger als im Kit, damit sie wirklich vor dem Tor vorbeistreichen. */
export const FLUEGEL_STRECKUNG = 1.42;
/** Der Schieber ist ein flacher Block: Breite, Höhe, Tiefe in Metern und Ausschlag zur Seite. */
export const SCHIEBER = { mass: [0.7, 0.44, 0.36] as RollVec, weg: 0.42 };

export function hatNetz(model: string): boolean {
  return Object.prototype.hasOwnProperty.call(NETZE, model);
}

function dazu(ziel: { points: number[]; material: number[] }, model: string, pos: RollVec, rot: number, scale: RollVec, mitte: RollVec = [0, 0, 0]): void {
  const netz = NETZE[model];
  if (!netz) throw new Error(`Keine Rollfläche für ${model} (scripts/3d/minigolf-netze.mjs neu laufen lassen)`);
  for (let i = 0; i < netz.f.length; i += 1) {
    const e = netz.f[i]! * 3;
    const [x, z] = dreh(rot, (netz.v[e]! / 1e4 - mitte[0]) * scale[0], (netz.v[e + 2]! / 1e4 - mitte[2]) * scale[2]);
    ziel.points.push(pos[0] + x, pos[1] + (netz.v[e + 1]! / 1e4 - mitte[1]) * scale[1], pos[2] + z);
  }
  for (const c of netz.m) ziel.material.push(c === '0' ? FILZ_STOFF : HOLZ_STOFF);
}

/** Alle festen Dreiecke einer Bahn (auch für die Kollision der Spielfigur). */
export function bahnNetz(b: Bahn): RollMesh {
  const out = { points: [] as number[], material: [] as number[] };
  for (const t of b.teile) dazu(out, t.model, t.pos, t.rot, t.scale);
  return out;
}

/** Drehpunkt der Flügel vom Ursprung des Windmühlen-Teils aus (Kacheln). */
export function fluegelMitte(): RollVec {
  const o = NETZE['windmill.blades']!.o!;
  return [o[0]! / 1e4, o[1]! / 1e4, o[2]! / 1e4];
}

export function bewegtesTeil(t: BahnBewegt): RollMover {
  const period = Math.round(t.dauer * ROLL_HZ);
  const mesh = { points: [] as number[], material: [] as number[] };
  const quer = t.rot === 90 || t.rot === 270;
  if (t.art === 'fluegel') {
    const m = fluegelMitte();
    const s = t.scale;
    dazu(mesh, t.model, [0, 0, 0], t.rot, [s * FLUEGEL_STRECKUNG, s * FLUEGEL_STRECKUNG, s], m);
    const [x, z] = dreh(t.rot, m[0] * s, m[2] * s);
    return { mesh, at: [t.pos[0] + x, t.pos[1] + m[1] * s, t.pos[2] + z], kind: 'spin', axis: quer ? 0 : 2, period };
  }
  const [bx, by, bz] = SCHIEBER.mass;
  dazu(mesh, 'block', [0, 0, 0], t.rot, [bx, by / 0.1467, bz]);
  return { mesh, at: t.pos, kind: 'slide', axis: quer ? 2 : 0, period, reach: SCHIEBER.weg };
}

const welten = new Map<number, RollWorld>();

/** Rollwelt der Bahn `nr` (1 …), beim ersten Mal gebaut. */
export function rollBahn(nr: number): RollWorld | undefined {
  const da = welten.get(nr);
  if (da) return da;
  const b = bahn(nr);
  if (!b) return undefined;
  const welt = rollWorld({
    radius: BALL_R,
    mesh: bahnNetz(b),
    materials: STOFFE,
    movers: b.bewegt.map(bewegtesTeil),
    outY: BALL_R * 0.3,
    cup: { at: b.loch, radius: LOCH_R },
    maxSpeed: 13,
  });
  welten.set(nr, welt);
  return welt;
}
