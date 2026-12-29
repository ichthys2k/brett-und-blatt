/*
 * Die Fabrik in 3D, für Bauansicht und offene Welt: wenige instanzierte Netze, je Stück von 16 × 16 Feldern eine von drei
 * Detailstufen nach der Größe eines Felds auf dem Bildschirm. Ursprung ist die Ecke der Baufläche, ein Feld ist ein Meter.
 */
import { BUILDINGS, laneDir, laneTier } from '@brett-und-blatt/fabrik';
import {
  BatchedMesh, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace, Sphere, Vector3, type PerspectiveCamera,
} from 'three';
import { WARENFARBE, hausGeometrie } from './haeuser';
import { STAU, STUECK, type Bau, type Lauf, type Puls } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { BAHN_Y, BRUECKE_Y, kurve, punktAufStrang, pxJeFeld, stufeFuer, wegDerWare, type Stufe } from './stufen';

const FARBEN = WARENFARBE.map((f) => new Color(f));
/** Bildpunkte je Feld auf dem Fernbild der ganzen Fläche. */
const FERN_PX = 8;
const MAX_WAREN = 4000;

export interface SzeneWahl {
  /** Höchstens so viele einzelne Waren. */
  waren: number;
  /** Seitliche Leisten an nahen Bahnen. */
  leisten: boolean;
}

/** Bahnkachel, 1 × 1, flach. */
const kachel = (): BufferGeometry => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** Zwei gerade Leisten oder ein Bogen mit innerer und äußerer Leiste (`seite` wie in `kurve`). */
function leisten(seite: -1 | 0 | 1): BufferGeometry {
  const p: number[] = [];
  const innen = 0.4;
  const dick = 0.08;
  const h = 0.1;
  // Ein Stück Leiste zwischen zwei Querschnitten: Oberseite, Außen- und Innenwand.
  const stueck = (a: number[], b: number[], c: number[], d: number[]): void => {
    const v = (q: number[], y: number): number[] => [q[0]!, y, q[1]!];
    const flaeche = (e: number[], f: number[], g: number[], i: number[]): void => void p.push(...e, ...f, ...g, ...e, ...g, ...i);
    flaeche(v(a, h), v(b, h), v(d, h), v(c, h));
    flaeche(v(a, 0), v(b, 0), v(b, h), v(a, h));
    flaeche(v(d, 0), v(c, 0), v(c, h), v(d, h));
  };
  if (seite === 0) {
    stueck([-0.5, innen + dick], [0.5, innen + dick], [-0.5, innen], [0.5, innen]);
    stueck([-0.5, -innen], [0.5, -innen], [-0.5, -innen - dick], [0.5, -innen - dick]);
  } else {
    const ecken = 4;
    for (const r of [0.5 + innen, 0.5 - innen - dick]) {
      for (let i = 0; i < ecken; i++) {
        const punkt = (n: number, radius: number): number[] => {
          const w = (n / ecken) * (Math.PI / 2);
          return [0.5 - radius * Math.cos(w), seite * (0.5 - radius * Math.sin(w))];
        };
        const [a, b, c, d] = [punkt(i, r + dick), punkt(i + 1, r + dick), punkt(i, r), punkt(i + 1, r)];
        if (seite > 0) stueck(c, d, a, b);
        else stueck(a, b, c, d);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.computeVertexNormals();
  return g;
}

/** Ware: unten etwas breiter, ohne Boden. */
function warenGeometrie(): BufferGeometry {
  const g = new BoxGeometry(0.44, 0.3, 0.44).translate(0, 0.15, 0).toNonIndexed();
  const p = g.getAttribute('position');
  const bleibt: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    if ([0, 1, 2].every((k) => p.getY(i + k) < 0.01)) continue;
    for (let k = 0; k < 3; k++) {
      const oben = p.getY(i + k) > 0.1 ? 0.78 : 1;
      bleibt.push(p.getX(i + k) * oben, p.getY(i + k), p.getZ(i + k) * oben);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(bleibt), 3));
  out.computeVertexNormals();
  g.dispose();
  return out;
}

const uhr = { value: 0 };

/** Bahnbelag: Pfeile in Laufrichtung, die mit der Uhr des Kerns wandern; in der mittleren Stufe dazu Punkte in der Farbe der Ware. */
function bahnStoff(): MeshLambertMaterial {
  // Näher am Auge als Fläche und Fernbild, sonst verschluckt sie der flache Blick in der Ferne.
  const stoff = new MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -12 });
  stoff.onBeforeCompile = (s) => {
    s.uniforms.uTakt = uhr;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aForm;\nattribute vec4 aZustand;\nvarying vec2 vOrt;\nvarying vec3 vForm;\nvarying vec4 vZustand;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = position.xz;\nvForm = aForm;\nvZustand = aZustand;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTakt;\nvarying vec2 vOrt;\nvarying vec3 vForm;\nvarying vec4 vZustand;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        // vForm: Kurve (-1, 0, 1), Felder je Takt, 1 = nah. vZustand: Farbe der Ware, dann 0 leer, 1 fließt, 2 steht.
        float seite = floor(vForm.x + 0.5);
        float weg = vOrt.x + 0.5;
        float quer = vOrt.y;
        if (seite != 0.0) {
          vec2 vom = vec2(0.5 - vOrt.x, 0.5 - vOrt.y * seite);
          quer = length(vom) - 0.5;
          weg = atan(vom.y, vom.x) / 1.5707963;
        }
        if (abs(quer) > 0.48) discard;
        float lauf = vZustand.a > 1.5 ? 0.0 : uTakt * vForm.y;
        vec3 belag = vForm.y > 0.15 ? vec3(0.32, 0.12, 0.07) : vec3(0.19, 0.13, 0.085);
        float pfeil = fract((weg - lauf) * 2.0 + abs(quer) * 1.2);
        float weich = fwidth(weg) * 3.0 + 0.02;
        float staerke = (1.0 - smoothstep(0.32 - weich, 0.32 + weich, abs(pfeil - 0.5) * 2.0)) * step(abs(quer), 0.34);
        vec3 farbe = mix(belag, belag * 2.1, staerke * clamp(1.0 - weich * 1.5, 0.25, 1.0));
        farbe = mix(farbe, vec3(0.36, 0.22, 0.11), smoothstep(0.38, 0.4, abs(quer)));
        if (vForm.z < 0.5 && vZustand.a > 0.5) {
          float r = length(vec2(fract(weg - lauf) - 0.5, quer));
          farbe = mix(farbe, vZustand.rgb, 1.0 - smoothstep(0.26, 0.26 + fwidth(quer) * 1.5, r));
        }
        diffuseColor.rgb = farbe;`,
      );
  };
  return stoff;
}

/** Fernbild der Fläche: Bahnen als Linien. Gebäude stehen darüber als Klötze. */
function maleFernbild(bau: Bau, tafel: HTMLCanvasElement): void {
  tafel.width = bau.breite * FERN_PX;
  tafel.height = bau.hoehe * FERN_PX;
  const c = tafel.getContext('2d')!;
  c.fillStyle = '#93ad68';
  c.fillRect(0, 0, tafel.width, tafel.height);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const mitte = (spur: number): [number, number] => [((spur >> 1) % bau.breite) + 0.5, Math.floor((spur >> 1) / bau.breite) + 0.5];
  for (const [breite, farbe] of [[0.95, '#a9875f'], [0.72, '#86695a']] as const) {
    c.strokeStyle = farbe;
    c.lineWidth = breite * FERN_PX;
    c.beginPath();
    for (const s of bau.straenge) {
      s.spuren.forEach((spur, i) => {
        const [x, y] = mitte(spur);
        if (i === 0) c.moveTo(x * FERN_PX, y * FERN_PX);
        c.lineTo(x * FERN_PX + 0.01, y * FERN_PX);
      });
    }
    c.stroke();
  }
}

interface Kachel {
  stueck: number;
  strang: number;
  matrix: Matrix4;
  form: -1 | 0 | 1;
  tempo: number;
}

export class FabrikSzene {
  readonly root = new Group();
  /** Stücke, die gerade nah sind: Nur für sie braucht es die einzelnen Waren. */
  nahe: number[] = [];
  zaehler = { nah: 0, mittel: 0, fern: 0, waren: 0 };

  private readonly weg: { dispose(): void }[] = [];
  private readonly boden: Mesh;
  private readonly fern: InstancedMesh;
  private readonly tafel = document.createElement('canvas');
  private readonly fernBild: CanvasTexture;
  private readonly waren: InstancedMesh;
  private readonly schatten: InstancedMesh;
  private readonly leisten: readonly InstancedMesh[];
  private readonly rand: InstancedMesh;
  private bahnen: InstancedMesh | null = null;
  private haeuser: BatchedMesh | null = null;
  private readonly hausStoff = this.halte(new MeshLambertMaterial({ vertexColors: true }));
  private readonly bahnStoff = this.halte(bahnStoff());
  private readonly kachelForm = this.halte(kachel());
  /** Geometrie im Sammelnetz je Gebäudeart und Stufe. */
  private hausForm = new Map<number, number>();
  private hausListe: { id: number; type: number; stueck: number }[] = [];

  private bau: Bau | null = null;
  private kacheln: Kachel[] = [];
  /** Gezeichnete Kacheln, in der Reihenfolge ihrer Instanzen. */
  private dranKacheln: Kachel[] = [];
  private stufen: (Stufe | null)[] = [];
  private puls: Puls | null = null;
  private dran: number[] = [];
  private readonly matrix = new Matrix4();
  private readonly frustum = new Frustum();
  private readonly kugel = new Sphere(new Vector3(), (STUECK * Math.SQRT2) / 2 + 1.5);
  private readonly punkt: [number, number, number] = [0, 0, 0];

  constructor(private readonly breite: number, private readonly hoehe: number) {
    const holz = this.halte(new MeshLambertMaterial({ color: '#8b5e34' }));
    // Fläche und Fernbild liegen knapp über dem Gelände; der Versatz in der Tiefe verhindert Flimmern in der Ferne.
    const flach = (extra: ConstructorParameters<typeof MeshLambertMaterial>[0]) => this.halte(new MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4, ...extra }));
    this.boden = new Mesh(this.halte(new PlaneGeometry(breite, hoehe).rotateX(-Math.PI / 2)), flach({ color: '#93ad68' }));
    this.boden.position.set(breite / 2, 0.03, hoehe / 2);
    this.root.add(this.boden);

    this.fernBild = this.halte(new CanvasTexture(this.tafel));
    this.fernBild.colorSpace = SRGBColorSpace;
    this.fernBild.flipY = false;
    this.fernBild.anisotropy = 4;
    const stuecke = Math.ceil(breite / STUECK) * Math.ceil(hoehe / STUECK);
    const fernStoff = flach({ map: this.fernBild, polygonOffsetUnits: -8 });
    fernStoff.onBeforeCompile = (s) => {
      // Der Ausschnitt folgt aus dem Ort auf der Fläche.
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (instanceMatrix * vec4(position, 1.0)).xz / vec2(${breite.toFixed(1)}, ${hoehe.toFixed(1)});`);
    };
    this.fern = this.instanzen(this.halte(new PlaneGeometry(STUECK, STUECK).rotateX(-Math.PI / 2)), fernStoff, stuecke);

    this.schatten = this.instanzen(this.kachelForm, this.halte(new MeshBasicMaterial({ color: '#1c2612', transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -8 })), 1200);
    this.leisten = ([-1, 0, 1] as const).map((seite) => this.instanzen(this.halte(leisten(seite)), holz, 3000));
    this.waren = this.instanzen(this.halte(warenGeometrie()), this.halte(new MeshLambertMaterial()), MAX_WAREN);
    this.waren.instanceMatrix.setUsage(DynamicDrawUsage);
    this.waren.setColorAt(0, FARBEN[0]!);
    this.waren.instanceColor!.setUsage(DynamicDrawUsage);

    // Niedriger Zaun aus vier Balken: zeigt, wo die Baufläche endet.
    this.rand = this.instanzen(this.halte(new BoxGeometry(1, 0.3, 0.3)), holz, 4);
    [[breite / 2, 0, breite, 1], [breite / 2, hoehe, breite, 1], [0, hoehe / 2, 1, hoehe], [breite, hoehe / 2, 1, hoehe]].forEach(([x, z, b, t], i) => {
      this.rand.setMatrixAt(i, this.matrix.makeScale(b! === 1 ? 0.3 : b!, 1, t! === 1 ? 1 : t! / 0.3).setPosition(x!, 0.15, z!));
    });
    this.rand.count = 4;
  }

  private halte<T extends { dispose(): void }>(ding: T): T {
    this.weg.push(ding);
    return ding;
  }

  private instanzen(form: BufferGeometry, stoff: MeshLambertMaterial | MeshBasicMaterial, anzahl: number): InstancedMesh {
    const netz = this.halte(new InstancedMesh(form, stoff, anzahl));
    netz.frustumCulled = false;
    netz.count = 0;
    this.root.add(netz);
    return netz;
  }

  setzeBau(bau: Bau): void {
    if (bau === this.bau) return;
    this.bau = bau;
    this.puls = null;
    const { breite } = bau;
    const spalten = Math.ceil(breite / STUECK);
    const stueck = (feld: number): number => Math.floor(Math.floor(feld / breite) / STUECK) * spalten + Math.floor((feld % breite) / STUECK);

    this.kacheln = [];
    bau.straenge.forEach((s, strang) => {
      let rein = s.eintritt;
      for (const spur of s.spuren) {
        const wert = bau.spuren[spur]!;
        const raus = laneDir(wert);
        const feld = spur >> 1;
        const matrix = new Matrix4().makeRotationY((-raus * Math.PI) / 2).setPosition((feld % breite) + 0.5, spur & 1 ? BRUECKE_Y : BAHN_Y - 0.04, Math.floor(feld / breite) + 0.5);
        this.kacheln.push({ stueck: stueck(feld), strang, matrix, form: kurve(rein, raus), tempo: laneTier(wert) === 2 ? 0.2 : 0.1 });
        rein = raus;
      }
    });
    if (this.bahnen) {
      this.root.remove(this.bahnen);
      this.bahnen.geometry.dispose();
      this.bahnen.dispose();
    }
    const n = Math.max(1, this.kacheln.length);
    // Eigene Form je Bau: Beim Wegwerfen verschwinden ihre Puffer, geteilte fehlten dann den anderen Netzen.
    const form = kachel();
    form.setAttribute('aForm', new InstancedBufferAttribute(new Float32Array(n * 3), 3));
    form.setAttribute('aZustand', new InstancedBufferAttribute(new Float32Array(n * 4), 4));
    this.bahnen = new InstancedMesh(form, this.bahnStoff, n);
    this.bahnen.frustumCulled = false;
    this.bahnen.count = 0;
    this.root.add(this.bahnen);

    this.baueHaeuser(bau, stueck);
    maleFernbild(bau, this.tafel);
    this.fernBild.dispose();
    this.fernBild.needsUpdate = true;
    this.stufen = new Array<Stufe | null>(spalten * Math.ceil(bau.hoehe / STUECK)).fill(null);
  }

  private baueHaeuser(bau: Bau, stueck: (feld: number) => number): void {
    if (this.haeuser) {
      this.root.remove(this.haeuser);
      this.haeuser.dispose();
    }
    this.hausListe = [];
    this.schatten.count = 0;
    this.haeuser = null;
    if (bau.gebaeude.length === 0) return;
    const arten = [...new Set(bau.gebaeude.map((b) => b.type))];
    const formen = arten.flatMap((type) => ([0, 1, 2] as const).map((stufe) => ({ type, stufe, form: hausGeometrie(type, stufe) })));
    const ecken = formen.reduce((summe, f) => summe + f.form.getAttribute('position').count, 0);
    const netz = new BatchedMesh(bau.gebaeude.length, ecken, 0, this.hausStoff);
    netz.sortObjects = false;
    netz.frustumCulled = false;
    this.hausForm = new Map(formen.map((f) => [f.type * 3 + f.stufe, netz.addGeometry(f.form)]));
    for (const f of formen) f.form.dispose();
    bau.gebaeude.forEach((b, i) => {
      const { width, height } = BUILDINGS[b.type]!;
      const x = (b.at % bau.breite) + width / 2;
      const z = Math.floor(b.at / bau.breite) + height / 2;
      const id = netz.addInstance(this.hausForm.get(b.type * 3 + 2)!);
      netz.setMatrixAt(id, this.matrix.makeTranslation(x, 0.04, z));
      this.hausListe.push({ id, type: b.type, stueck: stueck(b.at) });
      if (i < 1200) this.schatten.setMatrixAt(this.schatten.count++, this.matrix.makeScale(width * 1.18, 1, height * 1.18).setPosition(x + 0.16, 0.05, z + 0.16));
    });
    this.schatten.instanceMatrix.needsUpdate = true;
    this.haeuser = netz;
    this.root.add(netz);
  }

  /** Einmal je Bild. `takt` ist die Bilduhr des Werks, `ruhig` hält die Muster an. */
  zeige(camera: PerspectiveCamera, bildhoehe: number, takt: number, lauf: Lauf | null, puls: Puls | null, wahl: SzeneWahl, ruhig: boolean): void {
    if (!this.bau) return;
    // Beide Bahnarten wiederholen sich nach 10 Takten; so bleibt die Zahl im Shader klein.
    uhr.value = ruhig ? 0 : takt % 10;
    if (this.teileEin(camera, bildhoehe)) this.setzeKacheln(wahl);
    if (puls && puls !== this.puls && puls.fassung === this.bau.fassung) {
      const alt = this.puls;
      this.puls = puls;
      if (!alt || alt.straenge.some((v, i) => v !== puls.straenge[i])) this.faerbe();
    }
    this.legeWaren(lauf, takt, wahl);
  }

  /** Stufe je Stück und was im Bild ist; `true`, wenn sich etwas geändert hat. */
  private teileEin(camera: PerspectiveCamera, bildhoehe: number): boolean {
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const spalten = Math.ceil(this.breite / STUECK);
    const { x: ox, y: oy, z: oz } = this.root.position;
    const dran: number[] = [];
    let anders = false;
    this.stufen.forEach((bisher, i) => {
      this.kugel.center.set(ox + ((i % spalten) + 0.5) * STUECK, oy + 0.6, oz + (Math.floor(i / spalten) + 0.5) * STUECK);
      // Der nächste Punkt des Stücks zählt, nicht seine Mitte: sonst bliebe der Rand vor den Füßen grob.
      const abstand = Math.hypot(
        Math.max(0, Math.abs(camera.position.x - this.kugel.center.x) - STUECK / 2),
        camera.position.y - this.kugel.center.y,
        Math.max(0, Math.abs(camera.position.z - this.kugel.center.z) - STUECK / 2),
      );
      const stufe = stufeFuer(pxJeFeld(abstand, bildhoehe, camera.fov), bisher);
      if (stufe !== bisher) {
        this.stufen[i] = stufe;
        anders = true;
      }
      if (this.frustum.intersectsSphere(this.kugel)) dran.push(i);
    });
    if (dran.length !== this.dran.length || dran.some((s, i) => s !== this.dran[i])) anders = true;
    this.dran = dran;
    return anders;
  }

  private setzeKacheln(wahl: SzeneWahl): void {
    const dran = new Set(this.dran);
    this.nahe = this.dran.filter((s) => this.stufen[s] === 0);
    const bahnen = this.bahnen!;
    const form = bahnen.geometry.getAttribute('aForm') as InstancedBufferAttribute;
    for (const l of this.leisten) l.count = 0;
    let n = 0;
    this.dranKacheln = [];
    for (const k of this.kacheln) {
      const stufe = this.stufen[k.stueck]!;
      if (stufe === 2 || !dran.has(k.stueck)) continue;
      bahnen.setMatrixAt(n, k.matrix);
      form.setXYZ(n, k.form, k.tempo, stufe === 0 ? 1 : 0);
      this.dranKacheln.push(k);
      n++;
      if (stufe !== 0 || !wahl.leisten) continue;
      const leiste = this.leisten[k.form + 1]!;
      if (leiste.count < leiste.instanceMatrix.count) leiste.setMatrixAt(leiste.count++, k.matrix);
    }
    bahnen.count = n;
    bahnen.instanceMatrix.needsUpdate = true;
    form.needsUpdate = true;
    for (const l of this.leisten) l.instanceMatrix.needsUpdate = true;
    this.faerbe();

    const spalten = Math.ceil(this.breite / STUECK);
    this.fern.count = 0;
    for (const s of this.dran) {
      if (this.stufen[s] !== 2) continue;
      this.fern.setMatrixAt(this.fern.count++, this.matrix.makeTranslation(((s % spalten) + 0.5) * STUECK, 0.06, (Math.floor(s / spalten) + 0.5) * STUECK));
    }
    this.fern.instanceMatrix.needsUpdate = true;

    for (const h of this.hausListe) {
      this.haeuser!.setVisibleAt(h.id, dran.has(h.stueck));
      this.haeuser!.setGeometryIdAt(h.id, this.hausForm.get(h.type * 3 + this.stufen[h.stueck]!)!);
    }
    const zahl = (stufe: Stufe): number => this.dran.filter((s) => this.stufen[s] === stufe).length;
    this.zaehler = { ...this.zaehler, nah: zahl(0), mittel: zahl(1), fern: zahl(2) };
  }

  /** Farbe und Zustand je Bahnfeld: was vorn auf dem Strang liegt und ob es fließt. */
  private faerbe(): void {
    const zustand = this.bahnen!.geometry.getAttribute('aZustand') as InstancedBufferAttribute;
    this.dranKacheln.forEach((k, i) => {
      const wert = this.puls?.straenge[k.strang] ?? 0;
      const ware = (wert & (STAU - 1)) - 1;
      const f = FARBEN[Math.max(0, ware)]!;
      zustand.setXYZW(i, f.r, f.g, f.b, ware < 0 ? 0 : wert & STAU ? 2 : 1);
    });
    zustand.needsUpdate = true;
  }

  private legeWaren(lauf: Lauf | null, takt: number, wahl: SzeneWahl): void {
    const { waren, bau, punkt, matrix } = this;
    let n = 0;
    if (lauf && bau && this.nahe.length > 0 && lauf.fassung === bau.fassung) {
      const seit = takt - lauf.takt;
      const grenze = Math.min(MAX_WAREN, wahl.waren);
      const { zeilen } = lauf;
      for (let i = 0; i < zeilen.length && n < grenze; ) {
        const s = bau.straenge[zeilen[i]!]!;
        const anzahl = zeilen[i + 1]!;
        const austritt = zeilen[i + 2]! + seit;
        i += 3;
        for (let j = 0; j < anzahl && n < grenze; j++) {
          const wert = zeilen[i + j]!;
          punktAufStrang(s, bau.spuren, bau.breite, wegDerWare(s.spuren.length, s.taktJeFeld, j, Math.floor(wert / 256) + seit, austritt), punkt);
          waren.setMatrixAt(n, matrix.makeTranslation(punkt[0], punkt[1], punkt[2]));
          waren.setColorAt(n, FARBEN[wert % 256]!);
          n++;
        }
        i += anzahl;
      }
    }
    waren.count = n;
    this.zaehler.waren = n;
    if (n === 0) return;
    // Nur hochladen, was belegt ist.
    for (const [a, je] of [[waren.instanceMatrix, 16], [waren.instanceColor!, 3]] as const) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * je);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    this.bahnen?.geometry.dispose();
    this.bahnen?.dispose();
    this.haeuser?.dispose();
    for (const d of this.weg) d.dispose();
  }
}
