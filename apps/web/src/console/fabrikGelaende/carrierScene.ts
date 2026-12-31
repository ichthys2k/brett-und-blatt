/*
 * Träger, Esel und Ochsenwagen der Linien und Baustellen als kleine Körper (#2577, Verkehr T4). Je Art, die gerade zu sehen ist,
 * ein Zeichenaufruf für die Rümpfe, dazu einer für alle Beine und einer für alle Lasten. Wer wo ist, sagt `carriers.ts`.
 */
import { WASSER_Y } from '@brett-und-blatt/world-mutschelbach/geo';
import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { Koerper, warenfarbe } from '../echazwerk/haeuser';
import { carriersOf } from './carriers';
import type { StufeNr } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import { LINE_VEHICLES, type LineVehicle, type Works } from '@brett-und-blatt/fabrik-gelaende/works';

/** So viele werden höchstens gezeichnet; auf einfachen Geräten weniger. */
export const MOST_CARRIERS = 64;
export const MOST_CARRIERS_LIGHT = 32;
/** Größer als in echt, damit man sie auch von oben erkennt. */
const SCALE = 1.25;

/** Der Esel ohne Beine, um `dx` nach vorn gerückt. */
function addDonkey(k: Koerper, dx: number): void {
  const [coat, dark] = ['#8d8a86', '#5f5c59'];
  k.quader(dx, 0.55, 0, 1.1, 0.52, 0.5, coat);
  k.quader(dx + 0.58, 0.9, 0, 0.28, 0.5, 0.28, coat);
  k.quader(dx + 0.82, 1.2, 0, 0.5, 0.3, 0.32, coat);
  k.quader(dx + 1.1, 1.18, 0, 0.14, 0.24, 0.3, '#efe9dd');
  for (const z of [-0.11, 0.11]) k.quader(dx + 0.68, 1.5, z, 0.09, 0.42, 0.1, dark);
  k.quader(dx - 0.59, 0.6, 0, 0.08, 0.42, 0.08, dark);
  k.quader(dx - 0.05, 1.07, 0, 0.62, 0.05, 0.56, '#c9502f');
}

function donkey(): BufferGeometry {
  const k = new Koerper();
  addDonkey(k, 0);
  return k.fertig();
}

/** So weit steht der Esel vor der Mitte, wenn er den Anhänger zieht. */
const AHEAD = 0.8;

/** Esel mit zweirädrigem Anhänger: zwei Scherbäume, offene Ladefläche. */
function donkeyTrailer(): BufferGeometry {
  const k = new Koerper();
  const [wood, dark] = ['#b98a55', '#5a3d28'];
  addDonkey(k, AHEAD);
  for (const z of [-0.31, 0.31]) k.quader(0.3, 0.7, z, 1.5, 0.07, 0.07, dark);
  k.quader(-1.05, 0.55, 0, 1.25, 0.12, 0.78, wood);
  for (const z of [-0.37, 0.37]) k.quader(-1.05, 0.67, z, 1.25, 0.2, 0.06, wood);
  k.quader(-1.65, 0.67, 0, 0.06, 0.2, 0.72, wood);
  for (const z of [-0.48, 0.48]) k.rad(-1.1, 0.36, z, 0.36, 0.09, 8, dark);
  return k.fertig();
}

function porter(): BufferGeometry {
  const k = new Koerper();
  k.quader(0, 0.68, 0, 0.3, 0.62, 0.46, '#3f6fb0');
  k.quader(0.02, 1.32, 0, 0.3, 0.3, 0.3, '#e8b48c');
  k.quader(0.02, 1.62, 0, 0.44, 0.07, 0.44, '#c99a5b');
  // Die Kiepe auf dem Rücken.
  k.quader(-0.26, 0.82, 0, 0.2, 0.42, 0.36, '#8a5a2b');
  return k.fertig();
}

function oxCart(): BufferGeometry {
  const k = new Koerper();
  const [hide, wood] = ['#8a5a3a', '#a8774a'];
  // Der Ochse vorn.
  k.quader(0.9, 0.6, 0, 1.15, 0.66, 0.66, hide);
  k.quader(1.6, 0.85, 0, 0.36, 0.42, 0.42, hide);
  for (const z of [-0.3, 0.3]) k.quader(1.58, 1.28, z, 0.09, 0.09, 0.24, '#efe9dd');
  // Deichsel, Ladefläche mit Bordwänden, zwei Räder.
  k.quader(0.05, 0.55, 0, 0.7, 0.08, 0.1, wood);
  k.quader(-1.05, 0.6, 0, 1.35, 0.14, 0.9, wood);
  for (const z of [-0.43, 0.43]) k.quader(-1.05, 0.74, z, 1.35, 0.24, 0.07, wood);
  for (const z of [-0.55, 0.55]) k.rad(-1.1, 0.42, z, 0.42, 0.1, 8, '#5a3d28');
  return k.fertig();
}

/** Ein flacher Kahn mit Bordwänden, Mast und Schiffer. */
function barge(): BufferGeometry {
  const k = new Koerper();
  const [wood, dark] = ['#8a5a2b', '#5a3d28'];
  k.quader(0, 0, 0, 2.4, 0.16, 1.1, dark);
  for (const z of [-0.55, 0.55]) k.quader(0, 0.14, z, 2.4, 0.3, 0.1, wood);
  for (const x of [-1.25, 1.25]) k.quader(x, 0.1, 0, 0.3, 0.3, 0.8, wood);
  k.quader(0.45, 0.16, 0, 0.09, 1.7, 0.09, dark);
  k.quader(-0.85, 0.16, 0, 0.28, 0.62, 0.34, '#3f6fb0');
  k.quader(-0.85, 0.78, 0, 0.28, 0.28, 0.28, '#e8b48c');
  return k.fertig();
}

/** Zusammengebundene Stämme mit dem Flößer hinten. */
function raft(): BufferGeometry {
  const k = new Koerper();
  for (let i = 0; i < 5; i++) k.quader(0, 0, -0.52 + i * 0.26, 2.6, 0.22, 0.23, i % 2 ? '#8a5a2b' : '#a8774a');
  for (const x of [-0.9, 0.9]) k.quader(x, 0.2, 0, 0.14, 0.08, 1.3, '#5a3d28');
  k.quader(-0.85, 0.22, 0, 0.28, 0.62, 0.34, '#3f6fb0');
  k.quader(-0.85, 0.84, 0, 0.28, 0.28, 0.28, '#e8b48c');
  return k.fertig();
}

/** Ein Greif mit Adlerkopf, ausgebreiteten Schwingen und Löwenschwanz. */
function griffin(): BufferGeometry {
  const k = new Koerper();
  const [fur, feather] = ['#c9963f', '#8a5a2b'];
  k.quader(-0.1, 0.45, 0, 1.2, 0.5, 0.5, fur);
  k.quader(0.6, 0.7, 0, 0.36, 0.5, 0.36, '#efe9dd');
  k.quader(0.9, 0.98, 0, 0.3, 0.14, 0.16, '#e8b12f');
  for (const z of [-0.95, 0.95]) {
    k.quader(0.05, 0.86, z * 0.75, 0.7, 0.1, 0.95, feather);
    k.quader(-0.15, 0.92, z * 1.55, 0.5, 0.08, 0.7, '#5a3d28');
  }
  k.quader(-0.95, 0.7, 0, 0.6, 0.1, 0.12, fur);
  return k.fertig();
}

interface Shape {
  body: () => BufferGeometry;
  /** Hüften als x und z; Beine paarweise über Kreuz. */
  hips: readonly (readonly [number, number])[];
  leg: { length: number; thick: number; color: string };
  /** Wo die Last sitzt und wie groß sie ist. */
  load: readonly (readonly [x: number, y: number, z: number, b: number, h: number, t: number])[];
}

type Drawn = LineVehicle | 'raft' | 'donkey-trailer';
const DRAWN: readonly Drawn[] = [...LINE_VEHICLES, 'raft', 'donkey-trailer'];
/** Körper der Arbeiter je Stufe der Baustellen. Linien haben keine Stufe. */
const WORKER_BODIES: Readonly<Record<StufeNr, Drawn>> = { 1: 'porter', 3: 'donkey', 4: 'donkey-trailer', 6: 'ox-cart' };
const STILL_LEG = { length: 0, thick: 0, color: '#000' };
const SHAPES: Readonly<Record<Drawn, Shape>> = {
  // Die Last hängt in den Fängen unter dem Bauch.
  griffin: { body: griffin, hips: [], leg: STILL_LEG, load: [[0, 0.22, 0, 0.55, 0.36, 0.4]] },
  barge: { body: barge, hips: [], leg: STILL_LEG, load: [[-0.25, 0.16, 0, 0.7, 0.42, 0.6]] },
  // Beim Floß ist das Floß selbst die Fracht.
  raft: { body: raft, hips: [], leg: STILL_LEG, load: [] },
  porter: { body: porter, hips: [[0, -0.12], [0, 0.12]], leg: { length: 0.68, thick: 0.17, color: '#4a3a30' }, load: [[-0.3, 1.4, 0, 0.36, 0.32, 0.4]] },
  donkey: {
    body: donkey, hips: [[-0.4, -0.17], [-0.4, 0.17], [0.4, -0.17], [0.4, 0.17]], leg: { length: 0.58, thick: 0.15, color: '#6f6c69' },
    load: [[-0.05, 0.98, -0.38, 0.62, 0.42, 0.24], [-0.05, 0.98, 0.38, 0.62, 0.42, 0.24]],
  },
  'donkey-trailer': {
    body: donkeyTrailer, hips: [[AHEAD - 0.4, -0.17], [AHEAD - 0.4, 0.17], [AHEAD + 0.4, -0.17], [AHEAD + 0.4, 0.17]], leg: { length: 0.58, thick: 0.15, color: '#6f6c69' },
    load: [[-1.33, 0.89, 0, 0.5, 0.44, 0.58], [-0.77, 0.89, 0, 0.5, 0.44, 0.58]],
  },
  'ox-cart': { body: oxCart, hips: [[0.45, -0.22], [0.45, 0.22], [1.32, -0.22], [1.32, 0.22]], leg: { length: 0.62, thick: 0.18, color: '#5e3d28' }, load: [[-1.05, 0.98, 0, 1.15, 0.46, 0.72]] },
};

export class CarrierScene {
  readonly root = new Group();
  private readonly stuff = new MeshLambertMaterial({ vertexColors: true });
  private readonly plain = new MeshLambertMaterial();
  private readonly bodies: ReadonlyMap<Drawn, InstancedMesh>;
  private readonly legs: InstancedMesh;
  private readonly loads: InstancedMesh;

  constructor(private readonly works: Works, private readonly most: number = MOST_CARRIERS) {
    this.bodies = new Map(DRAWN.map((v) => [v, this.mesh(SHAPES[v].body(), this.stuff, most)]));
    // Das Bein hängt an der Hüfte: Ursprung oben.
    this.legs = this.mesh(new BoxGeometry(1, 1, 1).translate(0, -0.5, 0), this.plain, most * 4);
    this.loads = this.mesh(new BoxGeometry(1, 1, 1), this.plain, most * 2);
  }

  private mesh(form: BufferGeometry, material: MeshLambertMaterial, most: number): InstancedMesh {
    const mesh = new InstancedMesh(form, material, most);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Einmal je Bild. `still`: ohne Wippen und Beinschwung. */
  update(tick: number, still: boolean): void {
    const [whole, part, m] = [new Matrix4(), new Matrix4(), new Matrix4()];
    const [turn, swing, at, size] = [new Quaternion(), new Quaternion(), new Vector3(), new Vector3()];
    const [up, side, color] = [new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Color()];
    for (const mesh of [...this.bodies.values(), this.legs, this.loads]) mesh.count = 0;
    for (const c of carriersOf(this.works, tick).slice(0, this.most)) {
      const kind: Drawn = c.raft ? 'raft' : c.stufe ? WORKER_BODIES[c.stufe] : c.vehicle;
      const shape = SHAPES[kind];
      const step = c.walking && !still ? Math.sin(c.way * 4) : 0;
      // Kähne schwimmen auf dem Wasserspiegel.
      const ground = (this.works.erdarbeit ?? this.works).heightAt(c.x, c.z);
      whole.compose(at.set(c.x, c.vehicle === 'barge' ? Math.max(ground, WASSER_Y) : ground + (c.lift ?? 0), c.z), turn.setFromAxisAngle(up, c.heading), size.setScalar(SCALE));
      const body = this.bodies.get(kind)!;
      body.setMatrixAt(body.count++, m.copy(whole).multiply(part.makeTranslation(0, Math.abs(step) * 0.05, 0)));
      shape.hips.forEach(([x, z], i) => {
        part.compose(at.set(x, shape.leg.length, z), swing.setFromAxisAngle(side, step * (i % 3 === 0 ? 0.4 : -0.4)), size.set(shape.leg.thick, shape.leg.length, shape.leg.thick));
        this.legs.setMatrixAt(this.legs.count, m.multiplyMatrices(whole, part));
        this.legs.setColorAt(this.legs.count++, color.set(shape.leg.color));
      });
      if (c.ware < 0) continue;
      for (const [x, y, z, b, h, t] of shape.load) {
        part.makeScale(b, h, t).setPosition(x, y + Math.abs(step) * 0.05, z);
        this.loads.setMatrixAt(this.loads.count, m.multiplyMatrices(whole, part));
        this.loads.setColorAt(this.loads.count++, color.set(warenfarbe(c.ware)));
      }
    }
    for (const mesh of [...this.bodies.values(), this.legs, this.loads]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of [...this.bodies.values(), this.legs, this.loads]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.stuff.dispose();
    this.plain.dispose();
  }
}
