import type { SpeciesId, Stage } from '@brett-und-blatt/gelaende';
import { InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry, type Group, type MeshStandardMaterial } from 'three';
import { treePlace } from '../../forst';
import { FORST_NAH } from '../Forst';
import { baumStoff, buchenForm, fichtenForm, kronenFarbe, laubJetzt, stelleKrone } from '../Trauf';

/** So lange kippt ein Baum, bleibt liegen und verschwindet dann (Sekunden). */
const FALL_S = 1.3;
const LIE_S = 1.1;
const FADE_S = 0.4;

interface Falling {
  mesh: InstancedMesh;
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
  private kit: { shapes: Record<SpeciesId, BufferGeometry>; material: MeshStandardMaterial; leaves: ReturnType<typeof laubJetzt> } | null = null;

  constructor(private readonly parent: Group, private readonly height: (x: number, z: number) => number, private readonly onLand: (at: [number, number, number]) => void) {}

  /** Fällt weg von `from`, damit er nie auf der Figur landet. */
  add(tree: { i: number; j: number; species: SpeciesId; stage: Stage }, from: { x: number; z: number }): void {
    this.kit ??= { shapes: { 1: buchenForm(), 2: fichtenForm() }, material: baumStoff(FORST_NAH), leaves: laubJetzt() };
    const { shapes, material, leaves } = this.kit;
    const place = treePlace(tree);
    const crown = { ...place, nadel: tree.species === 2 };
    const ground = this.height(place.x, place.z);
    const o = new Object3D();
    stelleKrone(o, crown, ground, place.dreh, leaves);
    const away = Math.atan2(place.x - from.x, place.z - from.z);
    const [dx, dz] = [Math.sin(away), Math.cos(away)];
    const tall = place.r * 2.2;
    const [x, z] = [place.x + dx * tall, place.z + dz * tall];
    const mesh = new InstancedMesh(shapes[tree.species], material, 1);
    mesh.setMatrixAt(0, o.matrix);
    mesh.setColorAt(0, kronenFarbe(crown, leaves));
    mesh.frustumCulled = false;
    mesh.name = 'fallender-baum';
    this.parent.add(mesh);
    this.falling.push({
      mesh, standing: o.matrix.clone(), base: new Vector3(place.x, ground, place.z), axis: new Vector3(dz, 0, -dx),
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
    this.falling.splice(this.falling.indexOf(f), 1);
  }

  dispose(): void {
    for (const f of [...this.falling]) this.remove(f);
    for (const shape of Object.values(this.kit?.shapes ?? {})) shape.dispose();
    this.kit?.material.dispose();
    this.kit = null;
  }
}
