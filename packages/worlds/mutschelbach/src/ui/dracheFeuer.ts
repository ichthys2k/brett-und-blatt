/*
 * Der Feuerstoß des Drachen: viele leuchtende Ballen, die aus dem Maul schießen, anschwellen und von weißgelb über
 * orange nach dunkelrot verglühen. Nur zum Ansehen, ohne Wirkung im Spiel.
 */
import { AdditiveBlending, Color, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';

/** Ballen gleichzeitig; schlichte Grafik zeigt ein Drittel. */
const MENGE = 420;
const FARBEN = ['#ffd35a', '#ff7a0c', '#e22d00', '#4a0800'].map((f) => new Color(f));

interface Ballen {
  alter: number;
  dauer: number;
  pos: Vector3;
  v: Vector3;
  groesse: number;
}

export class DracheFeuer {
  readonly netz: InstancedMesh;
  private readonly ballen: Ballen[];
  private readonly form = new Object3D();
  private readonly farbe = new Color();
  private naechster = 0;
  private rest = 0;

  constructor(private readonly schlicht: boolean) {
    const menge = schlicht ? MENGE / 3 : MENGE;
    this.netz = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false, blending: AdditiveBlending, toneMapped: false }), menge);
    this.netz.frustumCulled = false;
    this.netz.visible = false;
    this.ballen = Array.from({ length: menge }, () => ({ alter: 1, dauer: 0, pos: new Vector3(), v: new Vector3(), groesse: 0 }));
    for (let i = 0; i < menge; i += 1) this.netz.setColorAt(i, this.farbe.set(0));
  }

  /** Speit für die Zeit `dt` aus dem Maul in Richtung `dir` (Länge 1); `mit` ist die Eigengeschwindigkeit des Drachen. */
  speie(maul: Vector3, dir: Vector3, mit: Vector3, dt: number): void {
    this.rest += dt * (this.schlicht ? 130 : 400);
    for (; this.rest >= 1; this.rest -= 1) {
      const b = this.ballen[this.naechster]!;
      this.naechster = (this.naechster + 1) % this.ballen.length;
      b.alter = 0;
      b.dauer = 0.45 + Math.random() * 0.35;
      b.groesse = 0.7 + Math.random() * 0.9;
      // Über das Bild verteilt starten, sonst entstehen Perlenschnüre.
      b.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(11).addScaledVector(dir, 30 + Math.random() * 10).add(mit);
      b.pos.copy(maul).addScaledVector(b.v, Math.random() * dt);
    }
  }

  schritt(dt: number): void {
    let lebt = false;
    this.ballen.forEach((b, i) => {
      const k = b.dauer ? b.alter / b.dauer : 1;
      if (k >= 1) {
        this.form.scale.setScalar(0);
      } else {
        lebt = true;
        b.alter += dt;
        b.v.multiplyScalar(Math.exp(-dt * 1.3));
        b.v.y += dt * 5;
        b.pos.addScaledVector(b.v, dt);
        this.form.position.copy(b.pos);
        this.form.scale.setScalar(b.groesse * (0.12 + 1.7 * k));
        const s = Math.min(2.999, k * 3);
        const n = Math.floor(s);
        this.netz.setColorAt(i, this.farbe.lerpColors(FARBEN[n]!, FARBEN[n + 1]!, s - n).multiplyScalar(1 - k * k));
      }
      this.form.updateMatrix();
      this.netz.setMatrixAt(i, this.form.matrix);
    });
    this.netz.visible = lebt;
    this.netz.instanceMatrix.needsUpdate = true;
    this.netz.instanceColor!.needsUpdate = true;
  }

  entsorgen(): void {
    this.netz.geometry.dispose();
    (this.netz.material as MeshBasicMaterial).dispose();
    this.netz.dispose();
  }
}
