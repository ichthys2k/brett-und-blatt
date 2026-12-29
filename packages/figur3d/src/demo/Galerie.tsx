/*
 * Alle Figurstile nebeneinander (Demo, 29.12.2026): eine Leinwand, je Stil die Figur mit ihrem Begleiter, alle in
 * derselben Bewegung. Ein Tipp auf den Namen wählt den Stil aus.
 */
import { serializePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { useEffect, useRef } from 'react';
import { CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { buildFigure3d } from '../build';
import { DEMO_STYLES, DEMO_STYLE_IDS, type FigureStyle } from '../light';

export interface StyleGalleryProps {
  spec: FigureSpec;
  clip: string;
  /** Hochzählen spielt `clip` erneut ab. */
  play: number;
  onPick: (style: FigureStyle) => void;
}

const ENTRIES: readonly { style: FigureStyle; label: string }[] = [
  ...DEMO_STYLE_IDS.map((style) => ({ style, label: DEMO_STYLES[style].label })),
  { style: 'kloetzchen2', label: 'Klötzchen 2.0' },
];

/** Abstand der Felder in Figur-Einheiten. */
const CELL_W = 42;
const CELL_H = 44;

export function StyleGallery({ spec, clip, play, onPick }: StyleGalleryProps) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLButtonElement | null)[]>([]);
  const action = useRef({ clip, start: 0 });
  const text = serializePlayerFigure(spec);

  useEffect(() => {
    action.current = { clip, start: performance.now() };
  }, [clip, play]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Alle Figurstile nebeneinander');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    element.prepend(canvas);
    const scene = new Scene();
    scene.add(new HemisphereLight('#fff6e0', '#6b5a48', 1.6));
    const sun = new DirectionalLight('#fff3dc', 2.2);
    sun.position.set(-12, 22, 16);
    scene.add(sun);
    const camera = new PerspectiveCamera(20, 1, 10, 4000);
    const floorGeometry = new CircleGeometry(1, 32);
    const floorMaterial = new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.18, depthWrite: false });
    const cells = ENTRIES.map(({ style }) => {
      const figure = buildFigure3d(spec, { who: 'both', quality: 'schoen', style });
      const cell = new Group();
      const turn = new Group();
      const centre = figure.bounds.getCenter(new Vector3());
      figure.root.position.set(-centre.x, -figure.bounds.min.y, 0);
      turn.add(figure.root);
      turn.rotation.y = -0.3;
      const floor = new Mesh(floorGeometry, floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.scale.setScalar(15);
      cell.add(floor, turn);
      scene.add(cell);
      return { figure, cell };
    });
    let columns = 4;
    const layout = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      columns = width / height > 1.1 ? 4 : 2;
      const rows = Math.ceil(cells.length / columns);
      cells.forEach(({ cell }, i) => cell.position.set(((i % columns) - (columns - 1) / 2) * CELL_W, ((rows - 1) / 2 - Math.floor(i / columns)) * CELL_H, 0));
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const distance = Math.max((rows * CELL_H) / 2 / tan, (columns * CELL_W) / 2 / tan / camera.aspect) * 1.03;
      camera.position.set(0, 16 + distance * 0.14, distance);
      camera.lookAt(0, 16, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const point = new Vector3();
      cells.forEach(({ cell }, i) => {
        const label = labels.current[i];
        if (!label) return;
        point.set(cell.position.x, cell.position.y - 4, 0).project(camera);
        label.style.left = `${((point.x + 1) / 2) * 100}%`;
        label.style.top = `${((1 - point.y) / 2) * 100}%`;
      });
    };
    let frame = 0;
    const loop = () => {
      const { clip: id, start } = action.current;
      const ms = performance.now() - start;
      for (const { figure } of cells) {
        // Einmalige Bewegungen: danach kurz stehen und von vorn.
        if (figure.pose(id, ms) && id !== 'stehen' && ms > 2600) action.current = { clip: id, start: performance.now() };
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null;
    observer?.observe(element);
    layout();
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      for (const { figure } of cells) figure.dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
    // `spec` steckt vollständig in `text`.
  }, [text]);

  return (
    <div ref={host} className="fig3d-gallery" style={{ position: 'relative', width: '100%', height: '100%' }}>
      {ENTRIES.map(({ style, label }, i) => (
        <button
          key={style}
          type="button"
          ref={(node) => {
            labels.current[i] = node;
          }}
          onClick={() => onPick(style)}
          style={{ position: 'absolute', transform: 'translate(-50%, -50%)', whiteSpace: 'nowrap', font: '700 13px system-ui, sans-serif', color: '#2b2233', background: '#fffaf0', border: '2px solid #1d1524', borderRadius: 999, padding: '4px 10px', cursor: 'pointer' }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export default StyleGallery;
