/*
 * Flugnetz der Greifenreisen auf der Karte: Linien, die gewählte Route und je Horst ein antippbarer Punkt mit Namen.
 */
import type { Sicht } from './kacheln';
import type { KartenStil } from './stil';

export interface FlugStation {
  id: string;
  name: string;
  farbe: string;
  x: number;
  z: number;
}

/** So nah am Punkt (Bildpunkte) zählt ein Tippen; reicht für einen Finger. */
export const FLUG_TREFFER = 24;

const bild = (s: Sicht, x: number, z: number): [number, number] => [s.breite / 2 + (x - s.x) / s.mpp, s.hoehe / 2 + (z - s.z) / s.mpp];

/** Der nächste Horst am Bildpunkt `(px, py)`, außer dem eigenen. */
export function stationAn(stationen: readonly FlugStation[], sicht: Sicht, px: number, py: number, hier: string): FlugStation | null {
  let beste: FlugStation | null = null;
  let d = FLUG_TREFFER;
  for (const s of stationen) {
    if (s.id === hier) continue;
    const [x, y] = bild(sicht, s.x, s.z);
    const e = Math.hypot(x - px, y - py);
    if (e <= d) [beste, d] = [s, e];
  }
  return beste;
}

/** Ausschnitt, in dem alle Horste Platz haben. */
export function flugAusschnitt(stationen: readonly FlugStation[], breite: number, hoehe: number): { x: number; z: number; mpp: number } {
  const xs = stationen.map((s) => s.x);
  const zs = stationen.map((s) => s.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, mpp: Math.max((x1 - x0) / Math.max(1, breite - 90), (z1 - z0) / Math.max(1, hoehe - 70)) };
}

export function maleFlugnetz(
  ctx: CanvasRenderingContext2D,
  sicht: Sicht,
  stil: KartenStil,
  netz: { stationen: readonly FlugStation[]; linien: readonly (readonly (readonly [number, number])[])[]; route: readonly (readonly (readonly [number, number])[])[]; hier: string; wahl: string | null },
): void {
  const zug = (linie: readonly (readonly [number, number])[]) => {
    ctx.beginPath();
    linie.forEach(([x, z], i) => {
      const [px, py] = bild(sicht, x, z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgb(109 74 42 / 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 7]);
  netz.linien.forEach(zug);
  ctx.setLineDash([]);
  ctx.strokeStyle = '#c62f1c';
  ctx.lineWidth = 4;
  netz.route.forEach(zug);
  // Namen nur, wo Platz ist; der gewählte Horst zuerst, die Punkte bleiben immer.
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const belegt: [number, number, number, number][] = [];
  const rang = (s: FlugStation) => (s.id === netz.wahl ? 0 : s.id === 'stadt' ? 1 : 2);
  for (const s of [...netz.stationen].sort((a, b) => rang(a) - rang(b))) {
    const [px, py] = bild(sicht, s.x, s.z);
    const r = s.id === netz.wahl ? 13 : 10;
    ctx.fillStyle = s.farbe;
    ctx.strokeStyle = s.id === netz.wahl ? '#c62f1c' : '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const halb = ctx.measureText(s.name).width / 2 + 3;
    const k: [number, number, number, number] = [px - halb, py + r + 2, px + halb, py + r + 16];
    if (s.id !== netz.wahl && belegt.some((b) => k[0] < b[2] && k[2] > b[0] && k[1] < b[3] && k[3] > b[1])) continue;
    belegt.push(k);
    ctx.strokeStyle = stil.schriftRand;
    ctx.lineWidth = 3.5;
    ctx.strokeText(s.name, px, py + r + 3);
    ctx.fillStyle = stil.schrift;
    ctx.fillText(s.name, px, py + r + 3);
  }
  ctx.restore();
}
