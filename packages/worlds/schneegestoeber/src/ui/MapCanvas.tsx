import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

import { reliefPixels } from '../gelaende';
import { outlines } from '../bau/orte';
import { PILES, VB_BROOK, VB_END, VB_HALF_W, VB_OUT_FROM, VB_OUT_TO } from '../modi';
import { areaOf, areaSize, boxesOf, buildingsOf, type Area, type MapSpec } from '../map';
import type { Vec2 } from '../types';
import type { Controller } from './controller';
import { returnMarks } from './progress';
import type { ClientStore } from './store';

/*
 * Karte als Zeichenfläche: Orte, Lagerfeuer, Route des Luftschiffs, Sturmkreis und nächster Kreis, eigenes Squad,
 * Verbündete, gesehene Fremde, Marken, Glöckchen und Absprungziel. Norden ist oben (-z).
 */

/** Orte, einzelne Kästen und die Umrisse der Bauten; steht fest, wird also nur einmal gezeichnet. */
function drawPlan(g: CanvasRenderingContext2D, map: MapSpec, x: number, z: number, size: number): void {
  const k = PICTURE / size;
  const [ox, oz] = [x - size / 2, z - size / 2];
  for (const p of map.places) {
    g.beginPath();
    g.arc((p.x - ox) * k, (p.z - oz) * k, p.r * k, 0, Math.PI * 2);
    g.fillStyle = p.class === 'hot' ? '#d9b48a' : p.class === 'town' ? '#a9c9e0' : '#b9d9ae';
    g.fill();
  }
  g.fillStyle = '#8a7a68';
  for (const b of boxesOf(map)) g.fillRect((b.x - b.w / 2 - ox) * k, (b.z - b.d / 2 - oz) * k, Math.max(1, b.w * k), Math.max(1, b.d * k));
  if (map.arena) {
    g.fillStyle = '#4d7a5c';
    for (const t of map.trees ?? []) {
      g.beginPath();
      g.arc((t.x - ox) * k, (t.z - oz) * k, t.r * k, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (const b of buildingsOf(map)) {
    const wall = b.kit === 'ruine' || b.kit === 'burgrest' || b.kit === 'pferch' || b.kit === 'schloss' || b.kit === 'kenney';
    const rock = b.kit === 'hoehle' || b.kit === 'wasserfall' || b.kit === 'quelle';
    g.fillStyle = rock ? '#5f646b' : wall || b.kit === 'turm' ? '#4a4038' : '#8c3f2f';
    // Mindestens so groß, dass man das Haus auch auf der kleinen Karte sieht.
    for (const r of outlines(b)) {
      const [w, d] = [Math.max(wall ? 1.2 : 3, (r.x1 - r.x0) * k), Math.max(wall ? 1.2 : 3, (r.z1 - r.z0) * k)];
      g.fillRect(((r.x0 + r.x1) / 2 - ox) * k - w / 2, ((r.z0 + r.z1) / 2 - oz) * k - d / 2, w, d);
    }
  }
}

/** Verbündete Squads (gemeinsam gegen Bots). */
const FRIEND = '#1b9aaa';

/** Reliefbild des gezeigten Quadrats, einmal aus dem Höhenfeld berechnet. */
const pictures = new Map<string, HTMLCanvasElement>();
const PICTURE = 480;
function picture(map: MapSpec, x: number, z: number, size: number): HTMLCanvasElement {
  const key = `${map.id}/${x}/${z}/${size}`;
  let c = pictures.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = PICTURE;
    const g = c.getContext('2d');
    if (g) {
      if (map.relief) {
        const data = g.createImageData(PICTURE, PICTURE);
        data.data.set(reliefPixels(map, x, z, size, PICTURE));
        g.putImageData(data, 0, 0);
      } else {
        g.fillStyle = '#e3edf4';
        g.fillRect(0, 0, PICTURE, PICTURE);
      }
      drawPlan(g, map, x, z, size);
    }
    if (pictures.size > 3) pictures.clear();
    pictures.set(key, c);
  }
  return c;
}

export interface MapPicture {
  map: MapSpec;
  store: ClientStore;
  controller: Controller;
  /** Schriftgröße der Ortsnamen in Bildpunkten; 0 = keine Namen. */
  names: number;
}

/** Zeichnet die ganze Karte (Ausschnitt der Runde als Quadrat) in `px` × `px` Bildpunkte. */
export function drawMap(g: CanvasRenderingContext2D, px: number, { map, store, controller, names }: MapPicture): void {
  const view = store.view;
  if (!view) return;
  const area: Area = view.area ?? areaOf(map);
  const span = areaSize(area);
  const { x: midX, z: midZ } = area;
  const k = px / span;
  const at = (x: number, z: number): [number, number] => [(x - midX + span / 2) * k, (z - midZ + span / 2) * k];
  const unit = px / 200;
  const dot = (x: number, z: number, r: number, fill: string, stroke?: string) => {
    const [cx, cy] = at(x, z);
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = Math.max(1, unit * 0.8);
      g.stroke();
    }
  };
  g.drawImage(picture(map, midX, midZ, span), 0, 0, px, px);
  if (names) {
    g.font = `bold ${Math.round(names)}px sans-serif`;
    g.textAlign = 'center';
    g.lineJoin = 'round';
    for (const p of map.places) {
      const [cx, cy] = at(p.x, p.z);
      if (cx < 0 || cy < 0 || cx > px || cy > px) continue;
      const half = g.measureText(p.name).width / 2 + 3;
      const tx = Math.max(half, Math.min(px - half, cx));
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      g.lineWidth = Math.max(2, unit * 1.2);
      g.strokeText(p.name, tx, cy + 4);
      g.fillStyle = '#1d2c40';
      g.fillText(p.name, tx, cy + 4);
    }
  }
  const circle = (x: number, z: number, r: number, stroke: string, dash: number[]) => {
    const [cx, cy] = at(x, z);
    g.beginPath();
    g.arc(cx, cy, r * k, 0, Math.PI * 2);
    g.setLineDash(dash);
    g.lineWidth = Math.max(1.5, unit * 1.2);
    g.strokeStyle = stroke;
    g.stroke();
    g.setLineDash([]);
  };
  if (view.phase !== 'flight' && view.phase !== 'lobby') {
    const [cx, cy] = at(view.storm.x, view.storm.z);
    g.beginPath();
    g.rect(0, 0, px, px);
    g.arc(cx, cy, Math.max(0, view.storm.r * k), 0, Math.PI * 2, true);
    g.fillStyle = 'rgba(70, 90, 160, 0.35)';
    g.fill('evenodd');
    circle(view.storm.x, view.storm.z, view.storm.r, '#3b4fa0', []);
  }
  if (view.storm.stage !== 'done') circle(view.storm.next.x, view.storm.next.z, view.storm.next.r, map.relief ? '#1f4fb8' : '#ffffff', [unit * 4, unit * 3]);
  if (view.phase === 'flight') {
    g.beginPath();
    g.moveTo(...at(view.ship.fx, view.ship.fz));
    g.lineTo(...at(view.ship.tx, view.ship.tz));
    g.strokeStyle = '#c0334f';
    g.lineWidth = Math.max(2, unit * 1.6);
    g.stroke();
    dot(view.ship.x, view.ship.z, unit * 5, '#d8566b', '#ffffff');
  }
  // Völkerball: Bach, beide Hälften und die Außenstreifen.
  if (view.mode === 'voelkerball') {
    const rect = (z0: number, z1: number, color: string, fill: boolean) => {
      const [x, y] = at(-VB_HALF_W, z0);
      const [x1, y1] = at(VB_HALF_W, z1);
      if (fill) {
        g.fillStyle = color;
        g.fillRect(x, y, x1 - x, y1 - y);
      } else {
        g.strokeStyle = color;
        g.lineWidth = Math.max(1, unit * 0.8);
        g.strokeRect(x, y, x1 - x, y1 - y);
      }
    };
    rect(-VB_BROOK + 0.15, VB_BROOK - 0.15, '#3d8fd1', true);
    for (const [z0, z1] of [[VB_BROOK, VB_END], [-VB_END, -VB_BROOK]] as const) rect(z0, z1, '#1f4f8a', false);
    for (const [z0, z1] of [[VB_OUT_FROM, VB_OUT_TO], [-VB_OUT_TO, -VB_OUT_FROM]] as const) rect(z0, z1, '#b4531f', false);
  }
  // Schneeballvorrat: die Haufen als weiße Rauten, damit man sie nicht mit Figuren verwechselt.
  if (view.mode === 'vorrat') {
    for (const p of PILES) {
      const [cx, cy] = at(p.x, p.z);
      const r = unit * 4.5;
      g.beginPath();
      g.moveTo(cx, cy - r);
      g.lineTo(cx + r, cy);
      g.lineTo(cx, cy + r);
      g.lineTo(cx - r, cy);
      g.closePath();
      g.fillStyle = '#ffffff';
      g.fill();
      g.strokeStyle = '#1f6fd0';
      g.lineWidth = Math.max(1.5, unit * 1.3);
      g.stroke();
    }
  }
  // Mit einer Mütze im Beutel leuchtet das nächste Lagerfeuer groß.
  const goal = returnMarks(view, store.me)[0];
  for (const c of map.campfires) dot(c.x, c.z, unit * (goal && c.x === goal.x && c.z === goal.z ? 5 : 2.6), '#ff8c2a', '#7a3d0a');
  for (const d of view.drops) dot(d.x, d.z, unit * 4, '#d8432f', '#ffffff');
  for (const b of view.bells) dot(b.x, b.z, unit * 3, '#d4a017', '#5b4300');
  for (const s of view.sleds) if (s.riders.length === 0) dot(s.x, s.z, unit * 2.8, '#7a4a21', '#ffe9c9');
  for (const o of view.others) dot(o.x, o.z, unit * 2.8, '#c2562f', '#ffffff');
  for (const f of view.friends) if (f.state !== 'out') dot(f.x, f.z, unit * (f.state === 'snowed' ? 4.5 : 3), f.state === 'snowed' ? '#e0444a' : FRIEND, '#ffffff');
  for (const p of view.pings) dot(p.x, p.z, unit * 4.5, p.kind === 'hilfe' ? '#e0444a' : '#2f8fe0', '#ffffff');
  for (const i of view.items) if (i.type === 'cap') dot(i.x, i.z, unit * 4, '#ffb347', '#7a3d0a');
  for (const f of view.own) if (f.state !== 'out') dot(f.x, f.z, unit * (f.id === store.me ? 4.5 : f.state === 'snowed' ? 5 : 3.5), f.state === 'snowed' ? '#e0444a' : f.id === store.me ? '#14663a' : '#3fbf6f', '#ffffff');
  const me = view.own.find((f) => f.id === store.me);
  if (me && me.state !== 'out') {
    const [cx, cy] = at(me.x, me.z);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.sin(controller.yaw) * unit * 11, cy - Math.cos(controller.yaw) * unit * 11);
    g.strokeStyle = '#14663a';
    g.lineWidth = Math.max(1.5, unit);
    g.stroke();
  }
  if (controller.target) {
    const [cx, cy] = at(controller.target.x, controller.target.z);
    g.strokeStyle = '#1d2c40';
    g.lineWidth = Math.max(2, unit * 1.4);
    g.beginPath();
    g.moveTo(cx - unit * 5, cy - unit * 5);
    g.lineTo(cx + unit * 5, cy + unit * 5);
    g.moveTo(cx + unit * 5, cy - unit * 5);
    g.lineTo(cx - unit * 5, cy + unit * 5);
    g.stroke();
  }
}

export function MapCanvas({ map, store, controller, size, names = false, onPick, label, cursor = null }: { map: MapSpec; store: ClientStore; controller: Controller; size: number; names?: boolean; onPick?: (at: Vec2) => void; label: string; cursor?: Vec2 | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pointer = useRef(cursor);
  pointer.current = cursor;
  // Gezeigt wird der Ausschnitt der Runde als Quadrat.
  const area: Area = store.view?.area ?? areaOf(map);
  const span = areaSize(area);
  const { x: midX, z: midZ } = area;
  useEffect(() => {
    const draw = () => {
      const canvas = ref.current;
      const view = store.view;
      const g = canvas?.getContext('2d');
      if (!canvas || !g || !view) return;
      drawMap(g, canvas.width, { map, store, controller, names: names ? canvas.width / 40 : 0 });
      const at = (x: number, z: number): [number, number] => [((x - midX) / span + 0.5) * canvas.width, ((z - midZ) / span + 0.5) * canvas.width];
      // Fadenkreuz des Controllers.
      if (pointer.current) {
        const [cx, cy] = at(pointer.current.x, pointer.current.z);
        for (const [color, width] of [['#ffffff', 5], ['#b3261e', 2.4]] as const) {
          g.strokeStyle = color;
          g.lineWidth = width;
          g.beginPath();
          g.arc(cx, cy, 12, 0, Math.PI * 2);
          for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            g.moveTo(cx + ux * 6, cy + uy * 6);
            g.lineTo(cx + ux * 20, cy + uy * 20);
          }
          g.stroke();
        }
      }
    };
    draw();
    const id = window.setInterval(draw, names ? 50 : 120);
    return () => window.clearInterval(id);
  }, [store, controller, map, names, size, midX, midZ, span]);
  const pick = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!onPick) return;
    const r = e.currentTarget.getBoundingClientRect();
    onPick({ x: midX + ((e.clientX - r.left) / r.width - 0.5) * span, z: midZ + ((e.clientY - r.top) / r.height - 0.5) * span });
  };
  return <canvas ref={ref} className="sng-map-canvas" width={size} height={size} role="img" aria-label={label} onPointerDown={pick} />;
}
