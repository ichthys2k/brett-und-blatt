import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

import { GRAUKARTE_1KM } from '../map';
import type { Vec2 } from '../types';
import type { Controller } from './controller';
import type { ClientStore } from './store';

/*
 * Karte als Zeichenfläche: Orte, Lagerfeuer, Route des Luftschiffs, Sturmkreis und nächster Kreis, eigenes Squad,
 * gesehene Fremde, Marken, Glöckchen und Absprungziel. Norden ist oben (-z).
 */

export function MapCanvas({ store, controller, size, names = false, onPick, label }: { store: ClientStore; controller: Controller; size: number; names?: boolean; onPick?: (at: Vec2) => void; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const map = GRAUKARTE_1KM;
  useEffect(() => {
    const draw = () => {
      const canvas = ref.current;
      const view = store.view;
      const g = canvas?.getContext('2d');
      if (!canvas || !g || !view) return;
      const px = canvas.width;
      const k = px / map.size;
      const at = (x: number, z: number): [number, number] => [(x + map.size / 2) * k, (z + map.size / 2) * k];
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
      g.fillStyle = '#e3edf4';
      g.fillRect(0, 0, px, px);
      for (const p of map.places) {
        dot(p.x, p.z, p.r * k, p.class === 'hot' ? '#d9b48a' : p.class === 'town' ? '#a9c9e0' : '#b9d9ae');
        if (names) {
          const [cx, cy] = at(p.x, p.z);
          g.fillStyle = '#1d2c40';
          g.font = `bold ${Math.round(px / 36)}px sans-serif`;
          g.textAlign = 'center';
          g.fillText(p.name, cx, cy + 4);
        }
      }
      g.fillStyle = '#8a7a68';
      for (const b of map.obstacles) g.fillRect(...at(b.x - b.w / 2, b.z - b.d / 2), Math.max(1, b.w * k), Math.max(1, b.d * k));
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
      if (view.storm.stage !== 'done') circle(view.storm.next.x, view.storm.next.z, view.storm.next.r, '#ffffff', [unit * 4, unit * 3]);
      if (view.phase === 'flight') {
        g.beginPath();
        g.moveTo(...at(view.ship.fx, view.ship.fz));
        g.lineTo(...at(view.ship.tx, view.ship.tz));
        g.strokeStyle = '#c0334f';
        g.lineWidth = Math.max(2, unit * 1.6);
        g.stroke();
        dot(view.ship.x, view.ship.z, unit * 5, '#d8566b', '#ffffff');
      }
      for (const c of map.campfires) dot(c.x, c.z, unit * 2.6, '#ff8c2a', '#7a3d0a');
      for (const d of view.drops) dot(d.x, d.z, unit * 4, '#d8432f', '#ffffff');
      for (const b of view.bells) dot(b.x, b.z, unit * 3, '#d4a017', '#5b4300');
      for (const o of view.others) dot(o.x, o.z, unit * 2.8, '#c2562f', '#ffffff');
      for (const p of view.pings) dot(p.x, p.z, unit * 4.5, p.kind === 'hilfe' ? '#e0444a' : '#2f8fe0', '#ffffff');
      for (const f of view.own) if (f.state !== 'out') dot(f.x, f.z, unit * (f.id === store.me ? 4.5 : 3.5), f.id === store.me ? '#14663a' : '#3fbf6f', '#ffffff');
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
    };
    draw();
    const id = window.setInterval(draw, 120);
    return () => window.clearInterval(id);
  }, [store, controller, map, names, size]);
  const pick = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!onPick) return;
    const r = e.currentTarget.getBoundingClientRect();
    onPick({ x: ((e.clientX - r.left) / r.width - 0.5) * map.size, z: ((e.clientY - r.top) / r.height - 0.5) * map.size });
  };
  return <canvas ref={ref} className="sng-map-canvas" width={size} height={size} role="img" aria-label={label} onPointerDown={pick} />;
}
