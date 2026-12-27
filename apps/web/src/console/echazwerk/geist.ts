/* Geisterbild über der Fabrik: geplante Bahn, Haus, rote und markierte Felder und der Zeiger. Ursprung wie in `szene.ts`. */
import { BUILDINGS } from '@brett-und-blatt/fabrik';
import { CanvasTexture, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Shape, ShapeGeometry, type BufferGeometry } from 'three';
import type { Vorschau } from './bauer';
import { hausGeometrie } from './haeuser';
import { BAHN_Y, BRUECKE_Y } from './stufen';

const GUT = '#35d07f';
const SCHLECHT = '#ff4b3a';
const WEG = '#ff9a2e';
const ZEIGER = '#ffe14d';
/** Mehr Felder zeigt das Geisterbild nicht. */
const MAX = 2000;

function pfeilBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.globalAlpha = 0.72;
  g.fillRect(0, 6, 64, 52);
  g.globalAlpha = 1;
  g.strokeStyle = '#0d3b24';
  g.lineWidth = 9;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(22, 16);
  g.lineTo(42, 32);
  g.lineTo(22, 48);
  g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Rahmen um ein Feld von 1 × 1, liegend. */
function rahmen(dicke: number): BufferGeometry {
  const ecken = (r: number): [number, number][] => [[-r, -r], [r, -r], [r, r], [-r, r]];
  const s = new Shape();
  ecken(0.5 + dicke).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const loch = new Shape();
  ecken(0.5).reverse().forEach(([x, y], i) => (i ? loch.lineTo(x, y) : loch.moveTo(x, y)));
  s.holes.push(loch);
  return new ShapeGeometry(s).rotateX(-Math.PI / 2);
}

export class Geist {
  readonly root = new Group();
  private readonly weg: { dispose(): void }[] = [];
  private readonly pfeile: InstancedMesh;
  private readonly platten: InstancedMesh;
  private readonly raster: Mesh;
  private readonly rahmen: Mesh;
  private readonly kontur: Mesh;
  private readonly haeuser = new Group();
  private readonly hausStoff = this.halte(new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 }));
  private readonly rotStoff = this.halte(new MeshBasicMaterial({ color: SCHLECHT, transparent: true, opacity: 0.55 }));
  private readonly formen = new Map<number, BufferGeometry>();
  private readonly m = new Matrix4();
  private readonly farbe = new Color();
  private gezeigt: Vorschau | null = null;

  constructor(felder: number) {
    const flach = this.halte(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    // Liegt immer obenauf: Auch hinter einem Haus soll man sehen, wohin die Bahn führt.
    const oben = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false } as const;
    this.platten = this.instanzen(flach, new MeshBasicMaterial({ ...oben, opacity: 0.5 }), 10);
    this.pfeile = this.instanzen(flach, new MeshBasicMaterial({ ...oben, map: this.halte(pfeilBild()) }), 11);
    this.kontur = this.netz(rahmen(0.16), new MeshBasicMaterial({ ...oben, color: '#2b1c08', side: DoubleSide }), 12);
    this.rahmen = this.netz(rahmen(0.1), new MeshBasicMaterial({ ...oben, color: ZEIGER, side: DoubleSide }), 13);
    // Feldlinien, solange ein Werkzeug in der Hand ist.
    const stoff = this.halte(new MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -10 }));
    stoff.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFeld;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFeld = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFeld;').replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec2 breit = fwidth(vFeld);
        vec2 linie = 1.0 - smoothstep(breit * 0.6, breit * 1.6, abs(fract(vFeld + 0.5) - 0.5));
        // Weit weg verschwimmen die Linien und blenden aus.
        diffuseColor = vec4(0.16, 0.26, 0.08, max(linie.x, linie.y) * 0.3 * (1.0 - smoothstep(0.06, 0.2, max(breit.x, breit.y))));`,
      );
    };
    this.raster = new Mesh(this.halte(new PlaneGeometry(felder, felder).rotateX(-Math.PI / 2).translate(felder / 2, 0, felder / 2)), stoff);
    this.raster.position.y = 0.075;
    this.root.add(this.haeuser, this.raster);
  }

  private halte<T extends { dispose(): void }>(ding: T): T {
    this.weg.push(ding);
    return ding;
  }

  private instanzen(form: BufferGeometry, stoff: MeshBasicMaterial, ordnung: number): InstancedMesh {
    const n = this.halte(new InstancedMesh(form, this.halte(stoff), MAX));
    n.frustumCulled = false;
    n.count = 0;
    n.renderOrder = ordnung;
    this.root.add(n);
    return n;
  }

  private netz(form: BufferGeometry, stoff: MeshBasicMaterial, ordnung: number): Mesh {
    const n = new Mesh(this.halte(form), this.halte(stoff));
    n.visible = false;
    n.renderOrder = ordnung;
    this.root.add(n);
    return n;
  }

  /** `breite` in Feldern; `raster` zeigt die Feldlinien. */
  zeige(v: Vorschau, breite: number, raster: boolean): void {
    this.raster.visible = raster;
    if (v === this.gezeigt) return;
    this.gezeigt = v;
    this.setzeRahmen(v, breite);
    const mitte = (feld: number): [number, number] => [(feld % breite) + 0.5, Math.floor(feld / breite) + 0.5];
    const { pfeile, platten } = this;
    pfeile.count = 0;
    for (const c of v.bahn.slice(0, MAX)) {
      const [x, z] = mitte(c.at);
      pfeile.setColorAt(pfeile.count, this.farbe.set(GUT));
      pfeile.setMatrixAt(pfeile.count++, this.m.makeRotationY((-c.dir * Math.PI) / 2).setPosition(x, (c.bridge ? BRUECKE_Y : BAHN_Y) + 0.12, z));
    }
    platten.count = 0;
    const platte = (x: number, z: number, b: number, t: number, farbe: string): void => {
      if (platten.count >= MAX) return;
      platten.setColorAt(platten.count, this.farbe.set(farbe));
      platten.setMatrixAt(platten.count++, this.m.makeScale(b * 0.94, 1, t * 0.94).setPosition(x, 0.16, z));
    };
    for (const f of v.falsch) platte(...mitte(f), 1, 1, SCHLECHT);
    for (const f of v.weg) platte(...mitte(f), 1, 1, WEG);
    if (v.anfang !== null && v.bahn.length === 0) platte(...mitte(v.anfang), 1, 1, GUT);
    if (v.rahmen) {
      const { x, y, breite: b, hoehe: h } = v.rahmen;
      for (const z of [y, y + h]) platte(x + b / 2, z, b + 0.3, 0.3, ZEIGER);
      for (const s of [x, x + b]) platte(s, y + h / 2, 0.3, h, ZEIGER);
    }
    this.haeuser.clear();
    for (const h of v.haeuser) {
      const { width, height } = BUILDINGS[h.type]!;
      const [x, z] = [(h.at % breite) + width / 2, Math.floor(h.at / breite) + height / 2];
      platte(x, z, width, height, h.geht ? GUT : SCHLECHT);
      let form = this.formen.get(h.type);
      if (!form) this.formen.set(h.type, (form = this.halte(hausGeometrie(h.type, 0))));
      const netz = new Mesh(form, h.geht ? this.hausStoff : this.rotStoff);
      netz.position.set(x, 0.05, z);
      netz.renderOrder = 14;
      this.haeuser.add(netz);
    }
    for (const n of [pfeile, platten]) {
      n.instanceMatrix.needsUpdate = true;
      if (n.instanceColor) n.instanceColor.needsUpdate = true;
    }
  }

  private setzeRahmen(v: Vorschau, breite: number): void {
    // Um Rahmen und Plan liegen schmale Streifen (`zeige`); der Zeigerrahmen würde beim Vergrößern zu dick.
    if (v.rahmen) {
      this.rahmen.visible = this.kontur.visible = false;
      return;
    }
    const haus = v.haeuser[v.haeuser.length - 1];
    const umHaus = haus && v.bahn.length === 0;
    const { width, height } = umHaus ? BUILDINGS[haus.type]! : { width: 1, height: 1 };
    const feld = umHaus ? haus.at : v.zeiger;
    for (const n of [this.rahmen, this.kontur]) {
      n.visible = feld !== null;
      if (feld === null) continue;
      n.position.set((feld % breite) + width / 2, 0.18, Math.floor(feld / breite) + height / 2);
      n.scale.set(width, 1, height);
    }
  }

  dispose(): void {
    for (const d of this.weg) d.dispose();
  }
}
