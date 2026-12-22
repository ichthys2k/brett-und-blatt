import { buildInstancedGroup, loadKenneyModel } from '@brett-und-blatt/kenney3d';
import { AmbientLight, Box3, DirectionalLight, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';

/*
 * Vorschaubilder der Palette (Welt-Editor, 22.12.2026): Jedes Kenney-Teil wird einmal in einem kleinen, verdeckten Zeichner als Bild
 * gerendert (schräg von oben, durchsichtiger Grund) und als Datenadresse gemerkt. Die Teile teilen Geometrie und Material mit der großen
 * Szene; gezeichnet wird eins nach dem anderen, damit die Fläche nicht stockt.
 */

const GROESSE = 112;
const bilder = new Map<string, Promise<string | null>>();
let kette: Promise<unknown> = Promise.resolve();
let zeichner: { renderer: WebGLRenderer; scene: Scene; camera: OrthographicCamera } | null = null;
let kaputt = false;

function bereit() {
  if (zeichner || kaputt) return zeichner;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = GROESSE;
    canvas.height = GROESSE;
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(GROESSE, GROESSE, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new Scene();
    scene.add(new AmbientLight(0xffffff, 1.5));
    const sonne = new DirectionalLight(0xffffff, 2.2);
    sonne.position.set(3, 6, 4);
    scene.add(sonne);
    zeichner = { renderer, scene, camera: new OrthographicCamera(-1, 1, 1, -1, 0.01, 200) };
  } catch {
    kaputt = true;
  }
  return zeichner;
}

async function zeichnen(kit: string, model: string): Promise<string | null> {
  const z = bereit();
  if (!z) return null;
  const data = await loadKenneyModel({ kit, model });
  const gruppe = buildInstancedGroup(data, [{ kit, model, pos: [0, 0, 0], rotY: 0 }]);
  const box = new Box3().setFromObject(gruppe);
  if (box.isEmpty()) return null;
  const mitte = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, 0.01);
  z.scene.add(gruppe);
  const r = radius * 1.05;
  z.camera.left = -r;
  z.camera.right = r;
  z.camera.top = r;
  z.camera.bottom = -r;
  z.camera.position.set(mitte.x + radius * 1.2, mitte.y + radius * 1.1, mitte.z + radius * 1.4);
  z.camera.lookAt(mitte);
  z.camera.updateProjectionMatrix();
  z.renderer.render(z.scene, z.camera);
  const url = z.renderer.domElement.toDataURL('image/png');
  z.scene.remove(gruppe);
  gruppe.children.forEach((c) => (c as unknown as { dispose?: () => void }).dispose?.());
  return url;
}

/** Vorschaubild eines Teils als Datenadresse; `null`, wenn es nicht geht (dann zeigt die Palette einen Platzhalter). */
export function vorschauBild(kit: string, model: string): Promise<string | null> {
  const key = `${kit}/${model}`;
  let p = bilder.get(key);
  if (!p) {
    p = new Promise<string | null>((resolve) => {
      kette = kette.then(() => zeichnen(kit, model).then(resolve, () => resolve(null)));
    });
    bilder.set(key, p);
  }
  return p;
}
