/*
 * Blick auf das 7 × 8 große Feld: von der eigenen Seite schräg von oben, so nah, dass Feld und Figuren gerade ins
 * Bild passen. Die Beschriftungen (HTML) nutzen dieselbe Kamera, damit sie über den Figuren stehen.
 */
import * as THREE from 'three';
import { FIELD_COLS } from '../../data';
import { ARENA_ROWS } from '../../sim';

/** Höhe über dem Feld in Grad. */
const PITCH = 63;
/** Höchster Punkt, der noch ins Bild muss (Figur mit Hut in der hintersten Reihe). */
const HEADROOM = 1.35;

/** Feld (x 0–6, y 0–7 aus dem Film) in die Szene: Mitte im Ursprung, die eigene Seite vorn (+z). */
export const boardPoint = (x: number, y: number, height = 0): THREE.Vector3 => new THREE.Vector3(x - (FIELD_COLS - 1) / 2, height, y - (ARENA_ROWS - 1) / 2);

export function fitCamera(width: number, height: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
  const pitch = (PITCH * Math.PI) / 180;
  const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const w = FIELD_COLS / 2 + 0.12;
  const d = ARENA_ROWS / 2 + 0.12;
  const corners = [-w, w].flatMap((x) => [
    new THREE.Vector3(x, 0, d),
    new THREE.Vector3(x, 0, -d),
    new THREE.Vector3(x * 0.92, HEADROOM, -d + 0.5),
  ]);
  const aim = new THREE.Vector3(0, 0, 0);
  let distance = 24;
  // Abwechselnd den Blickpunkt in die Bildmitte schieben und den Abstand anpassen.
  for (let i = 0; i < 12; i += 1) {
    camera.position.copy(dir).multiplyScalar(distance).add(aim);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const seen = corners.map((c) => c.clone().project(camera));
    const xs = seen.map((p) => p.x);
    const ys = seen.map((p) => p.y);
    const middle = (Math.max(...ys) + Math.min(...ys)) / 2;
    const fill = Math.max((Math.max(...ys) - Math.min(...ys)) / 2, Math.max(...xs.map(Math.abs)));
    aim.z -= (middle * distance * Math.tan((camera.fov * Math.PI) / 360)) / Math.sin(pitch);
    distance *= fill / 0.99;
  }
  return camera;
}

/** Bildschirmpunkt in Pixeln (links oben = 0/0). */
export function toScreen(camera: THREE.Camera, point: THREE.Vector3, width: number, height: number): { left: number; top: number } {
  const p = point.clone().project(camera);
  return { left: ((p.x + 1) / 2) * width, top: ((1 - p.y) / 2) * height };
}
