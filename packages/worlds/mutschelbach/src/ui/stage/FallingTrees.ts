import type { SpeciesId, Stage } from '@brett-und-blatt/gelaende';
import { InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, MeshStandardMaterial, type BufferGeometry, type Group } from 'three';
import { kenneyPartGeometry, placementMatrix } from '@brett-und-blatt/kenney3d';
import { geteilteForm } from '../../baum/form';
import { baumArt, einpassen, laubFarbe } from '../../baum/kenney';
import { NEUE_BAEUME } from '../../baum/wahl';
import { sparGeraet } from '@brett-und-blatt/welt3d/grafik';
import { treePlace } from '../../forst';
import type { Krone } from '../../trauf';
import type { WildStand } from '../../wildwald';
import { FORST_NAH } from '../Forst';
import { baumStoff, buchenForm, fichtenForm, kronenFarbe, laubJetzt, stelleKrone } from '../Trauf';

/** So lange kippt ein Baum, bleibt liegen und verschwindet dann (Sekunden). */
const FALL_S = 1.3;
const LIE_S = 1.1;
const FADE_S = 0.4;

interface Falling {
  mesh: InstancedMesh;
  /** Form und Stoff gehören nur diesem Baum. */
  own?: boolean;
  /** Der stehende Baum. */
  standing: Matrix4;
  base: Vector3;
  axis: Vector3;
  /** Winkel, in dem er auf dem Hang liegt. */
  down: number;
  /** Wo die Krone aufschlägt. */
  lands: [number, number, number];
  age: number;
  landed: boolean;
}

/** Gefällte Bäume, die gerade umfallen; der Wald selbst zeigt dort schon den Stumpf. */
export class FallingTrees {
  private readonly falling: Falling[] = [];
  private gone = false;
  private kit: { shapes: Record<SpeciesId, BufferGeometry>; material: MeshStandardMaterial; leaves: ReturnType<typeof laubJetzt> } | null = null;

  constructor(private readonly parent: Group, private readonly height: (x: number, z: number) => number, private readonly onLand: (at: [number, number, number]) => void) {}

  /** Fällt weg von `from`, damit er nie auf der Figur landet. */
  add(tree: { i: number; j: number; species: SpeciesId; stage: Stage }, from: { x: number; z: number }): void {
    const place = treePlace(tree);
    this.addCrown({ ...place, nadel: tree.species === 2 }, place.dreh, from);
  }

  /** Ein Baum draußen in der Welt: eine Krone vom Albtrauf oder ein Kenney-Teil. */
  addWild({ x, z, y, r, krone, part }: WildStand, from: { x: number; z: number }): void {
    if (krone) return this.addCrown(krone, 0, from);
    const art = NEUE_BAEUME ? baumArt(part!) : null;
    if (art) {
      // Fällt in derselben Comic-Form, in der er stand.
      const { material } = this.bausatz();
      const mesh = new InstancedMesh(geteilteForm(art, 'mittel', sparGeraet() ? 'spar' : 'normal'), material, 1);
      mesh.setColorAt(0, laubFarbe(part!, art));
      return this.start(mesh, placementMatrix(part!).multiply(einpassen(part!, art)), { x, z, ground: y, tall: r * 2.2 }, from);
    }
    void kenneyPartGeometry(part!).then((shape) => {
      if (!shape || this.gone) return;
      const mesh = new InstancedMesh(shape, new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 1);
      this.start(mesh, new Matrix4().makeTranslation(x, y, z), { x, z, ground: y, tall: r * 2.2 }, from, true);
    });
  }

  private bausatz() {
    return (this.kit ??= { shapes: { 1: buchenForm(), 2: fichtenForm() }, material: baumStoff(FORST_NAH, { muster: !sparGeraet() }), leaves: laubJetzt() });
  }

  private addCrown(place: Pick<Krone, 'x' | 'z' | 'r' | 'nadel' | 'farbe'>, turn: number, from: { x: number; z: number }): void {
    const { shapes, material, leaves } = this.bausatz();
    const ground = this.height(place.x, place.z);
    const o = new Object3D();
    stelleKrone(o, place, ground, turn, leaves);
    const mesh = new InstancedMesh(shapes[place.nadel ? 2 : 1], material, 1);
    mesh.setColorAt(0, kronenFarbe(place, leaves));
    this.start(mesh, o.matrix.clone(), { x: place.x, z: place.z, ground, tall: place.r * 2.2 }, from);
  }

  private start(mesh: InstancedMesh, standing: Matrix4, place: { x: number; z: number; ground: number; tall: number }, from: { x: number; z: number }, own = false): void {
    const { ground, tall } = place;
    const away = Math.atan2(place.x - from.x, place.z - from.z);
    const [dx, dz] = [Math.sin(away), Math.cos(away)];
    const [x, z] = [place.x + dx * tall, place.z + dz * tall];
    mesh.setMatrixAt(0, standing);
    mesh.frustumCulled = false;
    mesh.name = 'fallender-baum';
    this.parent.add(mesh);
    this.falling.push({
      mesh, own, standing, base: new Vector3(place.x, ground, place.z), axis: new Vector3(dz, 0, -dx),
      down: Math.PI / 2 - Math.atan2(this.height(x, z) - ground, tall), lands: [x, this.height(x, z) + 0.3, z], age: 0, landed: false,
    });
  }

  step(dt: number): void {
    for (const f of [...this.falling]) {
      f.age += dt;
      const t = Math.min(1, f.age / FALL_S);
      const left = 1 - Math.max(0, f.age - FALL_S - LIE_S) / FADE_S;
      if (t === 1 && !f.landed) {
        f.landed = true;
        this.onLand(f.lands);
      }
      if (left <= 0) {
        this.remove(f);
        continue;
      }
      const turn = new Matrix4().compose(f.base, new Quaternion().setFromAxisAngle(f.axis, f.down * t ** 2.4), new Vector3(left, left, left));
      f.mesh.setMatrixAt(0, turn.multiply(new Matrix4().makeTranslation(f.base.clone().negate())).multiply(f.standing));
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private remove(f: Falling): void {
    f.mesh.removeFromParent();
    f.mesh.dispose();
    if (f.own) {
      f.mesh.geometry.dispose();
      (f.mesh.material as MeshStandardMaterial).dispose();
    }
    this.falling.splice(this.falling.indexOf(f), 1);
  }

  dispose(): void {
    this.gone = true;
    for (const f of [...this.falling]) this.remove(f);
    for (const shape of Object.values(this.kit?.shapes ?? {})) shape.dispose();
    this.kit?.material.dispose();
    this.kit = null;
  }
}
