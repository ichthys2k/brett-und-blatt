import { useEffect, useRef, useState } from 'react';
import { snowLevel } from '@brett-und-blatt/brezelbach';
import { useSeasonEvent } from '../lib/useSeasonEvent';
import { snowEnabled, onSeasonSetting } from '../lib/seasonEvent';
import { useRoute } from '../lib/router';
import { useActiveLook } from '../lib/look';

/*
 * Schneezauber über die ganze Seite (W9, #894, Plan `docs/spiele/brezelbach-weihnacht.md` 4.5): ein einziges, leises
 * Zeichenfeld über allem, nie anklickbar und unter Fenstern und Eingaben. Drei Tiefen (klein und hell hinten, groß und
 * weich vorn), Schwanken, Windstöße (leicht mit Maus und Rollen), Funkeln. Sparsam: höchstens 120 Flocken, auf dem Handy
 * und in der Partie ein Drittel, 30 Bilder je Sekunde, Flocken in typisierten Feldern ohne Objekte je Bild, Pause hinter
 * dem Tab. Bei „weniger Bewegung“ gibt es nur die ruhige Schneehaube (CSS am Wurzelelement) ohne Bewegung.
 */

export const SNOW_MAX_FLAKES = 120;
const FRAME_MS = 1000 / 30;
/** Je Tiefe: Anteil der Flocken, Radius (px), Fallgeschwindigkeit (px/s), Deckkraft, Weichheit 0..1. */
const DEPTHS = [
  { share: 0.5, radius: 1.6, speed: 22, alpha: 0.55, soft: 0 },
  { share: 0.32, radius: 3, speed: 38, alpha: 0.7, soft: 0.35 },
  { share: 0.18, radius: 6.5, speed: 64, alpha: 0.5, soft: 0.85 },
] as const;

/** Wie viele Flocken fallen: auf dem Handy und in der Partie ein Drittel, sonst bis zu 120. */
export function flakeCount(width: number, inGame: boolean, coarse: boolean): number {
  if (inGame || coarse || width < 700) return Math.round(SNOW_MAX_FLAKES / 3);
  return Math.min(SNOW_MAX_FLAKES, Math.round(width / 12));
}

/** Routen der 3D-Welten: dort liegt kein Seiten-Schnee darüber (Wetter der Welt selbst bleibt). */
const WORLD_ROUTES: ReadonlySet<string> = new Set([
  'world', 'echazwerk', 'dorf', 'mutschelbachKenney', 'mutschelbachBau', 'playground', 'movementLab', 'minigolf', 'obstacleRace', 'figurenzauber', 'demo',
]);
export function isWorldRoute(name: string): boolean {
  return WORLD_ROUTES.has(name);
}

/** Eine weiche Flocke als Bild (einmal gezeichnet, dann nur kopiert). */
function sprite(radius: number, soft: number): HTMLCanvasElement {
  const size = Math.ceil(radius * 4);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, radius * (1 + soft));
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(Math.max(0.05, 1 - soft), 'rgba(235,245,255,0.9)');
  grad.addColorStop(1, 'rgba(235,245,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function SnowCanvas({ inGame }: { inGame: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const sprites = DEPTHS.map((d) => sprite(d.radius, d.soft));
    let w = 0;
    let h = 0;
    let n = 0;
    // Flocken als Felder: x, y, Phase, Tiefe, Funkeln (0 = keins)
    let x = new Float32Array(0);
    let y = new Float32Array(0);
    let phase = new Float32Array(0);
    let depth = new Uint8Array(0);
    let twinkle = new Float32Array(0);
    let wind = 0;
    let nextGust = 5000 + Math.random() * 9000;
    let last = 0;
    let acc = 0;
    let raf = 0;
    let t = 0;

    const setup = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w;
      canvas.height = h;
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      n = flakeCount(w, inGame, coarse);
      x = new Float32Array(n);
      y = new Float32Array(n);
      phase = new Float32Array(n);
      depth = new Uint8Array(n);
      twinkle = new Float32Array(n);
      let i = 0;
      for (let d = 0; d < DEPTHS.length; d += 1) {
        const count = d === DEPTHS.length - 1 ? n - i : Math.round(n * DEPTHS[d]!.share);
        for (let k = 0; k < count && i < n; k += 1, i += 1) {
          depth[i] = d;
          x[i] = Math.random() * w;
          y[i] = Math.random() * h;
          phase[i] = Math.random() * Math.PI * 2;
          twinkle[i] = d < 2 && Math.random() < 0.08 ? 1 : 0;
        }
      }
    };

    const frame = (now: number) => {
      raf = window.requestAnimationFrame(frame);
      if (document.hidden) {
        last = now;
        return;
      }
      acc += now - last;
      last = now;
      if (acc < FRAME_MS) return;
      const dt = Math.min(acc, 100) / 1000;
      acc = 0;
      t += dt;
      nextGust -= dt * 1000;
      if (nextGust <= 0) {
        wind += (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 26);
        nextGust = 8000 + Math.random() * 12000;
      }
      wind *= Math.pow(0.55, dt);
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < n; i += 1) {
        const d = depth[i]!;
        const cfg = DEPTHS[d]!;
        y[i] = y[i]! + cfg.speed * dt;
        x[i] = x[i]! + (Math.sin(t * 0.8 + phase[i]!) * 10 + wind * (0.4 + d * 0.3)) * dt;
        if (y[i]! > h + 12) {
          y[i] = -12;
          x[i] = Math.random() * w;
        }
        if (x[i]! < -12) x[i] = w + 8;
        else if (x[i]! > w + 12) x[i] = -8;
        let alpha = cfg.alpha;
        if (twinkle[i]) alpha *= 0.55 + 0.45 * Math.sin(t * 5 + phase[i]! * 3);
        ctx.globalAlpha = alpha;
        const img = sprites[d]!;
        ctx.drawImage(img, x[i]! - img.width / 2, y[i]! - img.height / 2);
      }
      ctx.globalAlpha = 1;
    };

    let lastMouse = 0;
    const onMove = (e: MouseEvent) => {
      const dx = e.movementX || 0;
      if (Math.abs(dx) < 2) return;
      const nowMs = performance.now();
      if (nowMs - lastMouse < 60) return;
      lastMouse = nowMs;
      wind = Math.max(-60, Math.min(60, wind + Math.sign(dx) * 3));
    };
    let lastScroll = window.scrollY;
    const onScroll = () => {
      const dy = window.scrollY - lastScroll;
      lastScroll = window.scrollY;
      wind = Math.max(-60, Math.min(60, wind + Math.max(-12, Math.min(12, dy * 0.05))));
    };
    setup();
    last = performance.now();
    raf = window.requestAnimationFrame(frame);
    window.addEventListener('resize', setup);
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', setup);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [inGame]);
  return <canvas ref={ref} className="bub-snow-canvas" aria-hidden="true" />;
}

/** Schnee der Saison: Zeichenfeld, Eisblumen in den Ecken, Schneehaube am Wurzelelement (`data-snow`, `data-snow-level`). */
export function SnowField() {
  const event = useSeasonEvent();
  const route = useRoute();
  const inGame = route.name === 'play' || route.name === 'room';
  // Im Aussehen „Sticker“ bleibt die Seite ruhig: keine Flocken über dem Inhalt.
  const sticker = useActiveLook() === 'sticker';
  const on = event === 'weihnacht' && snowEnabled() && !sticker && !isWorldRoute(route.name);
  const calm = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [, setTick] = useState(0);

  useEffect(() => onSeasonSetting(() => setTick((v) => v + 1)), []);

  useEffect(() => {
    const root = document.documentElement;
    if (!on) {
      delete root.dataset.snow;
      delete root.dataset.snowLevel;
      return;
    }
    root.dataset.snow = 'on';
    root.dataset.snowLevel = String(Math.max(1, snowLevel(new Date()) || 1));
    return () => {
      delete root.dataset.snow;
      delete root.dataset.snowLevel;
    };
  }, [on]);

  if (!on) return null;
  return (
    <>
      {!calm && <SnowCanvas inGame={inGame} />}
      <div className="bub-snow-frost" aria-hidden="true" />
    </>
  );
}
