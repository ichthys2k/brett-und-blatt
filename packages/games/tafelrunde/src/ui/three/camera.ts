/*
 * Blick auf das 7 × 8 große Feld: von der eigenen Seite schräg von oben, so nah, dass Feld und Figuren gerade ins
 * Bild passen. Die Beschriftungen (HTML) nutzen dieselbe Kamera, damit sie über den Figuren stehen.
 */
import * as THREE from 'three';
import { FIELD_COLS } from '../../data';
import { ARENA_ROWS, type Film } from '../../sim';

/** Höhe über dem Feld in Grad. */
const PITCH = 63;
/** Höchster Punkt, der noch ins Bild muss (Figur mit Hut in der hintersten Reihe). */
const HEADROOM = 1.9;

/** Feld (x 0–6, y 0–7 aus dem Film) in die Szene: Mitte im Ursprung, die eigene Seite vorn (+z). */
export const boardPoint = (x: number, y: number, height = 0): THREE.Vector3 => new THREE.Vector3(x - (FIELD_COLS - 1) / 2, height, y - (ARENA_ROWS - 1) / 2);

export interface BoardBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const WHOLE: BoardBox = { minX: 0, maxX: FIELD_COLS - 1, minY: 0, maxY: ARENA_ROWS - 1 };

/**
 * Der Ausschnitt, in dem sich ein Wettstreit abspielt: alle Start- und Zielfelder, mindestens 4 × 4 Felder. So stehen
 * die Figuren groß im Bild, und die Kamera bleibt während des Films ruhig.
 */
export function filmBox(film: Film): BoardBox {
  const spots: [number, number][] = film.units.map((u) => [u.x, u.y]);
  for (const e of film.events) if (e[0] === 'm') spots.push([e[3], e[4]]);
  if (!spots.length) return WHOLE;
  const span = (values: number[], last: number): [number, number] => {
    let low = Math.min(...values);
    let high = Math.max(...values);
    const missing = Math.max(0, 3 - (high - low));
    low -= missing / 2;
    high += missing / 2;
    const shift = Math.max(0, -low) - Math.max(0, high - last);
    return [low + shift, high + shift];
  };
  const [minX, maxX] = span(spots.map((s) => s[0]), FIELD_COLS - 1);
  const [minY, maxY] = span(spots.map((s) => s[1]), ARENA_ROWS - 1);
  return { minX, maxX, minY, maxY };
}

export function fitCamera(width: number, height: number, box: BoardBox = WHOLE): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
  const pitch = (PITCH * Math.PI) / 180;
  const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const near = boardPoint(box.minX - 0.62, box.maxY + 0.62);
  const far = boardPoint(box.maxX + 0.62, box.minY - 0.62);
  const corners = [near.x, far.x].flatMap((x) => [
    new THREE.Vector3(x, 0, near.z + 0.15),
    new THREE.Vector3(x, 0, far.z),
    new THREE.Vector3(x * 0.95, HEADROOM, far.z + 0.5),
  ]);
  const aim = new THREE.Vector3((near.x + far.x) / 2, 0, (near.z + far.z) / 2);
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
    // Waagrecht bleibt der Blickpunkt in der Mitte des Ausschnitts.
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
