/*
 * Förderbänder am Hang: Höhen je Bahnfeld (rein), dazu Form und Belag. Ein Band liegt in der Feldmitte auf dem Boden des Kerns und
 * trifft sich mit dem nächsten an der gemeinsamen Kante auf halber Höhe; so gibt es weder Stufen noch Lücken.
 */
import { canClimb, heightOf, laneDir, levelOf, neighbour, opposite, type Dir, type Site } from '@brett-und-blatt/fabrik';
import { BufferAttribute, BufferGeometry, MeshLambertMaterial } from 'three';
import type { Bau } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { BRUECKE_Y, BAHN_Y, kurve } from '../echazwerk/stufen';

/** So hoch liegt der Belag über der Feldmitte: Am Querhang schaut sonst der Boden durch. */
export const BED_Y = 0.24;
const BRIDGE = BRUECKE_Y - BAHN_Y;

/** Höhe in Metern an Eintrittskante, Mitte und Austrittskante, je Feld eines Strangs drei Werte. */
export function rampsOf(site: Site, strand: Bau['straenge'][number], lanes: Uint8Array): Float32Array {
  const list = new Float32Array(strand.spuren.length * 3);
  const centre = (lane: number): number => heightOf(site, lane >> 1) / 100 + (lane & 1 ? BRIDGE : 0);
  /** Kante zum Nachbarn, wenn dort eine Bahn oder ein Haus erreichbar ist, sonst eben. */
  const edge = (lane: number, dir: Dir, along: number | undefined): number => {
    const own = centre(lane);
    if (along !== undefined) return (own + centre(along)) / 2;
    const next = neighbour(lane >> 1, dir, site.width, site.height);
    if (next < 0) return own;
    const house = site.buildings.get(site.owner[next]!);
    if (!house && !lanes[next * 2]) return own;
    const cm = house ? levelOf(site, house.at, house.type) : heightOf(site, next);
    return canClimb(cm, heightOf(site, lane >> 1)) ? (own + cm / 100) / 2 : own;
  };
  let into = strand.eintritt;
  strand.spuren.forEach((lane, i) => {
    const out = laneDir(lanes[lane]!);
    list[i * 3] = edge(lane, opposite(into as Dir), strand.spuren[i - 1]) + BED_Y;
    list[i * 3 + 1] = centre(lane) + BED_Y;
    list[i * 3 + 2] = edge(lane, out, strand.spuren[i + 1]) + BED_Y;
    into = out;
  });
  return list;
}

/** Höhe auf dem Strang, `way` in Feldern ab der Eintrittskante. */
export function heightOn(ramps: Float32Array, way: number): number {
  const i = Math.max(0, Math.min(ramps.length / 3 - 1, Math.floor(way)));
  const part = Math.max(0, Math.min(1, way - i)) * 2;
  const [a, b, c] = [ramps[i * 3]!, ramps[i * 3 + 1]!, ramps[i * 3 + 2]!];
  return part < 1 ? a + (b - a) * part : b + (c - b) * (part - 1);
}

export type Bend = -1 | 0 | 1;
export const bendOf = (into: number, out: number): Bend => kurve(into, out);

const HALF = 0.4;
const RIM = 0.08;
const RIM_Y = 0.07;
const SKIRT = 0.62;

/**
 * Bandstück nach Osten, eben: Belag und, mit `frame`, Leisten samt Seitenbrett bis in den Boden. `aWay` ist der Weg (0 bis 1),
 * `aSide` die Lage quer dazu, `aWood` 1 für Holz. Die Höhe kommt je Exemplar im Shader dazu.
 */
export function beltGeometry(bend: Bend, frame: boolean): BufferGeometry {
  const position: number[] = [];
  const way: number[] = [];
  const side: number[] = [];
  const wood: number[] = [];
  const normal: number[] = [];
  const steps = bend === 0 ? 2 : 4;
  const point = (t: number, q: number): [number, number] => {
    if (bend === 0) return [t - 0.5, q];
    // Viertelkreis um die Ecke innen, wie `punktAufStrang`; `q` zeigt weg von ihr, wenn die Ware von Norden kommt.
    const angle = (t * Math.PI) / 2;
    const r = 0.5 - q * bend;
    return [0.5 - r * Math.cos(angle), bend * (0.5 - r * Math.sin(angle))];
  };
  const quad = (t0: number, t1: number, a: [number, number], b: [number, number], n: 'up' | 'left' | 'right', isWood: number): void => {
    // Ecken: (t, quer, hoch); a und b sind die beiden Längskanten.
    const v = (t: number, [q, y]: [number, number]): void => {
      const [x, z] = point(t, q);
      position.push(x, y, z);
      way.push(t);
      side.push(q);
      wood.push(isWood);
      if (n === 'up') normal.push(0, 1, 0);
      else {
        const e = 0.01;
        const [x1, z1] = point(t, q + (n === 'right' ? e : -e));
        const l = Math.hypot(x1 - x, z1 - z);
        normal.push((x1 - x) / l, 0, (z1 - z) / l);
      }
    };
    v(t0, a); v(t0, b); v(t1, b);
    v(t0, a); v(t1, b); v(t1, a);
  };
  for (let i = 0; i < steps; i++) {
    const [t0, t1] = [i / steps, (i + 1) / steps];
    quad(t0, t1, [-HALF, 0], [HALF, 0], 'up', 0);
    if (!frame) continue;
    quad(t0, t1, [-HALF - RIM, RIM_Y], [-HALF, RIM_Y], 'up', 1);
    quad(t0, t1, [HALF, RIM_Y], [HALF + RIM, RIM_Y], 'up', 1);
    quad(t0, t1, [-HALF - RIM, -SKIRT], [-HALF - RIM, RIM_Y], 'left', 1);
    quad(t0, t1, [HALF + RIM, RIM_Y], [HALF + RIM, -SKIRT], 'right', 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aWay', new BufferAttribute(new Float32Array(way), 1));
  g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1));
  g.setAttribute('aWood', new BufferAttribute(new Float32Array(wood), 1));
  return g;
}

/** Zustand eines Bands im Shader. */
export const EMPTY = 0;
export const FLOWS = 1;
export const STUCK = 2;

/**
 * Belag in den Farben des gewählten Lederbands: helle Pfeile wandern in Laufrichtung. Staut es sich, steht das Muster still und das
 * Band wird rot mit hellen Querstreifen, damit man es auch ohne Farbsehen erkennt.
 */
// `aSpeed` ist bei nahen Bändern negativ: Dort liegen die Waren einzeln.
export function beltMaterial(clock: { value: number }): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  material.onBeforeCompile = (s) => {
    s.uniforms.uTick = clock;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWay;\nattribute float aSide;\nattribute float aWood;\nattribute vec3 aRamp;\nattribute vec4 aState;\nattribute float aSpeed;\nvarying vec3 vBelt;\nvarying vec4 vState;\nvarying float vSpeed;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += aWay < 0.5 ? mix(aRamp.x, aRamp.y, aWay * 2.0) : mix(aRamp.y, aRamp.z, aWay * 2.0 - 1.0);\nvBelt = vec3(aWay, aSide, aWood);\nvState = aState;\nvSpeed = aSpeed;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTick;\nvarying vec3 vBelt;\nvarying vec4 vState;\nvarying float vSpeed;')
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 paint = vec3(0.27, 0.14, 0.06);
        if (vBelt.z < 0.5) {
          bool stuck = vState.a > 1.5;
          paint = stuck ? vec3(0.5, 0.05, 0.03) : abs(vSpeed) > 0.15 ? vec3(0.32, 0.08, 0.05) : vec3(0.19, 0.075, 0.03);
          // Auf einem leeren Band ruhen die Pfeile: Bewegung heißt, dass etwas läuft.
          float run = stuck || vState.a < 0.5 ? 0.0 : uTick * abs(vSpeed);
          float soft = fwidth(vBelt.x) * 3.0 + 0.02;
          float at = fract((vBelt.x - run) * 2.0 + (stuck ? 0.0 : abs(vBelt.y) * 1.2));
          float mark = 1.0 - smoothstep(0.3 - soft, 0.3 + soft, abs(at - 0.5) * 2.0);
          paint = mix(paint, stuck ? vec3(0.9, 0.62, 0.4) : paint * 2.4, mark * clamp(1.0 - soft * 1.5, 0.2, 1.0) * step(abs(vBelt.y), 0.33));
          if (vState.a > 0.5 && vSpeed > 0.0) {
            // Wo keine einzelnen Waren liegen, steht ein Punkt in ihrer Farbe dafür.
            float r = length(vec2(fract(vBelt.x - run) - 0.5, vBelt.y));
            paint = mix(paint, vState.rgb, 1.0 - smoothstep(0.24, 0.3, r));
          }
        }
        diffuseColor.rgb = paint;`);
  };
  return material;
}
