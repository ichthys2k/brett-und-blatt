/**
 * Der Wettstreit in 3D. Dasselbe Protokoll wie in `Film.tsx`, derselbe Zustand aus `filmStateAt`; gezeichnet wird nur,
 * wenn sich Zeit oder Größe ändern (keine eigene Bildschleife). Balken, Sterne und Namen bleiben scharfes HTML.
 */
import { usePrefersReducedMotion } from '@brett-und-blatt/ui';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { FIELD_COLS, FIGURES } from '../../data';
import { ARENA_ROWS, filmStateAt, FULL_PUSTE, type Film, type FilmState } from '../../sim';
import { ItemIcon, Stars } from '../figures';
import { TEAM_COLOR } from '../look';
import { boardPoint, filmBox, fitCamera, toScreen } from './camera';
import { buildFigure, createKit, type Kit } from './models';

interface Piece {
  root: THREE.Group;
  model: THREE.Group;
  puddle: THREE.Mesh;
  snow: THREE.Mesh;
  slow: THREE.Mesh;
  haste: THREE.Mesh;
}
interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  kit: Kit;
  pieces: Piece[];
  balls: THREE.Mesh[];
  bursts: THREE.Mesh[];
}

const LEAN = 0.22;

const flat = (mesh: THREE.Mesh, y: number): THREE.Mesh => {
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
};

function buildStage(canvas: HTMLCanvasElement, film: Film): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const kit = createKit();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a93a8', 2.1));
  const sun = new THREE.DirectionalLight('#fff1d6', 1.5);
  sun.position.set(-4, 8, 6);
  scene.add(sun);
  // Holzrahmen und verschneite Felder.
  const slab = new THREE.Mesh(kit.geo('slab', () => new THREE.BoxGeometry(FIELD_COLS + 0.24, 0.3, ARENA_ROWS + 0.24)), kit.mat('#8d5a35'));
  slab.position.y = -0.17;
  scene.add(slab);
  const tile = kit.geo('tile', () => new THREE.BoxGeometry(0.97, 0.04, 0.97));
  for (let y = 0; y < ARENA_ROWS; y += 1) {
    for (let x = 0; x < FIELD_COLS; x += 1) {
      const m = new THREE.Mesh(tile, kit.mat((x + y) % 2 ? '#c3d6e8' : '#dde9f4'));
      m.position.copy(boardPoint(x, y, -0.02));
      scene.add(m);
    }
  }
  const middle = new THREE.Mesh(kit.geo('middle', () => new THREE.BoxGeometry(FIELD_COLS, 0.02, 0.07)), kit.mat('#2f7d5c'));
  middle.position.y = 0.005;
  scene.add(middle);

  const pieces = film.units.map((unit): Piece => {
    const root = new THREE.Group();
    const model = buildFigure(unit.figure, kit);
    const size = 1.12 + (unit.stars - 1) * 0.07;
    model.scale.setScalar(size);
    // Sockel in der Farbe der Seite.
    const base = new THREE.Mesh(kit.geo('base', () => new THREE.CylinderGeometry(0.42, 0.45, 0.07, 28)), kit.mat(TEAM_COLOR[unit.side]));
    base.position.y = 0.035;
    model.position.y = 0.07;
    // Leicht zurückgelehnt: So zeigt das Gesicht zur Kamera, auch unter einer Hutkrempe.
    model.rotation.x = -LEAN;
    const puddle = flat(new THREE.Mesh(kit.geo('puddle', () => new THREE.CircleGeometry(0.47, 28)), kit.mat('#3f8fd0', 0.55)), 0.09);
    const snow = new THREE.Mesh(kit.geo('dome', () => new THREE.SphereGeometry(0.47, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)), kit.mat('#ffffff', 0.82, 0.25));
    snow.position.y = 0.05;
    const slow = flat(new THREE.Mesh(kit.geo('halo', () => new THREE.RingGeometry(0.43, 0.54, 32)), kit.mat('#2f8fe0', 0.95, 0.5)), 0.085);
    const haste = flat(new THREE.Mesh(kit.geo('halo2', () => new THREE.RingGeometry(0.54, 0.6, 32)), kit.mat('#ff8a1e', 0.95, 0.6)), 0.085);
    root.add(base, model, puddle, snow, slow, haste);
    scene.add(root);
    return { root, model, puddle, snow, slow, haste };
  });
  return { renderer, scene, kit, pieces, balls: [], bursts: [] };
}

/** Nasse Figuren: alles in einem blassen Blau, kippt zur Seite. */
function setWet(stage: Stage, piece: Piece, wet: boolean): void {
  piece.model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.userData.dry ??= o.material;
    o.material = wet ? stage.kit.mat('#8aa9c4', 0.7) : (o.userData.dry as THREE.Material);
  });
}

function pool(stage: Stage, list: THREE.Mesh[], n: number, make: () => THREE.Mesh): void {
  while (list.length < n) {
    const mesh = make();
    stage.scene.add(mesh);
    list.push(mesh);
  }
  list.forEach((m, i) => (m.visible = i < n));
}

function update(stage: Stage, film: Film, state: FilmState, time: number, still: boolean): void {
  state.units.forEach((now, i) => {
    const piece = stage.pieces[i]!;
    piece.root.position.copy(boardPoint(now.x, now.y));
    const moving = !still && !now.out && !now.snowedIn && !state.done && time > 0;
    piece.model.position.y = 0.07 + (moving ? Math.abs(Math.sin(time * 0.28 + i * 1.7)) * 0.04 : 0);
    piece.model.rotation.z = now.out ? 0.28 : 0;
    if (piece.root.userData.wet !== now.out) {
      setWet(stage, piece, now.out);
      piece.root.userData.wet = now.out;
    }
    piece.puddle.visible = now.out;
    piece.snow.visible = now.snowedIn && !now.out;
    piece.slow.visible = now.slow && !now.out;
    piece.haste.visible = now.haste && !now.out;
  });
  pool(stage, stage.balls, state.balls.length, () => new THREE.Mesh(stage.kit.geo('ball', () => new THREE.SphereGeometry(0.12, 14, 10)), stage.kit.mat('#ffffff', 1, 0.35)));
  state.balls.forEach((ball, i) => {
    const a = state.units[ball.from]!;
    const b = state.units[ball.to]!;
    const p = Math.max(0, Math.min(1, ball.progress));
    const mesh = stage.balls[i]!;
    mesh.position.copy(boardPoint(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p, 0.65 + (still ? 0 : Math.sin(Math.PI * p) * 0.9)));
    mesh.scale.setScalar(ball.double ? 1.55 : 1);
    mesh.material = stage.kit.mat(ball.double ? '#ffd76a' : '#ffffff', 1, 0.35);
  });
  pool(stage, stage.bursts, state.abilities.length, () => flat(new THREE.Mesh(stage.kit.geo('burst', () => new THREE.RingGeometry(0.5, 0.66, 40)), stage.kit.mat('#f0a818', 0.95, 0.6)), 0.12));
  state.abilities.forEach((ability, i) => {
    const mesh = stage.bursts[i]!;
    mesh.position.copy(boardPoint(ability.x, ability.y, 0.12));
    mesh.scale.setScalar(still ? 1.2 : 0.7 + ability.age * 0.2);
  });
}

export default function Arena3d({ film, time, cell, maxWidth, onFail }: { film: Film; time: number; cell: number; maxWidth: number; onFail: () => void }) {
  const still = usePrefersReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const height = ARENA_ROWS * cell;
  // In 3D darf das Bild breiter sein als das 2D-Feld.
  const width = Math.max(FIELD_COLS * cell, Math.floor(Math.min(maxWidth, height * 1.4)));
  const state = filmStateAt(film, time);
  const box = filmBox(film);
  const { minX, maxX, minY, maxY } = box;
  const camera = useMemo(() => fitCamera(width, height, { minX, maxX, minY, maxY }), [width, height, minX, maxX, minY, maxY]);
  const failed = useRef(onFail);
  failed.current = onFail;

  // Die Szene hängt nur an den Figuren. Online kommt mit jeder Nachricht ein neues Film-Objekt desselben Wettstreits;
  // dafür wird nicht neu gebaut.
  const cast = film.units.map((u) => `${u.figure}:${u.stars}:${u.side}`).join(',');
  const latest = useRef(film);
  latest.current = film;
  const sized = useRef('');

  useEffect(() => {
    const el = canvas.current!;
    let built: Stage;
    try {
      built = buildStage(el, latest.current);
      sized.current = '';
    } catch {
      failed.current();
      return;
    }
    const lost = () => failed.current();
    el.addEventListener('webglcontextlost', lost);
    setStage(built);
    return () => {
      el.removeEventListener('webglcontextlost', lost);
      built.kit.dispose();
      built.renderer.dispose();
      setStage(null);
    };
  }, [cast]);

  useLayoutEffect(() => {
    if (!stage || stage.pieces.length !== film.units.length) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    // `setSize` legt den Bildspeicher neu an, also nur, wenn sich die Größe wirklich ändert.
    if (sized.current !== `${width}x${height}@${ratio}`) {
      sized.current = `${width}x${height}@${ratio}`;
      stage.renderer.setPixelRatio(ratio);
      stage.renderer.setSize(width, height, false);
    }
    update(stage, film, state, time, still);
    stage.renderer.render(stage.scene, camera);
  });

  const trocken = (side: number) => state.units.filter((u, i) => !u.out && film.units[i]!.side === side).length;
  // Breite eines Feldes vorn im Bild, daran hängt die Größe der Beschriftung.
  const em = toScreen(camera, boardPoint(1, maxY), width, height).left - toScreen(camera, boardPoint(0, maxY), width, height).left;
  return (
    <div className="tr-arena tr-arena-3d" style={{ width, height, ['--tr-cell' as string]: `${cell}px` }} role="img" aria-label={`Wettstreit in 3D: ${trocken(0)} eigene und ${trocken(1)} andere Figuren sind noch trocken.`}>
      <canvas ref={canvas} style={{ width, height }} />
      {stage &&
        film.units.map((unit, i) => {
          const now = state.units[i]!;
          // Unter der Figur (wie in 2D), damit die Balken die Reihe dahinter nicht verdecken.
          const foot = toScreen(camera, boardPoint(now.x, now.y + 0.47, 0.06), width, height);
          return (
            <span key={i} className="tr-tag" style={{ left: foot.left, top: Math.min(height - 18, foot.top), width: Math.min(44, em * 0.6), zIndex: 3 + Math.round(now.y) }}>
              {now.out ? (
                <span className="tr-wet-label">nass</span>
              ) : (
                <>
                  <span className="tr-bar">
                    <span className="tr-bar-dry" style={{ width: `${(100 * now.dry) / unit.max}%`, background: TEAM_COLOR[unit.side] }} />
                    {now.shield > 0 && <span className="tr-bar-shield" style={{ width: `${Math.min(100, (100 * now.shield) / unit.max)}%` }} />}
                  </span>
                  {FIGURES[unit.figure].ability && (
                    <span className="tr-bar tr-bar-thin">
                      <span className="tr-bar-puste" style={{ width: `${(100 * now.puste) / FULL_PUSTE}%` }} />
                    </span>
                  )}
                  <span className="tr-tag-line">
                    <Stars count={unit.stars} />
                    {unit.item && <ItemIcon item={unit.item} className="tr-tag-item" />}
                  </span>
                </>
              )}
            </span>
          );
        })}
      {stage &&
        state.abilities.map((ability) => {
          const at = toScreen(camera, boardPoint(ability.x, ability.y, 1.7), width, height);
          return (
            <span key={ability.unit} className="tr-callout" style={{ left: Math.max(40, Math.min(width - 40, at.left)), top: Math.max(10, at.top) }}>
              {FIGURES[film.units[ability.unit]!.figure].ability?.name}
            </span>
          );
        })}
    </div>
  );
}
