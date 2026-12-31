import { Object3D, type Scene } from 'three';

/**
 * Sparsames Nachführen der Weltmatrizen (#2945). three rechnet jedes Bild jede Matrix neu, sobald die
 * Szene oder eine Gruppe ihre eigene Matrix selbst nachführt: Das zwingt alles darunter zum
 * Nachrechnen, auch wenn sich nichts bewegt hat. Hier wird nur gerechnet, wo sich Lage, Drehung,
 * Größe oder Elternteil seit dem letzten Bild wirklich geändert haben.
 */

/** Stand eines selbst nachgeführten Objekts beim letzten Durchgang. */
type MitStand = Object3D & {
  bubParent?: Object3D | null;
  /** Lage, Drehung und Größe; `null` bei Objekten, deren Matrix fest steht. */
  bubWerte?: Float64Array | null;
};

const DREI = Object3D.prototype.updateMatrixWorld;

/** Hat sich das Objekt bewegt? Merkt sich dabei den neuen Stand und rechnet bei Bedarf seine Matrix. */
function bewegt(o: MitStand): boolean {
  const neu = o.bubParent !== o.parent;
  if (neu) o.bubParent = o.parent;
  // Feste Matrizen meldet wie bei three nur `matrixWorldNeedsUpdate` (setzt `updateMatrix`).
  if (!o.matrixAutoUpdate) return neu;
  const p = o.position, q = o.quaternion, s = o.scale;
  let w = o.bubWerte;
  if (!w) w = o.bubWerte = new Float64Array(10).fill(NaN);
  else if (
    !neu && o.pivot === null &&
    w[0] === p.x && w[1] === p.y && w[2] === p.z &&
    w[3] === q.x && w[4] === q.y && w[5] === q.z && w[6] === q.w &&
    w[7] === s.x && w[8] === s.y && w[9] === s.z
  ) return false;
  w[0] = p.x; w[1] = p.y; w[2] = p.z;
  w[3] = q.x; w[4] = q.y; w[5] = q.z; w[6] = q.w;
  w[7] = s.x; w[8] = s.y; w[9] = s.z;
  o.updateMatrix();
  // Die Matrix ist eben gerechnet, das Weiterreichen übernimmt der Aufrufer.
  o.matrixWorldNeedsUpdate = false;
  return true;
}

function gehe(o: Object3D, zwang: boolean): void {
  // Kameras, Figurennetze und andere mit eigener Regel rechnen ihren Teilbaum selbst wie bisher.
  if (o.updateMatrixWorld !== DREI) {
    o.updateMatrixWorld(zwang);
    return;
  }
  fuehreNach(o, zwang);
}

function fuehreNach(o: Object3D, zwang: boolean): void {
  if (bewegt(o) || o.matrixWorldNeedsUpdate || zwang) {
    if (o.matrixWorldAutoUpdate) {
      if (o.parent === null) o.matrixWorld.copy(o.matrix);
      else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    zwang = true;
  }
  const kinder = o.children;
  for (let i = 0; i < kinder.length; i++) gehe(kinder[i]!, zwang);
}

/** Schaltet für diese Szene das sparsame Nachführen ein; die Rückgabe schaltet es wieder ab. */
export function sparsameMatrizen(scene: Scene): () => void {
  scene.updateMatrixWorld = (force?: boolean) => fuehreNach(scene, force === true);
  return () => {
    delete (scene as { updateMatrixWorld?: unknown }).updateMatrixWorld;
  };
}
