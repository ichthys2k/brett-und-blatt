/*
 * Eine Kachel der Karte auf ein Canvas: erst das Geländebild, darüber Straßen, Bretter, Häuser, Mauern und Bäume.
 */
import type { Relief } from '../relief';
import { bodenSchritte, type Ausschnitt } from './boden';
import type { KartenDing, KartenObjekte } from './objekte';
import type { KartenStil, Rgb } from './stil';

const css = (c: Rgb, a = 1): string => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`;
const heller = (c: Rgb, f: number): Rgb => [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];

const REIHE: Readonly<Record<KartenDing['art'], number>> = { parzelle: 0, strasse: 0, bretter: 1, fels: 2, mauer: 3, dach: 4, zelt: 5, kaktus: 6, baum: 7 };

function maleDinge(ctx: CanvasRenderingContext2D, a: Ausschnitt, dinge: KartenDing[], stil: KartenStil): void {
  const px = (x: number) => (x - a.x0) / a.mpp;
  const pz = (z: number) => (z - a.z0) / a.mpp;
  const nah = a.mpp < 1.2;
  dinge.sort((p, q) => REIHE[p.art] - REIHE[q.art]);
  for (const d of dinge) {
    if ('x0' in d) {
      const [x, z, w, h] = [px(d.x0), pz(d.z0), (d.x1 - d.x0) / a.mpp, (d.z1 - d.z0) / a.mpp];
      if (d.art === 'strasse') {
        ctx.fillStyle = css(stil.strasse);
        ctx.fillRect(x, z, w + 0.6, h + 0.6);
        if (nah) {
          ctx.fillStyle = css(heller(stil.strasse, 0.86));
          const s = 0.8 / a.mpp;
          for (let i = 0; i < w / s; i += 1) for (let j = (i % 2) / 2; j < h / s; j += 1) ctx.fillRect(x + i * s + s * 0.1, z + j * s + s * 0.1, s * 0.35, s * 0.3);
        }
      } else if (d.art === 'parzelle') {
        // Abgesteckt mit Pflöcken und Leine.
        ctx.fillStyle = css([150, 112, 66], 0.16);
        ctx.fillRect(x, z, w, h);
        ctx.strokeStyle = css([128, 94, 56], 0.8);
        ctx.lineWidth = Math.min(1.5, Math.max(0.6, 0.25 / a.mpp));
        ctx.strokeRect(x, z, w, h);
      } else if (d.art === 'bretter') {
        ctx.fillStyle = css([150, 110, 68]);
        ctx.fillRect(x, z, w, h);
        if (nah) {
          ctx.fillStyle = css([104, 74, 46]);
          for (let i = 0; i < w; i += 0.7 / a.mpp) ctx.fillRect(x + i, z, Math.max(1, 0.12 / a.mpp), h);
        }
      } else if (d.art === 'mauer') {
        ctx.fillStyle = css(stil.mauer);
        ctx.fillRect(x, z, Math.max(1.5, w), Math.max(1.5, h));
      } else {
        // Dach mit Schlagschatten, Sonnen- und Schattenseite.
        ctx.fillStyle = css([40, 30, 20], 0.28);
        ctx.fillRect(x + 1.2 / a.mpp, z + 1.2 / a.mpp, w, h);
        ctx.fillStyle = css(stil.dach);
        ctx.fillRect(x, z, w, h);
        ctx.fillStyle = css(heller(stil.dach, 1.22));
        if (w >= h) ctx.fillRect(x, z, w, h / 2);
        else ctx.fillRect(x, z, w / 2, h);
        ctx.strokeStyle = css(stil.dachRand);
        ctx.lineWidth = Math.min(2, Math.max(0.5, 0.3 / a.mpp));
        ctx.strokeRect(x, z, w, h);
      }
      continue;
    }
    const [x, z] = [px(d.x), pz(d.z)];
    const r = Math.max(a.mpp > 3 ? 1 : 1.4, d.r / a.mpp);
    if (d.art === 'zelt') {
      ctx.fillStyle = css(d.farbe ?? [196, 120, 80]);
      ctx.beginPath();
      ctx.moveTo(x, z - r);
      ctx.lineTo(x + r, z + r * 0.8);
      ctx.lineTo(x - r, z + r * 0.8);
      ctx.fill();
      continue;
    }
    const farbe: Rgb = d.art === 'fels' ? (d.farbe ?? [148, 142, 132]) : d.art === 'kaktus' ? [78, 132, 80] : d.farbe ? [(d.farbe[0] + stil.baum[0]) / 2, (d.farbe[1] + stil.baum[1]) / 2, (d.farbe[2] + stil.baum[2]) / 2] : stil.baum;
    if (r >= 2) {
      ctx.fillStyle = css([30, 36, 20], 0.26);
      ctx.beginPath();
      ctx.arc(x + r * 0.45, z + r * 0.45, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = css(farbe);
    ctx.beginPath();
    ctx.arc(x, z, r, 0, Math.PI * 2);
    ctx.fill();
    if (stil.baumRand && r >= 2.5) {
      ctx.strokeStyle = css(stil.baumRand);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (r >= 4) {
      ctx.fillStyle = css(heller(farbe, 1.25));
      ctx.beginPath();
      ctx.arc(x - r * 0.28, z - r * 0.28, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Zeichnet den Ausschnitt ganz in `canvas`. */
export function maleKachel(canvas: HTMLCanvasElement, relief: Relief, objekte: KartenObjekte, a: Ausschnitt, stil: KartenStil): void {
  const schritte = kachelSchritte(canvas, relief, objekte, a, stil);
  while (!schritte.next().done);
}

/** Wie `maleKachel`, aber in Teilschritten; erst nach dem letzten ist das Bild fertig. */
export function* kachelSchritte(canvas: HTMLCanvasElement, relief: Relief, objekte: KartenObjekte, a: Ausschnitt, stil: KartenStil): Generator<void, void> {
  canvas.width = a.breite;
  canvas.height = a.hoehe;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.putImageData(new ImageData(yield* bodenSchritte(relief, a, stil), a.breite, a.hoehe), 0, 0);
  // Ganz weit draußen wären Bäume nur Rauschen: erst ab 6 m je Punkt.
  if (a.mpp <= 6) maleDinge(ctx, a, objekte.in({ x0: a.x0, z0: a.z0, x1: a.x0 + a.breite * a.mpp, z1: a.z0 + a.hoehe * a.mpp }), stil);
}
