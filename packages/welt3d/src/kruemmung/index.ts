/*
 * Weltkrümmung (Mutschelbach, auf starken Geräten; Testlink `kruemmung=…` zum Vergleichen). Gekrümmt wird allein das Bild
 * (`gl_Position`); Licht, Nebel, Schatten, Bewegung und Zusammenstöße rechnen mit der flachen Welt weiter. Wer einen
 * Punkt auf den Bildschirm projiziert oder mit der Maus in die Welt zielt, nimmt `kruemme` bzw. `absenkung`.
 * Ganze Objekte hinter dem Horizont werden nicht gezeichnet.
 */

import { Frustum, ShaderChunk, ShaderLib, ShaderMaterial, Sphere, Vector3, type Camera, type Object3D, type Scene, type Sprite } from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { hinterHorizont } from './rechnung';

export * from './rechnung';

/** Wird von allen Stoffen geteilt (Feld statt Zahl, damit three es beim Klonen der Uniforms nicht kopiert). */
const wkK = new Float32Array(1);
/** Höhe, auf die sich der Horizont bezieht: knapp unter dem Wasserspiegel. */
let boden = 0;
let horizontAn = true;
const auge = new Vector3();

const GLSL = /* glsl */ `
#define WK_DA
uniform float wkK[1];
vec4 wkBiege(vec4 mv) {
  vec3 weg = mv.xyz * mat3(viewMatrix);
  mv.xyz -= mat3(viewMatrix)[1] * (dot(weg.xz, weg.xz) * wkK[0]);
  return mv;
}
`;

/** Fremde eigene `ShaderMaterial`: nach ihrem `main` im Bildraum nachkrümmen. */
const NACHTRAG = /* glsl */ `
void main() {
  wkMain();
  if (wkK[0] > 0.0 && projectionMatrix[2][3] == -1.0) {
    vec4 wkSicht = inverse(projectionMatrix) * gl_Position;
    gl_Position = projectionMatrix * wkBiege(wkSicht);
  }
}
`;

let installiert = false;

/**
 * Für Nachbearbeitungen, die Weltorte aus der Tiefe zurückrechnen: Dort steht der abgesenkte Punkt, der flache liegt um
 * `wkK[0] * dot(weg.xz, weg.xz)` höher (`uniform float wkK[1];`, `weg` = Punkt minus Kamera).
 */
export const kruemmungUniform = { value: wkK };

export const kruemmungDa = (): boolean => installiert;

export function installiereKruemmung(): void {
  if (installiert) return;
  installiert = true;

  // Schattenkarten sind orthografisch und bleiben flach, sonst säßen die Schatten falsch.
  ShaderChunk.project_vertex = ShaderChunk.project_vertex.replace(
    'gl_Position = projectionMatrix * mvPosition;',
    `gl_Position = projectionMatrix * mvPosition;
#if defined(WK_DA) && !defined(DISTANCE)
  if (projectionMatrix[2][3] == -1.0) gl_Position = projectionMatrix * wkBiege(mvPosition);
#endif`,
  );
  for (const [name, stoff] of Object.entries(ShaderLib)) {
    let vertex = stoff.vertexShader;
    if (name === 'sprite') vertex = vertex.replace('vec4 mvPosition = modelViewMatrix[ 3 ];', 'vec4 mvPosition = wkBiege(modelViewMatrix[ 3 ]);');
    else if (!vertex.includes('#include <project_vertex>')) continue;
    stoff.vertexShader = GLSL + vertex;
    (stoff.uniforms as Record<string, { value: unknown }>).wkK = { value: wkK };
  }

  // Dicke Linien haben einen eigenen Vertex-Shader; Stoffe entstehen erst später aus dieser Vorlage.
  // Die Vorlage meldet erst das Modul von `LineMaterial` an. Nur ein benutzter Import bleibt im Build erhalten.
  new LineMaterial().dispose();
  const linie = ShaderLib.line!;
  linie.vertexShader =
    GLSL +
    linie.vertexShader.replace(
      'vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );',
      `vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );
      if (projectionMatrix[2][3] == -1.0) { start = wkBiege(start); end = wkBiege(end); }`,
    );
  (linie.uniforms as Record<string, { value: unknown }>).wkK = { value: wkK };

  ShaderMaterial.prototype.onBeforeCompile = function (this: ShaderMaterial, shader) {
    const haupt = /void\s+main\s*\(\s*(?:void)?\s*\)/;
    if (this.userData.kruemmung === false || (this as { isRawShaderMaterial?: boolean }).isRawShaderMaterial || shader.vertexShader.includes('WK_DA') || !shader.vertexShader.includes('projectionMatrix') || !haupt.test(shader.vertexShader)) return;
    shader.vertexShader = `${GLSL}\n${shader.vertexShader.replace(haupt, 'void wkMain()')}\n${NACHTRAG}`;
    shader.uniforms.wkK = { value: wkK };
  };

  const kugel = new Sphere();
  /** Orthografisch (Schatten, Bildeffekte): gegenüberliegende Seitenflächen sind genau entgegengesetzt. */
  const perspektivisch = (f: Frustum): boolean => f.planes[0]!.normal.dot(f.planes[1]!.normal) > -0.99999;
  const pruefe = (f: Frustum): boolean => {
    const k = wkK[0]!;
    const { center } = kugel;
    const abstand = Math.hypot(center.x - auge.x, center.z - auge.z);
    if (horizontAn && hinterHorizont(k, auge.y - boden, abstand, kugel.radius, center.y + kugel.radius - boden)) return false;
    // Das Abgesenkte prüfen, sonst verschwände Fernes, das erst durch die Krümmung ins Bild rückt.
    center.y -= k * abstand * abstand;
    kugel.radius += k * (2 * abstand + kugel.radius) * kugel.radius;
    return f.intersectsSphere(kugel);
  };

  const objekt = Frustum.prototype.intersectsObject;
  Frustum.prototype.intersectsObject = function (this: Frustum, o: Object3D) {
    if (wkK[0] === 0 || !perspektivisch(this)) return objekt.call(this, o);
    const teil = o as Object3D & { boundingSphere?: Sphere | null; computeBoundingSphere?: () => void; geometry?: { boundingSphere: Sphere | null; computeBoundingSphere: () => void } };
    if (teil.boundingSphere !== undefined) {
      if (teil.boundingSphere === null) teil.computeBoundingSphere!();
      kugel.copy(teil.boundingSphere!);
    } else {
      const g = teil.geometry!;
      if (g.boundingSphere === null) g.computeBoundingSphere();
      kugel.copy(g.boundingSphere!);
    }
    kugel.applyMatrix4(o.matrixWorld);
    return pruefe(this);
  };
  const schild = Frustum.prototype.intersectsSprite;
  Frustum.prototype.intersectsSprite = function (this: Frustum, s: Sprite) {
    if (wkK[0] === 0 || !perspektivisch(this)) return schild.call(this, s);
    kugel.center.set(0, 0, 0);
    kugel.radius = 0.7072 + Math.hypot(s.center.x - 0.5, s.center.y - 0.5);
    kugel.applyMatrix4(s.matrixWorld);
    return pruefe(this);
  };
}

/** Stellt Stärke und Horizont-Aussortieren ein; `k = 0` ist aus. */
export function setzeKruemmung(k: number, opt: { horizont?: boolean; boden?: number } = {}): void {
  wkK[0] = installiert ? k : 0;
  horizontAn = opt.horizont ?? true;
  boden = opt.boden ?? 0;
}

/** Merkt sich vor jedem Bild die Kamera, auf die sich der Horizont bezieht. Rückgabe räumt auf. */
export function folgeAuge(scene: Scene): () => void {
  const vorher = scene.onBeforeRender;
  scene.onBeforeRender = (...args) => {
    auge.setFromMatrixPosition((args[2] as Camera).matrixWorld);
    vorher.apply(scene, args);
  };
  return () => {
    scene.onBeforeRender = vorher;
  };
}

/** Um wie viel Meter der Punkt (x, z) von dieser Kamera aus gerade abgesenkt gezeichnet wird. */
export function absenkung(x: number, z: number, kamera: { x: number; z: number }): number {
  return wkK[0]! * ((x - kamera.x) ** 2 + (z - kamera.z) ** 2);
}

/**
 * Ein Höhenfeld, wie es zu sehen ist: zum Zielen mit dem Sehstrahl, in der Ferne abgesenkt. `zelleM` ist der Abstand
 * seiner Punkte in Metern.
 */
export function gesehenesFeld(feld: { cm(i: number, j: number): number }, kamera: { x: number; z: number }, zelleM: number): { cm(i: number, j: number): number } {
  return { cm: (i, j) => feld.cm(i, j) - Math.round(absenkung(i * zelleM, j * zelleM, kamera) * 100) };
}

/** Weltpunkt dorthin schieben, wo er gezeichnet wird (vor `project`). */
export function kruemme<T extends Vector3>(punkt: T, kamera: { x: number; z: number }): T {
  punkt.y -= absenkung(punkt.x, punkt.z, kamera);
  return punkt;
}
