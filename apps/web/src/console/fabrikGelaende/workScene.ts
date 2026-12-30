/*
 * Was sich an den Häusern bewegt, solange sie arbeiten (#2577): Flügel, Sägeblatt, Walzen, Hammer, Spitzhacke, Eimer, Kisten und
 * kleine Staubwolken. Alles aus zwei instanzierten Netzen je Bauplatz (Kästchen und Wolken). Steht ein Haus, ruht sein Gerät in
 * der Ausgangslage. Wer arbeitet, sagt `busy.ts`; hier wird nur gelesen.
 */
import { BUILDINGS, type BuildingKey, type Site } from '@brett-und-blatt/fabrik';
import { BoxGeometry, Color, Euler, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { drivenShafts, isBusy } from './busy';

type Vec = readonly [number, number, number];
/** Ein Kästchen: Mitte zum Drehpunkt, Maße, Farbe und eigene Neigung um z. */
type Box = readonly [at: Vec, size: Vec, color: string, tilt?: number];
/**
 * `spin`: dreht sich um eine Achse (`amount` in rad/s). `strike`: holt aus und schlägt zu, `amount` ist der Ausschlag um z.
 * `sway`: schwingt hin und her um y. `lift`, `push`: hebt sich bzw. schiebt sich entlang z um `amount` Meter. `circle`: rührt.
 */
export type Motion = 'spin' | 'strike' | 'sway' | 'lift' | 'push' | 'circle';
export interface Rig {
  pivot: Vec;
  motion: Motion;
  amount: number;
  /** Bewegungen je Sekunde (nicht bei `spin`). */
  pace?: number;
  axis?: 'x' | 'y' | 'z';
  boxes: readonly Box[];
}
/** Staubwolken: wo sie aufsteigen, wie hoch und wie weit, in welcher Farbe und wie groß. */
export interface Puffs {
  at: Vec;
  color: string;
  rise: number;
  size: number;
}
export interface Work {
  rigs: readonly Rig[];
  puffs?: readonly Puffs[];
}

const [HOLZ, DUNKEL, EISEN, STAHL, KISTE, WEISS, GOLD] = ['#8a5f3a', '#5a3d28', '#4b4f57', '#c6ccd4', '#c9a26a', '#f6f2e4', '#f0b23c'];

/** Sterne aus gekreuzten Latten: lesen sich von oben als Zahnrad bzw. Sägeblatt. */
const star = (count: number, long: number, wide: number, color: string): Box[] =>
  Array.from({ length: count }, (_, i): Box => [[0, 0, i * 0.004], [long, wide, 0.09], color, (i * Math.PI) / count]);

/** Windmühlenflügel: Rute und Segeltuch, viermal um die Nabe. */
const sails: Box[] = [1, 3, 5, 7].flatMap((i): Box[] => {
  const w = (i * Math.PI) / 4;
  const [c, s] = [Math.cos(w), Math.sin(w)];
  return [
    [[c * 0.7, s * 0.7, 0], [1.45, 0.11, 0.08], DUNKEL, w],
    [[c * 0.85 - s * 0.22, s * 0.85 + c * 0.22, -0.02], [1.05, 0.36, 0.04], WEISS, w],
  ];
});

/** Werkzeug mit Stiel und Kopf, das am unteren Ende hängt. */
const tool = (long: number, head: Vec, color: string): Box[] => [[[0, long / 2, 0], [0.16, long, 0.16], DUNKEL], [[0, long, 0], head, color]];

const roller = (x: number, way: number): Rig => ({ pivot: [x, 0.68, 0.46], motion: 'spin', axis: 'z', amount: way * 3, boxes: [...star(3, 0.8, 0.17, EISEN), [[0, 0, 0.06], [0.2, 0.2, 0.08], STAHL]] });
const crate = (at: Vec, lift: number, size = 0.42): Rig => ({ pivot: at, motion: 'lift', amount: lift, pace: 0.8, boxes: [[[0, 0, 0], [size, size, size], KISTE], [[0, 0, 0], [size + 0.02, size * 0.18, size + 0.02], DUNKEL]] });

/** Höfe: Vor dem Stall hebt sich ein Heubündel, eine Kanne oder ein Korb. */
const heave = (color: string, size: number): Rig => ({ pivot: [-0.6, 0.2, 0.72], motion: 'lift', amount: 0.45, pace: 0.6, boxes: [[[0, 0, 0], [size, size, size], color], [[0, 0, 0], [size + 0.02, size * 0.18, size + 0.02], DUNKEL]] });

/** Je Haus, was sich bewegt. Das unterschlächtige Wasserrad dreht sich schon in `waterScene.ts`, Bänder laufen im Shader. */
export const WORKS: Partial<Record<BuildingKey, Work>> = {
  'farm-field': { rigs: [heave('#d8a53a', 0.4)] },
  'hen-run': { rigs: [heave('#f7f2e4', 0.28)] },
  'sheep-pen': { rigs: [heave('#f4f1e6', 0.42)] },
  'goat-pen': { rigs: [heave('#dfe5ea', 0.34)] },
  'cow-pen': { rigs: [heave('#dfe5ea', 0.44)] },
  ranch: { rigs: [heave('#b97a48', 0.42)] },
  pottery: { rigs: [heave('#c4643a', 0.34)] },
  kiln: { rigs: [heave('#c4643a', 0.34)] },
  brickworks: { rigs: [heave('#b04a32', 0.4)] },
  'lime-kiln': { rigs: [heave('#f4f1e8', 0.4)] },
  'mortar-hut': { rigs: [heave('#b9b4a8', 0.4)] },
  glassworks: { rigs: [heave('#8fd0e8', 0.36)] },
  'ash-house': { rigs: [heave('#e6e3da', 0.34)] },
  furnace: { rigs: [heave('#8d939c', 0.4)] },
  'nail-forge': { rigs: [heave('#c6ccd4', 0.28)] },
  smithy: { rigs: [heave('#c6ccd4', 0.34)] },
  'gear-forge': { rigs: [heave('#4b4f57', 0.4)] },
  'rolling-mill': { rigs: [heave('#c6ccd4', 0.3)] },
  wheelwright: { rigs: [heave('#c9975a', 0.4)] },
  carpentry: { rigs: [heave('#b9824a', 0.42)] },
  'sleeper-works': { rigs: [heave('#6b4a30', 0.42)] },
  tannery: { rigs: [heave('#8a5a33', 0.38)] },
  'book-press': { rigs: [heave('#a8323a', 0.34)] },
  'dye-works': { rigs: [heave('#c4453f', 0.4)] },
  joinery: { rigs: [heave('#d9a866', 0.4)] },
  lathe: { rigs: [heave('#d9a866', 0.3)] },
  'sewing-room': { rigs: [heave('#7ea6e8', 0.34)] },
  'game-packer': { rigs: [heave('#e8b44a', 0.44)] },
  quarry: {
    // Die Spitzhacke vorn und ein heller Block, der aus der Grube (+x) hochgezogen wird; den sieht man auch von weitem.
    rigs: [
      { pivot: [0.1, 0.15, 0.95], motion: 'strike', amount: -1.5, pace: 1, boxes: tool(1.35, [1.05, 0.22, 0.22], STAHL) },
      { pivot: [1.3, 0.3, 0], motion: 'lift', amount: 2.1, pace: 0.35, boxes: [[[0, 0, 0], [0.66, 0.5, 0.66], '#f4efdc'], [[0, 0.5, 0], [0.06, 0.5, 0.06], DUNKEL]] },
    ],
    puffs: [{ at: [1.15, 0.2, 0.9], color: '#e4dcc0', rise: 1.1, size: 0.42 }],
  },
  // Gruben und Brüche an anderen Orten: Ein Spaten oder eine Hacke holt aus, es staubt in der Farbe der Ware.
  'clay-pit': { rigs: [{ pivot: [-0.55, 0.15, 0.55], motion: 'strike', amount: -1.1, pace: 0.8, boxes: tool(1.1, [0.5, 0.36, 0.12], STAHL) }], puffs: [{ at: [-0.2, 0.3, 0.7], color: '#c98a64', rise: 0.7, size: 0.24 }] },
  'gravel-bank': { rigs: [{ pivot: [0.1, 0.15, 0.75], motion: 'strike', amount: 1.1, pace: 0.9, boxes: tool(1.1, [0.5, 0.36, 0.12], STAHL) }], puffs: [{ at: [-0.3, 0.7, 0.3], color: '#d9b877', rise: 0.7, size: 0.24 }] },
  'sand-pit': { rigs: [{ pivot: [0.1, 0.15, 0.75], motion: 'strike', amount: 1.1, pace: 0.9, boxes: tool(1.1, [0.5, 0.36, 0.12], STAHL) }], puffs: [{ at: [-0.3, 0.7, 0.3], color: '#f2d79a', rise: 0.8, size: 0.28 }] },
  'ore-mine': { rigs: [{ pivot: [-0.65, 0.15, 0.75], motion: 'strike', amount: -1.3, pace: 1, boxes: tool(1.1, [0.8, 0.18, 0.18], STAHL) }], puffs: [{ at: [0, 0.4, 0.7], color: '#a8553a', rise: 0.8, size: 0.24 }] },
  'shale-quarry': { rigs: [{ pivot: [0.7, 0.15, 0.2], motion: 'strike', amount: 1.3, pace: 1, boxes: tool(1.2, [0.8, 0.18, 0.18], STAHL) }], puffs: [{ at: [0.2, 0.6, -0.1], color: '#77727f', rise: 0.8, size: 0.26 }] },
  'salt-spring': { rigs: [crate([0.75, 0.35, 0.75], 0.6, 0.36)], puffs: [{ at: [0, 1.7, -0.4], color: '#eef4f8', rise: 1.2, size: 0.3 }] },
  'trading-post': { rigs: [crate([0.72, 0.4, -0.3], 0.7)] },
  // Vom Erz zur Glocke: der Meiler wird geschürt und raucht, an Hütte und Gießhaus wird gehoben und gerührt.
  'charcoal-pile': { rigs: [{ pivot: [0.1, 0.15, 0.95], motion: 'strike', amount: -0.9, pace: 0.6, boxes: tool(1.1, [0.3, 0.1, 0.1], EISEN) }], puffs: [{ at: [0, 1.2, 0], color: '#8d8a88', rise: 1.3, size: 0.34 }] },
  'copper-works': { rigs: [crate([0.75, 0.35, 0.75], 0.6, 0.36)], puffs: [{ at: [0, 1.9, -0.3], color: '#b9b2a8', rise: 1.2, size: 0.32 }] },
  foundry: { rigs: [{ pivot: [0.55, 0.15, 0.6], motion: 'strike', amount: 1.2, pace: 0.7, boxes: tool(1.15, [0.5, 0.3, 0.3], '#d8a53a') }], puffs: [{ at: [-0.3, 1.8, -0.2], color: '#cfc8bc', rise: 1.1, size: 0.3 }] },
  // Harz, Bambus und Kautschuk: an Quellen und Werkstätten wird gehoben, geschlagen und gedreht.
  'rag-collector': { rigs: [crate([0.6, 0.4, 0.7], 0.5, 0.36)] },
  'flax-field': { rigs: [{ pivot: [0, 0.6, 0.15], motion: 'sway', amount: 1.1, pace: 0.7, boxes: [[[0, 0, 0.45], [0.1, 0.1, 0.95], DUNKEL], [[0.28, 0, 0.9], [0.68, 0.07, 0.18], STAHL]] }], puffs: [{ at: [0, 0.45, 0.8], color: '#7ea6e8', rise: 0.6, size: 0.16 }] },
  pasture: { rigs: [{ pivot: [0.5, 0.2, 0.6], motion: 'lift', amount: 0.35, pace: 0.4, boxes: [[[0, 0, 0], [0.34, 0.3, 0.46], '#f4f1e6'], [[0.22, 0.14, 0], [0.16, 0.18, 0.18], '#2b2233']] }] },
  'paper-mill': { rigs: [{ pivot: [0.4, 0.15, 0.75], motion: 'strike', amount: 1.2, pace: 1, boxes: tool(1.1, [0.5, 0.34, 0.3], '#b98a4a') }], puffs: [{ at: [-0.3, 1.8, -0.2], color: '#e8eef4', rise: 1, size: 0.26 }] },
  'print-shop': { rigs: [crate([0.72, 0.35, 0.72], 0.45, 0.36)] },
  retort: { rigs: [crate([0.75, 0.3, 0.75], 0.4, 0.3)], puffs: [{ at: [0, 1.6, -0.2], color: '#6b6772', rise: 1.3, size: 0.34 }] },
  'ink-kitchen': { rigs: [{ pivot: [0.45, 0.15, 0.7], motion: 'strike', amount: -0.9, pace: 0.7, boxes: tool(1, [0.24, 0.12, 0.24], DUNKEL) }], puffs: [{ at: [-0.25, 1.8, -0.2], color: '#6a74b8', rise: 1, size: 0.24 }] },
  ropery: { rigs: [roller(0.3, 1)] },
  'scaffold-works': { rigs: [{ pivot: [0.45, 0.1, 0.65], motion: 'strike', amount: 1.3, pace: 0.9, boxes: tool(1.1, [0.36, 0.22, 0.22], STAHL) }] },
  'spinning-room': { rigs: [roller(-0.3, 1)] },
  loom: { rigs: [crate([0.7, 0.45, 0.75], 0.35, 0.3)] },
  'belt-maker': { rigs: [roller(-0.35, -1), roller(0.3, -1)] },
  stonemason: {
    rigs: [{ pivot: [0.55, 0.15, 0.55], motion: 'strike', amount: 1.2, pace: 1.1, boxes: tool(1.15, [0.75, 0.5, 0.5], '#b98a4a') }],
    puffs: [{ at: [-0.35, 0.45, 0.62], color: '#e8e0c8', rise: 0.8, size: 0.26 }],
  },
  crusher: {
    rigs: [roller(-0.6, 1), roller(0.12, -1)],
    puffs: [{ at: [0.55, 0.55, 0.55], color: '#b9b2a8', rise: 0.9, size: 0.3 }, { at: [-0.25, 2.05, -0.18], color: '#cfc8bc', rise: 0.9, size: 0.34 }],
  },
  woodlot: {
    rigs: [{ pivot: [0.45, 0.1, 0.6], motion: 'strike', amount: 1.35, pace: 0.9, boxes: tool(1.1, [0.2, 0.46, 0.14], STAHL) }],
    puffs: [{ at: [-0.5, 0.5, 0.6], color: '#e0b97f', rise: 0.7, size: 0.2 }],
  },
  sawmill: {
    rigs: [{ pivot: [0, 0.95, 0.14], motion: 'spin', axis: 'z', amount: -4.5, boxes: [...star(4, 2.05, 0.36, STAHL), [[0, 0, 0.07], [1.7, 0.11, 0.05], EISEN], [[0.7, 0, 0.09], [0.24, 0.24, 0.05], '#d23b3b']] }],
    puffs: [{ at: [0, 0.4, 0.75], color: '#eccf96', rise: 0.8, size: 0.24 }],
  },
  field: {
    rigs: [{ pivot: [0, 0.6, 0.15], motion: 'sway', amount: 1.1, pace: 0.7, boxes: [[[0, 0, 0.45], [0.1, 0.1, 0.95], DUNKEL], [[0.28, 0, 0.9], [0.68, 0.07, 0.18], STAHL]] }],
    puffs: [{ at: [0, 0.45, 0.8], color: '#f1d062', rise: 0.6, size: 0.18 }],
  },
  well: {
    rigs: [
      { pivot: [0.85, 1.05, 0], motion: 'spin', axis: 'x', amount: 3, boxes: [[[0, 0, 0], [0.1, 0.95, 0.12], DUNKEL], [[0, 0, 0], [0.1, 0.12, 0.95], DUNKEL], [[0.1, 0.42, 0], [0.22, 0.12, 0.12], GOLD]] },
      { pivot: [0, 0.6, 0.78], motion: 'lift', amount: 0.75, pace: 0.5, boxes: [[[0, 0, 0], [0.34, 0.34, 0.34], HOLZ], [[0, 0.18, 0], [0.28, 0.05, 0.28], '#3f8fd0']] },
    ],
    puffs: [{ at: [0, 0.6, 0.8], color: '#8fc8ee', rise: 0.5, size: 0.16 }],
  },
  mill: { rigs: [{ pivot: [0, 1.62, 0.58], motion: 'spin', axis: 'z', amount: 1.4, boxes: sails }] },
  'kneading-room': {
    rigs: [{ pivot: [0, 0, 0.1], motion: 'circle', amount: 0.42, pace: 0.6, boxes: [[[0.2, 1.55, 0], [0.18, 1.15, 0.18], DUNKEL, -0.35], [[0.42, 2.1, 0], [0.44, 0.3, 0.4], HOLZ]] }],
    puffs: [{ at: [0, 1.25, 0.1], color: '#fbf3dc', rise: 0.9, size: 0.24 }],
  },
  oven: {
    rigs: [{ pivot: [0, 0.6, 1.25], motion: 'push', amount: -0.45, pace: 0.6, boxes: [[[0, 0, 0.25], [0.1, 0.08, 0.7], DUNKEL], [[0, 0, -0.2], [0.55, 0.07, 0.42], HOLZ], [[0, 0.12, -0.2], [0.3, 0.16, 0.3], GOLD]] }],
    puffs: [{ at: [-0.65, 1.9, -0.5], color: '#dedad3', rise: 1.8, size: 0.42 }],
  },
  shaft: { rigs: [{ pivot: [0, 0.9, 0], motion: 'spin', axis: 'z', amount: 2.6, boxes: [...star(3, 0.82, 0.15, KISTE), [[0.34, 0, 0.05], [0.16, 0.16, 0.08], '#d23b3b']] }] },
  sorter: { rigs: [{ pivot: [0, 1.92, 0], motion: 'spin', axis: 'y', amount: 3, boxes: [[[0, 0, 0], [1.25, 0.14, 0.16], GOLD], [[0.6, 0, 0], [0.28, 0.28, 0.28], '#d23b3b']] }] },
  'stack-yard': { rigs: [crate([0.4, 0.95, 0.45], 0.7, 0.48)] },
  warehouse: { rigs: [{ pivot: [0, 0.3, 1.06], motion: 'lift', amount: 0.85, pace: 0.6, boxes: [[[0, 0, 0], [0.42, 0.4, 0.42], KISTE], [[0, 0.42, 0], [0.05, 0.45, 0.05], DUNKEL]] }] },
  store: { rigs: [crate([0.35, 0.25, 1.1], 0.75)] },
  landing: { rigs: [crate([0.35, 0.4, 0.95], 0.75)] },
  'griffin-roost': { rigs: [crate([0.3, 0.3, 0.95], 0.7)] },
  target: { rigs: [{ pivot: [0, 1.95, 0], motion: 'lift', amount: 0.55, pace: 1, boxes: [[[0, 0, 0], [0.38, 0.38, 0.16], GOLD, Math.PI / 4]] }] },
  tip: {
    rigs: [{ pivot: [0, 1.3, -0.75], motion: 'strike', amount: 0.9, pace: 0.6, axis: 'x', boxes: [[[0, 0.2, 0], [0.75, 0.32, 0.5], HOLZ], [[0, 0.38, 0], [0.6, 0.1, 0.4], '#8a6446']] }],
    puffs: [{ at: [0, 0.4, 0.65], color: '#a9805a', rise: 0.8, size: 0.32 }],
  },
  'earth-loader': {
    // Eine Schaufel am langen Stiel schwenkt zwischen Halde und Bahn hin und her.
    rigs: [{ pivot: [0, 1.25, 0], motion: 'sway', amount: 1.3, pace: 0.5, boxes: [[[0, 0.2, 0.5], [0.12, 0.12, 1.3], DUNKEL], [[0, 0, 1.1], [0.6, 0.36, 0.42], STAHL], [[0, 0.2, 1.1], [0.46, 0.12, 0.32], '#8a6446']] }],
    puffs: [{ at: [0, 0.4, 0.7], color: '#a9805a', rise: 0.7, size: 0.28 }],
  },
};

/** Lage eines Geräts in seiner Bewegung zur Zeit `t` (Sekunden); `t = 0` ist die Ausgangslage. */
export function pose(rig: Rig, t: number, turn: Euler, move: Vector3): void {
  turn.set(0, 0, 0);
  move.set(0, 0, 0);
  const p = (t * (rig.pace ?? 1)) % 1;
  const wave = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
  switch (rig.motion) {
    case 'spin': turn[rig.axis ?? 'z'] = t * rig.amount; return;
    // Langsam ausholen, dann schnell zuschlagen; der Ausschlag zeigt zum Werkstück.
    case 'strike': turn[rig.axis ?? 'z'] = rig.amount * (p < 0.65 ? -0.25 * Math.sin((p / 0.65) * Math.PI) : Math.sin(((p - 0.65) / 0.35) * Math.PI)); return;
    case 'sway': turn.y = rig.amount * Math.sin(p * Math.PI * 2); return;
    case 'lift': move.y = rig.amount * wave; return;
    case 'push': move.z = rig.amount * wave; return;
    case 'circle': move.set(rig.amount * (Math.cos(p * Math.PI * 2) - 1), 0, rig.amount * Math.sin(p * Math.PI * 2)); return;
  }
}

/** Ein Haus auf dem Bauplatz: Mitte, Höhe des Fundaments und Drehung um die Hochachse. */
export interface Spot {
  id: number;
  type: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface Placed {
  id: number;
  work: Work;
  base: Matrix4;
  /** Erstes Kästchen im Netz. */
  from: number;
  /** Versatz, damit gleiche Häuser nicht im Gleichschritt arbeiten. */
  shift: number;
  /** Ob sein Gerät zuletzt in Bewegung geschrieben wurde. */
  drawn: boolean;
}

export class WorkScene {
  readonly root = new Group();
  private readonly box = new BoxGeometry(1, 1, 1);
  private readonly cloud = new IcosahedronGeometry(0.5, 0);
  private readonly stuff = new MeshLambertMaterial({ flatShading: true });
  private boxes: InstancedMesh | null = null;
  private clouds: InstancedMesh | null = null;
  private placed: Placed[] = [];
  /** Ob nach dem letzten Umbau schon alle Geräte geschrieben sind. */
  private written = false;
  private shafts: ReadonlySet<number> = new Set();
  /** Je Gerät die Lage seiner Kästchen zum Drehpunkt, einmal gerechnet. */
  private readonly local = new Map<Rig, Matrix4[]>();
  private readonly colors = new Map<string, Color>();
  private readonly joint = new Matrix4();
  private readonly out = new Matrix4();
  private readonly turn = new Euler();
  private readonly spin = new Quaternion();
  private readonly at = new Vector3();
  private readonly size = new Vector3(1, 1, 1);

  /** `puffs`: Wolken je Stelle, auf einfachen Geräten weniger. */
  constructor(private readonly site: Site, private readonly puffs = 3) {}

  set(spots: readonly Spot[]): void {
    this.clear();
    this.shafts = drivenShafts(this.site);
    let [boxes, clouds] = [0, 0];
    this.placed = spots.flatMap((s) => {
      const work = WORKS[BUILDINGS[s.type]!.key as BuildingKey];
      if (!work) return [];
      const base = new Matrix4().makeRotationY(s.yaw).setPosition(s.x, s.y, s.z);
      const placed: Placed = { id: s.id, work, base, from: boxes, shift: (s.id * 0.37) % 1, drawn: false };
      boxes += work.rigs.reduce((n, r) => n + r.boxes.length, 0);
      clouds += (work.puffs?.length ?? 0) * this.puffs;
      return [placed];
    });
    if (boxes === 0) return;
    this.boxes = this.mesh(this.box, boxes);
    let n = 0;
    for (const { work } of this.placed) for (const rig of work.rigs) for (const [, , color] of rig.boxes) this.boxes.setColorAt(n++, this.color(color));
    if (clouds > 0) {
      this.clouds = this.mesh(this.cloud, clouds);
      this.clouds.setColorAt(0, this.color(WEISS!));
      this.clouds.count = 0;
      this.clouds.visible = false;
    }
  }

  private mesh(form: BoxGeometry | IcosahedronGeometry, most: number): InstancedMesh {
    const mesh = new InstancedMesh(form, this.stuff, most);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private color(value: string): Color {
    let color = this.colors.get(value);
    if (!color) this.colors.set(value, (color = new Color(value)));
    return color;
  }

  private parts(rig: Rig): Matrix4[] {
    let parts = this.local.get(rig);
    if (!parts) {
      this.local.set(rig, (parts = rig.boxes.map(([at, size, , tilt = 0]) =>
        new Matrix4().makeRotationZ(tilt).scale(new Vector3(...size)).setPosition(...at))));
    }
    return parts;
  }

  /** Einmal je Bild; `tick` mit Nachkommastellen. `still` (weniger Bewegung): Geräte ruhen, Wolken stehen. */
  update(tick: number, still: boolean): void {
    const { boxes, clouds, site } = this;
    if (!boxes) return;
    const time = (tick % 100_000) / 20;
    let moved = false;
    let n = 0;
    for (const placed of this.placed) {
      const b = site.buildings.get(placed.id);
      const busy = b !== undefined && isBusy(b, tick, this.shafts);
      const run = busy && !still;
      // Ein ruhendes Haus wird nur einmal geschrieben.
      if (run || placed.drawn || !this.written) {
        let i = placed.from;
        for (const rig of placed.work.rigs) {
          pose(rig, run ? time + placed.shift : 0, this.turn, this.at);
          this.at.x += rig.pivot[0];
          this.at.y += rig.pivot[1];
          this.at.z += rig.pivot[2];
          this.joint.compose(this.at, this.spin.setFromEuler(this.turn), this.size).premultiply(placed.base);
          for (const part of this.parts(rig)) boxes.setMatrixAt(i++, this.out.multiplyMatrices(this.joint, part));
        }
        moved = true;
        placed.drawn = run;
      }
      if (!busy || !clouds) continue;
      for (const puff of placed.work.puffs ?? []) {
        for (let i = 0; i < this.puffs; i++) {
          const p = still ? (i + 0.5) / this.puffs : (time * 0.8 + placed.shift + i / this.puffs) % 1;
          const size = puff.size * (0.35 + Math.sin(p * Math.PI));
          this.out.makeScale(size, size, size).setPosition(puff.at[0] + Math.sin(i * 2.4) * 0.45 * p, puff.at[1] + puff.rise * p, puff.at[2] + Math.cos(i * 2.4) * 0.3 * p);
          clouds.setMatrixAt(n, this.out.premultiply(placed.base));
          clouds.setColorAt(n++, this.color(puff.color));
        }
      }
    }
    this.written = true;
    if (moved) boxes.instanceMatrix.needsUpdate = true;
    if (!clouds) return;
    clouds.count = n;
    clouds.visible = n > 0;
    if (n === 0) return;
    clouds.instanceMatrix.needsUpdate = true;
    clouds.instanceColor!.needsUpdate = true;
  }

  private clear(): void {
    for (const mesh of [this.boxes, this.clouds]) {
      if (!mesh) continue;
      this.root.remove(mesh);
      mesh.dispose();
    }
    this.boxes = this.clouds = null;
    this.written = false;
  }

  dispose(): void {
    this.clear();
    this.box.dispose();
    this.cloud.dispose();
    this.stuff.dispose();
  }
}
