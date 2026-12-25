import { VOXEL_MAX_CY, VOXEL_MIN_CY, type ChunkCoord } from '@brett-und-blatt/welt3d/light';

/*
 * Chunk-Streaming für Klötzchenland (#1639): Planung, welche Chunks um den Spieler
 * sichtbar sein sollen. Reine Funktionen ohne three, React und DOM.
 */

/** Chunks in jede Richtung, die gezeichnet werden (3 = 7 × 7 Chunks um den Spieler). */
export const STREAM_RADIUS = 3;
/** Chunks pro Bild, die erzeugt und gemeshed werden dürfen (hält die Bildrate ruhig). */
export const STREAM_CHUNKS_PER_FRAME = 3;
/** Zeit, nach der in einem Takt kein weiterer Chunk mehr angefangen wird (ms). */
export const STREAM_BUDGET_MS = 8;

/** Nebel passend zum Streaming-Radius: der Rand der geladenen Welt bleibt unsichtbar. */
export const STREAM_FOG: readonly [near: number, far: number] = [30, 44];

/**
 * Streaming ist standardmäßig an; abschalten mit `?gross=0` (Adresse oder Hash)
 * oder gespeichert `0` unter `brett-und-blatt:gross`.
 */
export function streamingEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('gross');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return !(v === '0' || v === 'aus');
}

export const STREAMING_SWITCH_KEY = 'brett-und-blatt:gross';

/** Chunk-Koordinate eines Weltpunkts. */
export function chunkOfPoint(wx: number, wz: number): readonly [cx: number, cz: number] {
  return [Math.floor(wx / 16), Math.floor(wz / 16)];
}

/** Gewünschte Chunks um `(cx, cz)`, nächste zuerst. */
export function streamWanted(cx: number, cz: number, radius = STREAM_RADIUS, maxCy = VOXEL_MAX_CY): ChunkCoord[] {
  const out: { c: ChunkCoord; d: number }[] = [];
  for (let dz = -radius; dz <= radius; dz += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let cy = VOXEL_MIN_CY; cy <= maxCy; cy += 1) {
        out.push({ c: [cx + dx, cy, cz + dz], d: dx * dx + dz * dz + cy * 0.01 });
      }
    }
  }
  out.sort((a, b) => a.d - b.d);
  return out.map((o) => o.c);
}

/** Bleibt der Chunk geladen? Ein Chunk Rand mehr als gezeichnet, damit Kanten sauber bleiben. */
export function streamKeeps(coord: ChunkCoord, cx: number, cz: number, radius = STREAM_RADIUS): boolean {
  return Math.abs(coord[0] - cx) <= radius + 1 && Math.abs(coord[2] - cz) <= radius + 1;
}

/*
 * Gemeinsam überleben (#2230, Etappe 3): Wer die Wesen rechnet, braucht auch um entfernte Mitspieler das Gelände. Diese Chunks
 * werden nur erzeugt, nie gezeichnet, und erst, wenn die eigene Umgebung fertig ist.
 */
export const FAR_RADIUS = 2;
/** Um so viele entfernte Orte höchstens (schwache Geräte, Rechner); jeder kostet bis zu 75 Chunks Speicher. */
export const FAR_CENTERS_SMALL = 2;
export const FAR_CENTERS_DESKTOP = 5;

/** Chunk-Spalten entfernter Mitspieler, die nicht ohnehin geladen sind, nächste zuerst; nah beieinander Stehende teilen sich eine. */
export function farCenters(own: readonly [number, number], others: readonly (readonly number[])[], max: number, radius = STREAM_RADIUS): (readonly [number, number])[] {
  const out: (readonly [number, number])[] = [];
  const all = others
    .map((p) => chunkOfPoint(p[0]!, p[2]!))
    .sort((a, b) => Math.hypot(a[0] - own[0], a[1] - own[1]) - Math.hypot(b[0] - own[0], b[1] - own[1]) || a[0] - b[0] || a[1] - b[1]);
  for (const c of all) {
    if (out.length >= max) break;
    const reach = radius + 1 - FAR_RADIUS;
    if (Math.abs(c[0] - own[0]) <= reach && Math.abs(c[1] - own[1]) <= reach) continue;
    if (out.some((o) => o[0] === c[0] && o[1] === c[1])) continue;
    out.push(c);
  }
  return out;
}

/*
 * Dynamische Sichtweite: Der Radius wächst, solange die Bildrate Reserve hat, und schrumpft, wenn sie einbricht.
 * Reine Logik ohne three und DOM; `WorldStage` füttert sie mit der Bilddauer.
 */

export const STREAM_RADIUS_MIN = 2;
export const STREAM_RADIUS_MAX = 8;
/** Mehr als diese Bildrate (Hz, geglättet) über `VIEW_GROW_AFTER_S` Sekunden erlaubt einen Chunk mehr Sicht. */
export const VIEW_GROW_FPS = 58;
/** Weniger als diese Bildrate über `VIEW_SHRINK_AFTER_S` Sekunden nimmt einen Chunk Sicht weg. */
export const VIEW_SHRINK_FPS = 45;
export const VIEW_GROW_AFTER_S = 6;
export const VIEW_SHRINK_AFTER_S = 2;
/** Nach jeder Änderung vergeht diese Zeit, bevor erneut geändert wird (Nachladen kostet selbst Bildrate). */
export const VIEW_COOLDOWN_S = 5;

/** Nebel passend zum Radius; bei Radius 3 genau `STREAM_FOG`. */
export function fogForRadius(radius: number): readonly [near: number, far: number] {
  return [radius * 16 - 18, radius * 16 - 4];
}

export interface ViewDistanceController {
  readonly radius: number;
  /** Meldet die Dauer eines Bildes; liefert den neuen Radius, wenn er sich geändert hat, sonst `null`. */
  frame(dtSeconds: number): number | null;
  /**
   * Deckelt die Sichtweite (z. B. in der VR-Brille, #2111: Zeichenaufrufe je Auge) oder hebt den Deckel mit `null` auf.
   * Liefert den neuen Radius, wenn er dadurch kleiner wurde, sonst `null`.
   */
  cap(maxRadius: number | null): number | null;
}

/** Sichtweite in der VR-Brille (Chunks): weniger Chunks heißt weniger Zeichenaufrufe je Auge (#2111). */
export const STREAM_RADIUS_VR = 2;

/**
 * @param maxRadius Obergrenze (z. B. 4 auf dem Handy)
 * @param startRadius Startwert, vorsichtig `STREAM_RADIUS`
 * @param ziel Bildraten, ab denen die Sicht wächst bzw. schrumpft (je nach Gerät)
 */
export function createViewDistance(
  maxRadius = STREAM_RADIUS_MAX,
  startRadius = STREAM_RADIUS,
  ziel: { growFps?: number; shrinkFps?: number; growAfterS?: number } = {},
): ViewDistanceController {
  const { growFps = VIEW_GROW_FPS, shrinkFps = VIEW_SHRINK_FPS, growAfterS = VIEW_GROW_AFTER_S } = ziel;
  const max = Math.max(STREAM_RADIUS_MIN, Math.min(STREAM_RADIUS_MAX, maxRadius));
  let radius = Math.max(STREAM_RADIUS_MIN, Math.min(max, startRadius));
  let fps = 60;
  let good = 0;
  let bad = 0;
  let cooldown = VIEW_COOLDOWN_S;
  let capTo: number | null = null;
  return {
    cap(maxRadius) {
      capTo = maxRadius === null ? null : Math.max(STREAM_RADIUS_MIN, Math.min(max, maxRadius));
      if (capTo !== null && radius > capTo) {
        radius = capTo;
        good = 0;
        bad = 0;
        return radius;
      }
      return null;
    },
    get radius() {
      return radius;
    },
    frame(dt) {
      // Ausreißer (Tab im Hintergrund, Nachladen) zählen nicht als Dauerzustand.
      if (!(dt > 0) || dt > 0.5) return null;
      fps += (1 / dt - fps) * Math.min(1, dt * 2);
      cooldown = Math.max(0, cooldown - dt);
      good = fps >= growFps ? good + dt : 0;
      bad = fps < shrinkFps ? bad + dt : 0;
      if (cooldown > 0) return null;
      let next = radius;
      if (bad >= VIEW_SHRINK_AFTER_S && radius > STREAM_RADIUS_MIN) next = radius - 1;
      else if (good >= growAfterS && radius < (capTo ?? max)) next = radius + 1;
      if (next === radius) return null;
      radius = next;
      good = 0;
      bad = 0;
      cooldown = VIEW_COOLDOWN_S;
      return radius;
    },
  };
}

/** Tempo (m/s), mit dem sich der Nebel bei Änderung der Sichtweite zurückzieht oder heranrückt. */
export const FOG_EASE_SPEED = 3;

/** Bewegt den Nebel `current` mit gleichmäßigem Tempo auf `target` zu (gleiche Strecke für Anfang und Ende). */
export function easeFog(
  current: readonly [near: number, far: number],
  target: readonly [near: number, far: number],
  dtSeconds: number,
): readonly [near: number, far: number] {
  const step = FOG_EASE_SPEED * Math.max(0, Math.min(dtSeconds, 0.1));
  const move = (a: number, b: number) => (Math.abs(b - a) <= step ? b : a + Math.sign(b - a) * step);
  return [move(current[0], target[0]), move(current[1], target[1])];
}
