/**
 * 3D-Spielarena für Dame: Tavernen-Gasse „Brezelbach bei Abendlicht“ (#1482).
 * Orientiert an den Miniatur-Diorama-Arenen aus Dota Underlords (z. B. Streets of White Spire):
 * - Gestuftes Kopfsteinpflaster-Diorama mit abgeschrägtem Holz-/Steinsockel, Messing-Ecken und
 *   eingelassenen Steinschalen für geschlagene Steine.
 * - Warm-Kalt-Abendlicht (Mondlicht + flackernde Laternen + Tiefennebel) und 1-Draw-Call-Glühwürmchen.
 * - Wehende Brezelbach-Wimpel, anklickbares Maskottchen (Rabe) am Rand sowie Spiel-Reaktionen
 *   (goldener Lichtimpuls & aufsteigende Funken bei Krönung zur Dame, Staubstoß bei Schlagzug).
 * - Nutzt übernommene 3D-Props aus dem Katalog (`arena.laterne`, `arena.fass`, `arena.rabe`, `arena.pfeiler`),
 *   fällt bis zur Übernahme nahtlos auf liebevolle Grundformen zurück.
 */
import { isPiece, type PieceObject, type TableSpec } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, DoubleSide, InstancedMesh, Matrix4, Object3D, PointLight, RepeatWrapping, SRGBColorSpace, type Group } from 'three';
import { FigureModel } from '../figures/FigureModel';
import { getFigureModel } from '../figures/catalog';
import { BOARD_TOP, spotPosition, type Vec3 } from '../layout';

const reducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Erzeugt eine abwechslungsreiche, hochauflösende (1024×1024) Marktplatz-Bodentextur
 * samt Bump- und Roughness-Map: konzentrische historische Pflasterbögen, hellere Laufplatten-Wege,
 * Naturstein-Farbspiel, dunkle Fugen mit Moos-Akzenten am Rand und feuchte Abend-Glanzstellen.
 */
interface MarketGroundTextures {
  map: CanvasTexture;
  bumpMap: CanvasTexture;
  roughnessMap: CanvasTexture;
}
let cachedGround: MarketGroundTextures | null = null;
function marketSquareTextures(): MarketGroundTextures {
  if (cachedGround) return cachedGround;
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Dunkle Erd-/Mörtel-Fugen als Basis
  ctx.fillStyle = '#1c1816';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#1e1e1e';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, size, size);

  let s = 20261209;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  // Farbpaletten: historischer Granit, warmer Sandstein, dunkler Basalt, leicht rötlicher Porphyr
  const cobblePalette = ['#4b4440', '#584e46', '#3d393a', '#63564a', '#4a464a', '#5b4c42', '#443e3b', '#695b4e'];
  const pathPalette = ['#736658', '#6b5e51', '#7d7060', '#665a4e'];
  const curbPalette = ['#5e554d', '#514942', '#6a6057'];

  // 1) Konzentrische Kopfsteinpflaster-Ringe rund um den Marktplatz
  const ringStep = 15;
  for (let r = 24; r < size * 0.495; r += ringStep) {
    const isAccentRing = Math.round(r / ringStep) % 5 === 0;
    const circumference = 2 * Math.PI * r;
    const stoneArc = isAccentRing ? 18 : 13;
    const count = Math.max(12, Math.round(circumference / stoneArc));
    const phase = (Math.round(r / ringStep) % 2) * (Math.PI / count);

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + phase;
      const sx = cx + Math.cos(a) * r;
      const sy = cy + Math.sin(a) * r;
      const sw = (circumference / count) * (0.82 + rand() * 0.1) - 1.4;
      const sh = ringStep * (0.78 + rand() * 0.12) - 1.5;

      // Kreuzwege (Nord/Süd/Ost/West) mit etwas helleren, abgenutzten Marktplatz-Laufplatten
      const onPath = Math.abs(Math.sin(a)) < 0.16 || Math.abs(Math.cos(a)) < 0.16;
      const palette = isAccentRing ? curbPalette : onPath && r > 85 ? pathPalette : cobblePalette;
      const fill = palette[Math.floor(rand() * palette.length)]!;

      const drawStone = (c: CanvasRenderingContext2D, color: string, shrink = 0) => {
        c.save();
        c.translate(sx, sy);
        c.rotate(a + Math.PI / 2 + (rand() - 0.5) * 0.05);
        c.fillStyle = color;
        c.beginPath();
        c.roundRect(-sw / 2 + shrink, -sh / 2 + shrink, Math.max(2, sw - shrink * 2), Math.max(2, sh - shrink * 2), 4.5);
        c.fill();
        c.restore();
      };

      drawStone(ctx, fill);
      // Feiner heller Kanten-Schimmer auf dem Stein
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a + Math.PI / 2);
      ctx.strokeStyle = 'rgba(255, 224, 185, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-sw / 2 + 1, -sh / 2 + 1, Math.max(2, sw - 2), Math.max(2, sh - 2), 4);
      ctx.stroke();
      ctx.restore();

      // Bump-Höhe je Stein leicht variiert
      const bVal = Math.round(165 + rand() * 70);
      drawStone(bCtx, `rgb(${bVal},${bVal},${bVal})`, 1);

      // Roughness: einzelne leicht feuchte / abgetretene Steine reflektieren warmes Laternenlicht
      const wet = rand() < 0.14;
      const rVal = wet ? Math.round(90 + rand() * 55) : Math.round(195 + rand() * 45);
      drawStone(rCtx, `rgb(${rVal},${rVal},${rVal})`, 0.5);
    }
  }

  // 2) Dezente Moos-Akzente in den äußeren Pflasterfugen (nahe Bäumen & Häusern)
  for (let i = 0; i < 140; i++) {
    const a = rand() * Math.PI * 2;
    const r = size * (0.28 + rand() * 0.2);
    const mx = cx + Math.cos(a) * r;
    const my = cy + Math.sin(a) * r;
    const mr = 2 + rand() * 4.5;
    ctx.fillStyle = `rgba(${42 + Math.floor(rand() * 25)}, ${66 + Math.floor(rand() * 28)}, ${34 + Math.floor(rand() * 16)}, ${0.18 + rand() * 0.24})`;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3) Drei dezente abendliche Feuchte-Schimmer (spiegeln das Laternenlicht weich auf dem Platz)
  const puddles: [number, number, number][] = [
    [cx - 88, cy - 60, 32],
    [cx + 82, cy + 48, 28],
    [cx - 68, cy + 80, 24],
  ];
  for (const [px, py, pr] of puddles) {
    const gCol = ctx.createRadialGradient(px, py, 4, px, py, pr);
    gCol.addColorStop(0, 'rgba(20, 28, 42, 0.34)');
    gCol.addColorStop(1, 'rgba(20, 28, 42, 0)');
    ctx.fillStyle = gCol;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    const gRough = rCtx.createRadialGradient(px, py, 4, px, py, pr);
    gRough.addColorStop(0, 'rgba(42, 42, 42, 0.85)');
    gRough.addColorStop(1, 'rgba(42, 42, 42, 0)');
    rCtx.fillStyle = gRough;
    rCtx.beginPath();
    rCtx.arc(px, py, pr, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 4) Sanfte Vignette am äußersten Marktplatz-Rand (unter den Häusern etwas schattiger)
  const vig = ctx.createRadialGradient(cx, cy, size * 0.24, cx, cy, size * 0.5);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(8, 7, 12, 0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, size, size);

  const map = new CanvasTexture(colCanvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;

  const bumpMap = new CanvasTexture(bumpCanvas);
  bumpMap.wrapS = RepeatWrapping;
  bumpMap.wrapT = RepeatWrapping;

  const roughnessMap = new CanvasTexture(roughCanvas);
  roughnessMap.wrapS = RepeatWrapping;
  roughnessMap.wrapT = RepeatWrapping;

  cachedGround = { map, bumpMap, roughnessMap };
  return cachedGround;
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

/** Bunte Wimpelkette zwischen zwei Marktplatz-Häusern, schwingt sanft im Abendwind. */
function FestivePennantLine({ from, to }: { from: Vec3; to: Vec3 }) {
  const grpRef = useRef<Group>(null);
  const flags = 9;
  const colors = ['#b43b2c', '#d8a23d', '#2f638d', '#4f7d47'];
  const points = useMemo(
    () =>
      Array.from({ length: flags }, (_, i) => {
        const k = (i + 0.5) / flags;
        const sag = Math.sin(k * Math.PI) * 0.055;
        return {
          x: from[0] + (to[0] - from[0]) * k,
          y: from[1] + (to[1] - from[1]) * k - sag,
          z: from[2] + (to[2] - from[2]) * k,
          color: colors[i % colors.length]!,
        };
      }),
    [from, to],
  );
  const angleY = Math.atan2(to[0] - from[0], to[2] - from[2]);

  useFrame(({ clock }) => {
    const g = grpRef.current;
    if (!g || reducedMotion()) return;
    g.rotation.z = Math.sin(clock.getElapsedTime() * 1.7 + from[0] * 3) * 0.025;
  });

  return (
    <group ref={grpRef}>
      {points.map((p, i) => (
        <mesh key={i} position={[p.x, p.y, p.z]} rotation={[0, angleY + Math.PI / 2, Math.PI]}>
          <coneGeometry args={[0.016, 0.036, 3]} />
          <meshStandardMaterial color={p.color} roughness={0.85} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/** Berechnet flackernde Laternen-Intensität (rein deterministisch, testbar). */
export function flickerIntensity(base: number, timeSec: number, phase = 0): number {
  return base + Math.sin(timeSec * 4.3 + phase) * 0.08 + Math.sin(timeSec * 11.7 + phase * 1.9) * 0.04;
}

/** Schwebende Glühwürmchen / warme Lichtstäubchen in einem einzigen Draw-Call. */
function EveningFireflies({ vr = false }: { vr?: boolean }) {
  const meshRef = useRef<InstancedMesh>(null);
  const count = vr ? 18 : 36;
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
        const r = vr ? 0.24 + ((i * 37) % 100) / 100 * 0.28 : 0.28 + ((i * 37) % 100) / 100 * 0.42;
        return {
          x: Math.cos(a) * r,
          z: Math.sin(a) * r,
          y: (vr ? 0.04 : 0.05) + ((i * 53) % 100) / 100 * (vr ? 0.16 : 0.24),
          speed: 0.45 + ((i * 29) % 100) / 100 * 0.55,
          phase: i * 1.37,
          scale: (0.0032 + ((i * 19) % 10) * 0.00028) * (vr ? 0.85 : 1),
        };
      }),
    [count, vr],
  );

  useFrame(({ clock }) => {
    const inst = meshRef.current;
    if (!inst) return;
    const t = reducedMotion() ? 0 : clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      const p = seeds[i]!;
      const bob = Math.sin(t * p.speed + p.phase) * 0.024;
      const driftX = Math.cos(t * p.speed * 0.6 + p.phase) * 0.018;
      const driftZ = Math.sin(t * p.speed * 0.5 + p.phase * 1.3) * 0.018;
      const pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + p.phase * 2);
      dummy.position.set(p.x + driftX, p.y + bob, p.z + driftZ);
      dummy.scale.setScalar(p.scale * pulse);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#ffd580" transparent opacity={0.82} toneMapped={false} />
    </instancedMesh>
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
function StreetLantern({ position, phase = 0, vr = false }: { position: Vec3; phase?: number; vr?: boolean }) {
  const lightRef = useRef<PointLight>(null);
  const spec = getFigureModel('arena.laterne');
  const pos = vr ? vrTablePosition(position) : position;
  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    lightRef.current.intensity = reducedMotion() ? 1.55 : flickerIntensity(1.55, clock.getElapsedTime(), phase);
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
      {!vr && <pointLight ref={lightRef} position={[0, 0.17, 0]} color="#ff9d3b" intensity={1.55} distance={1.45} decay={1.8} />}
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

/** Goldener Funkenstoß bei Krönung zur Dame oder warmer Staubstoß bei Schlagzug (#1482). */
interface BurstEvent {
  id: string;
  at: Vec3;
  kind: 'crown' | 'capture';
  bornAt: number;
}

function ArenaBurst({ burst, onDone }: { burst: BurstEvent; onDone: (id: string) => void }) {
  const instRef = useRef<InstancedMesh>(null);
  const doneRef = useRef(false);
  const count = burst.kind === 'crown' ? 18 : 10;
  const mat = useMemo(() => new Matrix4(), []);
  const dummy = useMemo(() => new Object3D(), []);
  const dirs = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return {
          dx: Math.cos(a) * (burst.kind === 'crown' ? 0.045 : 0.032),
          dz: Math.sin(a) * (burst.kind === 'crown' ? 0.045 : 0.032),
          vy: burst.kind === 'crown' ? 0.095 + (i % 3) * 0.025 : 0.045 + (i % 2) * 0.018,
        };
      }),
    [burst.kind, count],
  );
  const durationMs = burst.kind === 'crown' ? 950 : 520;

  useFrame(() => {
    if (doneRef.current) return;
    const inst = instRef.current;
    if (!inst) return;
    const elapsed = performance.now() - burst.bornAt;
    if (elapsed >= durationMs) {
      doneRef.current = true;
      onDone(burst.id);
      return;
    }
    const k = elapsed / durationMs;
    const fade = Math.max(0, 1 - k);
    for (let i = 0; i < count; i++) {
      const d = dirs[i]!;
      dummy.position.set(
        burst.at[0] + d.dx * k,
        burst.at[1] + 0.015 + d.vy * k - 0.06 * k * k,
        burst.at[2] + d.dz * k,
      );
      dummy.scale.setScalar((burst.kind === 'crown' ? 0.0055 : 0.0042) * fade);
      dummy.updateMatrix();
      mat.copy(dummy.matrix);
      inst.setMatrixAt(i, mat);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={instRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color={burst.kind === 'crown' ? '#ffe078' : '#d6c3a5'} transparent opacity={0.9} toneMapped={false} />
    </instancedMesh>
  );
}

export interface CheckersArenaProps {
  spec: TableSpec;
  onInteract?: () => void;
  /** Kompaktes Tabletop-Diorama für den VR-Tavernentisch (ohne Hintergrund/Nebel/Schatten, mit LOD1). */
  vr?: boolean;
}

/**
 * Vollständige 3D-Dame-Arena „Brezelbach bei Abendlicht“: ersetzt im Web-3D-Modus Hintergrund, Licht und
 * Tischplatte (`vr = false`) und legt sich im VR-Modus (`vr = true`) als leichtes LOD1-Tabletop-Diorama
 * bündig auf den runden Tavernentisch (`GAME_TABLE.radius = 0,62 m`).
 */
export function CheckersArena({ spec, onInteract, vr = false }: CheckersArenaProps) {
  const ground = useMemo(() => marketSquareTextures(), []);
  const [bursts, setBursts] = useState<BurstEvent[]>([]);
  const prevBoard = useRef<Map<string, { pos: Vec3; crowned: boolean }> | null>(null);
  const pennantPos = (p: Vec3): Vec3 => {
    if (!vr) return p;
    const mapped = vrTablePosition(p);
    return [mapped[0], p[1] * 0.65, mapped[2]];
  };

  // Erkennt neu gekrönte Damen und geschlagene Steine für Spiel-Reaktionen.
  useEffect(() => {
    const grid = spec.zones.find((z) => z.kind === 'grid');
    if (!grid) return;
    const next = new Map<string, { pos: Vec3; crowned: boolean }>();
    for (const o of spec.objects) {
      if (!isPiece(o) || o.spot.zone !== grid.id) continue;
      const p = spotPosition(grid, o.spot.at);
      next.set(o.id, { pos: [p[0], BOARD_TOP, p[2]], crowned: Boolean((o as PieceObject).crowned) });
    }
    if (prevBoard.current !== null && !reducedMotion()) {
      const added: BurstEvent[] = [];
      const now = performance.now();
      for (const [id, info] of next.entries()) {
        // Neue gekrönte Dame (entweder neue ID mit `k` oder frisch gekrönt)
        if (info.crowned && !prevBoard.current.has(id)) {
          added.push({ id: `crown-${id}-${now}`, at: info.pos, kind: 'crown', bornAt: now });
        }
      }
      // Geschlagene Steine: Anzahl auf dem Brett ist gesunken
      if (next.size < prevBoard.current.size) {
        for (const [id, info] of prevBoard.current.entries()) {
          if (!next.has(id)) {
            added.push({ id: `cap-${id}-${now}`, at: info.pos, kind: 'capture', bornAt: now });
            if (added.length >= 4) break;
          }
        }
      }
      if (added.length > 0) setBursts((cur) => [...cur, ...added]);
    }
    prevBoard.current = next;
  }, [spec]);

  return (
    <group>
      {!vr && (
        <>
          {/* Tiefes Nachtblau & Abendnebel – warmes Laternenlicht übernimmt die Bühne */}
          <color attach="background" args={['#080b13']} />
          <fog attach="fog" args={['#080b13', 1.35, 3.6]} />

          {/* Gedämpfte Nacht-Beleuchtung: kühles Mondlicht + warmer Schein aus der Taverne */}
          <hemisphereLight args={['#5a73a8', '#1a110b', 0.28]} />
          <directionalLight position={[0.6, 1.35, 0.8]} intensity={0.58} color="#9db8ec" castShadow />
          <directionalLight position={[-0.7, 0.75, -0.6]} intensity={0.22} color="#5472b0" />
          <pointLight position={[0, 0.22, -0.38]} color="#ff9630" intensity={0.72} distance={0.95} decay={2} />
        </>
      )}

      {/* Abwechslungsreicher Marktplatz-Boden (Fächerpflaster, Laufplatten, Moos & feuchter Abendglanz) */}
      <mesh position={[0, vr ? -0.0025 : -0.028, 0]} receiveShadow={!vr}>
        <cylinderGeometry args={vr ? [0.595, 0.605, 0.005, 48] : [0.78, 0.84, 0.036, 64]} />
        <meshStandardMaterial
          map={ground.map}
          bumpMap={ground.bumpMap}
          bumpScale={0.008}
          roughnessMap={ground.roughnessMap}
          roughness={0.95}
        />
      </mesh>
      {/* Stein-Einfassung rund um den Marktplatz */}
      <mesh position={[0, vr ? 0.001 : -0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={vr ? [0.59, 0.009, 8, 48] : [0.77, 0.02, 10, 64]} />
        <meshStandardMaterial color="#3c3633" roughness={0.92} />
      </mesh>

      {/* Gestuftes Holz-/Stein-Podest direkt unter dem Damebrett */}
      <mesh position={[0, vr ? 0.001 : -0.004, 0]} receiveShadow={!vr}>
        <boxGeometry args={[0.5, vr ? 0.006 : 0.014, 0.5]} />
        <meshStandardMaterial color="#3c2a1b" roughness={0.78} />
      </mesh>
      {/* 4 kleine Messing-Eckbeschläge am Brettsockel */}
      {[
        [-0.242, -0.242],
        [0.242, -0.242],
        [-0.242, 0.242],
        [0.242, 0.242],
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx, 0.004, cz]}>
          <boxGeometry args={[0.028, 0.008, 0.028]} />
          <meshStandardMaterial color="#c99a3e" metalness={0.62} roughness={0.34} />
        </mesh>
      ))}

      {/* Zwei eingelassene Steinschalen links & rechts für geschlagene Steine (im Web-3D; VR nutzt eigene Schalen) */}
      {!vr &&
        [-0.3, 0.3].map((x, idx) => (
          <group key={idx} position={[x, -0.006, 0]}>
            <mesh receiveShadow>
              <boxGeometry args={[0.068, 0.012, 0.44]} />
              <meshStandardMaterial color="#2f251d" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.006, 0]}>
              <boxGeometry args={[0.056, 0.004, 0.42]} />
              <meshStandardMaterial color="#221912" roughness={0.92} />
            </mesh>
          </group>
        ))}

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

      {/* 3D-Randrequisiten dicht gedrängt rund um das Damebrett */}
      <StreetLantern position={[-0.33, -0.01, -0.29]} phase={0} vr={vr} />
      <StreetLantern position={[0.33, -0.01, -0.29]} phase={2.1} vr={vr} />
      <StreetLantern position={[-0.35, -0.01, 0.28]} phase={4.0} vr={vr} />
      <StreetLantern position={[0.35, -0.01, 0.28]} phase={1.1} vr={vr} />
      <CornerPillar position={[-0.29, -0.01, 0.32]} rotY={0.4} vr={vr} />
      <CornerPillar position={[0.29, -0.01, 0.32]} rotY={-0.4} vr={vr} />
      <TavernBarrel position={[-0.37, -0.01, -0.13]} scale={0.96} rotY={0.3} vr={vr} />
      <TavernBarrel position={[-0.41, -0.01, -0.04]} scale={0.82} rotY={1.4} vr={vr} />
      <TavernBarrel position={[0.38, -0.01, 0.11]} scale={0.90} rotY={-0.6} vr={vr} />
      <TavernBarrel position={[0.42, -0.01, -0.05]} scale={0.80} rotY={2.1} vr={vr} />

      {/* Wehende Brezelbach-Wimpel direkt hinter dem Brett */}
      <TavernBanner position={vr ? vrTablePosition([-0.15, 0, -0.33]) : [-0.15, -0.01, -0.33]} rotationY={0.12} color="#9c2d24" />
      <TavernBanner position={vr ? vrTablePosition([0.15, 0, -0.33]) : [0.15, -0.01, -0.33]} rotationY={-0.12} color="#27507a" />

      {/* Anklickbares Brezelbach-Maskottchen (kleiner Rabe) */}
      <MascotRaven position={[0.36, -0.01, -0.12]} onInteract={onInteract} vr={vr} />

      {/* Schwebende Abend-Glühwürmchen / Lichtstäubchen */}
      <EveningFireflies vr={vr} />

      {/* Spiel-Reaktionen (Krönungs-Funken & Schlag-Staub) */}
      {bursts.map((b) => (
        <ArenaBurst key={b.id} burst={b} onDone={(id) => setBursts((cur) => cur.filter((x) => x.id !== id))} />
      ))}
    </group>
  );
}
