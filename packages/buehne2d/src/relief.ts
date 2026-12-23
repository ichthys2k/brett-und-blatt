/**
 * 3D-Fassung der gezeichneten Stile: Jede Fläche der Zeichnung wird ein Stück tief ausgestanzt, spätere liegen weiter
 * vorn, Striche oben auf. Kopf und beweglicher Arm bleiben eigene Gruppen, damit dieselben Stellungen greifen.
 */
import { BufferGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { SVGLoader, type StrokeStyle } from 'three/examples/jsm/loaders/SVGLoader.js';

/** Zeichnungseinheiten je Raumeinheit, Mitte und Boden wie in `svg.ts`. */
const UNIT = 1 / 66;
const CENTER = 101;
const FLOOR = 228;
const DEPTH = 9;
const STEP = 0.5;
/** Drehpunkte wie im CSS der Papierfiguren. */
const HEAD: [number, number] = [101, 130];
const ARM: [number, number] = [135, 148];

export function relief(content: string, root: Group): { head: Group; arm: Group; yaw: number } {
  const part = ([x, y]: [number, number]) => {
    const pivot = new Group();
    pivot.position.set((x - CENTER) * UNIT, (FLOOR - y) * UNIT, 0);
    const sheet = new Group();
    // Die Zeichnung zählt y nach unten; die Spiegelung erkennt three an der Matrix und dreht die Flächen mit.
    sheet.scale.set(UNIT, -UNIT, UNIT);
    sheet.position.set(-x * UNIT, y * UNIT, 0);
    pivot.add(sheet);
    root.add(pivot);
    return { pivot, sheet };
  };
  const body = part([CENTER, FLOOR]);
  const head = part(HEAD);
  const arm = part(ARM);

  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`);
  data.paths.forEach((path, index) => {
    const { style, node } = path.userData as { style: StrokeStyle & { fill?: string; stroke?: string; opacity?: number; fillOpacity?: number }; node: Element };
    let sheet = body.sheet;
    for (let element: Element | null = node; element; element = element.parentNode as Element | null) {
      const name = element.getAttribute?.('class') ?? '';
      if (name === 'bn2-head') sheet = head.sheet;
      else if (name === 'bn2-arm-v') sheet = arm.sheet;
    }
    const z = index * STEP;
    const add = (geometry: BufferGeometry, color: string, position: number) => {
      const opacity = (style.opacity ?? 1) * (style.fillOpacity ?? 1);
      const mesh = new Mesh(geometry, new MeshLambertMaterial({ color, side: DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
      mesh.position.z = position;
      sheet.add(mesh);
    };
    const filled = style.fill && style.fill !== 'none';
    if (filled) for (const shape of SVGLoader.createShapes(path)) add(new ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false, curveSegments: 6 }), style.fill!, z);
    if (style.stroke && style.stroke !== 'none') {
      for (const sub of path.subPaths) {
        const geometry = SVGLoader.pointsToStroke(sub.getPoints(6), style);
        if (!geometry) continue;
        const flat = geometry as BufferGeometry;
        flat.computeVertexNormals();
        add(flat, style.stroke, z + DEPTH + STEP * 0.6);
      }
    }
  });
  return { head: head.pivot, arm: arm.pivot, yaw: 0.28 };
}
