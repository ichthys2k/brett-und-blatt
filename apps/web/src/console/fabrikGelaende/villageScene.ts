/*
 * Die Siedlung in 3D (#2577, D6): je Hausart ein instanziertes Netz und der Dorfplatz, zusammen höchstens vier Zeichenaufrufe je
 * Bauplatz. Jede Art ist schon am Umriss zu erkennen: Hütte mit Strohdach, Fachwerkhaus mit rotem Dach, hohes Steinhaus mit
 * Treppengiebel und blauem Dach. Neue Häuser wachsen kurz aus dem Boden. Maße in Metern, Schauseite nach +z.
 */
import { LOT, STAGES, type HouseKind } from '@brett-und-blatt/fabrik-gelaende/settlement';
import { Color, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { Koerper } from '../echazwerk/haeuser';
import type { VillageView } from './village';

const [STRAW, STRAW_DARK, LOAM, BEAM, PLASTER, TILE, STONE, STONE_LIGHT, SLATE, GLASS, DOOR, EARTH, PAVING, GREEN] =
  ['#d9b45a', '#b98f3f', '#c79a6b', '#5a3a24', '#f3e6c8', '#b8432c', '#a39c8f', '#ddd2ba', '#46627f', '#f7d774', '#6b4426', '#9b7b52', '#b9ad96', '#6f9e47'];
/** Der Sockel reicht so weit in den Hang. */
const DEEP = 1.7;
/** So lange wächst ein neues Haus (Takte). */
const RISE = 24;
/** Höhe der Häuser, solange ein Bauwerkzeug in der Hand ist. */
const LOW = 0.3;

const base = (k: Koerper, size: number, side: string, top: string): void => k.quader(0, -DEEP, 0, size, DEEP + 0.06, size, side, top);

/** `plain`: ohne Fenster, Zaun und Balken im Kleinen, für einfache Geräte. */
const FORMS: Record<HouseKind, (k: Koerper, plain: boolean) => void> = {
  hut(k, plain) {
    base(k, 3.7, EARTH, GREEN);
    k.quader(-0.2, 0, -0.3, 2.3, 0.95, 1.9, LOAM);
    // Tief heruntergezogenes Strohdach.
    k.dach(-0.2, 0.8, -0.3, 2.8, 1.5, 2.7, STRAW, STRAW_DARK);
    k.quader(-0.2, 0, 0.67, 0.55, 0.8, 0.06, DOOR);
    if (plain) return;
    k.quader(-0.2, 2.2, -0.3, 2.85, 0.14, 0.3, STRAW_DARK);
    // Gemüsebeet und Zaun.
    k.quader(1.35, 0, 0.6, 0.7, 0.16, 1.6, EARTH, '#7a5a36');
    for (const z of [0.1, 0.6, 1.1]) k.rund(1.35, 0.14, z, 0.2, 0, 0.32, 5, '#8fc04f');
    for (const x of [-1.7, -0.9, 0.9, 1.7]) k.quader(x, 0, 1.7, 0.1, 0.5, 0.1, BEAM);
    for (const x of [-1.3, 1.3]) k.quader(x, 0.3, 1.7, 0.9, 0.08, 0.05, BEAM);
  },
  craft(k, plain) {
    base(k, 3.7, STONE, PAVING);
    k.quader(0, 0, -0.1, 2.7, 1.1, 2.4, STONE);
    // Das obere Stockwerk ragt vor.
    k.quader(0, 1.1, -0.1, 3, 1.3, 2.7, PLASTER);
    k.dach(0, 2.4, -0.1, 3.3, 1.7, 3, TILE, PLASTER);
    k.quader(0, 0, 1.12, 0.65, 0.9, 0.06, DOOR);
    k.quader(0.95, 2.9, -0.6, 0.4, 1.5, 0.4, STONE);
    k.quader(0, 1.1, 1.27, 3.02, 0.14, 0.05, BEAM);
    k.quader(0, 2.28, 1.27, 3.02, 0.14, 0.05, BEAM);
    for (const x of [-1.43, -0.5, 0.5, 1.43]) k.quader(x, 1.2, 1.27, 0.14, 1.1, 0.05, BEAM);
    if (plain) return;
    for (const s of [-1, 1]) {
      k.latte([s * 1.35, 1.25, 1.28], [s * 0.6, 2.28, 1.28], 0.11, BEAM);
      for (const z of [-1.35, -0.1, 1.15]) k.quader(s * 1.52, 1.1, z, 0.05, 1.3, 0.14, BEAM);
      k.quader(s * 1.52, 1.68, -0.1, 0.05, 0.12, 2.6, BEAM);
      k.quader(s * 0.95, 0.35, 1.12, 0.45, 0.45, 0.05, GLASS);
    }
    k.quader(0, 1.55, 1.27, 0.5, 0.55, 0.05, GLASS);
    // Werkstattschild und Fass.
    k.quader(0.62, 1.35, 1.6, 0.06, 0.4, 0.5, '#f0b23c');
    k.rund(-1.5, 0, 1.55, 0.24, 0.24, 0.55, 7, BEAM);
  },
  town(k, plain) {
    base(k, 3.8, STONE, STONE_LIGHT);
    k.quader(0, 0, -0.1, 3, 4.3, 2.7, STONE_LIGHT);
    k.dach(0, 4.3, -0.1, 2.7, 1.7, 2.9, SLATE, STONE_LIGHT);
    // Treppengiebel an beiden Seiten.
    for (const s of [-1, 1]) for (const [y, t] of [[4.3, 2.7], [4.85, 1.8], [5.4, 0.9]] as const) k.quader(s * 1.4, y, -0.1, 0.28, y > 5 ? 0.85 : 0.55, t, STONE);
    k.quader(0, 0, 1.28, 0.75, 1.1, 0.08, DOOR);
    const rows = plain ? [2.1] : [1.75, 3.05];
    for (const y of rows) {
      for (const x of [-0.95, 0, 0.95]) k.quader(x, y, 1.27, 0.46, plain ? 1.5 : 0.75, 0.05, GLASS);
      if (!plain) k.quader(0, y - 0.3, 1.27, 3.06, 0.12, 0.1, STONE);
    }
    if (plain) return;
    for (const x of [-0.95, 0.95]) k.quader(x, 0.4, 1.27, 0.5, 0.65, 0.05, GLASS);
    for (const s of [-1, 1]) for (const y of [1.75, 3.05]) k.quader(s * 1.52, y, -0.1, 0.05, 0.75, 0.5, GLASS);
    for (const s of [-1, 1]) k.rund(s * 1.35, 0.06, 1.6, 0.28, 0, 0.75, 6, GREEN);
  },
};

/** Der Dorfplatz zeigt die Stufe: Wegweiser, Feuerstelle, Brunnen, Markt, Turm. */
function square(k: Koerper, stage: number): void {
  if (stage < 2) base(k, 3.6, EARTH, stage === 0 ? GREEN : EARTH);
  else base(k, 3.8, STONE, PAVING);
  if (stage === 0) {
    k.quader(0, 0, 0, 0.16, 1.9, 0.16, BEAM);
    k.quader(0.2, 1.25, 0.1, 1.5, 0.55, 0.08, STRAW);
    for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) k.quader(x, 0, z, 0.14, 0.6, 0.14, TILE);
    return;
  }
  if (stage === 1) {
    for (let i = 0; i < 6; i++) k.quader(Math.cos(i * 1.05) * 0.6, 0, Math.sin(i * 1.05) * 0.6, 0.28, 0.22, 0.28, STONE);
    k.rund(0, 0.05, 0, 0.4, 0, 0.9, 6, '#f08a24');
    k.rund(0, 0.05, 0, 0.22, 0, 1.15, 5, GLASS);
    for (const z of [-1.3, 1.3]) k.quader(0, 0, z, 1.8, 0.32, 0.34, BEAM);
    return;
  }
  if (stage <= 3) {
    k.rund(0, 0, 0, 0.95, 0.95, 0.7, 10, STONE, '#4aa3e8');
    for (const s of [-1, 1]) k.quader(s * 0.8, 0.6, 0, 0.14, 1.5, 0.14, BEAM);
    k.dach(0, 2.05, 0, 2.2, 0.75, 1.5, TILE, BEAM);
    return;
  }
  if (stage === 4) {
    for (const [x, z, a, b] of [[-0.9, -0.9, TILE, '#d98a35'], [0.95, -0.6, SLATE, '#b86f4a'], [0, 1, GREEN, STRAW]] as const) {
      for (const s of [-1, 1]) k.quader(x + s * 0.65, 0, z, 0.1, 1.5, 0.1, BEAM);
      k.quader(x, 0.05, z, 1.4, 0.6, 0.75, BEAM, b);
      k.dach(x, 1.45, z, 1.7, 0.5, 1.3, a, PLASTER);
    }
    return;
  }
  // Der Turm überragt alles.
  k.quader(0, 0, 0, 2.3, 7, 2.3, STONE_LIGHT);
  for (const y of [2.2, 4.6]) k.quader(0, y, 0, 2.5, 0.2, 2.5, STONE);
  k.quader(0, 7, 0, 2.7, 0.35, 2.7, STONE);
  k.dreh(0, 7.35, 0, [[1.75, 0], [0.9, 1.4], [0, 3.4]], 4, SLATE);
  k.quader(0, 0, 1.17, 0.9, 1.4, 0.06, DOOR);
  for (const [x, z] of [[0, 1.17], [0, -1.17], [1.17, 0], [-1.17, 0]] as const) k.quader(x, 5.3, z, x ? 0.06 : 0.9, 0.9, x ? 0.9 : 0.06, PLASTER);
}

const form = (draw: (k: Koerper) => void): BufferGeometry => {
  const k = new Koerper();
  draw(k);
  return k.fertig();
};

/** Leichte Farbunterschiede, damit nicht jedes Haus gleich aussieht. Fest je Stelle. */
const TINTS = ['#ffffff', '#ffeeda', '#e9f0ff', '#fff6cf', '#f3e2dc'].map((c) => new Color(c));
const KINDS: readonly HouseKind[] = ['hut', 'craft', 'town'];
const UP = new Vector3(0, 1, 0);

export class VillageScene {
  readonly root = new Group();
  private readonly stuff = new MeshLambertMaterial({ vertexColors: true });
  private readonly sets = new Map<HouseKind, InstancedMesh>();
  private readonly square = new Mesh<BufferGeometry, MeshLambertMaterial>(undefined, this.stuff);
  private stage = -1;
  private key: string | null = null;
  private houses: { kind: HouseKind; x: number; y: number; z: number; yaw: number; tint: number; born: number }[] = [];
  private low = false;
  /** Bis zu diesem Takt wächst noch etwas. */
  private busy = -Infinity;

  constructor(private readonly plain: boolean) {
    this.square.visible = false;
    this.root.add(this.square);
  }

  /** Zeigt diesen Stand; was dazukommt oder besser wird, wächst. `null`: keine Siedlung. */
  set(view: VillageView | null, tick: number): void {
    const lots = view ? [view.square, ...view.houses.map((h) => h.lot)] : [];
    const key = view ? `${view.settlement.stage}|${view.houses.map((h) => h.kind[0]).join('')}|${lots.map((l) => (l ? `${l.x},${l.y},${l.level}` : '')).join(' ')}` : '';
    if (key === this.key) return;
    const first = this.key === null;
    this.key = key;
    this.square.visible = Boolean(view?.square);
    if (view?.square) {
      const { x, y, level } = view.square;
      this.square.position.set(x + LOT / 2, level / 100, y + LOT / 2);
      if (this.stage !== view.settlement.stage) {
        this.stage = view.settlement.stage;
        this.square.geometry.dispose();
        this.square.geometry = form((k) => square(k, this.stage));
      }
    }
    const before = new Map(this.houses.map((h) => [`${h.kind}:${h.x}:${h.z}`, h.born]));
    this.houses = (view?.houses ?? []).map(({ kind, lot }) => {
      const [x, z] = [lot.x + LOT / 2, lot.y + LOT / 2];
      const born = before.get(`${kind}:${x}:${z}`) ?? (first ? -Infinity : tick);
      return { kind, x, y: lot.level / 100, z, yaw: (lot.turn * Math.PI) / 2, tint: (lot.x * 7 + lot.y * 3) % TINTS.length, born };
    });
    this.busy = Math.max(-Infinity, ...this.houses.map((h) => h.born)) + RISE;
    this.place(tick);
  }

  /** Einmal je Bild; rechnet nur, solange etwas wächst. `low`: flach, damit man beim Bauen dahinter sieht. */
  update(tick: number, still: boolean, low = false): void {
    if (this.busy === -Infinity && low === this.low) return;
    this.low = low;
    this.square.scale.y = low ? LOW : 1;
    if (still || tick >= this.busy) this.busy = -Infinity;
    this.place(tick);
  }

  private place(tick: number): void {
    const [matrix, at, turn, size] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3()];
    for (const kind of KINDS) {
      const list = this.houses.filter((h) => h.kind === kind);
      let mesh = this.sets.get(kind);
      if (!mesh) {
        if (list.length === 0) continue;
        // Je Stufe stehen höchstens so viele; auf dem Weg zur nächsten nie mehr als in einer der beiden.
        mesh = new InstancedMesh(form((k) => FORMS[kind](k, this.plain)), this.stuff, STAGES.reduce((n, s) => Math.max(n, s.houses.hut + s.houses.craft + s.houses.town), 0));
        this.sets.set(kind, mesh);
        this.root.add(mesh);
      }
      list.forEach((h, i) => {
        const grown = this.busy === -Infinity ? 1 : Math.min(1, Math.max(0.02, (tick - h.born) / RISE));
        mesh.setMatrixAt(i, matrix.compose(at.set(h.x, h.y, h.z), turn.setFromAxisAngle(UP, h.yaw), size.set(1, this.low ? Math.min(grown, LOW) : grown, 1)));
        mesh.setColorAt(i, TINTS[h.tint]!);
      });
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (list.length > 0) mesh.computeBoundingSphere();
    }
  }

  dispose(): void {
    for (const mesh of this.sets.values()) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.square.geometry.dispose();
    this.stuff.dispose();
  }
}
