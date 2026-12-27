import { parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { useEffect, useRef } from 'react';
import {
  AmbientLight,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshToonMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  WebGLRenderer,
} from 'three';
import { buildFigure3d, type Figure3d } from './build';
import type { Figure3dQuality } from './light';
import { ruesteSaum } from './effekte';

/*
 * Party-Welt: eine gemeinsame 3D-Szene für die Party-Bühne. Sechs feste Standplätze nebeneinander (Spalte 0–5), die Figuren
 * stehen auf dem Boden einer kleinen Welt (Wiese, Dorf, Nacht, Strand). Die Kamera ist fest; sie ist so gestellt, dass die
 * sechs Spalten genau die Breite der Leinwand füllen – darüber liegende Namensschilder (HTML) richten sich nach denselben Spalten.
 */

export type PartyBackdrop = 'wiese' | 'dorf' | 'nacht' | 'strand';
export const PARTY_COLUMNS = 6;

export interface PartyWorldFigure {
  /** Standplatz 0 bis 5. */
  slot: number;
  /** Figurbeschreibung (Text der Engine); ohne Figur steht dort nur die Kulisse. */
  figure: string | null;
  clip: string;
  /** Hochzählen spielt `clip` erneut ab. */
  play: number;
}

export interface PartyWorldProps {
  figures: PartyWorldFigure[];
  backdrop: PartyBackdrop;
  quality?: Figure3dQuality;
  label: string;
  className?: string;
}

const SPACING = 1.7;
const DISTANCE = 15;
const BLEND_MS = 220;
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

const toon = (color: string) => new MeshToonMaterial({ color });

interface Actor {
  slot: number;
  text: string;
  figure: Figure3d;
  clip: string;
  start: number;
  from: { clip: string; start: number; at: number } | null;
  play: number;
  want: string;
}

/** Baut die Umgebung je Thema; alles aus Quadern, Kegeln und Kugeln im Stil der Klötzchenfiguren. */
function buildWorld(backdrop: PartyBackdrop): { group: Group; sky: string; ground: string; sun: string; dispose: () => void } {
  const group = new Group();
  const geometries: { dispose(): void }[] = [];
  const materials: { dispose(): void }[] = [];
  const mat = (color: string) => {
    const m = toon(color);
    materials.push(m);
    return m;
  };
  const add = (geometry: BoxGeometry | ConeGeometry | CylinderGeometry | SphereGeometry | PlaneGeometry, color: string, x: number, y: number, z: number, ry = 0) => {
    geometries.push(geometry);
    const mesh = new Mesh(geometry, mat(color));
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    group.add(mesh);
    return mesh;
  };
  const tree = (x: number, z: number, scale = 1, leaf = '#4f9a3c') => {
    add(new BoxGeometry(0.5 * scale, 1.2 * scale, 0.5 * scale), '#7a5230', x, 0.6 * scale, z);
    add(new ConeGeometry(1.1 * scale, 2.2 * scale, 5), leaf, x, 2.2 * scale, z);
  };
  const house = (x: number, z: number, wall: string, roof: string) => {
    add(new BoxGeometry(2.6, 2.0, 2.2), wall, x, 1.0, z);
    add(new ConeGeometry(2.1, 1.3, 4), roof, x, 2.65, z, Math.PI / 4);
  };
  if (backdrop === 'wiese') {
    add(new SphereGeometry(9, 12, 8), '#6bb85a', -9, -6.2, -12);
    add(new SphereGeometry(11, 12, 8), '#5aa84c', 8, -8, -16);
    for (const [x, z, s] of [[-7, -5, 1.1], [-4.5, -8, 0.9], [6.5, -6, 1.2], [8.5, -9, 1], [3, -11, 0.8]] as const) tree(x, z, s);
    for (let i = 0; i < 14; i++) add(new SphereGeometry(0.12, 5, 4), i % 2 ? '#ffd34d' : '#ff7aa8', -8 + ((i * 37) % 16), 0.12, -1.6 - ((i * 13) % 5) * 0.8);
    return { group, sky: '#9fd6ff', ground: '#7cc56a', sun: '#fff3dc', dispose: () => [...geometries, ...materials].forEach((o) => o.dispose()) };
  }
  if (backdrop === 'dorf') {
    house(-7, -6, '#e9d8b4', '#b5543a');
    house(-3.4, -9, '#d9c19a', '#9b4a35');
    house(5.5, -7, '#efe0bf', '#a64a38');
    house(8.5, -4.5, '#d9c19a', '#7f5b3a');
    add(new CylinderGeometry(0.6, 0.6, 1.0, 8), '#8b8f98', 0.4, 0.5, -6.5);
    add(new CylinderGeometry(0.45, 0.45, 0.25, 8), '#4aa3d6', 0.4, 1.0, -6.5);
    tree(-9.5, -2, 0.9, '#5a9a3a');
    tree(10, -9, 1, '#4f8a3a');
    return { group, sky: '#f4c98a', ground: '#b9a077', sun: '#ffe3b0', dispose: () => [...geometries, ...materials].forEach((o) => o.dispose()) };
  }
  if (backdrop === 'nacht') {
    add(new SphereGeometry(1.4, 12, 10), '#f6f1d0', 7, 9, -18);
    for (let i = 0; i < 40; i++) add(new SphereGeometry(0.07, 4, 3), '#ffffff', -14 + ((i * 53) % 28), 4 + ((i * 29) % 11), -20);
    tree(-7, -6, 1.2, '#2f6a3d');
    tree(-4.5, -9, 1, '#2f6a3d');
    tree(7, -7, 1.1, '#2f6a3d');
    add(new SphereGeometry(0.22, 6, 5), '#ffe27a', -1.4, 0.35, -3.2);
    add(new SphereGeometry(0.22, 6, 5), '#ffe27a', 2.1, 0.5, -4);
    return { group, sky: '#10163a', ground: '#2c4a36', sun: '#8fa8ff', dispose: () => [...geometries, ...materials].forEach((o) => o.dispose()) };
  }
  // Strand
  add(new PlaneGeometry(60, 18), '#3aa7d6', 0, 0.01, -16).rotation.x = -Math.PI / 2;
  add(new BoxGeometry(60, 0.05, 6), '#e8f6fb', 0, 0.02, -7.6);
  const palm = (x: number, z: number) => {
    add(new CylinderGeometry(0.2, 0.3, 3.2, 6), '#8a6a45', x, 1.6, z);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = add(new BoxGeometry(2.2, 0.12, 0.5), '#3f9a4a', x + Math.cos(a) * 1.0, 3.3, z + Math.sin(a) * 1.0, -a);
      leaf.rotation.z = -0.35;
    }
  };
  palm(-7, -4);
  palm(7.5, -5);
  add(new SphereGeometry(1.1, 10, 8), '#ffcf3a', 9, 7, -20);
  return { group, sky: '#8fe0ff', ground: '#f2dfa6', sun: '#fff7d6', dispose: () => [...geometries, ...materials].forEach((o) => o.dispose()) };
}

export function PartyWorld({ figures, backdrop, quality = 'einfach', label, className }: PartyWorldProps) {
  const host = useRef<HTMLDivElement>(null);
  const input = useRef({ figures, quality });
  input.current = { figures, quality };
  const sync = useRef<(() => void) | null>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const renderer = new WebGLRenderer({ antialias: quality === 'schoen', alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.className = 'fig3d-canvas fig3d-party-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    element.appendChild(canvas);
    const scene = new Scene();
    const world = buildWorld(backdrop);
    scene.background = new Color(world.sky);
    scene.fog = new Fog(world.sky, 22, 46);
    const ground = new Mesh(new PlaneGeometry(80, 60), toon(world.ground));
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -10;
    scene.add(ground, world.group);
    scene.add(new HemisphereLight('#fff6e0', '#6b5a48', backdrop === 'nacht' ? 0.9 : 1.6));
    const sun = new DirectionalLight(world.sun, backdrop === 'nacht' ? 1.4 : 2.4);
    sun.position.set(-12, 22, 16);
    scene.add(sun, new AmbientLight('#ffffff', backdrop === 'nacht' ? 0.5 : 0.2));
    const camera = new PerspectiveCamera(30, 1, 1, 200);
    const stage = new Group();
    scene.add(stage);
    const actors = new Map<number, Actor>();
    const still = reduced();
    let frame = 0;

    const fit = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Sechs Spalten füllen genau die Breite auf der Ebene der Figuren.
      const half = Math.atan((PARTY_COLUMNS * SPACING) / 2 / DISTANCE);
      camera.fov = (2 * Math.atan(Math.tan(half) / camera.aspect) * 180) / Math.PI;
      camera.position.set(0, 2.3, DISTANCE);
      camera.lookAt(0, 1.1, 0);
      camera.updateProjectionMatrix();
    };

    const reconcile = () => {
      const { figures: wanted, quality: q } = input.current;
      const keep = new Set<number>();
      for (const w of wanted) {
        if (!w.figure) continue;
        keep.add(w.slot);
        let spec: FigureSpec | null = null;
        try {
          spec = parsePlayerFigure(w.figure);
        } catch {
          spec = null;
        }
        if (!spec) continue;
        let a = actors.get(w.slot);
        if (a && a.text !== w.figure) {
          stage.remove(a.figure.root);
          a.figure.dispose();
          actors.delete(w.slot);
          a = undefined;
        }
        if (!a) {
          const figure = buildFigure3d(spec, { who: 'both', quality: q });
          const size = figure.bounds.getSize(figure.bounds.min.clone());
          const scale = Math.min((SPACING * 1.1) / Math.max(size.y, 1), (SPACING * 0.95) / Math.max(size.x, 1));
          figure.root.scale.setScalar(scale);
          const centre = figure.bounds.getCenter(figure.bounds.min.clone());
          figure.root.position.set((w.slot - (PARTY_COLUMNS - 1) / 2) * SPACING - centre.x * scale, 0, -centre.z * scale);
          figure.root.rotation.y = (w.slot - (PARTY_COLUMNS - 1) / 2) * -0.07;
          ruesteSaum(figure.root);
          stage.add(figure.root);
          a = { slot: w.slot, text: w.figure, figure, clip: 'stehen', start: performance.now(), from: null, play: -1, want: 'stehen' };
          actors.set(w.slot, a);
        }
        if (a.want !== w.clip || a.play !== w.play) {
          const now = performance.now();
          a.from = { clip: a.clip, start: a.start, at: now };
          a.clip = w.clip;
          a.start = now;
          a.want = w.clip;
          a.play = w.play;
        }
      }
      for (const [slot, a] of actors) {
        if (keep.has(slot)) continue;
        stage.remove(a.figure.root);
        a.figure.dispose();
        actors.delete(slot);
      }
    };

    const draw = () => {
      const now = performance.now();
      for (const a of actors.values()) {
        const from = a.from && now - a.from.at < BLEND_MS ? { clip: a.from.clip, ms: now - a.from.start, t: (now - a.from.at) / BLEND_MS } : undefined;
        const time = still && a.clip === 'stehen' ? 0 : now - a.start;
        const ended = a.figure.pose(a.clip, time, from ? { from } : {});
        if (ended && a.clip !== 'stehen') {
          a.from = { clip: a.clip, start: a.start, at: now };
          a.clip = 'stehen';
          a.start = now;
        }
      }
      renderer.render(scene, camera);
    };
    const loop = () => {
      draw();
      frame = requestAnimationFrame(loop);
    };
    sync.current = () => {
      reconcile();
      draw();
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      fit();
      draw();
    }) : null;
    observer?.observe(element);
    fit();
    reconcile();
    if (still) draw();
    else frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      sync.current = null;
      for (const a of actors.values()) a.figure.dispose();
      world.dispose();
      ground.geometry.dispose();
      (ground.material as MeshToonMaterial).dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
    // Die Szene wird je Hintergrund und Qualität neu gebaut; die Figuren gleicht `sync` ab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backdrop, quality, label]);

  useEffect(() => {
    sync.current?.();
  }, [figures]);

  return <div ref={host} className={`fig3d-party${className ? ` ${className}` : ''}`} style={{ position: 'relative', width: '100%', height: '100%' }} />;
}
