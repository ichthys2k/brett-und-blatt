/*
 * Friedliche Tiere für Klötzchenland (#1689): deterministisch, ohne three, React und DOM.
 * Die Tiere entstehen je Chunk allein aus Welt-Seed und Chunk-Koordinate (kein Math.random) und
 * bewegen sich nach einem Hash aus Kennung und Schrittzähler. Zeichnen übernimmt die Oberfläche
 * mit den Passtieren aus `figur3d`; die Logik kennt nur die Höhenfunktion der Welt.
 */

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

/** Höchstens so viele Tiere gleichzeitig (hält Zeichenaufrufe und Rechenzeit klein). */
export const MAX_ANIMALS = 2;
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
export function stepAnimal(a: Animal, dtRaw: number, surfaceAt: SurfaceAt): Animal {
  const dt = Number.isFinite(dtRaw) && dtRaw > 0 ? Math.min(dtRaw, 0.25) : 0;
  let next: Animal = { ...a };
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
      const far = Math.hypot(dx, dz) > ANIMAL_HOME_RADIUS * 0.7;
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
    Math.hypot(nx - next.homeX, nz - next.homeZ) > ANIMAL_HOME_RADIUS;
  if (blocked) {
    // Stehen bleiben und beim nächsten Entscheiden neu wählen.
    next = { ...next, walking: false, vx: 0, vz: 0, timer: Math.min(next.timer, 0.4) };
    return next;
  }
  return { ...next, x: nx, y: ny, z: nz, vx, vz };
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

  step(dt: number, surfaceAt: SurfaceAt): void {
    for (const [key, list] of this.byChunk) {
      this.byChunk.set(
        key,
        list.map((a) => stepAnimal(a, dt, surfaceAt)),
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
