/* Lupe über dem Finger: ein kleiner Plan der Felder ringsum, damit der Finger das Ziel nicht verdeckt. */
import { BUILDINGS, DX, DY, laneDir } from '@brett-und-blatt/fabrik';
import { useEffect, useRef } from 'react';
import type { LupenOrt } from './BauZeiger';
import type { Vorschau } from './bauer';
import type { Bau } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';

const GROSS = 132;
const FELDER = 7;
const JE = GROSS / FELDER;

export function Lupe({ ort, bau, vorschau, breite }: { ort: LupenOrt; bau: Bau; vorschau: Vorschau; breite: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    const [x0, y0] = [(ort.feld % bau.breite) - (FELDER >> 1), Math.floor(ort.feld / bau.breite) - (FELDER >> 1)];
    const lage = (feld: number): [number, number] => [((feld % bau.breite) - x0) * JE, (Math.floor(feld / bau.breite) - y0) * JE];
    const kasten = (feld: number, b: number, h: number, farbe: string): void => {
      const [x, y] = lage(feld);
      c.fillStyle = farbe;
      c.fillRect(x + 1, y + 1, b * JE - 2, h * JE - 2);
    };
    const pfeil = (feld: number, dir: number, belag: string, farbe: string): void => {
      kasten(feld, 1, 1, belag);
      const [x, y] = lage(feld);
      const [mx, my, d] = [x + JE / 2, y + JE / 2, JE * 0.26];
      c.strokeStyle = farbe;
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(mx - (DX[dir]! + DY[dir]!) * d, my - (DY[dir]! - DX[dir]!) * d);
      c.lineTo(mx + DX[dir]! * d, my + DY[dir]! * d);
      c.lineTo(mx - (DX[dir]! - DY[dir]!) * d, my - (DY[dir]! + DX[dir]!) * d);
      c.stroke();
    };
    c.fillStyle = '#5c7a3d';
    c.fillRect(0, 0, GROSS, GROSS);
    for (let y = 0; y < FELDER; y++) {
      for (let x = 0; x < FELDER; x++) {
        if (x + x0 < 0 || y + y0 < 0 || x + x0 >= bau.breite || y + y0 >= bau.hoehe) continue;
        const feld = (y + y0) * bau.breite + x + x0;
        kasten(feld, 1, 1, '#a8c47c');
        const wert = bau.spuren[feld * 2 + 1] || bau.spuren[feld * 2];
        if (wert) pfeil(feld, laneDir(wert), bau.spuren[feld * 2 + 1] ? '#8a5a2b' : '#3a281a', '#f0dcb8');
      }
    }
    for (const b of bau.gebaeude) kasten(b.at, BUILDINGS[b.type]!.width, BUILDINGS[b.type]!.height, '#d8a765');
    for (const h of vorschau.haeuser) kasten(h.at, BUILDINGS[h.type]!.width, BUILDINGS[h.type]!.height, h.geht ? '#35d07f' : '#ff4b3a');
    for (const b of vorschau.bahn) pfeil(b.at, b.dir, '#35d07f', '#0d3b24');
    for (const f of vorschau.falsch) kasten(f, 1, 1, '#ff4b3a');
    for (const f of vorschau.weg) kasten(f, 1, 1, '#ff9a2e');
    c.strokeStyle = '#ffe14d';
    c.lineWidth = 3;
    c.strokeRect((FELDER >> 1) * JE, (FELDER >> 1) * JE, JE, JE);
  }, [ort, bau, vorschau]);
  // Über dem Finger, ganz oben am Bildschirm daneben.
  const platz = ort.y >= GROSS + 48
    ? { left: Math.min(breite - GROSS - 6, Math.max(6, ort.x - GROSS / 2)), top: ort.y - GROSS - 48 }
    : { left: ort.x < breite / 2 ? ort.x + 52 : ort.x - GROSS - 52, top: Math.max(6, ort.y - GROSS / 2) };
  return <canvas ref={ref} className="ezw-lupe" width={GROSS} height={GROSS} style={platz} aria-hidden="true" />;
}
