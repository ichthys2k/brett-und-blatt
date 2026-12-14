import { serializePlayerFigure, type FigureHead, type FigureSpec } from '@brett-und-blatt/engine';
import { useEffect, useRef } from 'react';
import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { buildFigure3d, type Figure3d } from './build';
import type { Figure3dQuality } from './light';

/*
 * Bühne für die Klötzchen-Figur (#1587): eine Leinwand, eine Kamera, Licht von oben links (Stilbibel). Ziehen dreht die
 * Figur, Pfeiltasten auch. Ein neuer Wert in `play` spielt `clip` von vorn; einmalige Clips enden in „stehen“.
 * Mit „Bewegung reduzieren“ steht die Figur still, außer ein Clip wird ausdrücklich abgespielt.
 */

export interface FigureStageProps {
  spec: FigureSpec;
  label: string;
  quality?: Figure3dQuality;
  clip?: string;
  /** Hochzählen spielt `clip` erneut ab. */
  play?: number;
  who?: 'both' | 'person' | 'pet';
  head?: FigureHead;
  bot?: boolean;
  className?: string;
  onDone?: () => void;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export function FigureStage({ spec, label, quality = 'einfach', clip = 'stehen', play = 0, who = 'both', head, bot, className, onDone }: FigureStageProps) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; figure: Figure3d | null; yaw: number; clip: string; start: number; draw: () => void; done?: () => void } | null>(null);
  const text = serializePlayerFigure(spec);

  // Leinwand, Licht und Schleife einmal je Bühne
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const renderer = new WebGLRenderer({ antialias: quality === 'schoen', alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.className = 'fig3d-canvas';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    element.appendChild(canvas);
    const scene = new Scene();
    scene.add(new HemisphereLight('#fff6e0', '#6b5a48', 1.6));
    const sun = new DirectionalLight('#fff3dc', 2.4);
    sun.position.set(-12, 22, 16);
    scene.add(sun);
    const camera = new PerspectiveCamera(28, 1, 1, 1000);
    let frame = 0;
    const st = {
      renderer,
      scene,
      camera,
      figure: null as Figure3d | null,
      yaw: -0.45,
      clip: 'stehen',
      start: performance.now(),
      draw: () => undefined as void,
      done: undefined as (() => void) | undefined,
    };
    const still = reduced();
    const draw = () => {
      if (st.figure) {
        st.figure.root.rotation.y = st.yaw;
        const ended = st.figure.pose(st.clip, still && st.clip === 'stehen' ? 0 : performance.now() - st.start);
        if (ended && st.clip !== 'stehen') {
          st.clip = 'stehen';
          st.start = performance.now();
          st.done?.();
        }
      }
      renderer.render(scene, camera);
    };
    st.draw = draw;
    const loop = () => {
      draw();
      frame = requestAnimationFrame(loop);
    };
    if (still) draw();
    else frame = requestAnimationFrame(loop);
    const resize = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      frame3d(st.figure, camera);
      draw();
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(element);
    resize();
    // Drehen mit Finger, Maus und Pfeiltasten
    let drag: { x: number; yaw: number } | null = null;
    const down = (event: PointerEvent) => {
      drag = { x: event.clientX, yaw: st.yaw };
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!drag) return;
      st.yaw = drag.yaw + (event.clientX - drag.x) * 0.012;
      if (still) draw();
    };
    const up = () => (drag = null);
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      st.yaw += event.key === 'ArrowLeft' ? -0.3 : 0.3;
      if (still) draw();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('keydown', key);
    state.current = st;
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('keydown', key);
      st.figure?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      state.current = null;
    };
  }, [quality]);

  // Figur neu bauen, wenn sich Beschreibung oder Art ändern
  useEffect(() => {
    const st = state.current;
    if (!st) return;
    st.figure?.dispose();
    if (st.figure) st.scene.remove(st.figure.root);
    const figure = buildFigure3d(spec, { who, quality, ...(head ? { head } : {}), ...(bot ? { bot } : {}) });
    st.figure = figure;
    st.scene.add(figure.root);
    frame3d(figure, st.camera);
    st.draw();
    // `spec` steckt vollständig in `text`.
  }, [text, who, quality, head, bot]);

  // Clip abspielen
  useEffect(() => {
    const st = state.current;
    if (!st) return;
    st.clip = clip;
    st.start = performance.now();
    st.done = onDone;
    st.draw();
  }, [clip, play, onDone]);

  useEffect(() => {
    state.current?.renderer.domElement.setAttribute('aria-label', label);
  }, [label]);

  return <div ref={host} className={`fig3d-stage${className ? ` ${className}` : ''}`} style={{ touchAction: 'pan-y', position: 'relative', width: '100%', height: '100%' }} />;
}

/** Kamera so stellen, dass die ganze Figur mit etwas Luft zu sehen ist (auch gedreht). */
function frame3d(figure: Figure3d | null, camera: PerspectiveCamera): void {
  if (!figure) return;
  const centre = figure.bounds.getCenter(new Vector3());
  const size = figure.bounds.getSize(new Vector3());
  const reach = Math.max(size.x, size.z) * 1.05;
  const tall = size.y * 1.25;
  const fov = (camera.fov * Math.PI) / 180;
  const distance = Math.max(tall / 2 / Math.tan(fov / 2), reach / 2 / Math.tan(fov / 2) / camera.aspect) + reach / 2;
  figure.root.position.set(-centre.x, 0, -centre.z);
  camera.position.set(0, centre.y + size.y * 0.12, distance);
  camera.lookAt(0, centre.y, 0);
  camera.near = Math.max(0.5, distance / 20);
  camera.far = distance * 4;
  camera.updateProjectionMatrix();
}
