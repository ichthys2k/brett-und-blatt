/*
 * „Glockenlauf“: Parcours als Minispiel mitten in der Lobbystadt, eine Runde um die Marienkirche im Kirchviertel. Man verlässt die
 * Welt nicht: Wer durch den Startbogen läuft, dessen Uhr läuft; wer nur spazieren geht, darf überall üben. Reine Logik ohne
 * three, React und DOM: Geometrie, Hindernisse, Rastplätze und der Ablauf eines Laufs (`ui/Parcours.tsx` zeichnet).
 *
 * Die Hindernisse sind reine Funktionen der Uhr, darum sehen alle dieselbe Lage ohne Netzverkehr. Kein Schaden, kein
 * Ausscheiden: Wer beim Lauf auf dem Boden landet, steht wieder am letzten Rastplatz, die Uhr läuft weiter.
 */
import { ICE_FRICTION, type SurfaceProps, type WallTags, type WorldPlatformSpec, type WorldSensorSpec, type WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { PARCOURS_VERSATZ } from './stadtNeu/an';
import { PISTON_PUSH_STRENGTH, pistonHit, sweeperHit, tileState, type ObstacleHit, type Piston, type Sweeper, type Tile, type Vec3 } from '@brett-und-blatt/welt3d/light';

export interface ParcoursBox {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  farbe: string;
  surface?: SurfaceProps;
  wall?: WallTags;
}

export interface Rastplatz {
  name: string;
  /** Mitte der Fläche (Fußpunkt), dort steht man nach einem Sturz wieder. */
  pos: Vec3;
  /** Halbe Breite der Fläche in x und z. */
  halb: readonly [number, number];
}

export interface Mutschel {
  id: string;
  pos: Vec3;
}

/* Alle Lagen unten sind die des Kirchviertels; mit `stadt=neu` steht die ganze Strecke vor der Mauer (`stadtNeu/an.ts`). */
const [VX, VZ] = PARCOURS_VERSATZ;
const X = (x: number): number => x + VX;
const Z = (z: number): number => z + VZ;

const HOLZ = '#a9764a';
const HELL = '#d9b77e';
const STEIN = '#b9ad98';
const ZIEGEL = '#c4685f';
const GRUEN = '#79b58a';
const EIS = '#bfe6f2';
const BAND = '#8b8ca3';
const FEDER = '#e0558a';
const GELB = '#e3b23c';

const box = (id: string, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], farbe: string, extra: Pick<ParcoursBox, 'surface' | 'wall'> = {}): ParcoursBox => ({
  id: `pk-${id}`,
  x0: X(x[0]),
  x1: X(x[1]),
  y0: y[0],
  y1: y[1],
  z0: Z(z[0]),
  z1: Z(z[1]),
  farbe,
  ...extra,
});

/** Höhe der unteren Bahn (Süd und Ost) und der oberen (Nord). */
export const H = 1.05;
export const H2 = 3.5;

/** Südbahn: läuft nach Osten. */
const S: readonly [number, number] = [-24.5, -17.5];
export const BAHN_Z = Z(-21);
/** Ostbahn: läuft nach Norden. */
const O: readonly [number, number] = [49.5, 54.5];
/** Nordbahn: läuft nach Westen. */
const N: readonly [number, number] = [-52.5, -46.5];
export const NZ = Z(-49.5);

/** Die Startlinie: Wer sie ostwärts überquert, dessen Uhr läuft. */
export const START_X = X(19.5);

export const BOXEN: readonly ParcoursBox[] = [
  // 1. Stufen und zwei Lücken.
  box('stufe-1', [20, 20.7], [0, 0.35], S, HELL),
  box('stufe-2', [20.7, 21.4], [0, 0.7], S, HELL),
  box('deck-1', [21.4, 24], [0, H], S, HELL),
  box('deck-2', [26.5, 29], [0, H], S, HELL),
  box('deck-3', [32.5, 34], [0, H], S, HELL),
  // 2. Rastplatz hinter den Bröckelplatten, 3. Drehbalken, Ecke.
  box('rast-1', [40, 42.5], [0, H], S, STEIN),
  box('balken-deck', [42.5, 48.5], [0, H], S, HOLZ),
  box('ecke-so', [48.5, 55], [0, H], S, STEIN),
  // 4. Eis, Mühlenband mit rollenden Fässern (`WALZEN`), Kriechtunnel, Trampolin.
  box('eis', O, [0, H], [-31, -24.5], EIS, { surface: { friction: ICE_FRICTION } }),
  box('band', O, [0, H], [-36, -31], BAND, { surface: { conveyor: [0, 2.5] } }),
  box('tunnel-boden', O, [0, H], [-42, -36], HOLZ),
  box('tunnel-decke', O, [H + 0.95, H + 3.4], [-40.5, -37], ZIEGEL, { wall: { noJump: true, noLedge: true } }),
  box('trampolin', O, [0, H], [-45, -42], FEDER, { surface: { bounce: 13 } }),
  // 5. Obere Ecke (auch von außen über die Leiter zu erreichen, zum Üben).
  box('ecke-no', [48.5, 55], [0, H2], [-53, -46.5], STEIN),
  // 6. Fahrende Karren (siehe `PLATTFORMEN`), 7. Klopfergasse.
  box('karren-ziel', [32, 35.5], [0, H2], N, HOLZ),
  box('klopfer-deck', [26, 32], [0, H2], N, HOLZ),
  box('rast-4', [24.5, 26], [0, H2], N, STEIN),
  // 8. Glockengerüst: Kante greifen, Sprungfeder, Leiter.
  box('geruest-a', [22, 24.5], [0, 5.7], N, HELL),
  box('geruest-b', [19.5, 22], [0, 9.2], N, HOLZ),
  box('geruest-c', [17, 19.5], [0, 12.5], N, STEIN),
  // Nebenwege für die versteckten Mutscheln: Wandsprung-Kamin, Wasserbecken, Wandlauf, Ausguck und Hecht-Sims.
  box('kamin-w', [14.6, 15.4], [0, 6], [-30, -27], ZIEGEL),
  box('kamin-o', [17.9, 18.7], [0, 6], [-30, -27], ZIEGEL),
  box('becken-n', [30, 38], [0, 1.5], [-29.6, -29.2], STEIN),
  box('becken-s', [30, 38], [0, 1.5], [-26, -25.6], STEIN),
  box('becken-w', [30, 30.4], [0, 1.5], [-29.2, -26], STEIN),
  box('becken-o', [37.6, 38], [0, 1.5], [-29.2, -26], STEIN),
  box('becken-stufe-1', [38.7, 39.4], [0, 0.35], [-28.6, -26.6], STEIN),
  box('becken-stufe-2', [38, 38.7], [0, 0.7], [-28.6, -26.6], STEIN),
  box('lauf-wand', [55.4, 56.2], [0, 6], [-38, -26], GRUEN, { wall: { run: true } }),
  box('ausguck', [23, 25.5], [0, 8], [-29.5, -26.5], HOLZ),
  box('sims', [30.5, 32.5], [7, 7.6], [-29, -27], GELB),
];

/** Wasserbecken neben der Südbahn (Spiegel knapp unter dem Rand). */
export const BECKEN = { x0: X(30.4), x1: X(37.6), z0: Z(-29.2), z1: Z(-26), spiegel: 1.35 } as const;

/** Bröckelplatten über der zweiten Lücke: in jeder Spalte sind immer mindestens zwei der drei Reihen fest. */
export const PLATTEN: readonly Tile[] = [0, 1, 2, 3].flatMap((c) =>
  [0, 1, 2].map((r): Tile => {
    const tiefe = (S[1] - S[0]) / 3;
    return {
      id: `pk-platte-${c}-${r}`,
      center: [X(34 + 1.5 * c + 0.75), H - 0.15, Z(S[0] + tiefe * (r + 0.5))],
      row: r,
      size: [1.45, 0.3, tiefe - 0.05],
      periodMs: 4500,
      offsetMs: r * 1500 + c * 400,
      duty: 0.72,
    };
  }),
);

export const DREHBALKEN: readonly Sweeper[] = [
  { id: 'pk-balken', x: X(45.5), z: BAHN_Z, bottom: H, height: 0.55, length: 7, thickness: 0.4, periodMs: 4200, offsetMs: 0, dir: 1, color: '#e0a23a' },
];

export const KLOPFER: readonly Piston[] = [
  { id: 'pk-klopfer-1', x: X(30.4), y: H2 + 0.5, z0: NZ, half: [0.5, 0.5, 0.6], amplitude: 2.2, periodMs: 3800, offsetMs: 0, color: '#d9694a' },
  { id: 'pk-klopfer-2', x: X(27.8), y: H2 + 0.5, z0: NZ, half: [0.5, 0.5, 0.6], amplitude: 2.2, periodMs: 3800, offsetMs: 1900, color: '#d9694a' },
];

/** Fässerwalze: liegt quer über die ganze Ostbahn, rollt dem Läufer entgegen (nach Süden, +z) und beginnt dann wieder oben. */
export interface Walze {
  id: string;
  radius: number;
  vonZ: number;
  bisZ: number;
  /** Meter je Sekunde. */
  tempo: number;
  /** Versatz in Metern entlang des Wegs. */
  versatz: number;
}

export const WALZEN: readonly Walze[] = [
  { id: 'pk-walze-1', radius: 0.24, vonZ: Z(-35.2), bisZ: Z(-24.8), tempo: 2.2, versatz: 0 },
  { id: 'pk-walze-2', radius: 0.24, vonZ: Z(-35.2), bisZ: Z(-24.8), tempo: 2.2, versatz: 5.2 },
];

export function walzeZ(w: Walze, jetzt: number): number {
  const weg = w.bisZ - w.vonZ;
  return w.vonZ + ((((jetzt / 1000) * w.tempo + w.versatz) % weg) + weg) % weg;
}

function walzeHit(w: Walze, jetzt: number, pos: Vec3): ObstacleHit | null {
  if (pos[0] < X(O[0]) - 0.3 || pos[0] > X(O[1]) + 0.3 || pos[1] >= H + 2 * w.radius - 0.08 || pos[1] + 0.8 <= H) return null;
  if (Math.abs(pos[2] - walzeZ(w, jetzt)) > w.radius + 0.25) return null;
  return { dir: [0, 1], strength: PISTON_PUSH_STRENGTH, by: w.id };
}

export const PLATTFORMEN: readonly WorldPlatformSpec[] = [
  { id: 'pk-karren-1', size: [3, 0.4, 3], start: [X(46), H2 - 0.2, NZ], end: [X(43), H2 - 0.2, NZ], speed: 2, pauseSec: 0.8 },
  { id: 'pk-karren-2', size: [3, 0.4, 3], start: [X(37), H2 - 0.2, NZ], end: [X(40), H2 - 0.2, NZ], speed: 2, pauseSec: 0.8 },
];

export const SENSOREN: readonly WorldSensorSpec[] = [
  { id: 'pk-wasser', kind: 'water', position: [(BECKEN.x0 + BECKEN.x1) / 2, BECKEN.spiegel / 2, (BECKEN.z0 + BECKEN.z1) / 2], half: [(BECKEN.x1 - BECKEN.x0) / 2, BECKEN.spiegel / 2, (BECKEN.z1 - BECKEN.z0) / 2] },
  // Sprungfeder auf der ersten Gerüststufe.
  { id: 'pk-feder', kind: 'spring', position: [X(22.8), 5.9, NZ], half: [0.55, 0.2, 1.6], boost: 14.5 },
  { id: 'pk-leiter', kind: 'ladder', position: [X(19.85), 10.9, NZ], half: [0.35, 2, 0.9], normal: [1, 0, 0] },
  // Übungsleiter an der oberen Ecke.
  { id: 'pk-leiter-ecke', kind: 'ladder', position: [X(55.35), 1.9, Z(-49.5)], half: [0.35, 2, 0.9], normal: [1, 0, 0] },
  // Aufwind neben dem Ausguck.
  { id: 'pk-aufwind', kind: 'wind', position: [X(21.4), 5, Z(-28)], half: [1, 5, 1], wind: [0, 40, 0] },
  // Über dem Viertel darf man gleiten (Sprungtaste halten), etwa zurück von der Glocke.
  { id: 'pk-gleiten', kind: 'glide', position: [X(33), 16, Z(-33)], half: [23, 10, 23] },
];

export const RASTPLAETZE: readonly Rastplatz[] = [
  { name: 'Start', pos: [X(17), 0, BAHN_Z], halb: [2, 3.5] },
  { name: 'Brunnenrast', pos: [X(41.2), H, BAHN_Z], halb: [1.25, 3.5] },
  { name: 'Ostecke', pos: [X(52), H, BAHN_Z], halb: [3, 3.5] },
  { name: 'Obere Ecke', pos: [X(52), H2, NZ], halb: [3.2, 3.2] },
  { name: 'Am Gerüst', pos: [X(25.2), H2, NZ], halb: [0.8, 3] },
];

/** Die Glocke oben auf dem Gerüst: Wer sie erreicht, ist im Ziel. */
export const GLOCKE: Vec3 = [X(18.2), 12.5, NZ];

/** Acht versteckte Mutscheln (wie die acht Zacken). */
export const MUTSCHELN: readonly Mutschel[] = [
  { id: 'kamin', pos: [X(16.65), 5, Z(-28.5)] },
  { id: 'becken', pos: [X(34), 0.2, Z(-27.6)] },
  { id: 'wandlauf', pos: [X(55), 3.6, Z(-32)] },
  { id: 'ausguck', pos: [X(24.2), 8.4, Z(-28)] },
  { id: 'sims', pos: [X(31.5), 8, Z(-28)] },
  { id: 'gerueest', pos: [X(20.7), 9.5, Z(-51.8)] },
  { id: 'tunnel', pos: [X(53.8), H + 0.2, Z(-38.8)] },
  { id: 'hinterhof', pos: [X(45), 0.2, Z(-52)] },
];

/** Grobe Fläche des Parcours (für Anzeige und Abbruch). */
export const GEBIET = { x0: X(12), x1: X(57), z0: Z(-56), z1: Z(-13) } as const;

export const imGebiet = (x: number, z: number): boolean => x >= GEBIET.x0 && x <= GEBIET.x1 && z >= GEBIET.z0 && z <= GEBIET.z1;

export function parcoursColliders(): WorldStaticColliderSpec[] {
  const fest: WorldStaticColliderSpec[] = BOXEN.map((b) => ({
    kind: 'cuboid',
    id: b.id,
    position: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2],
    half: [(b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2, (b.z1 - b.z0) / 2],
    ...(b.surface ? { surface: b.surface } : {}),
    ...(b.wall ? { wall: b.wall } : {}),
  }));
  const platten: WorldStaticColliderSpec[] = PLATTEN.map((t) => ({ kind: 'cuboid', id: t.id, position: [...t.center], half: [t.size[0] / 2, t.size[1] / 2, t.size[2] / 2] }));
  return [...fest, ...platten];
}

/** Kennungen der gerade verschwundenen Bröckelplatten. */
export function fehlendePlatten(jetzt: number): string[] {
  return PLATTEN.filter((t) => tileState(t, jetzt) === 'gone').map((t) => t.id);
}

/** Stoßstärke gegenüber dem Rumpelpfad: freundlich, damit niemand weit fliegt. */
export const STOSS_FAKTOR = 0.7;
export const TREFFER_PAUSE_MS = 1200;

export function parcoursTreffer(pos: Vec3, jetzt: number): ObstacleHit | null {
  let hit: ObstacleHit | null = null;
  for (const sw of DREHBALKEN) hit ??= sweeperHit(sw, jetzt, pos);
  for (const p of KLOPFER) hit ??= pistonHit(p, jetzt, pos);
  for (const w of WALZEN) hit ??= walzeHit(w, jetzt, pos);
  return hit ? { ...hit, strength: hit.strength * STOSS_FAKTOR } : null;
}

/* ---- Gefundene Mutscheln auf diesem Gerät ---- */

const MUTSCHEL_SPEICHER = 'brett-und-blatt:glockenlauf-mutscheln';

export function mutschelnLesen(): ReadonlySet<string> {
  try {
    const raw: unknown = JSON.parse((globalThis as { localStorage?: { getItem(k: string): string | null } }).localStorage?.getItem(MUTSCHEL_SPEICHER) ?? '[]');
    return new Set(Array.isArray(raw) ? MUTSCHELN.filter((m) => raw.includes(m.id)).map((m) => m.id) : []);
  } catch {
    return new Set();
  }
}

export function mutschelnSchreiben(ids: ReadonlySet<string>): void {
  try {
    (globalThis as { localStorage?: { setItem(k: string, v: string): void } }).localStorage?.setItem(MUTSCHEL_SPEICHER, JSON.stringify([...ids]));
  } catch {
    /* Speicher voll oder gesperrt: dann nur bis zum Neuladen. */
  }
}

/* ---- Ablauf eines Laufs ---- */

// Seit dem Umbau am 25.12.2026 eine eigene Bestzeit; die der alten Strecke bleibt unter `mutschelbach-glockenlauf` liegen.
export const BESTZEIT_KEY = 'mutschelbach-glockenlauf-2';
/** Richtzeit für drei Sterne. */
export const RICHTZEIT_MS = 60_000;
export const MAX_LAUF_MS = 600_000;

export interface Lauf {
  phase: 'ready' | 'running' | 'finished';
  startMs: number;
  /** Endzeit (nur `finished`). */
  zeitMs: number;
  /** Höchster erreichter Rastplatz (Index in `RASTPLAETZE`). */
  rast: number;
  stuerze: number;
  vorX: number;
}

export const neuerLauf = (): Lauf => ({ phase: 'ready', startMs: 0, zeitMs: 0, rast: 0, stuerze: 0, vorX: 0 });

export interface LaufLage {
  pos: Vec3;
  grounded: boolean;
  jetzt: number;
}

export type LaufEreignis = { art: 'start' } | { art: 'rast'; index: number; zeitMs: number } | { art: 'sturz'; ziel: Vec3 } | { art: 'ziel'; zeitMs: number } | { art: 'abbruch' };

/** Unter dieser Höhe gilt „am Boden gelandet“. */
const BODEN = 0.3;

/** Ein Schritt des Laufs: reine Funktion aus Lauf und Lage der Figur. */
export function laufSchritt(l: Lauf, { pos, grounded, jetzt }: LaufLage): { lauf: Lauf; ereignisse: LaufEreignis[] } {
  const [x, y, z] = pos;
  const ereignisse: LaufEreignis[] = [];
  const next: Lauf = { ...l, vorX: x };
  const ueberStart = l.vorX <= START_X && x > START_X && x < START_X + 1.5 && Math.abs(z - BAHN_Z) <= 3.5 && y < 0.6;
  // Erneut durch den Bogen heißt: neuer Versuch.
  if (ueberStart) return { lauf: { ...neuerLauf(), phase: 'running', startMs: jetzt, vorX: x }, ereignisse: [{ art: 'start' }] };
  if (l.phase !== 'running') return { lauf: next, ereignisse };
  if (jetzt - l.startMs > MAX_LAUF_MS || !imGebiet(x, z)) return { lauf: { ...neuerLauf(), vorX: x }, ereignisse: [{ art: 'abbruch' }] };
  const zeitMs = jetzt - l.startMs;
  const r = RASTPLAETZE[l.rast + 1];
  if (r && grounded && Math.abs(x - r.pos[0]) <= r.halb[0] && Math.abs(z - r.pos[2]) <= r.halb[1] && Math.abs(y - r.pos[1]) < 0.4) {
    next.rast = l.rast + 1;
    ereignisse.push({ art: 'rast', index: next.rast, zeitMs });
  }
  if (next.rast === RASTPLAETZE.length - 1 && Math.hypot(x - GLOCKE[0], z - GLOCKE[2]) < 1.4 && Math.abs(y - GLOCKE[1]) < 1) {
    next.phase = 'finished';
    next.zeitMs = zeitMs;
    ereignisse.push({ art: 'ziel', zeitMs });
  } else if (grounded && y < BODEN && x > START_X + 0.5) {
    next.stuerze += 1;
    ereignisse.push({ art: 'sturz', ziel: RASTPLAETZE[next.rast]!.pos });
  }
  return { lauf: next, ereignisse };
}
