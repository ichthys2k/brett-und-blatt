import { useEffect, useRef } from 'react';
import { Box3, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { maulAuf, type GeberKey, type Geste } from './geber';
import { figureStyle, isDrawnStyle } from './light';
import { buildGeberFigure, type GeberFigur } from './stil/geber';

/*
 * Ein Questgeber als lebendiges Bild im Gespräch: steht, atmet und blinzelt, macht zum Satz eine Geste und bewegt beim
 * Sprechen das Maul bzw. den Schnabel. Mit „Bewegung reduzieren“ steht er still. Dazu `geberBild` für kleine feste Bilder.
 */

const BLEND_MS = 220;
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const stil = () => {
  const s = figureStyle();
  return isDrawnStyle(s) ? s : 'sticker';
};

function buehne(renderer: WebGLRenderer) {
  const scene = new Scene();
  scene.add(new HemisphereLight('#fff6e0', '#6b5a48', 1.6));
  const sun = new DirectionalLight('#fff3dc', 2.4);
  sun.position.set(-12, 22, 16);
  scene.add(sun);
  const camera = new PerspectiveCamera(24, 1, 1, 1000);
  return { scene, camera, renderer };
}

/** `kopf`: Brustbild; sonst die ganze Figur mit Luft für Sprünge. */
function rahmen(figure: GeberFigur, camera: PerspectiveCamera, kopf: boolean): void {
  const b = new Box3().copy(figure.bounds);
  const size = b.getSize(new Vector3());
  const unten = kopf ? b.min.y + size.y * 0.42 : b.min.y;
  const hoch = (b.max.y - unten) * (kopf ? 1.06 : 1.14);
  const breit = size.x * (kopf ? 0.82 : 1.25);
  const fov = (camera.fov * Math.PI) / 180;
  const distance = Math.max(hoch / 2 / Math.tan(fov / 2), breit / 2 / Math.tan(fov / 2) / camera.aspect) + size.z / 2;
  const mitte = unten + hoch / 2 - (kopf ? 0 : size.y * 0.03);
  camera.position.set(0, mitte + size.y * 0.06, distance);
  camera.lookAt(0, mitte, 0);
  camera.updateProjectionMatrix();
}

export interface GeberStageProps {
  geber: GeberKey;
  label: string;
  geste?: Geste;
  /** Hochzählen spielt die Geste erneut. */
  play?: number;
  talking?: boolean;
  kopf?: boolean;
  className?: string;
}

export function GeberStage({ geber, label, geste = 'stehen', play = 0, talking = false, kopf = false, className }: GeberStageProps) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ geste, start: 0, from: null as { geste: Geste; start: number; at: number } | null, talking });
  live.current.talking = talking;

  useEffect(() => {
    const now = performance.now();
    const l = live.current;
    l.from = { geste: l.geste, start: l.start, at: now };
    l.geste = geste;
    l.start = now;
  }, [geste, play, geber]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    element.appendChild(renderer.domElement);
    const { scene, camera } = buehne(renderer);
    const figure = buildGeberFigure(geber, stil());
    figure.root.rotation.y = -0.28;
    scene.add(figure.root);
    const still = reduced();
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      const l = live.current;
      const clip = figureClip(l.geste);
      const ms = still ? 0 : now - l.start;
      const from = l.from && now - l.from.at < BLEND_MS && !still ? { clip: figureClip(l.from.geste), ms: now - l.from.start, t: (now - l.from.at) / BLEND_MS } : undefined;
      const done = figure.pose(clip, ms, from ? { from } : {});
      if (done && l.geste !== 'stehen') {
        l.from = { geste: l.geste, start: l.start, at: now };
        l.geste = 'stehen';
        l.start = now;
      }
      figure.talk(l.talking && !still ? maulAuf(now) : 0);
      renderer.render(scene, camera);
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // 30 Bilder je Sekunde reichen und schonen kleine Geräte.
      if (now - last < 31) return;
      last = now;
      draw(now);
    };
    const resize = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      rahmen(figure, camera, kopf);
      draw(performance.now());
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(element);
    resize();
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      figure.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [geber, kopf]);

  return <div ref={host} role="img" aria-label={label} className={className} data-geber={geber} />;
}

/** Die Gesten heißen wie ihre Clips. */
const figureClip = (g: Geste): string => g;

const bilder = new Map<string, string>();
let werkstatt: ReturnType<typeof buehne> | null = null;
let feierabend: ReturnType<typeof setTimeout> | undefined;

/** Ein festes Bild (data-URL) für Listen und kleine Gesichter; `null` ohne WebGL. Alle teilen sich einen Zeichner. */
export function geberBild(geber: GeberKey, kopf: boolean): string | null {
  const key = `${geber}|${kopf}|${stil()}`;
  const cached = bilder.get(key);
  if (cached) return cached;
  try {
    werkstatt ??= buehne(new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }));
  } catch {
    return null;
  }
  const { renderer, scene, camera } = werkstatt;
  const [w, h] = kopf ? [192, 192] : [240, 320];
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const figure = buildGeberFigure(geber, stil());
  figure.pose(kopf ? 'stehen' : 'winken', kopf ? 0 : 700);
  figure.root.rotation.y = -0.28;
  scene.add(figure.root);
  rahmen(figure, camera, kopf);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(figure.root);
  figure.dispose();
  bilder.set(key, url);
  // Den WebGL-Kontext wieder freigeben, sobald nichts mehr gezeichnet wird.
  clearTimeout(feierabend);
  feierabend = setTimeout(() => {
    werkstatt?.renderer.dispose();
    werkstatt?.renderer.forceContextLoss();
    werkstatt = null;
  }, 2000);
  return url;
}
