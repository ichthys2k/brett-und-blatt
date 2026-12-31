/** Geländeaufträge im Bild: rot abtragen, blau aufschütten, dunkles Kreuz = geht nicht. Zwei Zeichenaufrufe. */
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, InstancedMesh, MeshBasicMaterial, Object3D } from 'three';
import type { PlanMark } from '../planMarks';

/** Mehr zeigt das Bild nicht; die Zahlen im Fenster zählen trotzdem alles. */
const MAX_MARKS = 8192;
const COLORS = { cut: new Color('#e0432f'), fill: new Color('#2f7fe0'), blocked: new Color('#2a2a2a') };

export function OrderLayer({ marks }: { marks: readonly PlanMark[] }) {
  const flat = useRef<InstancedMesh>(null);
  const cross = useRef<InstancedMesh>(null);
  const parts = useMemo(() => ({
    square: new BoxGeometry(0.7, 0.08, 0.7),
    bar: new BoxGeometry(1.4, 0.1, 0.22),
    material: new MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }),
  }), []);
  useEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts]);
  useEffect(() => {
    const at = new Object3D();
    let squares = 0;
    let bars = 0;
    for (const mark of marks.slice(0, MAX_MARKS)) {
      at.position.set(mark.x, mark.y, mark.z);
      if (mark.kind === 'blocked') {
        for (const turn of [Math.PI / 4, -Math.PI / 4]) {
          at.rotation.y = turn;
          at.updateMatrix();
          cross.current!.setMatrixAt(bars, at.matrix);
          cross.current!.setColorAt(bars++, COLORS.blocked);
        }
      } else {
        at.rotation.y = 0;
        at.updateMatrix();
        flat.current!.setMatrixAt(squares, at.matrix);
        flat.current!.setColorAt(squares++, COLORS[mark.kind]);
      }
    }
    for (const [mesh, count] of [[flat.current!, squares], [cross.current!, bars]] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [marks]);
  return (
    <>
      <instancedMesh ref={flat} args={[parts.square, parts.material, MAX_MARKS]} frustumCulled={false} count={0} />
      <instancedMesh ref={cross} args={[parts.bar, parts.material, 2 * MAX_MARKS]} frustumCulled={false} count={0} />
    </>
  );
}
