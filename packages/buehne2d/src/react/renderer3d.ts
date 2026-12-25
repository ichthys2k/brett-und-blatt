/**
 * Ein WebGL-Zeichner für alle Figuren: Jedes Bild wird in die 2D-Fläche der Figur kopiert. So bleibt es bei einem
 * einzigen WebGL-Kontext, egal wie viele Figuren auf der Bühne stehen. Wird erst beim Umschalten auf 3D geladen.
 */
import { Scene, WebGLRenderer } from 'three';
import { buildFigure, figureCamera, figurePose, stageLights, type Figure3d } from '../three';
import { createLimitedCache } from './modelCache';
import type { Action, FigureId, FigureStyle, Mood } from '../types';

export const CANVAS_WIDTH = 360;
export const CANVAS_HEIGHT = 414;
const MODEL_LIMIT = 24;

export interface FigureSlot {
  figure: FigureId;
  mood: Mood;
  action: Action;
  style: FigureStyle;
  /** Beginn der Bewegung (`performance.now()`). */
  since: number;
  /** Ohne Bewegung: nur die Ruhestellung, nur bei Änderungen gezeichnet. */
  still: boolean;
}

interface Entry {
  canvas: HTMLCanvasElement;
  slot: () => FigureSlot;
  drawn: string;
}

export interface FigureRenderer {
  /** Meldet eine Fläche an; die Rückgabe meldet sie wieder ab. */
  attach(canvas: HTMLCanvasElement, slot: () => FigureSlot, onFrame: () => void): () => void;
}

let shared: FigureRenderer | null = null;
let lost: (() => void) | undefined;

/** Wirft, wenn das Gerät kein WebGL hat. `onLost` meldet einen verlorenen Kontext. */
export function figureRenderer(onLost?: () => void): FigureRenderer {
  lost = onLost;
  if (shared) return shared;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(CANVAS_WIDTH, CANVAS_HEIGHT, false);
  renderer.domElement.addEventListener('webglcontextlost', () => {
    // Beim nächsten Umschalten entsteht ein neuer Zeichner; dieser gibt Schleife und Modelle frei.
    shared = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    entries.clear();
    models.clear();
    lost?.();
  });
  const camera = figureCamera(CANVAS_WIDTH / CANVAS_HEIGHT);
  const scene = new Scene();
  scene.add(stageLights());
  // Höchstens so viele Modelle bleiben im Grafikspeicher; das am längsten ungenutzte wird freigegeben.
  const models = createLimitedCache<Figure3d>(MODEL_LIMIT, (model) => model.dispose());
  const entries = new Map<Entry, () => void>();
  let frame = 0;

  const draw = (now: number) => {
    frame = entries.size > 0 ? requestAnimationFrame(draw) : 0;
    for (const [entry, onFrame] of entries) {
      const { figure, mood, action, style, since, still } = entry.slot();
      const key = `${figure}/${mood}/${style}`;
      if (still && entry.drawn === key) continue;
      const model = models.get(key, () => buildFigure(figure, mood, { style }));
      model.applyPose(figurePose(still ? 'idle' : action, still ? 0 : now - since, mood));
      scene.add(model.group);
      renderer.render(scene, camera);
      scene.remove(model.group);
      const context = entry.canvas.getContext('2d');
      context?.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      context?.drawImage(renderer.domElement, 0, 0);
      entry.drawn = key;
      onFrame();
    }
  };

  shared = {
    attach(canvas, slot, onFrame) {
      const entry: Entry = { canvas, slot, drawn: '' };
      entries.set(entry, onFrame);
      if (!frame) frame = requestAnimationFrame(draw);
      return () => void entries.delete(entry);
    },
  };
  return shared;
}
