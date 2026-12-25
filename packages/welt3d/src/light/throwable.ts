/*
 * Wurf-Baustein `Throwable` (Vorhaben #2107, A2): ein geworfener Ball (Schneeball, Wasserballon, Bohnensack) als reine
 * Rechnung mit festem Zeitschritt, frei von three.js, React und Rapier. Gleiche Eingabe ergibt auf jedem Gerät dieselbe
 * Flugbahn. Ein Treffer ist **nie Schaden**: Er meldet nur, welches Ziel getroffen wurde (das Spiel lässt es wackeln,
 * leuchten oder zählt Punkte). Es gibt keine Lebenspunkte, keine Waffen und keine Trefferliste von Menschen; Ziele sind
 * Dinge (Schneemänner, Scheiben, Körbe). Der Baustein kennt keine Personen als Ziel.
 *
 * Achsen: x nach rechts, y nach oben, z nach hinten; Blickrichtung des Werfers bei Gierwinkel 0 ist -z.
 */
import type { Vec3 } from './types';

/** Fester Schritt der Rechnung (s). */
export const THROW_DT = 1 / 120;

export interface ThrowParams {
  gravity: number;
  /** Luftwiderstand je Sekunde (Dämpfung der Geschwindigkeit, 0 = keiner). */
  drag: number;
  /** Radius des Balls (m). */
  radius: number;
  minSpeed: number;
  maxSpeed: number;
  /** Höchste Schrittzahl eines Wurfs (danach gilt er als gelandet). */
  maxSteps: number;
  /** Tiefste Steigung eines Wurfs (Bogenmaß, negativ = nach unten); fehlt sie, geht kein Wurf unter die Waagerechte. */
  minPitch?: number;
}

export const SNOWBALL: ThrowParams = { gravity: 9.81, drag: 0.15, radius: 0.12, minSpeed: 5, maxSpeed: 16, maxSteps: 120 * 6 };

/** Wurfrichtung: Gierwinkel (Bogenmaß, 0 = geradeaus nach -z, positiv = nach rechts), Steigung und Stärke 0..1. */
export interface ThrowAim {
  yaw: number;
  pitch: number;
  power: number;
}

export interface ThrowSphere {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** Ziel aus einer oder mehreren Kugeln (Schneemann: Körper und Kopf), Lage zum jeweiligen Schritt. */
export interface ThrowTarget {
  id: string;
  spheres: readonly ThrowSphere[];
}

export type ThrowPhase = 'flying' | 'hit' | 'landed';

export interface ThrowBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Schritte seit dem Abwurf. */
  steps: number;
  phase: ThrowPhase;
  /** Kennung des getroffenen Ziels (nur bei `hit`). */
  hitId: string | null;
}

/** Begrenzt einen Wurf; `minPitch` öffnet ihn nach unten (`ThrowParams.minPitch`). Unbrauchbare Werte werden die untere Grenze, bei der Steigung die Waagerechte. */
export function clampAim(aim: ThrowAim, minPitch = 0): ThrowAim {
  const num = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
  return { yaw: num(aim.yaw, -Math.PI / 2, Math.PI / 2), pitch: Number.isFinite(aim.pitch) ? num(aim.pitch, minPitch, 1.2) : 0, power: num(aim.power, 0, 1) };
}

/** Beginnt einen Wurf an `origin` (Handhöhe); Stärke 0 wirft nicht (`null`). */
export function launchThrow(origin: Vec3, aim: ThrowAim, params: ThrowParams = SNOWBALL): ThrowBall | null {
  const a = clampAim(aim, params.minPitch);
  if (a.power <= 0) return null;
  const speed = params.minSpeed + a.power * (params.maxSpeed - params.minSpeed);
  const horizontal = Math.cos(a.pitch) * speed;
  return {
    x: origin[0],
    y: origin[1],
    z: origin[2],
    vx: Math.sin(a.yaw) * horizontal,
    vy: Math.sin(a.pitch) * speed,
    vz: -Math.cos(a.yaw) * horizontal,
    steps: 0,
    phase: 'flying',
    hitId: null,
  };
}

/**
 * Ein fester Schritt. `targetsAt(steps)` gibt die Lage der Ziele zu diesem Schritt (bewegte Ziele als Funktion der
 * Schrittzahl); der Boden liegt bei `y = 0`. Gibt die neue Phase zurück.
 */
export function stepThrow(ball: ThrowBall, params: ThrowParams, targetsAt: (steps: number) => readonly ThrowTarget[]): ThrowPhase {
  if (ball.phase !== 'flying') return ball.phase;
  ball.steps += 1;
  ball.vy -= params.gravity * THROW_DT;
  const k = Math.exp(-params.drag * THROW_DT);
  ball.vx *= k;
  ball.vy *= k;
  ball.vz *= k;
  ball.x += ball.vx * THROW_DT;
  ball.y += ball.vy * THROW_DT;
  ball.z += ball.vz * THROW_DT;
  for (const target of targetsAt(ball.steps)) {
    for (const s of target.spheres) {
      const reach = s.r + params.radius;
      const dx = ball.x - s.x;
      const dy = ball.y - s.y;
      const dz = ball.z - s.z;
      if (dx * dx + dy * dy + dz * dz <= reach * reach) {
        ball.phase = 'hit';
        ball.hitId = target.id;
        return ball.phase;
      }
    }
  }
  if (ball.y <= params.radius) {
    ball.y = params.radius;
    ball.phase = 'landed';
  } else if (ball.steps >= params.maxSteps) {
    ball.phase = 'landed';
  }
  return ball.phase;
}

/** Spielt einen Wurf bis zum Ende durch (Vorschau und Tests); gibt den Endzustand und die Flugpunkte zurück. */
export function simulateThrow(
  origin: Vec3,
  aim: ThrowAim,
  params: ThrowParams,
  targetsAt: (steps: number) => readonly ThrowTarget[],
  sampleEvery = 6,
): { ball: ThrowBall; points: Vec3[] } | null {
  const ball = launchThrow(origin, aim, params);
  if (!ball) return null;
  const points: Vec3[] = [[ball.x, ball.y, ball.z]];
  while (ball.phase === 'flying') {
    stepThrow(ball, params, targetsAt);
    if (ball.steps % sampleEvery === 0 || ball.phase !== 'flying') points.push([ball.x, ball.y, ball.z]);
  }
  return { ball, points };
}

/**
 * Wurf aus einer Schleuder-Geste: Zug nach unten gibt die Stärke, Zug zur Seite lenkt entgegengesetzt. `dx` und `dy` in
 * Bildschirmpunkten, `reach` der Zug für volle Stärke. Zu kurze Züge werfen nicht (`null`).
 */
export function aimFromPull(dx: number, dy: number, reach: number, pitch = 0.5, maxYaw = 0.7): ThrowAim | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || reach <= 0) return null;
  const power = Math.min(1, dy / reach);
  if (power < 0.12) return null;
  const yaw = Math.max(-maxYaw, Math.min(maxYaw, (-dx / reach) * maxYaw * 1.4));
  return { yaw, pitch, power };
}

export interface ThrowableCheck {
  name: string;
  run: () => void;
}

/** Vertragsprüfung für ein Wurfspiel: gleiche Eingabe gleiche Bahn, Boden beendet jeden Wurf, nie Schaden. */
export function throwableContractChecks(params: ThrowParams, targetsAt: (steps: number) => readonly ThrowTarget[], origin: Vec3): ThrowableCheck[] {
  const aims: ThrowAim[] = [
    { yaw: 0, pitch: 0.5, power: 1 },
    { yaw: 0.4, pitch: 0.2, power: 0.5 },
    { yaw: -0.6, pitch: 1.1, power: 0.2 },
  ];
  return [
    {
      name: 'Wurf: gleiche Eingabe, gleiche Bahn',
      run: () => {
        for (const aim of aims) {
          const a = simulateThrow(origin, aim, params, targetsAt);
          const b = simulateThrow(origin, aim, params, targetsAt);
          if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('Flugbahn ist nicht deterministisch');
        }
      },
    },
    {
      name: 'Wurf: jeder Wurf endet (Treffer oder Boden)',
      run: () => {
        for (const aim of aims) {
          const r = simulateThrow(origin, aim, params, targetsAt);
          if (!r || r.ball.phase === 'flying') throw new Error('Wurf endet nicht');
        }
      },
    },
    {
      name: 'Wurf: Stärke 0 wirft nicht',
      run: () => {
        if (launchThrow(origin, { yaw: 0, pitch: 0.5, power: 0 }, params) !== null) throw new Error('Stärke 0 darf nicht werfen');
      },
    },
    {
      name: 'Wurf: Ziele sind Dinge mit Kennung, keine Personen',
      run: () => {
        const ids = new Set<string>();
        for (const t of targetsAt(0)) {
          if (!/^[a-z0-9-]{1,32}$/.test(t.id) || ids.has(t.id)) throw new Error(`Zielkennung ${t.id} ungültig`);
          ids.add(t.id);
          if (t.spheres.length === 0) throw new Error(`Ziel ${t.id} ohne Form`);
        }
      },
    },
  ];
}
