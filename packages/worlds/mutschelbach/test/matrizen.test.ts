import { Bone, Group, Mesh, PerspectiveCamera, Scene, Skeleton, SkinnedMesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { sparsameMatrizen } from '../src/ui/matrizen';

/** Baum aus Gruppen, Netzen, eingefrorenen Teilen, Kamera und Skelett. */
function baue() {
  const scene = new Scene();
  const stadt = new Group();
  const haus = new Group();
  const fest = new Mesh();
  fest.position.set(1, 2, 3);
  fest.matrixAutoUpdate = false;
  fest.updateMatrix();
  const rad = new Mesh();
  rad.position.set(0, 1, 0);
  const knochen = new Bone();
  const figur = new SkinnedMesh();
  figur.add(knochen);
  figur.bind(new Skeleton([knochen]));
  const kamera = new PerspectiveCamera();
  haus.add(fest, rad, kamera);
  stadt.add(haus, figur);
  scene.add(stadt);
  return { scene, stadt, haus, fest, rad, figur, kamera, knochen };
}

type Baum = ReturnType<typeof baue>;

const alle = (s: Scene): number[] => {
  const werte: number[] = [];
  s.traverse((o: Object3D) => werte.push(...o.matrixWorld.elements));
  return werte;
};

const schritte: ((b: Baum) => void)[] = [
  () => {},
  (b) => b.rad.position.set(4, 1, 0),
  (b) => b.stadt.position.set(10, 0, 0),
  () => {},
  (b) => b.haus.rotation.set(0, 1, 0),
  (b) => b.kamera.position.set(0, 2, 5),
  (b) => b.knochen.position.set(0, 0.5, 0),
  (b) => {
    b.fest.position.set(7, 7, 7);
    b.fest.updateMatrix();
  },
  (b) => b.scene.add(b.rad),
  (b) => b.haus.add(b.fest),
  (b) => {
    const spaet = new Mesh();
    spaet.position.set(1, 1, 1);
    b.haus.add(spaet);
  },
  (b) => {
    // Jemand fragt zwischendurch nach der Weltposition und rechnet dabei schon nach.
    b.stadt.position.set(-3, 0, 2);
    b.stadt.updateWorldMatrix(true, false);
  },
  (b) => b.haus.scale.set(2, 2, 2),
];

describe('sparsame Weltmatrizen', () => {
  it('rechnet nach jeder Änderung dasselbe wie three', () => {
    const drei = baue();
    const sparsam = baue();
    sparsameMatrizen(sparsam.scene);
    schritte.forEach((schritt, i) => {
      schritt(drei);
      schritt(sparsam);
      drei.scene.updateMatrixWorld();
      sparsam.scene.updateMatrixWorld();
      expect(alle(sparsam.scene), `Schritt ${i}`).toEqual(alle(drei.scene));
    });
  });

  it('lässt ruhende Teile in Ruhe und lässt sich abschalten', () => {
    const b = baue();
    const ab = sparsameMatrizen(b.scene);
    b.scene.updateMatrixWorld();
    let gerechnet = 0;
    b.rad.matrixWorld.multiplyMatrices = () => {
      gerechnet++;
      return b.rad.matrixWorld;
    };
    b.scene.updateMatrixWorld();
    expect(gerechnet).toBe(0);
    ab();
    b.scene.updateMatrixWorld();
    expect(gerechnet).toBe(1);
  });
});
