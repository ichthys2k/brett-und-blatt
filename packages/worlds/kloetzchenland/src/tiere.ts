/*
 * Friedliche Tiere für Klötzchenland (#1689): deterministisch, ohne three, React und DOM.
 * Die Tiere entstehen je Chunk allein aus Welt-Seed und Chunk-Koordinate (kein Math.random) und
 * bewegen sich nach einem Hash aus Kennung und Schrittzähler. Zeichnen übernimmt die Oberfläche
 * mit den Passtieren aus `figur3d`; die Logik kennt nur die Höhenfunktion der Welt.
 *
 * Seit 3.G (#1846, Schalter `?zaehmen=1`): Nachts schlafen Tiere an ihrem Platz, gezähmte Tiere folgen ihrem Besitzer
 * oder bleiben an ihrem Platz (`zaehmen.ts`), Zäune und geschlossene Tore halten alle Tiere auf (Weiden).
 */
import { META_OPEN, CHUNK_SIZE, getVoxelBlockDef, shapeOf, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';

/** Passtier-Kennungen (aus `PASS_PETS` der Engine), die als zahme Landtiere auftreten. */
export const ANIMAL_KINDS: readonly string[] = [
  'hase',
  'schaf',
  'kuh',
  'schwein',
  'ente',
  'hahn',
  'taube',
  'eichhoernchen',
  'ziege',
  'fuchs',
];

/** Höchstens so viele wilde Tiere gleichzeitig (hält Zeichenaufrufe und Rechenzeit klein). */
export const MAX_ANIMALS = 2;
/**
 * Höchstens so viele Tiere sichtbar, wilde und gezähmte zusammen (3.G, #1846). Gemessen: ein Passtier aus `figur3d` kostet
 * 16 (Ente, Taube) bis 24 (Schwein, Eichhörnchen) Zeichenaufrufe ohne Umriss; vier Tiere also höchstens 96. Mehr erst mit
 * Instancing oder einer Klötzchen-Detailstufe (Plan 3.G). Gezähmte gehen vor, wilde füllen bis `MAX_ANIMALS` auf.
 */
export const MAX_VISIBLE_ANIMALS = 4;
/** Gemessene Zeichenaufrufe des teuersten Passtiers (ohne Umriss), für die Budget-Prüfung. */
export const ANIMAL_DRAW_CALLS_MAX = 24;
/** Ein folgendes Tier bleibt so nah (Blöcke) hinter seinem Besitzer stehen. */
export const FOLLOW_NEAR = 2;
/** Gehtempo eines folgenden Tiers, wenn es aufholt (Blöcke je Sekunde). */
export const FOLLOW_SPEED = 3.6;
/** Ab so großem Abstand springt ein folgendes Tier zu seinem Besitzer (es bleibt nie zurück, z. B. hinter einem Zaun). */
export const FOLLOW_TELEPORT = 18;
/** Ein gezähmtes Tier, das „hier bleibt“, läuft höchstens so weit (Blöcke) von seinem Platz weg. */
export const TAMED_STAY_RADIUS = 4;
/** Tiere entstehen in Chunks im Umkreis von so vielen Chunks um den Spieler. */
export const ANIMAL_RADIUS = 2;
/** Ein Tier entfernt sich höchstens so weit (Blöcke) von seinem Entstehungsort. */
export const ANIMAL_HOME_RADIUS = 9;
/** Gehgeschwindigkeit in Blöcken je Sekunde. */
export const ANIMAL_SPEED = 1.1;
/** Tiere meiden Wasser: Boden muss mindestens so hoch liegen (VOXEL_WATER_LEVEL + 1). */
export const ANIMAL_MIN_GROUND = 8;

/** Höhe der Oberfläche an `(x, z)` oder `null`, wenn dort Wasser, Luft oder ungeladenes Gebiet ist. */
export type SurfaceAt = (x: number, z: number) => number | null;

export interface Animal {
  id: string;
  kind: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  homeX: number;
  homeZ: number;
  /** Zähler der Entscheidungen; bestimmt mit der Kennung das nächste Verhalten. */
  phase: number;
  /** Sekunden bis zur nächsten Entscheidung. */
  timer: number;
  walking: boolean;
  /** Schläft gerade (nachts, 3.G). */
  sleeping?: boolean;
}

/** Weitere Angaben für einen Schritt (3.G): Nacht, Ziel eines folgenden Tiers, Laufradius um den Platz. */
export interface AnimalStepOptions {
  night?: boolean;
  /** Folgt jemandem an dieser Stelle (dann kein Schlafen und kein Heimatradius). */
  follow?: { x: number; z: number } | null;
  /** Laufradius um `homeX/homeZ` (Standard `ANIMAL_HOME_RADIUS`). */
  homeRadius?: number;
}

/** FNV-1a über einen Text. */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Deterministischer Hash mehrerer Zahlen zu 0..1. */
export function hashUnit(...parts: number[]): number {
  let h = 0x9e3779b9;
  for (const p of parts) {
    h = Math.imul(h ^ (p | 0), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  }
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function animalId(cx: number, cz: number, index: number): string {
  return `t${cx}_${cz}_${index}`;
}

/** Tiere eines Chunks: je nach Hash 0 bis 2, nur auf Land über dem Wasser. Gleiche Eingabe, gleiche Tiere. */
export function animalsOfChunk(seed: string, cx: number, cz: number, surfaceAt: SurfaceAt): Animal[] {
  const s = hashText(seed);
  const roll = hashUnit(s, cx, cz, 1);
  const count = roll < 0.45 ? 0 : roll < 0.85 ? 1 : 2;
  const out: Animal[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = cx * 16 + 1 + Math.floor(hashUnit(s, cx, cz, 10 + i) * 14) + 0.5;
    const z = cz * 16 + 1 + Math.floor(hashUnit(s, cx, cz, 20 + i) * 14) + 0.5;
    const y = surfaceAt(x, z);
    if (y === null || y < ANIMAL_MIN_GROUND) continue;
    const kind = ANIMAL_KINDS[Math.floor(hashUnit(s, cx, cz, 30 + i) * ANIMAL_KINDS.length)]!;
    out.push({
      id: animalId(cx, cz, i),
      kind,
      x,
      y,
      z,
      yaw: hashUnit(s, cx, cz, 40 + i) * Math.PI * 2,
      vx: 0,
      vz: 0,
      homeX: x,
      homeZ: z,
      phase: 0,
      timer: 0.5 + hashUnit(s, cx, cz, 50 + i) * 2,
      walking: false,
    });
  }
  return out;
}

function idHash(id: string): number {
  return hashText(id);
}

/** Ein Schritt eines Tiers; gibt ein neues Tier zurück. Ruhen und Gehen wechseln nach Hash, nie nach Zufall. */
export function stepAnimal(a: Animal, dtRaw: number, surfaceAt: SurfaceAt, opts: AnimalStepOptions = {}): Animal {
  const dt = Number.isFinite(dtRaw) && dtRaw > 0 ? Math.min(dtRaw, 0.25) : 0;
  if (opts.follow) return stepFollow(a, dt, surfaceAt, opts.follow);
  if (opts.night) {
    // Nachts schläft das Tier an seinem Platz; morgens geht es nach dem nächsten Entscheiden weiter.
    return { ...a, walking: false, vx: 0, vz: 0, sleeping: true, timer: Math.max(a.timer, 0.5) };
  }
  const homeRadius = opts.homeRadius ?? ANIMAL_HOME_RADIUS;
  let next: Animal = { ...a, sleeping: false };
  next.timer -= dt;
  if (next.timer <= 0) {
    const h = idHash(a.id);
    next.phase = a.phase + 1;
    const choose = hashUnit(h, next.phase, 1);
    next.walking = choose < 0.6;
    if (next.walking) {
      // Heimwärts drehen, wenn das Tier schon weit weg ist; sonst Richtung nach Hash.
      const dx = a.homeX - a.x;
      const dz = a.homeZ - a.z;
      const far = Math.hypot(dx, dz) > homeRadius * 0.7;
      next.yaw = far ? Math.atan2(dx, dz) : hashUnit(h, next.phase, 2) * Math.PI * 2;
    }
    next.timer = 1.5 + hashUnit(h, next.phase, 3) * 2.5;
  }
  if (!next.walking) {
    return { ...next, vx: 0, vz: 0 };
  }
  const vx = Math.sin(next.yaw) * ANIMAL_SPEED;
  const vz = Math.cos(next.yaw) * ANIMAL_SPEED;
  const nx = next.x + vx * dt;
  const nz = next.z + vz * dt;
  const ny = surfaceAt(nx, nz);
  const blocked =
    ny === null ||
    ny < ANIMAL_MIN_GROUND ||
    Math.abs(ny - next.y) > 1.01 ||
    Math.hypot(nx - next.homeX, nz - next.homeZ) > homeRadius;
  if (blocked) {
    // Stehen bleiben und beim nächsten Entscheiden neu wählen.
    next = { ...next, walking: false, vx: 0, vz: 0, timer: Math.min(next.timer, 0.4) };
    return next;
  }
  return { ...next, x: nx, y: ny, z: nz, vx, vz };
}

/** Ein folgendes Tier läuft zu seinem Besitzer, bis es `FOLLOW_NEAR` entfernt ist; ist er zu weit weg, springt es zu ihm. */
function stepFollow(a: Animal, dt: number, surfaceAt: SurfaceAt, target: { x: number; z: number }): Animal {
  const dx = target.x - a.x;
  const dz = target.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist > FOLLOW_TELEPORT) {
    // Hinter dem Besitzer wieder auftauchen (Richtung, aus der es kam), auf festem Boden; sonst direkt bei ihm.
    const k = FOLLOW_NEAR / Math.max(1e-6, dist);
    const tx = target.x - dx * k;
    const tz = target.z - dz * k;
    const ty = surfaceAt(tx, tz) ?? surfaceAt(target.x, target.z);
    if (ty === null) return { ...a, walking: false, vx: 0, vz: 0, sleeping: false };
    return { ...a, x: tx, y: ty, z: tz, homeX: tx, homeZ: tz, yaw: Math.atan2(dx, dz), walking: false, vx: 0, vz: 0, sleeping: false };
  }
  if (dist <= FOLLOW_NEAR) return { ...a, walking: false, vx: 0, vz: 0, homeX: a.x, homeZ: a.z, sleeping: false };
  const yaw = Math.atan2(dx, dz);
  const vx = Math.sin(yaw) * FOLLOW_SPEED;
  const vz = Math.cos(yaw) * FOLLOW_SPEED;
  const nx = a.x + vx * dt;
  const nz = a.z + vz * dt;
  const ny = surfaceAt(nx, nz);
  if (ny === null || Math.abs(ny - a.y) > 1.01) return { ...a, yaw, walking: false, vx: 0, vz: 0, sleeping: false };
  return { ...a, x: nx, y: ny, z: nz, yaw, vx, vz, walking: true, homeX: nx, homeZ: nz, sleeping: false };
}

/**
 * Oberfläche einer Spalte für Tiere: oberster fester Block mit zwei freien Blöcken darüber; Wasser und ungeladene Chunks
 * zählen nicht. Zäune, geschlossene Tore und Türen sperren die Spalte (`null`), so bleiben Tiere auf ihrer Weide (3.G);
 * ein offenes Tor oder eine offene Tür ist ein Durchgang.
 */
export function surfaceFromGrid(grid: VoxelWorldGrid): SurfaceAt {
  return (x, z) => {
    const wx = Math.floor(x);
    const wz = Math.floor(z);
    if (!grid.isInsideWorld(wx, 2, wz)) return null;
    if (!grid.hasChunk([Math.floor(wx / 16), 0, Math.floor(wz / 16)])) return null;
    const passable = (y: number): boolean => {
      const id = grid.getBlock(wx, y, wz);
      const def = getVoxelBlockDef(id);
      if (def.liquid) return false;
      if (!def.solid) return true;
      const shape = shapeOf(id);
      return (shape === 'gate' || shape === 'door') && (grid.getMeta(wx, y, wz) & META_OPEN) !== 0;
    };
    for (let y = (grid.bounds.maxCy + 1) * CHUNK_SIZE - 2; y >= 1; y -= 1) {
      const id = grid.getBlock(wx, y, wz);
      const def = getVoxelBlockDef(id);
      if (def.liquid) return null;
      if (!def.solid || passable(y)) continue;
      const shape = shapeOf(id);
      if (shape === 'fence' || shape === 'gate' || shape === 'door') return null;
      return passable(y + 1) && passable(y + 2) ? y + 1 : null;
    }
    return null;
  };
}

/**
 * Welche Tiere gezeichnet werden (3.G): gezähmte zuerst (die nächsten), wilde füllen auf, zusammen höchstens
 * `MAX_VISIBLE_ANIMALS`, wilde höchstens `MAX_ANIMALS`.
 */
export function planVisibleAnimals(wild: readonly Animal[], tamed: readonly Animal[], at: { x: number; z: number }): Animal[] {
  const d = (a: Animal) => Math.hypot(a.x - at.x, a.z - at.z);
  const byDist = (p: Animal, q: Animal) => d(p) - d(q) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0);
  const tamedIds = new Set(tamed.map((a) => a.id));
  const keepTamed = [...tamed].sort(byDist).slice(0, MAX_VISIBLE_ANIMALS);
  const room = Math.min(MAX_ANIMALS, MAX_VISIBLE_ANIMALS - keepTamed.length);
  const keepWild = wild.filter((a) => !tamedIds.has(a.id)).sort(byDist).slice(0, Math.max(0, room));
  return [...keepTamed, ...keepWild];
}

/**
 * Alle Tiere der Welt: erzeugt sie je Chunk beim Betreten des Umkreises und lässt sie beim Verlassen
 * wieder los. Ein Chunk bekommt seine Tiere genau einmal, solange er im Umkreis bleibt.
 */
export class AnimalWorld {
  private readonly byChunk = new Map<string, Animal[]>();

  constructor(private readonly seed: string) {}

  /** Chunks um `(pcx, pcz)` beleben, ferne verwerfen. Gibt die Chunks zurück, die neu entstanden sind. */
  sync(pcx: number, pcz: number, surfaceAt: SurfaceAt, radius = ANIMAL_RADIUS): string[] {
    const created: string[] = [];
    const keep = new Set<string>();
    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx},${cz}`;
        keep.add(key);
        if (this.byChunk.has(key)) continue;
        if (this.count() >= MAX_ANIMALS) continue;
        this.byChunk.set(key, animalsOfChunk(this.seed, cx, cz, surfaceAt));
        created.push(key);
      }
    }
    for (const key of [...this.byChunk.keys()]) {
      if (!keep.has(key)) this.byChunk.delete(key);
    }
    return created;
  }

  step(dt: number, surfaceAt: SurfaceAt, opts: { night?: boolean; skip?: ReadonlySet<string> } = {}): void {
    for (const [key, list] of this.byChunk) {
      this.byChunk.set(
        key,
        list.map((a) => (opts.skip?.has(a.id) ? a : stepAnimal(a, dt, surfaceAt, { night: opts.night ?? false }))),
      );
    }
  }

  count(): number {
    let n = 0;
    for (const list of this.byChunk.values()) n += list.length;
    return n;
  }

  list(): Animal[] {
    return [...this.byChunk.values()].flat();
  }
}

/** Tiere sind standardmäßig aus (Leistung auf dem Handy); an mit `?tiere=1` (Adresse oder Hash) oder gespeichert `1` unter `brett-und-blatt:tiere`. */
export const ANIMALS_SWITCH_KEY = 'brett-und-blatt:tiere';

export function animalsEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('tiere');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v === '1' || v === 'an';
}
