/*
 * Nutzbare Orte in den Echaz-Auen (#2254, Etappe 6 der Tier-Biome): Brückenhaus mit Bank, Otterrutsche, Seerosen zum Hüpfen,
 * Entensteg und Biberdamm. Die Orte stehen wie die Zierde (`auen.ts`) nicht in `Welt.teile` und werden nicht gespeichert.
 * Gelände und Wasser bleiben, wie sie sind. Was Spielende bauen, setzen oder formen, hat Vorrang: Berührt das die Fläche
 * eines Ortes, fällt der ganze Ort weg, samt seinen Körpern für die Physik. Rein, ohne three und DOM.
 */
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { belegt, type AuenWelt } from './auen';
import { Bau } from './bau';
import { fachwerkhaus } from './haus';
import { BODEN_SCHRITT } from './physik';
import { WASSER_Y } from './relief';
import { WELT_R } from './spec';

export type AuenOrtId = 'brueckenhaus' | 'otterrutsche' | 'seerosen' | 'entensteg' | 'biberdamm' | 'holzstapel';

/** Stelle, an der das Orts-Fenster erscheint. */
export interface AuenOrt {
  id: AuenOrtId;
  x: number;
  z: number;
  reichweite: number;
}

/** Die Otterrutsche: Bahn entlang `x`, als Linienzug [z, y] von oben nach unten. */
export interface Rutsche {
  x: number;
  breit: number;
  bahn: readonly (readonly [number, number])[];
}

export interface AuenOrte {
  teile: (KenneyPlacement & { id: string; from: string })[];
  colliders: WorldStaticColliderSpec[];
  orte: AuenOrt[];
  rutsche: Rutsche | null;
}

/** So viele Lieferungen Holz braucht der Damm. */
export const DAMM_STUFEN = 6;

const HAUS = { x: -18, z: 240 } as const;
const RUTSCHE = { x: -62, breit: 2.4, z0: 256, z1: 268 } as const;
const SEEROSEN = { x: -34, z0: 266, z1: 290, schritt: 2.6 } as const;
const STEG = { x: 40, z0: 274, z1: 283, halb: 1.6, oben: 0.4 } as const;
export const DAMM = { x: -95, z0: 262 } as const;
const STAPEL = { x: -104, z: 255 } as const;

/**
 * Höhe des Bodens, wie ihn die Physik sieht: Ihr Höhenfeld misst nur alle `BODEN_SCHRITT` Meter und weicht am Steilufer
 * spürbar vom gezeichneten Boden ab.
 */
function physikBoden(welt: AuenWelt, x: number, z: number): number {
  const feld = -((Math.ceil((WELT_R * 2) / BODEN_SCHRITT) + 2) * BODEN_SCHRITT) / 2;
  const unten = (v: number) => feld + Math.floor((v - feld) / BODEN_SCHRITT) * BODEN_SCHRITT;
  const [x0, z0] = [unten(x), unten(z)];
  const [a, b] = [(x - x0) / BODEN_SCHRITT, (z - z0) / BODEN_SCHRITT];
  const h = (i: number, j: number) => welt.relief.y(x0 + i * BODEN_SCHRITT, z0 + j * BODEN_SCHRITT);
  return h(0, 0) * (1 - a) * (1 - b) + h(1, 0) * a * (1 - b) + h(0, 1) * (1 - a) * b + h(1, 1) * a * b;
}

type Flaeche = readonly [x0: number, z0: number, x1: number, z1: number];

/** Prüft eine Fläche im Meterraster: nirgends Gebautes, Gesetztes, Geformtes oder Bemaltes. */
function pruefer(welt: AuenWelt): (f: Flaeche) => boolean {
  const gebaut = belegt(welt);
  const { relief } = welt;
  return ([x0, z0, x1, z1]) => {
    if (relief.bearbeitet?.(x0 - 2, z0 - 2, x1 + 2, z1 + 2)) return false;
    for (let x = x0; x <= x1 + 0.5; x += 1) {
      for (let z = z0; z <= z1 + 0.5; z += 1) {
        const px = Math.min(x, x1);
        const pz = Math.min(z, z1);
        if (gebaut.blocked(px, pz, 0.6) || relief.boden?.(px, pz)) return false;
      }
    }
    return true;
  };
}

export function auenOrte(welt: AuenWelt): AuenOrte {
  const frei = pruefer(welt);
  const y = (x: number, z: number) => welt.relief.y(x, z);
  const teile: AuenOrte['teile'] = [];
  const colliders: WorldStaticColliderSpec[] = [];
  const orte: AuenOrt[] = [];
  let rutsche: Rutsche | null = null;
  const teil = (id: string, kit: string, model: string, pos: [number, number, number], rest: Partial<KenneyPlacement> = {}) =>
    teile.push({ id: `auenort-${id}`, kit, model, pos, ...rest, from: 'auenort' });
  const quader = (id: string, position: [number, number, number], half: [number, number, number]) =>
    colliders.push({ kind: 'cuboid', id: `auenort-${id}`, position, half });

  // Brückenhaus: Haus mit Wegweiser und Bank; die Bank nutzt das Sitzen der Stadt.
  if (frei([HAUS.x - 3, HAUS.z - 4, HAUS.x + 6, HAUS.z + 4])) {
    const boden = y(HAUS.x, HAUS.z);
    // Dasselbe Fachwerkhaus wie in der Stadt, mit der Tür zum Fluss.
    const bau = new Bau();
    fachwerkhaus(bau, { cx: HAUS.x, cz: HAUS.z, w: 4, d: 4, front: 's', etagen: 1, dachH: 2.2 });
    bau.teile.forEach((t, i) => teil(`haus-${i}`, t.kit, t.model, [t.pos[0], t.pos[1] + boden - 0.05, t.pos[2]], { rotY: t.rotY ?? 0, scale: t.scale ?? 1 }));
    quader('haus', [HAUS.x, boden + 1.8, HAUS.z], [2.2, 1.8, 2.2]);
    teil('schild', 'survival-kit', 'signpost', [HAUS.x + 4, y(HAUS.x + 4, HAUS.z + 3), HAUS.z + 3], { scale: 3.5 });
    teil('bank', 'fantasy-town-kit', 'stall-bench', [HAUS.x + 4.5, y(HAUS.x + 4.5, HAUS.z - 1), HAUS.z - 1], { scale: 1.6 });
    orte.push({ id: 'brueckenhaus', x: HAUS.x + 4, z: HAUS.z + 2, reichweite: 3 });
  }

  // Otterrutsche am Steilufer: eine glatte Bahn, die ins tiefe Wasser führt.
  if (frei([RUTSCHE.x - 2, RUTSCHE.z0 - 3, RUTSCHE.x + 2, RUTSCHE.z1])) {
    const { x, breit, z0, z1 } = RUTSCHE;
    // Knapp über dem Boden (gezeichnet und in der Physik), unter Wasser nur so weit, dass man schwimmen kann.
    let zuvor = Infinity;
    const bahn = Array.from({ length: z1 - z0 + 1 }, (_, i) => {
      const z = z0 + i;
      zuvor = Math.min(zuvor, Math.max(WASSER_Y - 0.4, Math.max(y(x, z), physikBoden(welt, x, z)) + (i === 0 ? 0.04 : 0.18)));
      return [z, zuvor] as const;
    });
    rutsche = { x, breit, bahn };
    colliders.push({
      kind: 'trimesh',
      id: 'auenort-rutsche',
      vertices: new Float32Array(bahn.flatMap(([z, h]) => [x - breit / 2, h, z, x + breit / 2, h, z])),
      indices: new Uint32Array(bahn.slice(1).flatMap((_, i) => [2 * i, 2 * i + 3, 2 * i + 1, 2 * i, 2 * i + 2, 2 * i + 3])),
    });
    orte.push({ id: 'otterrutsche', x, z: z0 - 1.5, reichweite: 2.5 });
  }

  // Seerosen zum Hüpfen: große Blätter, die tragen, quer über den Fluss.
  if (frei([SEEROSEN.x - 2, SEEROSEN.z0 - 2, SEEROSEN.x + 2, SEEROSEN.z1])) {
    const { x, z0, z1, schritt } = SEEROSEN;
    let n = 0;
    for (let z = z0; z <= z1; z += schritt) {
      if (y(x, z) > WASSER_Y - 0.1) continue;
      const px = x + (n % 2 === 0 ? -0.5 : 0.5);
      teil(`rose-${n}`, 'nature-kit', 'lily_large', [px, WASSER_Y + 0.08, z], { scale: 7 });
      quader(`rose-${n}`, [px, WASSER_Y + 0.07, z], [0.85, 0.06, 0.95]);
      n += 1;
    }
    const ufer = z0 - 1;
    orte.push({ id: 'seerosen', x, z: ufer, reichweite: 3 });
  }

  // Entensteg: Bohlen wie die Brücke, ein Tisch am Ende.
  if (frei([STEG.x - STEG.halb - 0.5, STEG.z0 - 2, STEG.x + STEG.halb + 0.5, STEG.z1])) {
    const { x, z0, z1, halb, oben } = STEG;
    const lang = z1 - z0;
    teil('steg', 'fantasy-town-kit', 'planks', [x, oben - 0.2, (z0 + z1) / 2], { scale: [halb * 2, 0.2 / 0.06, lang] });
    quader('steg', [x, oben - 0.1, (z0 + z1) / 2], [halb, 0.1, lang / 2]);
    for (const seite of [-1, 1]) {
      for (const [i, z] of [z0 + 4, z1 - 0.3].entries()) {
        teil(`pfahl${seite}-${i}`, 'fantasy-town-kit', 'pillar-wood', [x + seite * (halb - 0.15), oben - 2.4, z], { scale: [1, 2.9, 1] });
      }
    }
    teil('tisch', 'fantasy-town-kit', 'stall', [x, oben, z1 - 1.2], { scale: 1.6 });
    quader('tisch', [x, oben + 0.3, z1 - 1.2], [0.52, 0.3, 0.8]);
    orte.push({ id: 'entensteg', x, z: z1 - 3, reichweite: 3 });
  }

  // Biberdamm und Holzstapel gehören zusammen: fehlt eines, fällt beides weg.
  if (frei([DAMM.x - 4, DAMM.z0 - 3, DAMM.x + 4, DAMM.z0 + 12]) && frei([STAPEL.x - 2, STAPEL.z - 2, STAPEL.x + 2, STAPEL.z + 2])) {
    teil('stapel', 'nature-kit', 'log_stack', [STAPEL.x, y(STAPEL.x, STAPEL.z), STAPEL.z], { scale: 3.5 });
    quader('stapel', [STAPEL.x, y(STAPEL.x, STAPEL.z) + 0.5, STAPEL.z], [0.75, 0.5, 1.2]);
    orte.push({ id: 'holzstapel', x: STAPEL.x + 2, z: STAPEL.z, reichweite: 3 });
    orte.push({ id: 'biberdamm', x: DAMM.x, z: DAMM.z0 - 2, reichweite: 3.5 });
  }

  return { teile, colliders, orte, rutsche };
}

/** Die Hölzer des Damms nach `stufe` Lieferungen: ohne Kollision, damit man weiter durchschwimmen kann. */
export function dammTeile(stufe: number): (KenneyPlacement & { from: string })[] {
  return Array.from({ length: Math.max(0, Math.min(DAMM_STUFEN, stufe)) }, (_, i) => ({
    kit: 'nature-kit',
    model: 'log',
    pos: [DAMM.x + (i % 2 === 0 ? -0.3 : 0.3), WASSER_Y + Math.floor(i / 3) * 0.6, DAMM.z0 + 3 + (i % 3) * 3.6] as [number, number, number],
    scale: 5.5,
    from: 'auenort',
  }));
}

/**
 * Rutscht eine Figur an `pos`? Auf dem schrägen Teil der Bahn führt sie bergab (die Bühne ersetzt dann die Lenkung). Im
 * Wasser ist Schluss.
 */
export function rutscht(r: Rutsche | null, pos: readonly [number, number, number]): boolean {
  if (!r || Math.abs(pos[0] - r.x) > r.breit / 2 || pos[1] < WASSER_Y - 0.2) return false;
  const i = r.bahn.findIndex(([z]) => z > pos[2]);
  if (i <= 0) return false;
  const [[z0, y0], [z1, y1]] = [r.bahn[i - 1]!, r.bahn[i]!];
  const h = y0 + ((y1 - y0) * (pos[2] - z0)) / (z1 - z0);
  return y1 < y0 - 0.05 && Math.abs(pos[1] - h) < 0.6;
}

/** Der Ort in Reichweite von `(x, z)`. */
export function auenOrtAn(orte: readonly AuenOrt[], x: number, z: number): AuenOrtId | null {
  return orte.find((o) => Math.hypot(o.x - x, o.z - z) <= o.reichweite)?.id ?? null;
}
