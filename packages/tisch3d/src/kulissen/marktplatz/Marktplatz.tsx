/**
 * Kulisse „Marktplatz“: Brezelbach bei Abendlicht (#1482, als Kulisse seit #1498).
 * Orientiert an den Miniatur-Diorama-Arenen aus Dota Underlords (z. B. Streets of White Spire):
 * - Gestuftes Kopfsteinpflaster-Diorama mit Holzpodest in Brettgröße, Messing-Ecken und (je Spiel
 *   einschaltbar) Ablagebrettern für geschlagene Steine.
 * - Warm-Kalt-Abendlicht (Mondlicht + flackernde Laternen + Tiefennebel) und 1-Draw-Call-Glühwürmchen.
 * - Wehende Brezelbach-Wimpel, anklickbares Maskottchen (Rabe) am Rand sowie Spiel-Reaktionen
 *   (Funken bei Krönung, Staubstoß beim Schlagen) für jedes Brett.
 * - Die Umgebung wächst mit der Grundfläche des Spiels (`marketSpread`), Podest und Ablagen nicht.
 * - Nutzt übernommene 3D-Props aus dem Katalog (`arena.*`) und fällt bis zur Übernahme auf Grundformen zurück.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasTexture,
  DoubleSide,
  InstancedMesh,
  Object3D,
  PointLight,
  QuadraticBezierCurve3,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type Group,
} from 'three';
import { FigureModel } from '../../figures/FigureModel';
import { getFigureModel } from '../../figures/catalog';
import type { Vec3 } from '../../layout';
import { fingerGeraet } from '../bausteine/bodenkachel';
import { TableBursts } from '../bausteine/Funken';
import { EveningFireflies } from '../bausteine/Gluehwuermchen';
import { flickerIntensity, reducedMotion, scalePointLight } from '../bausteine/licht';
import { NIGHT_SKY_FOG_COLOR, NightSkybox } from '../bausteine/NightSkybox';
import { KenneyKulisse } from '../kenney/KenneyKulisse';
import type { BackdropCamera, BackdropProps, Footprint } from '../types';

/**
 * Erzeugt eine knackige, plastische Marktplatz-Bodentextur (768×768) samt Bump- und Roughness-Map:
 * - Zentraler gepflasterter Marktplatz (`r ≤ 0,58 × R`) mit dichtem, einzeln gerändertem Kopfsteinpflaster
 * - 7 gepflasterte, von Bordsteinen eingefasste Gassenwege, die exakt zwischen den Fachwerkhäusern
 *   hindurch auf den Marktplatz münden (inkl. breiter Hauptgasse vorn)
 * - Dunkler, leicht moosiger Erd-/Gartenboden unter den Häusern, Bäumen & Büschen für klaren Kontrast
 * - Dezente abendliche Feuchte-Glanzstellen, die das warme Laternenlicht spiegeln
 */
interface MarketGroundTextures {
  map: CanvasTexture;
  bumpMap: CanvasTexture;
  roughnessMap: CanvasTexture;
}
/** Kopfsteinpflaster aus MaterialCraft (#1562): Farbe und Höhe, kachelbar. */
interface CobbleImages {
  color: HTMLImageElement;
  height: HTMLImageElement;
}
const COBBLE_URLS = {
  color: new URL('../../texturen/pflaster-farbe.webp', import.meta.url).href,
  height: new URL('../../texturen/pflaster-hoehe.webp', import.meta.url).href,
};
let cobblePromise: Promise<CobbleImages> | null = null;
function loadCobble(): Promise<CobbleImages> {
  const load = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
  cobblePromise ??= Promise.all([load(COBBLE_URLS.color), load(COBBLE_URLS.height)]).then(([color, height]) => ({ color, height }));
  return cobblePromise;
}

const cachedGround = new Map<boolean, MarketGroundTextures>();
function marketSquareTextures(cobble: CobbleImages | null, vr: boolean): MarketGroundTextures {
  const hit = cachedGround.get(cobble !== null);
  if (hit) return hit;
  const size = 768;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.5;
  const plazaR = radius * 0.61; // innerer Marktplatz bis vor die Häuserzeile

  // Gezeichnet wird in `size`-Einheiten; die Bilder selbst sind feiner, sonst verschwimmt das Pflaster.
  const fein = vr || fingerGeraet() ? 1024 : 2048;
  const flaeche = (canvas: HTMLCanvasElement, punkte: number): CanvasRenderingContext2D => {
    canvas.width = punkte;
    canvas.height = punkte;
    const c = canvas.getContext('2d')!;
    c.scale(punkte / size, punkte / size);
    return c;
  };

  const colCanvas = document.createElement('canvas');
  const ctx = flaeche(colCanvas, fein);

  const bumpCanvas = document.createElement('canvas');
  const bCtx = flaeche(bumpCanvas, fein / 2);

  const roughCanvas = document.createElement('canvas');
  const rCtx = flaeche(roughCanvas, fein / 2);

  let s = 20261210;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  // 1) Dunkler Erd-/Moosboden unter den Häusern, Bäumen & Büschen (äußerer Ring)
  ctx.fillStyle = '#1b1d17';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#f2f2f2';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 320; i++) {
    const a = rand() * Math.PI * 2;
    const r = plazaR * 0.92 + rand() * (radius - plazaR * 0.92);
    const gx = cx + Math.cos(a) * r;
    const gy = cy + Math.sin(a) * r;
    const gr = 5 + rand() * 14;
    const moss = rand() < 0.55;
    ctx.fillStyle = moss
      ? `rgba(${32 + Math.floor(rand() * 20)}, ${46 + Math.floor(rand() * 22)}, ${24 + Math.floor(rand() * 14)}, ${0.32 + rand() * 0.28})`
      : `rgba(${34 + Math.floor(rand() * 18)}, ${28 + Math.floor(rand() * 14)}, ${22 + Math.floor(rand() * 10)}, ${0.28 + rand() * 0.22})`;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Exakte Gassen-Winkel zwischen den Häusern in MARKET_SQUARE_BUILDINGS (in Canvas-Winkeln atan2(z, x))
  const alleys: { angle: number; halfWidth: number }[] = [
    { angle: Math.PI / 2, halfWidth: 44 }, // Breite Hauptgasse vorne mittig
    { angle: -2.32, halfWidth: 26 }, // Hinten links (zwischen Giebelhaus & Eckturm)
    { angle: -0.81, halfWidth: 26 }, // Hinten rechts (zwischen Ladenhaus & Eckturm)
    { angle: 3.04, halfWidth: 24 }, // Westgasse (zwischen linkem Laden & Giebelhaus)
    { angle: 0.13, halfWidth: 24 }, // Ostgasse (zwischen rechter Taverne & Laden)
    { angle: 2.55, halfWidth: 22 }, // Südwest-Weg (am linken Marktstand vorbei)
    { angle: 0.60, halfWidth: 22 }, // Südost-Weg (am rechten Marktstand vorbei)
  ];

  // Hilfsfunktion: zeichnet einen einzelnen plastischen Kopfsteinpflaster-Stein
  const cobblePalette = ['#564e48', '#645950', '#484342', '#6f6154', '#504b4f', '#615247', '#4b4541', '#756657'];
  const curbPalette = ['#7c7063', '#6e6357', '#86796b'];
  const drawCobble = (x: number, y: number, w: number, h: number, rot: number, palette: string[], wetChance = 0.12) => {
    const fill = palette[Math.floor(rand() * palette.length)]!;
    const drawOn = (c: CanvasRenderingContext2D, color: string, shrink = 0) => {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(-w / 2 + shrink, -h / 2 + shrink, Math.max(2, w - shrink * 2), Math.max(2, h - shrink * 2), 2.8);
      c.fill();
      c.restore();
    };
    drawOn(ctx, fill);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = 'rgba(255, 228, 190, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 0.8, -h / 2 + 0.8, Math.max(1.5, w - 1.6), Math.max(1.5, h - 1.6), 2.4);
    ctx.stroke();
    ctx.restore();

    const bVal = Math.round(170 + rand() * 75);
    drawOn(bCtx, `rgb(${bVal},${bVal},${bVal})`, 0.9);

    const wet = rand() < wetChance;
    const rVal = wet ? Math.round(75 + rand() * 50) : Math.round(185 + rand() * 48);
    drawOn(rCtx, `rgb(${rVal},${rVal},${rVal})`, 0.4);
  };

  // 2) Dunkles Mörtelbett für alle 7 Gassenwege + inneren Marktplatz
  const fillPavedBed = (c: CanvasRenderingContext2D, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(cx, cy, plazaR, 0, Math.PI * 2);
    c.fill();
    for (const alley of alleys) {
      c.save();
      c.translate(cx, cy);
      c.rotate(alley.angle);
      c.fillRect(plazaR * 0.72, -alley.halfWidth, radius - plazaR * 0.72 + 4, alley.halfWidth * 2);
      c.restore();
    }
  };
  fillPavedBed(ctx, '#171412');
  fillPavedBed(bCtx, '#1c1c1c');
  fillPavedBed(rCtx, '#dcdcdc');

  // 3) Gepflasterte Gassenwege zwischen den Häusern mit seitlichen Bordsteinen
  const rowStep = 11.5;
  for (const alley of alleys) {
    const cos = Math.cos(alley.angle);
    const sin = Math.sin(alley.angle);
    const nx = -sin;
    const ny = cos;
    const startDist = plazaR - 10;
    const endDist = radius - 6;
    for (let d = startDist, row = 0; d <= endDist; d += rowStep, row++) {
      // Bordsteine links & rechts am Wegesrand
      for (const side of [-1, 1] as const) {
        const off = side * (alley.halfWidth - 3.5);
        drawCobble(cx + cos * d + nx * off, cy + sin * d + ny * off, rowStep - 1.5, 6.2, alley.angle, curbPalette, 0.08);
      }
      // Kopfsteinpflaster quer über die Gasse
      const innerHalf = alley.halfWidth - 8;
      const stoneLen = 10.5;
      const stagger = (row % 2) * (stoneLen * 0.48);
      for (let off = -innerHalf + stoneLen / 2 + stagger; off <= innerHalf - stoneLen / 2; off += stoneLen) {
        const px = cx + cos * d + nx * off;
        const py = cy + sin * d + ny * off;
        drawCobble(
          px,
          py,
          rowStep * (0.82 + rand() * 0.1) - 1.6,
          stoneLen * (0.84 + rand() * 0.1) - 1.5,
          alley.angle + (rand() - 0.5) * 0.08,
          cobblePalette,
          0.16,
        );
      }
    }
  }

  // 4) Konzentrisches Kopfsteinpflaster auf dem zentralen Marktplatz (scharfe, kleine Steine)
  const ringStep = 12.5;
  for (let r = 18; r <= plazaR - 6; r += ringStep) {
    const isCurb = r > plazaR - 18 || Math.round(r / ringStep) % 6 === 0;
    const circumference = 2 * Math.PI * r;
    const stoneArc = isCurb ? 14.5 : 11.2;
    const count = Math.max(12, Math.round(circumference / stoneArc));
    const phase = (Math.round(r / ringStep) % 2) * (Math.PI / count);

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + phase;
      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r;
      const sw = (circumference / count) * (0.84 + rand() * 0.08) - 1.6;
      const sh = ringStep * (0.82 + rand() * 0.08) - 1.6;
      drawCobble(sx, sy, sw, sh, a + Math.PI / 2 + (rand() - 0.5) * 0.06, isCurb ? curbPalette : cobblePalette, 0.14);
    }
  }

  // 4b) Pflaster aus MaterialCraft über Platz und Gassen; die gezeichneten Bordsteine am Rand bleiben (#1562).
  if (cobble) {
    const paint = (c: CanvasRenderingContext2D, image: HTMLImageElement, shade?: string) => {
      c.save();
      c.beginPath();
      c.arc(cx, cy, plazaR - 18, 0, Math.PI * 2);
      for (const alley of alleys) {
        const cos = Math.cos(alley.angle);
        const sin = Math.sin(alley.angle);
        const half = alley.halfWidth - 8;
        const from = plazaR - 20;
        const to = radius - 6;
        const corner = (d: number, off: number): [number, number] => [cx + cos * d - sin * off, cy + sin * d + cos * off];
        c.moveTo(...corner(from, -half));
        c.lineTo(...corner(to, -half));
        c.lineTo(...corner(to, half));
        c.lineTo(...corner(from, half));
        c.closePath();
      }
      c.clip();
      const pattern = c.createPattern(image, 'repeat')!;
      pattern.setTransform(new DOMMatrix().scaleSelf((0.36 * cobble.color.width) / image.width));
      c.fillStyle = pattern;
      c.fillRect(0, 0, size, size);
      if (shade) {
        c.fillStyle = shade;
        c.fillRect(0, 0, size, size);
        // Die Höhenkarte noch einmal darübergelegt zeichnet die Fugen nach, sonst verschwimmen die Steine.
        const fugen = c.createPattern(cobble.height, 'repeat')!;
        fugen.setTransform(new DOMMatrix().scaleSelf(0.36 * (image.width / cobble.height.width)));
        c.globalCompositeOperation = 'multiply';
        c.globalAlpha = 0.75;
        c.fillStyle = fugen;
        c.fillRect(0, 0, size, size);
      }
      c.restore();
    };
    paint(ctx, cobble.color, 'rgba(48, 32, 24, 0.3)');
    paint(bCtx, cobble.height);
  }

  // 5) Dezente abendliche Feuchte-Glanzstellen auf dem Platz (spiegeln warmes Laternenlicht)
  const puddles: [number, number, number][] = [
    [cx - 110, cy - 72, 42],
    [cx + 108, cy + 62, 36],
    [cx - 88, cy + 108, 34],
  ];
  for (const [px, py, pr] of puddles) {
    const gCol = ctx.createRadialGradient(px, py, 3, px, py, pr);
    gCol.addColorStop(0, 'rgba(12, 18, 30, 0.36)');
    gCol.addColorStop(1, 'rgba(12, 18, 30, 0)');
    ctx.fillStyle = gCol;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    const gRough = rCtx.createRadialGradient(px, py, 3, px, py, pr);
    gRough.addColorStop(0, 'rgba(34, 34, 34, 0.88)');
    gRough.addColorStop(1, 'rgba(34, 34, 34, 0)');
    rCtx.fillStyle = gRough;
    rCtx.beginPath();
    rCtx.arc(px, py, pr, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 6) Nacht-Vignette am äußersten Rand unter den Häusern
  const vig = ctx.createRadialGradient(cx, cy, size * 0.24, cx, cy, size * 0.5);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(5, 6, 10, 0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, size, size);

  const map = new CanvasTexture(colCanvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 16;

  const bumpMap = new CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const roughnessMap = new CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  const textures = { map, bumpMap, roughnessMap };
  cachedGround.set(cobble !== null, textures);
  return textures;
}

export type MarketBuildingKind =
  | 'haus-taverne'
  | 'haus-giebel'
  | 'haus-laden'
  | 'haus-turm'
  | 'marktstand'
  | 'brunnen'
  | 'baum'
  | 'busch'
  | 'kisten';

export interface MarketBuildingPlacement {
  kind: MarketBuildingKind;
  position: Vec3;
  rotY: number;
  height: number;
  maxDiameter: number;
  smoke?: boolean;
}

/**
 * Ultrakompaktes Dota-Underlords-Diorama dicht gedrängt rund um das Damebrett (#1482):
 * Fachwerkhäuser, Laubbäume, Marktstände, Brunnen, Kisten und Büsche stehen eng gestaffelt
 * (`r ≈ 0,38–0,68 m`), ohne nackten Abstand zwischen Brett und Bebauung.
 * Vorne mittig bleibt eine niedrige Gassenöffnung (`|x| < 0,32` bei `z > 0,40` ohne hohe Dächer)
 * für 100 % freie Sicht auf alle Spielsteine.
 */
export const MARKET_SQUARE_BUILDINGS: readonly MarketBuildingPlacement[] = [
  // Hintere Häuserzeile (direkt hinter dem Brett im Kamerablick)
  { kind: 'haus-taverne', position: [0, -0.01, -0.50], rotY: 0, height: 0.31, maxDiameter: 0.34, smoke: true },
  { kind: 'haus-giebel', position: [-0.28, -0.01, -0.49], rotY: 0.25, height: 0.33, maxDiameter: 0.24, smoke: true },
  { kind: 'haus-laden', position: [0.29, -0.01, -0.48], rotY: -0.28, height: 0.26, maxDiameter: 0.26 },
  { kind: 'haus-turm', position: [-0.51, -0.01, -0.37], rotY: 0.65, height: 0.37, maxDiameter: 0.24 },
  { kind: 'haus-turm', position: [0.51, -0.01, -0.36], rotY: -0.68, height: 0.35, maxDiameter: 0.24 },
  // Linke & rechte Marktplatz-Flanken (dicht am Brett)
  { kind: 'haus-laden', position: [-0.56, -0.01, -0.09], rotY: Math.PI / 2 - 0.1, height: 0.26, maxDiameter: 0.26 },
  { kind: 'haus-giebel', position: [-0.54, -0.01, 0.20], rotY: Math.PI / 2 + 0.2, height: 0.29, maxDiameter: 0.24, smoke: true },
  { kind: 'haus-taverne', position: [0.57, -0.01, -0.07], rotY: -Math.PI / 2 + 0.1, height: 0.29, maxDiameter: 0.31 },
  { kind: 'haus-laden', position: [0.54, -0.01, 0.22], rotY: -Math.PI / 2 - 0.22, height: 0.25, maxDiameter: 0.25 },
  // Vordere Ecken (flankieren die Kameragasse, schließen das Diorama dicht ab)
  { kind: 'haus-giebel', position: [-0.46, -0.01, 0.47], rotY: 2.55, height: 0.25, maxDiameter: 0.23 },
  { kind: 'haus-laden', position: [0.46, -0.01, 0.47], rotY: -2.55, height: 0.24, maxDiameter: 0.24 },
  // Marktstände & Dorfbrunnen unmittelbar neben Brett und Häusern
  { kind: 'brunnen', position: [-0.40, -0.01, -0.29], rotY: 0.4, height: 0.14, maxDiameter: 0.16 },
  { kind: 'marktstand', position: [0.41, -0.01, -0.28], rotY: -0.75, height: 0.16, maxDiameter: 0.19 },
  { kind: 'marktstand', position: [-0.43, -0.01, 0.31], rotY: 2.25, height: 0.16, maxDiameter: 0.19 },
  { kind: 'marktstand', position: [0.43, -0.01, 0.31], rotY: -2.25, height: 0.16, maxDiameter: 0.19 },
  // Dichte Brezelbach-Laubbäume in jeder Häuserlücke
  { kind: 'baum', position: [-0.42, -0.01, -0.47], rotY: 0.5, height: 0.25, maxDiameter: 0.22 },
  { kind: 'baum', position: [0.43, -0.01, -0.46], rotY: 2.1, height: 0.24, maxDiameter: 0.21 },
  { kind: 'baum', position: [-0.56, -0.01, 0.06], rotY: 1.2, height: 0.23, maxDiameter: 0.20 },
  { kind: 'baum', position: [0.56, -0.01, 0.07], rotY: -1.4, height: 0.22, maxDiameter: 0.20 },
  { kind: 'baum', position: [-0.55, -0.01, 0.37], rotY: 2.8, height: 0.21, maxDiameter: 0.19 },
  { kind: 'baum', position: [0.55, -0.01, 0.37], rotY: -2.6, height: 0.21, maxDiameter: 0.19 },
  // Üppige Blütenbüsche & Blumenkübel als dichter grüner Saum direkt ums Brett
  { kind: 'busch', position: [-0.21, -0.01, -0.34], rotY: 0.3, height: 0.08, maxDiameter: 0.10 },
  { kind: 'busch', position: [0.21, -0.01, -0.34], rotY: 1.7, height: 0.08, maxDiameter: 0.10 },
  { kind: 'busch', position: [0, -0.01, -0.36], rotY: 0.9, height: 0.075, maxDiameter: 0.095 },
  { kind: 'busch', position: [-0.39, -0.01, 0.04], rotY: 2.4, height: 0.085, maxDiameter: 0.10 },
  { kind: 'busch', position: [0.39, -0.01, 0.01], rotY: -0.8, height: 0.085, maxDiameter: 0.10 },
  { kind: 'busch', position: [-0.47, -0.01, -0.19], rotY: 1.1, height: 0.09, maxDiameter: 0.11 },
  { kind: 'busch', position: [0.47, -0.01, -0.18], rotY: -1.9, height: 0.09, maxDiameter: 0.11 },
  { kind: 'busch', position: [-0.46, -0.01, 0.16], rotY: 0.6, height: 0.08, maxDiameter: 0.10 },
  { kind: 'busch', position: [0.46, -0.01, 0.16], rotY: -2.2, height: 0.08, maxDiameter: 0.10 },
  { kind: 'busch', position: [-0.33, -0.01, 0.39], rotY: 1.4, height: 0.072, maxDiameter: 0.092 },
  { kind: 'busch', position: [0.33, -0.01, 0.39], rotY: -1.4, height: 0.072, maxDiameter: 0.092 },
  { kind: 'busch', position: [-0.22, -0.01, 0.37], rotY: 2.2, height: 0.065, maxDiameter: 0.085 },
  { kind: 'busch', position: [0.22, -0.01, 0.37], rotY: -2.2, height: 0.065, maxDiameter: 0.085 },
  // Holzkisten-, Sack- & Markt-Utensilien dicht an Ständen, Fässern und Ladenhäusern
  { kind: 'kisten', position: [-0.39, -0.01, 0.16], rotY: 0.4, height: 0.09, maxDiameter: 0.11 },
  { kind: 'kisten', position: [0.39, -0.01, -0.19], rotY: -0.7, height: 0.09, maxDiameter: 0.11 },
  { kind: 'kisten', position: [0.40, -0.01, 0.19], rotY: 1.9, height: 0.085, maxDiameter: 0.10 },
  { kind: 'kisten', position: [-0.31, -0.01, -0.37], rotY: 0.8, height: 0.085, maxDiameter: 0.10 },
  { kind: 'kisten', position: [0.31, -0.01, -0.37], rotY: -1.1, height: 0.085, maxDiameter: 0.10 },
  { kind: 'kisten', position: [-0.38, -0.01, -0.06], rotY: 1.3, height: 0.08, maxDiameter: 0.095 },
];

/** Prozeduraler Platzhalter für ein Marktplatz-Gebäude, Baum, Busch oder Utensil (bis das 3D-GLB im Katalog steht). */
function BuildingFallback({ kind, height }: { kind: MarketBuildingKind; height: number }) {
  if (kind === 'baum') {
    const trunkH = height * 0.42;
    const crownR = height * 0.32;
    return (
      <group>
        <mesh position={[0, trunkH / 2, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.024, trunkH, 8]} />
          <meshStandardMaterial color="#4e3522" roughness={0.92} />
        </mesh>
        <mesh position={[0, trunkH + crownR * 0.65, 0]} castShadow>
          <dodecahedronGeometry args={[crownR, 1]} />
          <meshStandardMaterial color="#3b6334" roughness={0.86} />
        </mesh>
        <mesh position={[crownR * 0.42, trunkH + crownR * 0.35, crownR * 0.22]} castShadow>
          <dodecahedronGeometry args={[crownR * 0.68, 1]} />
          <meshStandardMaterial color="#48753e" roughness={0.86} />
        </mesh>
      </group>
    );
  }
  if (kind === 'busch') {
    const r = height * 0.55;
    return (
      <group>
        <mesh position={[0, r * 0.72, 0]} castShadow>
          <dodecahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color="#3f6e37" roughness={0.88} />
        </mesh>
        <mesh position={[r * 0.45, r * 0.55, r * 0.25]}>
          <dodecahedronGeometry args={[r * 0.68, 1]} />
          <meshStandardMaterial color="#4f8243" roughness={0.88} />
        </mesh>
        <mesh position={[-r * 0.35, r * 0.9, r * 0.3]}>
          <sphereGeometry args={[r * 0.18, 6, 6]} />
          <meshStandardMaterial color="#e09a3c" roughness={0.7} />
        </mesh>
      </group>
    );
  }
  if (kind === 'kisten') {
    return (
      <group>
        <mesh position={[-0.018, 0.026, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.052, 0.052, 0.052]} />
          <meshStandardMaterial color="#7b522e" roughness={0.85} />
        </mesh>
        <mesh position={[0.024, 0.02, 0.014]} rotation={[0, 0.35, 0]} castShadow>
          <boxGeometry args={[0.04, 0.04, 0.04]} />
          <meshStandardMaterial color="#8c6139" roughness={0.85} />
        </mesh>
        <mesh position={[-0.01, 0.066, -0.004]} rotation={[0, -0.25, 0]} castShadow>
          <boxGeometry args={[0.036, 0.032, 0.036]} />
          <meshStandardMaterial color="#b99c72" roughness={0.92} />
        </mesh>
      </group>
    );
  }
  if (kind === 'brunnen') {
    return (
      <group>
        <mesh position={[0, 0.032, 0]} receiveShadow>
          <cylinderGeometry args={[0.072, 0.08, 0.064, 10]} />
          <meshStandardMaterial color="#67605a" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.056, 0]}>
          <cylinderGeometry args={[0.058, 0.058, 0.018, 10]} />
          <meshStandardMaterial color="#3c6b8e" roughness={0.22} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <cylinderGeometry args={[0.016, 0.02, 0.09, 8]} />
          <meshStandardMaterial color="#58524c" roughness={0.9} />
        </mesh>
      </group>
    );
  }
  if (kind === 'marktstand') {
    return (
      <group>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[0.16, 0.08, 0.09]} />
          <meshStandardMaterial color="#6b4426" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.145, 0]} rotation={[0.22, 0, 0]}>
          <boxGeometry args={[0.18, 0.018, 0.12]} />
          <meshStandardMaterial color="#a4382c" roughness={0.8} />
        </mesh>
      </group>
    );
  }
  const w = kind === 'haus-taverne' ? 0.26 : kind === 'haus-turm' ? 0.15 : 0.19;
  const d = kind === 'haus-turm' ? 0.15 : 0.17;
  const wallH = height * 0.62;
  const roofH = height * 0.38;
  return (
    <group>
      <mesh position={[0, wallH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, wallH, d]} />
        <meshStandardMaterial color={kind === 'haus-turm' ? '#6a625b' : '#c9b79c'} roughness={0.88} />
      </mesh>
      <mesh position={[0, wallH + roofH / 2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[Math.max(w, d) * 0.78, roofH, 4]} />
        <meshStandardMaterial color={kind === 'haus-giebel' ? '#58392a' : '#7b3828'} roughness={0.86} />
      </mesh>
      {/* Warm leuchtende Fenster */}
      {[-w * 0.24, w * 0.24].map((wx, i) => (
        <mesh key={i} position={[wx, wallH * 0.56, d / 2 + 0.002]}>
          <planeGeometry args={[0.032, 0.042]} />
          <meshStandardMaterial color="#ffd580" emissive="#ff9f38" emissiveIntensity={1.4} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Überträgt eine Position aus dem Web-Diorama (`r ≈ 0,36–0,78 m`) kompakt auf den runden
 * VR-Tavernentisch (`GAME_TABLE.radius = 0,62 m`), sodass kein Objekt ins Damebrett ragt
 * und keines über die Tischkante übersteht.
 */
export function vrTablePosition([x, y, z]: Vec3): Vec3 {
  const dist = Math.hypot(x, z);
  if (dist < 0.001) return [x, Math.max(0, y), z];
  const mapped = 0.36 + Math.max(0, dist - 0.36) * 0.44;
  const clamped = Math.min(0.545, mapped);
  const scale = clamped / dist;
  return [x * scale, Math.max(0, y), z * scale];
}

/** Ein einzelnes 3D-Gebäude am Marktplatz (lädt `arena.<kind>` aus dem Figurenkatalog). */
function MarketBuilding({ placement, vr = false }: { placement: MarketBuildingPlacement; vr?: boolean }) {
  const spec = getFigureModel(`arena.${placement.kind}`);
  const height = vr ? placement.height * 0.62 : placement.height;
  const maxDiameter = vr ? placement.maxDiameter * 0.62 : placement.maxDiameter;
  const pos = vr ? vrTablePosition(placement.position) : placement.position;
  const fallback = <BuildingFallback kind={placement.kind} height={height} />;
  return (
    <group position={pos} rotation={[0, placement.rotY, 0]}>
      {spec ? (
        <FigureModel
          spec={spec}
          targetHeight={height}
          maxDiameter={maxDiameter}
          color="#ffffff"
          preferLod1={vr}
          castShadow={!vr}
          fallback={fallback}
        />
      ) : (
        fallback
      )}
    </group>
  );
}

/** Sanft aufsteigende Kaminrauch-Wölkchen über den Marktplatz-Dächern in einem Draw-Call. */
function ChimneySmoke({ vr = false }: { vr?: boolean }) {
  const meshRef = useRef<InstancedMesh>(null);
  const chimneys = useMemo(
    () =>
      MARKET_SQUARE_BUILDINGS.filter((b) => b.smoke).map((b) => {
        const p = vr ? vrTablePosition(b.position) : b.position;
        const h = vr ? b.height * 0.62 : b.height;
        return { x: p[0], y: p[1] + h + (vr ? 0.012 : 0.02), z: p[2] };
      }),
    [vr],
  );
  const puffsPerChimney = vr ? 5 : 7;
  const count = chimneys.length * puffsPerChimney;
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(({ clock }) => {
    const inst = meshRef.current;
    if (!inst || count === 0) return;
    const t = reducedMotion() ? 0.3 : clock.getElapsedTime();
    const scaleFactor = vr ? 0.65 : 1;
    let idx = 0;
    for (let c = 0; c < chimneys.length; c++) {
      const ch = chimneys[c]!;
      for (let p = 0; p < puffsPerChimney; p++) {
        const life = ((t * 0.22 + p / puffsPerChimney + c * 0.31) % 1 + 1) % 1;
        const driftX = (Math.sin(life * 3.2 + c) * 0.025 + life * 0.035) * scaleFactor;
        const driftZ = Math.cos(life * 2.5 + c) * 0.018 * scaleFactor;
        const s = (0.01 + Math.sin(life * Math.PI) * 0.022) * scaleFactor;
        dummy.position.set(ch.x + driftX, ch.y + life * 0.22 * scaleFactor, ch.z + driftZ);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  if (count === 0) return null;
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 7, 6]} />
      <meshBasicMaterial color="#aeb9cf" transparent opacity={0.22} depthWrite={false} />
    </instancedMesh>
  );
}

/** Bunte Wimpelkette mit sichtbarer, leicht durchhängender Schnur zwischen zwei Marktplatz-Häusern. */
function FestivePennantLine({ from, to }: { from: Vec3; to: Vec3 }) {
  const grpRef = useRef<Group>(null);
  const flags = 9;
  const colors = ['#b43b2c', '#d8a23d', '#2f638d', '#4f7d47'];
  const sagDepth = 0.052;
  const { points, ropeGeo } = useMemo(() => {
    const p0 = new Vector3(from[0], from[1], from[2]);
    const p2 = new Vector3(to[0], to[1], to[2]);
    const mid = new Vector3((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - sagDepth * 2, (from[2] + to[2]) / 2);
    const curve = new QuadraticBezierCurve3(p0, mid, p2);
    const pts = Array.from({ length: flags }, (_, i) => {
      const k = (i + 0.5) / flags;
      const pt = curve.getPoint(k);
      return {
        x: pt.x,
        y: pt.y - 0.017,
        z: pt.z,
        color: colors[i % colors.length]!,
      };
    });
    const geo = new TubeGeometry(curve, 20, 0.0028, 6, false);
    return { points: pts, ropeGeo: geo };
  }, [from, to]);
  useEffect(() => () => ropeGeo.dispose(), [ropeGeo]);
  const angleY = Math.atan2(to[0] - from[0], to[2] - from[2]);

  useFrame(({ clock }) => {
    const g = grpRef.current;
    if (!g || reducedMotion()) return;
    g.rotation.z = Math.sin(clock.getElapsedTime() * 1.7 + from[0] * 3) * 0.022;
  });

  return (
    <group ref={grpRef}>
      {/* Sichtbare, leicht durchhängende Hanfschnur */}
      <mesh geometry={ropeGeo}>
        <meshStandardMaterial color="#b59a72" emissive="#3d2d18" emissiveIntensity={0.35} roughness={0.85} />
      </mesh>
      {points.map((p, i) => (
        <mesh key={i} position={[p.x, p.y, p.z]} rotation={[0, angleY + Math.PI / 2, Math.PI]}>
          <coneGeometry args={[0.015, 0.034, 3]} />
          <meshStandardMaterial color={p.color} roughness={0.85} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/** Wehender Brezelbach-Wimpel an einer Holzstange. */
function TavernBanner({ position, rotationY = 0, color = '#9c2d24' }: { position: Vec3; rotationY?: number; color?: string }) {
  const clothRef = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = clothRef.current;
    if (!g || reducedMotion()) return;
    const t = clock.getElapsedTime();
    g.rotation.z = Math.sin(t * 2.1 + position[0] * 4) * 0.09;
    g.rotation.y = Math.cos(t * 1.6 + position[2] * 3) * 0.07;
  });
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.004, 0.005, 0.18, 10]} />
        <meshStandardMaterial color="#4a311e" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.182, 0]}>
        <sphereGeometry args={[0.008, 10, 8]} />
        <meshStandardMaterial color="#d4a043" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.025, 0.168, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.003, 0.003, 0.05, 8]} />
        <meshStandardMaterial color="#4a311e" roughness={0.8} />
      </mesh>
      <group ref={clothRef} position={[0.026, 0.166, 0]}>
        <mesh position={[0, -0.042, 0]}>
          <planeGeometry args={[0.044, 0.082]} />
          <meshStandardMaterial color={color} roughness={0.85} side={DoubleSide} />
        </mesh>
        <mesh position={[0, -0.028, 0.001]}>
          <ringGeometry args={[0.007, 0.011, 14]} />
          <meshStandardMaterial color="#e6b450" metalness={0.4} roughness={0.4} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/** Flackernde Tavernen-Laterne (nutzt `arena.laterne` falls im Katalog, sonst stilisierte Laterne). */
function StreetLantern({ position, phase = 0, vr = false, worldScale = 1 }: { position: Vec3; phase?: number; vr?: boolean; worldScale?: number }) {
  const lightRef = useRef<PointLight>(null);
  const spec = getFigureModel('arena.laterne');
  const pos = vr ? vrTablePosition(position) : position;
  const scaled = scalePointLight(0.42, 0.68, worldScale);
  const s2 = worldScale * worldScale;
  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    lightRef.current.intensity = (reducedMotion() ? 0.42 : flickerIntensity(0.42, clock.getElapsedTime(), phase)) * s2;
  });
  const fallback = (
    <group scale={vr ? 0.72 : 1}>
      <mesh position={[0, 0.014, 0]}>
        <cylinderGeometry args={[0.02, 0.026, 0.028, 8]} />
        <meshStandardMaterial color="#5c534c" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.006, 0.009, 0.14, 10]} />
        <meshStandardMaterial color="#2a2725" metalness={0.55} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.168, 0]}>
        <cylinderGeometry args={[0.019, 0.014, 0.032, 6]} />
        <meshStandardMaterial color="#ffcf70" emissive="#ff9f30" emissiveIntensity={1.6} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.19, 0]}>
        <coneGeometry args={[0.024, 0.02, 6]} />
        <meshStandardMaterial color="#2a2725" metalness={0.55} roughness={0.45} />
      </mesh>
    </group>
  );
  return (
    <group position={pos}>
      {spec ? (
        <FigureModel
          spec={spec}
          targetHeight={vr ? 0.135 : 0.19}
          maxDiameter={vr ? 0.055 : 0.075}
          color="#ffffff"
          preferLod1={vr}
          castShadow={!vr}
          fallback={fallback}
        />
      ) : (
        fallback
      )}
      {!vr && <pointLight ref={lightRef} position={[0, 0.17, 0]} color="#ff9933" intensity={scaled.intensity} distance={scaled.distance} decay={2} />}
    </group>
  );
}

/** Eichenfass-Gruppe am Gassenrand (nutzt `arena.fass` falls im Katalog). */
function TavernBarrel({ position, scale = 1, rotY = 0, vr = false }: { position: Vec3; scale?: number; rotY?: number; vr?: boolean }) {
  const spec = getFigureModel('arena.fass');
  const pos = vr ? vrTablePosition(position) : position;
  const fallback = (
    <group>
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.03, 0.032, 0.09, 14]} />
        <meshStandardMaterial color="#6e4427" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.022, 0]}>
        <torusGeometry args={[0.0315, 0.0025, 8, 20]} />
        <meshStandardMaterial color="#2f2c2a" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.068, 0]}>
        <torusGeometry args={[0.031, 0.0025, 8, 20]} />
        <meshStandardMaterial color="#2f2c2a" metalness={0.6} roughness={0.45} />
      </mesh>
    </group>
  );
  return (
    <group position={pos} rotation={[0, rotY, 0]} scale={scale * (vr ? 0.72 : 1)}>
      {spec ? (
        <FigureModel
          spec={spec}
          targetHeight={0.095}
          maxDiameter={0.075}
          color="#ffffff"
          preferLod1={vr}
          castShadow={!vr}
          fallback={fallback}
        />
      ) : (
        fallback
      )}
    </group>
  );
}

/** Stein- und Fachwerk-Eckpfeiler (nutzt `arena.pfeiler` falls im Katalog). */
function CornerPillar({ position, rotY = 0, vr = false }: { position: Vec3; rotY?: number; vr?: boolean }) {
  const spec = getFigureModel('arena.pfeiler');
  const pos = vr ? vrTablePosition(position) : position;
  const fallback = (
    <group scale={vr ? 0.72 : 1}>
      <mesh position={[0, 0.048, 0]}>
        <boxGeometry args={[0.065, 0.096, 0.065]} />
        <meshStandardMaterial color="#58504a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[0.076, 0.014, 0.076]} />
        <meshStandardMaterial color="#6d645d" roughness={0.85} />
      </mesh>
    </group>
  );
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      {spec ? (
        <FigureModel
          spec={spec}
          targetHeight={vr ? 0.08 : 0.11}
          maxDiameter={vr ? 0.065 : 0.09}
          color="#ffffff"
          preferLod1={vr}
          castShadow={!vr}
          fallback={fallback}
        />
      ) : (
        fallback
      )}
    </group>
  );
}

/** Anklickbares Brezelbach-Maskottchen (kleiner Rabe auf Holzpfosten, wippt beim Antippen). */
function MascotRaven({ position, onInteract, vr = false }: { position: Vec3; onInteract?: () => void; vr?: boolean }) {
  const grp = useRef<Group>(null);
  const hopAt = useRef(-10);
  const spec = getFigureModel('arena.rabe');
  const pos = vr ? vrTablePosition(position) : position;

  useFrame(({ clock }) => {
    const g = grp.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    const dt = t - hopAt.current;
    if (dt >= 0 && dt < 0.55) {
      const k = dt / 0.55;
      g.position.y = Math.sin(k * Math.PI) * 0.035;
      g.rotation.y = Math.sin(k * Math.PI * 2) * 0.45;
      g.rotation.x = -Math.sin(k * Math.PI) * 0.2;
    } else {
      g.position.y = 0;
      g.rotation.x = 0;
      // Gelegentliches neugieriges Kopfdrehen im Ruhezustand
      g.rotation.y = reducedMotion() ? -0.4 : -0.4 + Math.sin(t * 0.7) * 0.18;
    }
  });

  const fallback = (
    <group>
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.018, 0.022, 0.03, 12]} />
        <meshStandardMaterial color="#5a3b22" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.044, 0]}>
        <sphereGeometry args={[0.018, 14, 12]} />
        <meshStandardMaterial color="#1f2533" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.064, 0.008]}>
        <sphereGeometry args={[0.012, 12, 10]} />
        <meshStandardMaterial color="#1f2533" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.063, 0.021]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.0045, 0.012, 8]} />
        <meshStandardMaterial color="#d49b38" roughness={0.5} />
      </mesh>
    </group>
  );

  return (
    <group
      position={pos}
      onClick={(e) => {
        e.stopPropagation();
        hopAt.current = performance.now() / 1000;
        // Synchronisiere mit R3F-Clock über eigenes Zeitfeld
        hopAt.current = -1;
        onInteract?.();
      }}
    >
      <RavenHopper hopRef={hopAt}>
        <group ref={grp}>
          {spec ? (
            <FigureModel
              spec={spec}
              targetHeight={vr ? 0.062 : 0.078}
              maxDiameter={vr ? 0.052 : 0.065}
              color="#ffffff"
              preferLod1={vr}
              castShadow={!vr}
              fallback={fallback}
            />
          ) : (
            fallback
          )}
        </group>
      </RavenHopper>
    </group>
  );
}

/** Hilfskomponente: setzt `hopRef` exakt auf die aktuelle R3F-Clock beim Auslösen. */
function RavenHopper({ hopRef, children }: { hopRef: React.RefObject<number>; children: React.ReactNode }) {
  useFrame(({ clock }) => {
    if (hopRef.current === -1) hopRef.current = clock.getElapsedTime();
  });
  return <>{children}</>;
}

/**
 * Freier Kreis in der Mitte des Marktplatzes (Maßstab 1): Bis zu diesem Radius steht kein Haus, kein Fass
 * und keine Laterne. Größere Spiele schieben die Umgebung entsprechend nach außen.
 */
export const MARKET_FREE_RADIUS = 0.34;

/** Wie weit die Umgebung für eine Grundfläche auseinanderrückt (1 = wie bei Dame). */
export function marketSpread(footprint: Footprint): number {
  return Math.max(1, footprint.radius / MARKET_FREE_RADIUS);
}

/** Kamera der Marktplatz-Arena: Tabletop-Perspektive wie in Dota Underlords (~51° über dem Boden). */
export function marketCamera(footprint: Footprint): BackdropCamera {
  const k = marketSpread(footprint);
  return { polar: 0.68, radius: 0.92 * k, lookY: 0.05, lookZ: -0.02, minPolar: 0.34, maxPolar: 1.16, minRadius: 0.52 * k, maxRadius: 1.32 * k };
}

/** Lage der beiden Ablagebretter (Mitte x) neben einem Brett mit halber Breite `halfWidth`. */
export const trayX = (halfWidth: number): number => halfWidth + 0.078;

/**
 * Vollständige 3D-Marktplatz-Kulisse: ersetzt im Web-3D-Modus Hintergrund (Nacht-Skybox), Licht und
 * Tischplatte (`vr = false`) und legt sich im VR-Modus (`vr = true`) als leichtes LOD1-Tabletop-Diorama
 * bündig auf den runden Tavernentisch (`GAME_TABLE.radius = 0,62 m`).
 *
 * Einstellungen (`options` aus der Zuordnung): `ablagen` (boolean, Ablagebretter links und rechts),
 * `helligkeit` (Zahl, Aufhellung von Brett und Mondlicht, Standard 1).
 */
export function Marktplatz({ spec, footprint, onInteract, vr = false, worldScale = 1, yOffset = 0, options }: BackdropProps) {
  const sideTrays = options?.ablagen === true;
  const boardBrightness = typeof options?.helligkeit === 'number' ? options.helligkeit : 1;
  const [cobble, setCobble] = useState<CobbleImages | null>(null);
  useEffect(() => {
    let live = true;
    // Ohne Bilder (Ladefehler) bleibt das gezeichnete Pflaster.
    loadCobble().then(
      (images) => live && setCobble(images),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  const ground = useMemo(() => marketSquareTextures(cobble, vr), [cobble, vr]);
  // In VR bleibt die Umgebung auf dem Tavernentisch (Auswahl lässt dort nur kleine Bretter zu).
  const spread = vr ? 1 : marketSpread(footprint);
  const pennantPos = (p: Vec3): Vec3 => {
    if (!vr) return p;
    const mapped = vrTablePosition(p);
    return [mapped[0], p[1] * 0.65, mapped[2]];
  };

  const s = Math.max(0.1, worldScale);
  const env = s * spread;
  // Mit Schatten (Detailstufe) kommt ein warmes Führungslicht dazu: das Mondlicht allein ist zu schwach, um sichtbar zu werfen.
  const schatten = useThree((t) => t.gl.shadowMap.enabled) && !vr;
  const tavernLight = scalePointLight(0.25, 0.58, env);
  const boardLight = scalePointLight((schatten ? 0.05 : 0.22) * boardBrightness, 0.68, env);
  // Podest in Brettgröße (bei Dame 0,5 × 0,5 m wie bisher).
  const podW = footprint.halfWidth * 2 + 0.05;
  const podD = footprint.halfDepth * 2 + 0.05;
  const round = footprint.shape === 'round';
  const cornerX = footprint.halfWidth + 0.017;
  const cornerZ = footprint.halfDepth + 0.017;
  const tx = trayX(footprint.halfWidth);
  const trayD = Math.max(0.42, footprint.halfDepth * 2 - 0.03);

  return (
    <>
      {!vr && (
        <>
          {/* Echte Nachtstimmung direkt an der Szene: Nachtblau-Grund + Tiefennebel */}
          <color attach="background" args={[NIGHT_SKY_FOG_COLOR]} />
          <fog attach="fog" args={[NIGHT_SKY_FOG_COLOR, 1.15 * env, 3.1 * env]} />
        </>
      )}

      {/* Umgebung: wächst mit der Grundfläche */}
      <group position={[0, yOffset, 0]} scale={env}>
        {!vr && (
          <>
            {/* 360°-Nachthimmel-Kuppel mit Mond, Sternen, Wolken & ferner Dorfsilhouette */}
            <NightSkybox />

            {/* Kühles Mondlicht + dezenter Tavernen-Schein + sanfte Brett-Aufhellung */}
            <hemisphereLight args={['#46649e', '#100b08', 0.14 * boardBrightness]} />
            <directionalLight
              position={[0.6, 1.35, 0.8]}
              intensity={0.26 * boardBrightness}
              color="#96b6ec"
            />
            {schatten && (
              <directionalLight
                position={[-0.7, 1.1, 0.45]}
                intensity={2 * boardBrightness}
                color="#ffc27a"
                castShadow
                shadow-mapSize-width={2048}
                shadow-mapSize-height={2048}
                shadow-camera-left={-0.8 * env}
                shadow-camera-right={0.8 * env}
                shadow-camera-top={0.8 * env}
                shadow-camera-bottom={-0.8 * env}
                shadow-camera-near={0.3 * s}
                shadow-camera-far={3.5 * env}
                shadow-bias={-0.0004}
                shadow-normalBias={0.004}
              />
            )}
            <pointLight position={[0, 0.22, -0.38]} color="#ff922b" intensity={tavernLight.intensity} distance={tavernLight.distance} decay={2} />
            <pointLight position={[0, 0.36, 0.04]} color="#ffe0b8" intensity={boardLight.intensity} distance={boardLight.distance} decay={2} />
          </>
        )}

        {/* Abwechslungsreicher Marktplatz-Boden (scharfe Pflastersteine + 7 Gassenwege zwischen den Häusern) */}
        <mesh position={[0, vr ? -0.0025 : -0.028, 0]} receiveShadow={!vr}>
          <cylinderGeometry args={vr ? [0.595, 0.605, 0.005, 48] : [0.78, 0.84, 0.036, 64]} />
          <meshStandardMaterial
            map={ground.map}
            bumpMap={ground.bumpMap}
            bumpScale={0.014}
            roughnessMap={ground.roughnessMap}
            roughness={0.95}
          />
        </mesh>
        {/* Stein-Einfassung rund um den Marktplatz */}
        <mesh position={[0, vr ? 0.001 : -0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={vr ? [0.59, 0.009, 8, 48] : [0.77, 0.02, 10, 64]} />
          <meshStandardMaterial color="#3c3633" roughness={0.92} />
        </mesh>

        {/* Einzeln gerenderte 3D-Häuser, Marktstände, Bäume, Büsche, Kisten & Brunnen */}
        {MARKET_SQUARE_BUILDINGS.map((b, i) => (
          <MarketBuilding key={`${b.kind}-${i}`} placement={b} vr={vr} />
        ))}

        {/* Bunte Wimpelketten eng zwischen den gedrängten Marktplatz-Häusern */}
        <FestivePennantLine from={pennantPos([-0.48, 0.25, -0.34])} to={pennantPos([0.48, 0.24, -0.32])} />
        <FestivePennantLine from={pennantPos([-0.51, 0.22, -0.07])} to={pennantPos([-0.26, 0.24, -0.44])} />
        <FestivePennantLine from={pennantPos([0.51, 0.23, -0.05])} to={pennantPos([0.26, 0.22, -0.43])} />

        {/* Sanft aufsteigender Kaminrauch über den Fachwerk-Dächern */}
        <ChimneySmoke vr={vr} />

        {/* 3D-Randrequisiten dicht gedrängt rund um das Brett */}
        <StreetLantern position={[-0.33, -0.01, -0.29]} phase={0} vr={vr} worldScale={env} />
        <StreetLantern position={[0.33, -0.01, -0.29]} phase={2.1} vr={vr} worldScale={env} />
        <StreetLantern position={[-0.35, -0.01, 0.28]} phase={4.0} vr={vr} worldScale={env} />
        <StreetLantern position={[0.35, -0.01, 0.28]} phase={1.1} vr={vr} worldScale={env} />
        <CornerPillar position={[-0.29, -0.01, 0.32]} rotY={0.4} vr={vr} />
        <CornerPillar position={[0.29, -0.01, 0.32]} rotY={-0.4} vr={vr} />
        <TavernBarrel position={[-0.37, -0.01, -0.13]} scale={0.96} rotY={0.3} vr={vr} />
        <TavernBarrel position={[-0.41, -0.01, -0.04]} scale={0.82} rotY={1.4} vr={vr} />
        <TavernBarrel position={[0.38, -0.01, 0.11]} scale={0.90} rotY={-0.6} vr={vr} />
        <TavernBarrel position={[0.42, -0.01, -0.05]} scale={0.80} rotY={2.1} vr={vr} />

        {/* Kenney-Dekor (K3 #1851): Zaun, Kisten, Karren, Stände, Wimpel; aus mit ?kenneykulisse=0 */}
        {!vr && <KenneyKulisse kulisse="marktplatz" />}

        {/* Wehende Brezelbach-Wimpel direkt hinter dem Brett */}
        <TavernBanner position={vr ? vrTablePosition([-0.15, 0, -0.33]) : [-0.15, -0.01, -0.33]} rotationY={0.12} color="#9c2d24" />
        <TavernBanner position={vr ? vrTablePosition([0.15, 0, -0.33]) : [0.15, -0.01, -0.33]} rotationY={-0.12} color="#27507a" />

        {/* Anklickbares Brezelbach-Maskottchen (kleiner Rabe) */}
        <MascotRaven position={[0.36, -0.01, -0.12]} onInteract={onInteract} vr={vr} />

        {/* Schwebende Abend-Glühwürmchen / Lichtstäubchen */}
        <EveningFireflies vr={vr} />
      </group>

      {/* Podest, Ablagen und Spiel-Reaktionen: im Maßstab des Tischs, nicht der Umgebung */}
      <group position={[0, yOffset, 0]} scale={s}>
        {/* Gestuftes Holz-/Stein-Podest direkt unter dem Spielbrett */}
        <mesh position={[0, vr ? 0.001 : -0.004, 0]} receiveShadow={!vr}>
          {round ? (
            <cylinderGeometry args={[Math.max(podW, podD) / 2, Math.max(podW, podD) / 2, vr ? 0.006 : 0.014, 48]} />
          ) : (
            <boxGeometry args={[podW, vr ? 0.006 : 0.014, podD]} />
          )}
          <meshStandardMaterial color="#3c2a1b" roughness={0.78} />
        </mesh>
        {/* 4 kleine Messing-Eckbeschläge am Brettsockel */}
        {!round &&
          [
            [-cornerX, -cornerZ],
            [cornerX, -cornerZ],
            [-cornerX, cornerZ],
            [cornerX, cornerZ],
          ].map(([cx, cz], i) => (
            <mesh key={i} position={[cx!, 0.004, cz!]}>
              <boxGeometry args={[0.028, 0.008, 0.028]} />
              <meshStandardMaterial color="#c99a3e" metalness={0.62} roughness={0.34} />
            </mesh>
          ))}

        {/* Zwei eingelassene Ablagebretter links & rechts (Option `ablagen`, z. B. Dame: 2×6 geschlagene Steine) */}
        {!vr &&
          sideTrays &&
          [-tx, tx].map((x, idx) => (
            <group key={idx} position={[x, 0.008, 0]}>
              <mesh receiveShadow>
                <boxGeometry args={[0.088, 0.018, trayD]} />
                <meshStandardMaterial color="#3c2b1d" roughness={0.84} />
              </mesh>
              <mesh position={[0, 0.009, 0]} receiveShadow>
                <boxGeometry args={[0.076, 0.002, trayD - 0.02]} />
                <meshStandardMaterial color="#271c14" roughness={0.92} />
              </mesh>
            </group>
          ))}

        {/* Spiel-Reaktionen (Krönungs-Funken & Schlag-Staub) */}
        <TableBursts spec={spec} />
      </group>
    </>
  );
}
