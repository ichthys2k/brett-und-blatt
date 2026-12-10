/**
 * Prozedurale Nachthimmel-Kuppel (Skybox) für die 3D-Arena „Brezelbach bei Abendlicht“ (#1482).
 * Erzeugt eine nahtlose 360°-Equirectangular-Textur (2048×1024) mit tiefem Nachtblau,
 * Sternenhimmel, zarten Nachtwolken, Mond mit Halo sowie gestaffelter Mittelgebirgs-,
 * Wald- und ferner Dorfsilhouette samt vereinzelten warmen Fensterlichtern.
 *
 * `fog={false}` und `depthWrite={false}` halten die Kuppel unabhängig vom Tiefennebel klar sichtbar;
 * der untere Bereich läuft weich in die Nebelfarbe `#05070e` aus.
 */
import { useMemo } from 'react';
import { BackSide, CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';

/** Basisradius der Himmelkuppel im Meter-Maßstab von `tisch3d` (< camera.far = 20). */
export const SKYBOX_BASE_RADIUS = 9;

/** Horizontlinie in UV-V (leicht unterhalb des Äquators, damit Himmel & Silhouette im Tabletop-Blick sichtbar bleiben). */
export const NIGHT_SKY_HORIZON = 0.57;

/** Nebel- und Nachtgrundfarbe, in die der untere Kuppelrand nahtlos übergeht. */
export const NIGHT_SKY_FOG_COLOR = '#05070e';

/** Berechnet den passenden Kuppelradius (lokal in der skalierten Arena-Gruppe bleibt er konstant). */
export function skyboxRadiusForScale(worldScale = 1): number {
  return SKYBOX_BASE_RADIUS * Math.max(0.1, worldScale);
}

let cachedNightSky: CanvasTexture | null = null;

/** Zeichnet eine nahtlose, deterministische Nachthimmel-Textur für Brezelbach. */
function createNightSkyTexture(): CanvasTexture {
  if (cachedNightSky) return cachedNightSky;

  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  let seed = 20261209;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const horizonY = h * NIGHT_SKY_HORIZON;

  // 1) Tiefes Nachtblau bis leicht warm-dunstiger Abendhorizont, darunter Übergang in Nebel
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#020510');
  skyGrad.addColorStop(0.22, '#07122a');
  skyGrad.addColorStop(0.40, '#102145');
  skyGrad.addColorStop(0.51, '#1c2c4f');
  skyGrad.addColorStop(NIGHT_SKY_HORIZON, '#2f293d');
  skyGrad.addColorStop(0.64, '#0d111e');
  skyGrad.addColorStop(0.76, NIGHT_SKY_FOG_COLOR);
  skyGrad.addColorStop(1.0, NIGHT_SKY_FOG_COLOR);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Hilfsfunktion: zeichnet eine nahtlos über den 360°-Rand gewickelte weiche Lichtwolke
  const drawWrappedGlow = (x: number, y: number, rx: number, ry: number, innerColor: string, outerColor: string) => {
    for (const shift of [-w, 0, w]) {
      const cx = x + shift;
      if (cx + rx < 0 || cx - rx > w) continue;
      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, innerColor);
      g.addColorStop(1, outerColor);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // 2) Zarter Milchstraßen-Bogen (subtiler bläulicher Sternenstaub)
  for (let i = 0; i < 48; i++) {
    const t = i / 48;
    const mx = t * w;
    const my = h * (0.28 + Math.sin(t * Math.PI * 2 + 0.8) * 0.14) + (rand() - 0.5) * 32;
    const mr = 75 + rand() * 95;
    drawWrappedGlow(mx, my, mr, mr * 0.42, 'rgba(145, 180, 240, 0.045)', 'rgba(145, 180, 240, 0)');
  }

  // 3) Dezenter warmer Lichtschein am Horizont hinter der Stadt (Richtung -Z ≈ u=0.75)
  drawWrappedGlow(w * 0.75, horizonY + 8, 440, 115, 'rgba(255, 166, 80, 0.14)', 'rgba(255, 166, 80, 0)');
  drawWrappedGlow(w * 0.25, horizonY + 12, 360, 95, 'rgba(195, 130, 75, 0.08)', 'rgba(195, 130, 75, 0)');

  // 4) Sterne (verschiedene Größen & Farbtemperaturen, zum Horizont weich gedämpft)
  const starColors = ['#d8e8ff', '#ffffff', '#ffebc4', '#c2daff'];
  for (let i = 0; i < 920; i++) {
    const sx = rand() * w;
    // Sterne bis knapp über die Berg-Silhouette, besonders präsent im Blickband v ∈ [0.25, 0.54]
    const sy = (0.04 + Math.pow(rand(), 0.78) * (NIGHT_SKY_HORIZON - 0.04)) * h;
    const horizonFade = Math.max(0, Math.min(1, (horizonY - sy) / (h * 0.1)));
    const bright = rand();
    const radius = bright > 0.92 ? 1.8 + rand() * 1.1 : bright > 0.68 ? 1.1 + rand() * 0.7 : 0.6 + rand() * 0.5;
    const alpha = (0.38 + bright * 0.62) * horizonFade;
    const color = starColors[Math.floor(rand() * starColors.length)]!;

    if (bright > 0.88 && horizonFade > 0.3) {
      drawWrappedGlow(sx, sy, radius * 5.6, radius * 5.6, `rgba(220, 236, 255, ${(alpha * 0.48).toFixed(3)})`, 'rgba(220, 236, 255, 0)');
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 5) Zarte Nachtwolken-Schleier im unteren Himmelsdrittel
  for (let i = 0; i < 30; i++) {
    const cx = rand() * w;
    const cy = h * (0.35 + rand() * 0.19);
    const rx = 120 + rand() * 220;
    const ry = 14 + rand() * 26;
    const warm = cy > h * 0.48;
    const col = warm ? 'rgba(68, 62, 92, 0.18)' : 'rgba(42, 62, 102, 0.17)';
    drawWrappedGlow(cx, cy, rx, ry, col, 'rgba(20, 30, 52, 0)');
  }

  // 6) Leuchtender Mond mit Halo (u ≈ 0.725, v ≈ 0.475 → im Blickfeld über den rechten Brezelbach-Dächern)
  const moonX = w * 0.725;
  const moonY = h * 0.475;
  const moonR = 29;
  drawWrappedGlow(moonX, moonY, 240, 240, 'rgba(155, 192, 252, 0.2)', 'rgba(155, 192, 252, 0)');
  drawWrappedGlow(moonX, moonY, 92, 92, 'rgba(224, 238, 255, 0.42)', 'rgba(224, 238, 255, 0)');

  ctx.save();
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.clip();
  const moonGrad = ctx.createRadialGradient(moonX - 6, moonY - 6, 3, moonX, moonY, moonR);
  moonGrad.addColorStop(0, '#ffffff');
  moonGrad.addColorStop(0.65, '#edf4ff');
  moonGrad.addColorStop(1, '#c3d5f0');
  ctx.fillStyle = moonGrad;
  ctx.fillRect(moonX - moonR, moonY - moonR, moonR * 2, moonR * 2);

  // Dezente Mondmeere (Mare)
  const maria: [number, number, number, number][] = [
    [-8, -5, 9, 0.17],
    [6, -9, 6, 0.14],
    [9, 5, 10, 0.16],
    [-5, 10, 6, 0.13],
  ];
  for (const [dx, dy, mr, op] of maria) {
    ctx.fillStyle = `rgba(115, 134, 168, ${op})`;
    ctx.beginPath();
    ctx.arc(moonX + dx, moonY + dy, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 7) Gestaffelte Mittelgebirgs-, Wald- und ferne Dorfsilhouette entlang des Horizonts (periodisch!)
  const drawRidge = (
    baseY: number,
    amp1: number,
    amp2: number,
    phase1: number,
    phase2: number,
    color: string,
    trees: boolean,
  ) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const step = 4;
    for (let x = 0; x <= w; x += step) {
      const a = (x / w) * Math.PI * 2;
      let y =
        baseY -
        Math.sin(a * 2 + phase1) * amp1 -
        Math.sin(a * 5 + phase2) * amp2 -
        Math.cos(a * 9 - phase1 * 0.7) * (amp2 * 0.42);
      if (trees) {
        // Feine Nadelwald-Zacken (ebenfalls periodisch über den 360°-Umfang)
        y -= Math.abs(Math.sin(a * 74 + phase2)) * 7.5 + Math.abs(Math.sin(a * 131)) * 4;
      }
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };

  // Hintere ferne Bergkette (weich im Nachtdunst)
  drawRidge(horizonY - 2, 42, 18, 0.4, 1.3, '#101a30', false);
  // Mittlere bewaldete Hügelkette
  drawRidge(horizonY + 14, 28, 14, 2.2, 0.5, '#0a1122', true);
  // Vordere dunkle Waldsilhouette
  drawRidge(horizonY + 32, 18, 10, 4.1, 2.7, '#060914', true);

  // 8) Kleine ferne Dorf-Silhouetten (Giebel & Kirchturmspitze) an zwei Stellen am Horizont
  const drawDistantHamlet = (centerX: number, baseY: number) => {
    ctx.fillStyle = '#060913';
    // Kirchturm
    ctx.fillRect(centerX - 4, baseY - 26, 8, 28);
    ctx.beginPath();
    ctx.moveTo(centerX - 6, baseY - 26);
    ctx.lineTo(centerX, baseY - 42);
    ctx.lineTo(centerX + 6, baseY - 26);
    ctx.closePath();
    ctx.fill();
    // Kleine Nachbardächer
    const roofs: [number, number, number][] = [
      [-26, 14, 12],
      [-12, 12, 10],
      [12, 15, 11],
      [27, 13, 10],
    ];
    for (const [dx, rw, rh] of roofs) {
      ctx.fillRect(centerX + dx - rw / 2, baseY - rh, rw, rh + 6);
      ctx.beginPath();
      ctx.moveTo(centerX + dx - rw / 2 - 2, baseY - rh);
      ctx.lineTo(centerX + dx, baseY - rh - 8);
      ctx.lineTo(centerX + dx + rw / 2 + 2, baseY - rh);
      ctx.closePath();
      ctx.fill();
    }
  };
  drawDistantHamlet(w * 0.79, horizonY + 34);
  drawDistantHamlet(w * 0.59, horizonY + 38);

  // 9) Vereinzelte warme Fensterlichter in der Ferne (geben Tiefe im nächtlichen Tal)
  for (let i = 0; i < 40; i++) {
    const lx = rand() * w;
    const ly = horizonY + 28 + rand() * 34;
    const r = 1.1 + rand() * 1.1;
    drawWrappedGlow(lx, ly, r * 4.5, r * 4.5, 'rgba(255, 178, 72, 0.34)', 'rgba(255, 178, 72, 0)');
    ctx.fillStyle = rand() < 0.5 ? '#ffd27a' : '#ffaa44';
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 10) Weicher Übergang in die Nebelfarbe am unteren Rand, damit kein harter Saum entsteht
  const bottomFade = ctx.createLinearGradient(0, horizonY + 46, 0, horizonY + 135);
  bottomFade.addColorStop(0, 'rgba(5, 7, 14, 0)');
  bottomFade.addColorStop(1, NIGHT_SKY_FOG_COLOR);
  ctx.fillStyle = bottomFade;
  ctx.fillRect(0, horizonY + 46, w, h - (horizonY + 46));

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  cachedNightSky = tex;
  return tex;
}

export interface NightSkyboxProps {
  /** Radius der Himmelkuppel im lokalen Koordinatensystem (Standard: `SKYBOX_BASE_RADIUS = 9`). */
  radius?: number;
}

/** 360°-Nachthimmel-Kuppel für Web-3D-Arenen (im VR-Modus nicht einbinden). */
export function NightSkybox({ radius = SKYBOX_BASE_RADIUS }: NightSkyboxProps) {
  const texture = useMemo(() => createNightSkyTexture(), []);
  return (
    <mesh renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[radius, 40, 24]} />
      <meshBasicMaterial map={texture} side={BackSide} depthWrite={false} fog={false} toneMapped={false} />
    </mesh>
  );
}
