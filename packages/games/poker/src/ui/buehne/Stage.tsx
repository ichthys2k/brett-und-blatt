/*
 * Die Poker-Bühne: Gewölbekeller hinter dem Bücherregal, runder Tisch, die Gäste im Halbkreis und der feste Blick vom
 * eigenen Platz. Nur das Bild – Namen, Karten und Knöpfe liegen als gewöhnliches HTML darüber; dafür meldet die Bühne,
 * wo im Bild jeder Gast sitzt.
 */
import { buildGuest, type Guest } from '@brett-und-blatt/figur3d/gaeste';
import { useEffect, useRef } from 'react';
import { regieFuer } from './regie';
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DirectionalLight, HemisphereLight, Material, Mesh, MeshToonMaterial,
  PerspectiveCamera, PlaneGeometry, PointLight, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';

export interface StageGuest {
  seat: number;
  /** Kennung der Stammtisch-Figur oder `null`. */
  figure: string | null;
  /** Was die Figur gerade sagt bzw. als *Geste* zeigt. */
  line: string | null;
  cheering: boolean;
  /** Spielt die laufende Hand noch mit (verdeckte Karten vor dem Platz). */
  cards: boolean;
  chips: number;
}

/** Lage eines Gasts im Bild, in Prozent der Bühne: über dem Kopf und vor dem Platz. */
export interface GuestSpot {
  head: { x: number; y: number };
  plate: { x: number; y: number };
  /** Schmale oder flache Bühne: Schild über den Kopf statt auf den Tisch. */
  above: boolean;
}

const TABLE_Y = 11.5;
const FRAME_MS = 33;
const CHIP_COLORS = ['#e8b43a', '#c0302a', '#3a6ea8', '#f4f1e6'];

const place = (index: number, count: number, radius: number) => {
  const spread = count <= 1 ? 0 : Math.min(170, 48 * (count - 1));
  const angle = count <= 1 ? 0 : ((-spread / 2 + (spread * index) / (count - 1)) * Math.PI) / 180;
  return { angle, x: Math.sin(angle) * radius, z: -Math.cos(angle) * radius };
};

export default function Stage({ guests, onSpots }: { guests: StageGuest[]; onSpots: (spots: Record<number, GuestSpot>) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ guests, onSpots });
  live.current = { guests, onSpots };
  // Neu gebaut wird nur, wenn andere Leute am Tisch sitzen.
  const cast = guests.map((g) => `${g.seat}:${g.figure ?? ''}`).join('|');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    el.appendChild(renderer.domElement);
    const scene = new Scene();
    scene.background = new Color('#231a16');
    scene.add(new HemisphereLight('#ffe9c8', '#3a2a22', 1.25));
    const sun = new DirectionalLight('#ffdcab', 1.7);
    sun.position.set(-18, 40, 30);
    scene.add(sun);

    const owned: { geometry: BufferGeometry; material: Material }[] = [];
    const mats = new Map<string, MeshToonMaterial>();
    const add = (geometry: BufferGeometry, color: string, x: number, y: number, z: number, ry = 0) => {
      let material = mats.get(color);
      if (!material) mats.set(color, (material = new MeshToonMaterial({ color })));
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      scene.add(mesh);
      owned.push({ geometry, material });
      return mesh;
    };

    const list = live.current.guests;
    const radius = list.length > 5 ? 30 : 25;
    const tableRadius = radius - 4;
    const size = list.length > 3 ? 0.82 : 0.95;

    add(new PlaneGeometry(300, 300).rotateX(-Math.PI / 2), '#4a382c', 0, -0.1, 0);
    const brick = new BoxGeometry(7.6, 3.8, 2);
    for (let row = 0; row < 16; row++) for (let i = -12; i <= 12; i++) add(brick, ['#6d625a', '#776a60', '#625750'][(row * 7 + i * 5 + 90) % 3]!, i * 8 + (row % 2) * 4, row * 4 + 2, -radius - 13);
    // Das Bücherregal, durch das man hereinkam.
    add(new BoxGeometry(16, 30, 3), '#5a3b26', -34, 15, -radius - 10.5);
    const book = new BoxGeometry(1.1, 3.6, 1);
    for (let s = 0; s < 5; s++) for (let b = 0; b < 11; b++) add(book, ['#8a2f2a', '#2f5e4a', '#33507a', '#b08a3a', '#5a3b6a'][(b + s) % 5]!, -40 + b * 1.2, 5 + s * 5.4, -radius - 8.7);
    for (const x of [-18, 18]) {
      add(new CylinderGeometry(0.4, 0.4, 3, 8), '#f4ead0', x, 24, -radius - 11);
      add(new SphereGeometry(0.6, 10, 8), '#ffb347', x, 26.2, -radius - 11);
      const flame = new PointLight('#ff9d3c', 260, 70);
      flame.position.set(x, 26, -radius - 7);
      scene.add(flame);
    }
    // Taverne: Balken, Tresen mit Fässern und Bechern, Kamin und Leuchterring.
    const beam = new BoxGeometry(2.4, 52, 2.4);
    for (const x of [-48, -24, 24, 48]) add(beam, '#4a2f1b', x, 26, -radius - 11);
    add(new BoxGeometry(110, 2.4, 2.6), '#4a2f1b', 0, 38, -radius - 10.8);
    add(new BoxGeometry(22, 10, 5), '#6b4222', 35, 5, -radius - 6);
    add(new BoxGeometry(24, 1.2, 6.5), '#8a5a32', 35, 10.6, -radius - 5.6);
    const mug = new CylinderGeometry(0.9, 0.8, 2, 12);
    for (const x of [27, 31, 40]) add(mug, '#c9a26a', x, 12.2, -radius - 4.5);
    const barrel = new CylinderGeometry(3.6, 3.6, 7, 16).rotateX(Math.PI / 2);
    for (const [x, y] of [[30, 17], [38, 17], [34, 24]] as const) add(barrel, '#8a5a32', x, y, -radius - 9);
    add(new BoxGeometry(18, 16, 3), '#57504a', 0, 8, -radius - 11);
    add(new BoxGeometry(11, 10, 1), '#1b1210', 0, 5, -radius - 9.2);
    for (const [x, h] of [[-2.5, 3.4], [0, 5], [2.6, 3]] as const) add(new CylinderGeometry(0, 1.6, h, 8), '#ff8a2a', x, h / 2 + 0.4, -radius - 8.6);
    add(new BoxGeometry(21, 1.4, 5), '#8a5a32', 0, 16.6, -radius - 10);
    const hearth = new PointLight('#ff7a2a', 320, 60);
    hearth.position.set(0, 7, -radius - 5);
    scene.add(hearth);
    add(new CylinderGeometry(9, 9, 0.7, 24, 1, true), '#3a2a1c', 0, 36, -radius * 0.4);
    const candle = new CylinderGeometry(0.35, 0.35, 2, 8);
    const spark = new SphereGeometry(0.45, 8, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(candle, '#f4ead0', Math.sin(a) * 9, 37.2, -radius * 0.4 + Math.cos(a) * 9);
      add(spark, '#ffd27a', Math.sin(a) * 9, 38.7, -radius * 0.4 + Math.cos(a) * 9);
    }

    add(new CylinderGeometry(tableRadius, tableRadius, 1.6, 64), '#6b4222', 0, TABLE_Y - 0.5, 0);
    add(new CylinderGeometry(tableRadius - 2, tableRadius - 2, 0.3, 64), '#2f6b4f', 0, TABLE_Y + 0.4, 0);

    const card = new BoxGeometry(2.1, 0.12, 3);
    const chip = new CylinderGeometry(0.7, 0.7, 0.34, 18);
    const seats: { seat: number; guest: Guest; holder: Mesh[]; chips: Mesh[]; base: number; head: Vector3; plate: Vector3; cheerSince: number | null; line: string | null; lineSince: number }[] = list.map((info, index) => {
      const at = place(index, list.length, radius);
      const guest = buildGuest(info.figure, info.seat);
      const root = guest.figure.root;
      root.position.set(at.x, 0, at.z);
      root.rotation.y = -at.angle * 0.85;
      root.scale.multiplyScalar(size);
      scene.add(root);
      root.updateMatrixWorld(true);
      // Stuhllehne hinter dem Gast: Zusammen mit dem Tisch davor sieht er sitzend aus.
      const back = place(index, list.length, radius + 4);
      add(new BoxGeometry(9, 22, 1.2), '#4a2f1b', back.x, 11, back.z, -at.angle);
      const inner = place(index, list.length, tableRadius - 2.5);
      const holder = [-1.2, 1.2].map((d) => add(card, '#8a2f2a', inner.x + d * Math.cos(at.angle), TABLE_Y + 0.65, inner.z + d * Math.sin(at.angle), -at.angle + d * 0.06));
      const pile = place(index, list.length, tableRadius - 5.5);
      const front = place(index, list.length, tableRadius * 0.62);
      const chips = Array.from({ length: 8 }, (_, i) => add(chip, CHIP_COLORS[(index + Math.floor(i / 4)) % 4]!, pile.x + (i >= 4 ? 1.6 : 0), TABLE_Y + 0.75 + (i % 4) * 0.35, pile.z));
      return {
        seat: info.seat,
        guest,
        holder,
        chips,
        base: index * 377,
        head: new Vector3(at.x, guest.figure.bounds.max.y * size + 0.5, at.z),
        plate: new Vector3(front.x, TABLE_Y + 0.6, front.z),
        cheerSince: null,
        line: null,
        lineSince: 0,
      };
    });

    const camera = new PerspectiveCamera(40, 1, 1, 600);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // So weit zurück, dass alle Gäste nebeneinander ins Bild passen.
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const wide = Math.max(...seats.map((s) => Math.abs(s.head.x)), 8) + 7;
      const distance = Math.max(48, wide / (tan * camera.aspect) + radius * 0.35);
      camera.position.set(0, TABLE_Y + distance * 0.58, distance);
      camera.lookAt(0, TABLE_Y + 1, -radius * 0.25);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const spot = (v: Vector3) => {
        const p = v.clone().project(camera);
        return { x: (p.x + 1) * 50, y: (1 - p.y) * 50 };
      };
      const above = w < 640 || h < 400;
      live.current.onSpots(Object.fromEntries(seats.map((s) => [s.seat, { head: spot(s.head), plate: above ? spot(s.head) : spot(s.plate), above }])));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    let frame = 0;
    let last = -FRAME_MS;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < FRAME_MS || document.hidden) return;
      last = now;
      for (const s of seats) {
        const info = live.current.guests.find((g) => g.seat === s.seat);
        if (!info) continue;
        s.cheerSince = info.cheering ? (s.cheerSince ?? now) : null;
        if (info.line !== s.line) {
          s.line = info.line;
          s.lineSince = now;
        }
        const cue = info.line ? regieFuer(info.line) : null;
        // Die Geste spielt einmal zum Satzbeginn, der Ausdruck bleibt bis zum Satzende.
        const acting = cue !== null && now - s.lineSince < 2200;
        const clip = s.cheerSince !== null ? 'jubeln' : acting ? cue.clip : 'stehen';
        const ms = still ? 0 : s.cheerSince !== null ? now - s.cheerSince : acting ? now - s.lineSince : now + s.base;
        const talking = !still && info.line !== null && !info.line.startsWith('*');
        s.guest.play({ clip, ms, mood: s.cheerSince !== null ? 'lachen' : (cue?.mood ?? 'ruhig'), talking }, now);
        for (const m of s.holder) m.visible = info.cards;
        const stack = Math.min(s.chips.length, Math.ceil(info.chips / 250));
        s.chips.forEach((m, i) => (m.visible = i < stack));
      }
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const s of seats) s.guest.figure.dispose();
      for (const o of owned) {
        o.geometry.dispose();
        o.material.dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [cast]);

  return <div ref={host} className="poker-buehne-canvas" aria-hidden="true" />;
}
