import type { Vec3 } from '@brett-und-blatt/welt3d/light';

/*
 * Geist-Bestzeit-Aufzeichnung und -Wiedergabe für „Gipfelhüpfer“ (#1618).
 * Rein deterministisch ohne `three`, React, Rapier oder DOM.
 */

export const GHOST_SAMPLE_INTERVAL_MS = 100;

export const GHOST_CLIPS = ['stehen', 'gehen', 'laufen', 'springen', 'fallen', 'landen'] as const;

export type GhostSampleTuple = readonly [tMs: number, x: number, y: number, z: number, yaw: number, clipIdx: number];

export interface GhostRun {
  courseId: string;
  durationMs: number;
  stars: number;
  samples: GhostSampleTuple[];
  recordedAt?: number;
}

export interface SampledGhostPose {
  pos: Vec3;
  yaw: number;
  clip: string;
  finished: boolean;
}

export function ghostStorageKey(courseId: string): string {
  return `bub.gipfelhuepfer.ghost.${courseId}`;
}

export function clipToGhostIndex(clip: string): number {
  const idx = (GHOST_CLIPS as readonly string[]).indexOf(clip);
  return idx >= 0 ? idx : 0;
}

export function ghostIndexToClip(idx: number): string {
  return GHOST_CLIPS[Math.max(0, Math.min(GHOST_CLIPS.length - 1, Math.trunc(idx)))] ?? 'stehen';
}

const r3 = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r <= -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = wrapAngle(b - a);
  return wrapAngle(a + diff * t);
}

/** Hängt eine komprimierte Geist-Stützstelle an, falls mindestens `minIntervalMs` vergangen sind. */
export function appendGhostSample(
  samples: GhostSampleTuple[],
  tMs: number,
  pos: Vec3,
  yaw: number,
  clip: string,
  minIntervalMs = GHOST_SAMPLE_INTERVAL_MS,
): GhostSampleTuple[] {
  const cleanT = Math.max(0, Math.round(tMs));
  const last = samples[samples.length - 1];
  if (last && cleanT - last[0] < minIntervalMs) return samples;
  samples.push([cleanT, r3(pos[0]), r3(pos[1]), r3(pos[2]), r3(yaw), clipToGhostIndex(clip)]);
  return samples;
}

/** Schließt einen Lauf mit der exakten Ziel-Stützstelle ab und liefert einen `GhostRun`. */
export function finishGhostRun(
  courseId: string,
  samples: readonly GhostSampleTuple[],
  durationMs: number,
  stars: number,
  endPos: Vec3,
  endYaw: number,
): GhostRun {
  const cleanDuration = Math.max(1, Math.round(durationMs));
  const out = [...samples];
  const last = out[out.length - 1];
  if (!last || last[0] < cleanDuration) {
    out.push([cleanDuration, r3(endPos[0]), r3(endPos[1]), r3(endPos[2]), r3(endYaw), clipToGhostIndex('stehen')]);
  }
  return {
    courseId,
    durationMs: cleanDuration,
    stars: Math.max(0, Math.trunc(stars)),
    samples: out,
  };
}

/** Bestimmt durch binäre Suche + lineare Interpolation die Geist-Pose zu `elapsedMs`. */
export function sampleGhostPose(run: GhostRun | null | undefined, elapsedMs: number): SampledGhostPose | null {
  if (!run || run.samples.length === 0) return null;
  const list = run.samples;
  const t = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);

  const first = list[0]!;
  if (list.length === 1 || t <= first[0]) {
    return {
      pos: [first[1], first[2], first[3]],
      yaw: first[4],
      clip: ghostIndexToClip(first[5]),
      finished: false,
    };
  }

  const last = list[list.length - 1]!;
  if (t >= last[0]) {
    return {
      pos: [last[1], last[2], last[3]],
      yaw: last[4],
      clip: 'stehen',
      finished: true,
    };
  }

  let lo = 0;
  let hi = list.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]![0] <= t) lo = mid;
    else hi = mid;
  }

  const a = list[lo]!;
  const b = list[hi]!;
  const span = Math.max(1, b[0] - a[0]);
  const alpha = Math.max(0, Math.min(1, (t - a[0]) / span));

  return {
    pos: [
      a[1] + (b[1] - a[1]) * alpha,
      a[2] + (b[2] - a[2]) * alpha,
      a[3] + (b[3] - a[3]) * alpha,
    ],
    yaw: lerpAngle(a[4], b[4], alpha),
    clip: alpha < 0.5 ? ghostIndexToClip(a[5]) : ghostIndexToClip(b[5]),
    finished: false,
  };
}

export function isBetterGhostRun(
  candidate: Pick<GhostRun, 'durationMs' | 'stars'>,
  currentBest: Pick<GhostRun, 'durationMs' | 'stars'> | null | undefined,
): boolean {
  if (!currentBest) return true;
  if (candidate.durationMs < currentBest.durationMs) return true;
  if (candidate.durationMs === currentBest.durationMs && candidate.stars > currentBest.stars) return true;
  return false;
}

export function serializeGhostRun(run: GhostRun): string {
  return JSON.stringify(run);
}

export function parseGhostRun(raw: string | null | undefined): GhostRun | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GhostRun>;
    if (
      typeof parsed?.courseId !== 'string' ||
      parsed.courseId.length === 0 ||
      typeof parsed.durationMs !== 'number' ||
      !Number.isFinite(parsed.durationMs) ||
      parsed.durationMs <= 0 ||
      typeof parsed.stars !== 'number' ||
      !Number.isFinite(parsed.stars) ||
      !Array.isArray(parsed.samples) ||
      parsed.samples.length === 0
    ) {
      return null;
    }
    const cleanSamples: GhostSampleTuple[] = [];
    for (const s of parsed.samples) {
      if (
        !Array.isArray(s) ||
        s.length < 6 ||
        !s.slice(0, 6).every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        return null;
      }
      cleanSamples.push([s[0], s[1], s[2], s[3], s[4], s[5]]);
    }
    return {
      courseId: parsed.courseId,
      durationMs: Math.round(parsed.durationMs),
      stars: Math.max(0, Math.trunc(parsed.stars)),
      samples: cleanSamples,
      ...(typeof parsed.recordedAt === 'number' && Number.isFinite(parsed.recordedAt) ? { recordedAt: parsed.recordedAt } : {}),
    };
  } catch {
    return null;
  }
}
