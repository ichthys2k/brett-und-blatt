import { Group, NoToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, Vector2, WebGLRenderer } from 'three';

import { ActorBook, type TeamId } from '../light';
import { ActorLayer } from './actors';
import { DecalLayer } from './decals';
import { createShared } from './material';
import { PuffLayer } from './particles';
import { BarLayer } from './sprites';
import type { ActorKind, FigureId, StageLive } from './types';

/*
 * Standbilder der Bühnenfiguren für Karten und HUD: einmal je Figur und Team mit einem kurzlebigen Renderer gezeichnet
 * und als Bild-URL gemerkt, damit kein zweiter Canvas dauernd läuft.
 */

const cache = new Map<string, string>();
const keyOf = (figure: FigureId, team: TeamId, size: number): string => `${figure}-${team}-${size}`;

/** Schneidet das Bild auf die Figur zu (quadratisch, mit schmalem Rand), damit große und kleine Figuren ihr Bild füllen. */
function trimmed(source: HTMLCanvasElement, size: number): string {
  const full = source.width;
  const board = document.createElement('canvas');
  board.width = full;
  board.height = full;
  const ctx = board.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source.toDataURL('image/png');
  ctx.drawImage(source, 0, 0);
  const { data } = ctx.getImageData(0, 0, full, full);
  let [left, top, right, bottom] = [full, full, 0, 0];
  for (let y = 0; y < full; y += 1)
    for (let x = 0; x < full; x += 1) {
      if (data[(y * full + x) * 4 + 3]! < 24) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  if (right <= left) return source.toDataURL('image/png');
  const side = Math.max(right - left, bottom - top) * 1.05;
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const to = out.getContext('2d');
  if (!to) return source.toDataURL('image/png');
  to.imageSmoothingQuality = 'high';
  to.drawImage(source, (left + right - side) / 2, (top + bottom - side) / 2, side, side, 0, 0, size, size);
  return out.toDataURL('image/png');
}

/** Bilder (PNG mit durchsichtigem Grund) der Figuren in Teamfarbe; ohne WebGL eine leere Liste. */
export function figurePortraits(figures: readonly FigureId[], team: TeamId, size = 224): Partial<Record<FigureId, string>> {
  const out: Partial<Record<FigureId, string>> = {};
  const missing = figures.filter((f) => {
    const hit = cache.get(keyOf(f, team, size));
    if (hit) out[f] = hit;
    return !hit;
  });
  if (missing.length === 0 || typeof document === 'undefined') return out;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return out;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(size * 2, size * 2, false);
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const shared = createShared(4, 1, 'schnee', true);
  shared.uTime.value = 1.2;
  const camera = new PerspectiveCamera(32, 1, 0.1, 40);
  const live: StageLive = { selected: new Set(), hovered: null, own: null, aims: [], marks: [] };
  for (const figure of missing) {
    const scene = new Scene();
    const root = new Group();
    scene.add(root);
    const kind: ActorKind = { id: figure, look: { figure }, radius: 0.5, height: 1.8, bar: 'never' };
    const actors = new ActorLayer(root, [kind], shared, true);
    const decals = new DecalLayer(shared);
    const bars = new BarLayer(new Vector2(size * 2, size * 2));
    const puffs = new PuffLayer();
    const book = new ActorBook();
    book.apply([{ id: 1, kind: 0, team, x: 0, z: 0, yaw: 0.42, dry: 1, flags: 0, extra: 0 }], -10_000);
    actors.begin();
    actors.draw(book, live, decals, bars, puffs, 0.016, 1000, 1);
    actors.end();
    camera.position.set(0, 1.9, 6);
    camera.lookAt(0, 1.1, 0);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    const url = trimmed(renderer.domElement, size);
    cache.set(keyOf(figure, team, size), url);
    out[figure] = url;
    actors.dispose();
    decals.dispose();
    bars.dispose();
    puffs.dispose();
  }
  shared.uNoise.value.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
