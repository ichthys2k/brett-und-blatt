/**
 * Leistungsanzeige (VR-Taverne T0, #907): misst in jedem Bild Bildrate, Dreiecke, Zeichenaufrufe
 * und Lichter und legt den Stand einmal je Sekunde unter `window.__xrLeistung` ab (für
 * `apps/xr/test/leistung.mjs`). Sichtbar als Schild links über dem Spieltisch, wenn unter
 * „↕ Tisch“ „📊 Leistung“ an ist oder die Adresse `?leistung=1` trägt.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FrameMeter, budgetWarnings, perfLines, perView, type PerfSample } from '../perf';
import { isPerfShown, onUiStateChange } from '../ui-state';
import { GAME_TABLE } from '../world';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { INK, WOOD_DARK } from './text';

declare global {
  interface Window {
    __xrLeistung?: PerfSample & { warnings: string[]; presenting: boolean; totalCalls: number; totalTriangles: number };
  }
}

function countLights(scene: { traverseVisible: (fn: (o: { isLight?: boolean; type: string }) => void) => void }): number {
  let n = 0;
  scene.traverseVisible((o) => {
    // Umgebungs- und Himmelslicht kosten fast nichts; gezählt werden die, die je Bildpunkt rechnen.
    if (o.isLight && o.type !== 'AmbientLight' && o.type !== 'HemisphereLight') n += 1;
  });
  return n;
}

export function PerfStats() {
  const { gl, scene } = useThree();
  const meter = useRef(new FrameMeter());
  const last = useRef(0);
  const [sample, setSample] = useState<PerfSample | null>(null);
  const [shown, setShown] = useState(isPerfShown);
  useEffect(() => onUiStateChange(() => setShown(isPerfShown())), []);
  useFrame(() => {
    const now = performance.now();
    meter.current.tick(now);
    if (now - last.current < 1000) return;
    last.current = now;
    // Die Zähler stammen aus dem vorigen Bild (three setzt sie zu Beginn jedes Bilds zurück).
    // In der Brille zeichnet three jedes Bild für beide Augen; die Richtwerte gelten je Auge.
    const views = gl.xr.isPresenting ? Math.max(1, gl.xr.getCamera().cameras.length) : 1;
    const total = { triangles: gl.info.render.triangles, calls: gl.info.render.calls };
    const next: PerfSample = { fps: meter.current.fps, worstMs: meter.current.worstMs, ...perView(total, views), views, lights: countLights(scene as unknown as Parameters<typeof countLights>[0]) };
    window.__xrLeistung = { ...next, warnings: budgetWarnings(next), presenting: gl.xr.isPresenting, totalCalls: total.calls, totalTriangles: total.triangles };
    if (shown) setSample(next);
  });
  if (!shown || !sample) return null;
  return <PerfSign sample={sample} />;
}

/** Eine Leinwand für alle Messwerte: wird neu bemalt statt neu angelegt (kein Zwischenspeicher wie bei `labelTexture`). */
function PerfSign({ sample }: { sample: PerfSample }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 150;
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const lines = perfLines(sample);
  const key = lines.join('\n');
  useEffect(() => {
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = WOOD_DARK;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = INK;
    ctx.font = '30px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    key.split('\n').forEach((line, i) => ctx.fillText(line, 16, 27 + i * 48));
    texture.needsUpdate = true;
  }, [key, texture]);
  const [x, y, z] = GAME_TABLE.center;
  return (
    <mesh position={[x - 0.75, y + 0.62, z - 0.25]} rotation={[0, 0.55, 0]} renderOrder={10} raycast={() => undefined}>
      <planeGeometry args={[0.5, 0.117]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
