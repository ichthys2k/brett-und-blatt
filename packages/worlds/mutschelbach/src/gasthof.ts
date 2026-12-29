/*
 * Gasthof „Zu den fernen Tieren“ (#2426): ein Fachwerkhaus im Gelehrtenviertel mit Tischen davor, an denen Gäste aus den
 * fernen Ländern sitzen. Jeder sagt einen festen Satz; die Tafel an der Tür erklärt Greif und Schnellreise und feiert den
 * vollen Stempelrundgang. Nichts wird gespeichert. Wie die Orte der Auen steht er nicht in `Welt.teile`; ist sein Platz
 * bebaut (auch auf der gemeinsamen Baustelle) oder geformt, gilt der nächste Platz, sonst fehlt er ganz. Rein, ohne
 * three und DOM.
 */
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { belegt } from './auen';
import { Bau } from './bau';
import { fachwerkhaus } from './haus';
import { Kollision } from './kollision';
import type { Schild } from './schilder';
import type { Blocker } from './spec';
import type { Welt } from './welt';

export type GastForm = 'zebra' | 'panda' | 'fennek' | 'rotaugenfrosch' | 'ziege';

export interface Gast {
  id: GastForm;
  name: string;
  herkunft: string;
  satz: string;
  /** Platz relativ zur Hausmitte (Meter, Tür nach Osten). */
  dx: number;
  dz: number;
  /** Höhe über dem Boden (Fass, Tisch, Hocker). */
  dy: number;
  /** Blickrichtung (0 = +z). */
  yaw: number;
}

export const GAESTE: readonly Gast[] = [
  { id: 'zebra', name: 'Zita Zebra', herkunft: 'Aus der Savanne', satz: 'Bei uns ist das Gras so hoch, dass nur meine Ohren herausschauen.', dx: 7.4, dz: -3.6, dy: 0, yaw: 0.5 },
  { id: 'panda', name: 'Bo Panda', herkunft: 'Aus den Bambusbergen', satz: 'Über die Hängebrücken gehe ich ganz langsam, dann sieht man am meisten.', dx: 4.4, dz: 3.8, dy: 0, yaw: 2.2 },
  { id: 'fennek', name: 'Fina Wüstenfuchs', herkunft: 'Aus der Wüste', satz: 'Mit meinen großen Ohren höre ich sogar, wenn hier die Suppe kocht.', dx: 4, dz: -3.6, dy: 0.85, yaw: 1.2 },
  { id: 'rotaugenfrosch', name: 'Quino Frosch', herkunft: 'Aus dem Regenwald', satz: 'Wenn es bei uns regnet, singen wir alle zusammen.', dx: 5.4, dz: 0.5, dy: 0.8, yaw: 1.9 },
  { id: 'ziege', name: 'Gustl Gämse', herkunft: 'Aus dem Donautal', satz: 'Der Weg über die Alb bis zur Donau ist weit, aber die Aussicht lohnt sich.', dx: 8, dz: 2.6, dy: 0, yaw: -1.9 },
];

export const GASTHOF_NAME = 'Zu den fernen Tieren';
export const GASTHOF_TEXT = 'Willkommen! Unsere Gäste kommen von weit her. Du willst ihre Länder sehen? Der Greif am Horst südöstlich von hier fliegt dich hin, oder nimm die Schnellreise im Weltmenü. In jedem Land wartet ein Stempel.';

/** Hausmitten in Wunschreihenfolge: im Gelehrtenviertel an der Mauer, sonst vor dem Gartentor. */
export const GASTHOF_PLAETZE: readonly (readonly [number, number])[] = [
  [-50, 10.2],
  [68, -18],
  [68, 20],
];
const HAUS = { w: 4.8, d: 7.2 } as const;
/** Fläche von Haus und Terrasse relativ zur Hausmitte. */
const FLAECHE = { x0: -2.8, z0: -4.6, x1: 8.8, z1: 4.6 } as const;
export const GAST_REICHWEITE = 1.9;
const TAFEL_REICHWEITE = 2;

export interface Gasthof {
  x: number;
  y: number;
  z: number;
  teile: (KenneyPlacement & { id: string; from: string })[];
  blocker: Blocker[];
  colliders: WorldStaticColliderSpec[];
  kollision: Kollision;
  schilder: Schild[];
  gaeste: (Gast & { x: number; y: number; z: number })[];
  /** Die Tafel neben der Tür. */
  tafel: { x: number; z: number };
}

function frei(welt: Welt, gebaut: Kollision, cx: number, cz: number): boolean {
  const { relief } = welt;
  const [x0, z0, x1, z1] = [cx + FLAECHE.x0, cz + FLAECHE.z0, cx + FLAECHE.x1, cz + FLAECHE.z1];
  if (relief.bearbeitet?.(x0 - 1, z0 - 1, x1 + 1, z1 + 1)) return false;
  const y = relief.y(cx, cz);
  for (let x = x0; x <= x1 + 0.01; x += 0.6) {
    for (let z = z0; z <= z1 + 0.01; z += 0.6) {
      if (gebaut.blocked(x, z, 0.35) || relief.boden?.(x, z) || Math.abs(relief.y(x, z) - y) > 0.25) return false;
    }
  }
  return true;
}

/** Der Gasthof auf dem ersten freien Platz; `null`, wenn alle verbaut sind. */
export function gasthof(welt: Welt): Gasthof | null {
  const platz = GASTHOF_PLAETZE.find(([x, z]) => frei(welt, belegt(welt, { x0: x + FLAECHE.x0, z0: z + FLAECHE.z0, x1: x + FLAECHE.x1, z1: z + FLAECHE.z1 }), x, z));
  if (!platz) return null;
  const [cx, cz] = platz;
  const y = welt.relief.y(cx, cz);
  const teile: Gasthof['teile'] = [];
  const blocker: Blocker[] = [];
  const colliders: WorldStaticColliderSpec[] = [];
  const teil = (kit: string, model: string, dx: number, dy: number, dz: number, rest: Partial<KenneyPlacement> = {}) =>
    teile.push({ id: `gasthof-${teile.length}`, kit, model, pos: [cx + dx, y + dy, cz + dz], ...rest, from: 'gasthof' });
  const fest = (dx: number, dz: number, hx: number, hoch: number, hz: number) => {
    blocker.push({ x0: cx + dx - hx, z0: cz + dz - hz, x1: cx + dx + hx, z1: cz + dz + hz, from: 'gasthof', y0: y - 0.2, y1: y + hoch });
    colliders.push({ kind: 'cuboid', id: `gasthof-${colliders.length}`, position: [cx + dx, y + hoch / 2, cz + dz], half: [hx, hoch / 2, hz] });
  };

  const bau = new Bau();
  fachwerkhaus(bau, { cx, cz, ...HAUS, front: 'o', etagen: 2, dachH: 2.6 });
  for (const t of bau.teile) teil(t.kit, t.model, t.pos[0] - cx, t.pos[1], t.pos[2] - cz, { rotY: t.rotY ?? 0, scale: t.scale ?? 1 });
  fest(0, 0, HAUS.w / 2 + 0.1, 6, HAUS.d / 2 + 0.1);

  // Fass für den Wüstenfuchs, Tisch für den Frosch, Hocker, eine Bank zum Dazusetzen und Laternen.
  teil('survival-kit', 'barrel', 4, 0, -3.6, { scale: 3 });
  fest(4, -3.6, 0.4, 0.85, 0.4);
  teil('fantasy-town-kit', 'pillar-wood', 5.4, 0, 0.5, { scale: [1.6, 0.72, 1.6] });
  teil('fantasy-town-kit', 'planks', 5.4, 0.72, 0.5, { scale: [1.3, 1.4, 1.3] });
  fest(5.4, 0.5, 0.55, 0.8, 0.55);
  for (const [dx, dz] of [[5.4, -0.8], [5.4, 1.8], [6.7, 0.5]] as const) teil('fantasy-town-kit', 'stall-stool', dx, 0, dz, { scale: 1.6 });
  teil('fantasy-town-kit', 'stall-bench', 2.9, 0, 2.6, { scale: 1.6 });
  for (const dz of [-4.4, 4.4]) teil('fantasy-town-kit', 'lantern', 3, 0, dz, { scale: 2 });

  return {
    x: cx,
    y,
    z: cz,
    teile,
    blocker,
    colliders,
    kollision: new Kollision(blocker),
    schilder: [{ id: 'gasthof', text: GASTHOF_NAME, sub: 'Gasthof', x: cx + HAUS.w / 2 + 0.66, y: y + 3.55, z: cz, drehung: 90, breite: 4, hoehe: 1.05, stil: '#d9a441' }],
    gaeste: GAESTE.map((g) => ({ ...g, x: cx + g.dx, y: y + g.dy, z: cz + g.dz })),
    tafel: { x: cx + HAUS.w / 2 + 0.8, z: cz },
  };
}

/** Was man hier ansprechen kann: der nächste Gast oder die Tafel an der Tür. */
export function gasthofAn(g: Gasthof | null, x: number, z: number): 'tafel' | GastForm | null {
  if (!g) return null;
  let best: 'tafel' | GastForm | null = null;
  let d = Infinity;
  for (const gast of g.gaeste) {
    const e = Math.hypot(gast.x - x, gast.z - z);
    if (e <= GAST_REICHWEITE && e < d) [best, d] = [gast.id, e];
  }
  const t = Math.hypot(g.tafel.x - x, g.tafel.z - z);
  return t <= TAFEL_REICHWEITE && t < d ? 'tafel' : best;
}

