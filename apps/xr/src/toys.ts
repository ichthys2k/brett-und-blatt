/**
 * Spielsachen zum freien Spielen (VR-Taverne T10, #917): Würfel, Spielkegel und Karten auf den
 * Nebentischen, ohne Partie und ohne Server. Ohne Physik liegen sie still da; wer eines antippt,
 * lädt die Physik und wirft es. In der Brille schubsen die Hände sie an. „Aufräumen“ legt alles
 * an seinen Platz zurück. Seit #1121 sehen alle im Raum dieselben Würfe (Abgleich in `toy-sync.ts`).
 *
 * Hier: reine Daten und Rechnung, dazu ein kleiner Speicher für `scene/Toys.tsx`.
 */
import { SIDE_TABLES, type Vec3 } from './world';

export type ToyKind = 'wuerfel' | 'kegel' | 'karte';

export interface Toy {
  id: string;
  kind: ToyKind;
  /** Ruhelage in der Welt (Unterkante liegt auf der Tischplatte). */
  home: Vec3;
  /** Drehung um die Hochachse in der Ruhelage. */
  yaw: number;
  /** Farbe (Kegel, Kartenrücken). */
  color: string;
}

/** Maße in Metern. */
export const TOY_SIZE = { wuerfel: 0.04, kegelRadius: 0.014, kegelHoehe: 0.05, karte: [0.063, 0.002, 0.088] as Vec3 } as const;

/** Halbe Höhe je Art (Mitte des Körpers über der Tischplatte). */
export function toyHalfHeight(kind: ToyKind): number {
  if (kind === 'wuerfel') return TOY_SIZE.wuerfel / 2;
  if (kind === 'kegel') return TOY_SIZE.kegelHoehe / 2;
  return TOY_SIZE.karte[1] / 2;
}

function on(tableId: string, dx: number, dz: number): Vec3 {
  const t = SIDE_TABLES.find((s) => s.id === tableId)!;
  return [t.center[0] + dx, t.center[1], t.center[2] + dz];
}

const KEGEL_FARBEN = ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60'];

/** Alle Spielsachen: zwei Würfel am Kamintisch, vier Kegel am Ecktisch, ein kleiner Kartenstapel am Fenstertisch. */
export const TOYS: Toy[] = [
  { id: 'wuerfel-1', kind: 'wuerfel', home: on('kamintisch', 0.05, 0.21), yaw: 0.3, color: '#f3e7c9' },
  { id: 'wuerfel-2', kind: 'wuerfel', home: on('kamintisch', -0.03, 0.25), yaw: 1.1, color: '#f3e7c9' },
  ...KEGEL_FARBEN.map((color, i): Toy => ({ id: `kegel-${i + 1}`, kind: 'kegel', home: on('ecktisch', -0.2 + i * 0.06, 0.18), yaw: 0, color })),
  ...[0, 1, 2].map((i): Toy => ({ id: `karte-${i + 1}`, kind: 'karte', home: [...on('fenstertisch', 0.16, 0.12)].map((v, k) => (k === 1 ? v + i * TOY_SIZE.karte[1] : v)) as Vec3, yaw: 0.2 + i * 0.15, color: '#8e2b2b' })),
];

/** Mitte des Körpers in der Ruhelage. */
export function toyRestCenter(toy: Toy): Vec3 {
  return [toy.home[0], toy.home[1] + toyHalfHeight(toy.kind), toy.home[2]];
}

/**
 * Wurf beim Antippen: feste Abfolge statt Zufall (n = wievielter Wurf dieses Spielzeugs), damit
 * Tests stabil sind; Würfel rollen kräftig, Kegel kippen, Karten flattern nur.
 */
export function tossVelocity(kind: ToyKind, n: number): { linear: Vec3; angular: Vec3 } {
  const a = n * 2.39996 + (kind === 'kegel' ? 1 : 0);
  const up = kind === 'wuerfel' ? 1.3 : kind === 'kegel' ? 0.8 : 0.5;
  const side = kind === 'karte' ? 0.15 : 0.3;
  const spin = kind === 'wuerfel' ? 14 : kind === 'kegel' ? 6 : 3;
  return {
    linear: [Math.cos(a) * side, up, Math.sin(a) * side],
    angular: [Math.sin(a * 1.3) * spin, Math.cos(a * 0.7) * spin * 0.5, Math.cos(a * 1.9) * spin],
  };
}

/** Oben liegende Augenzahl eines Würfels aus seiner Drehung (Quaternion x, y, z, w). */
export function dieTop(q: [number, number, number, number]): number {
  const [x, y, z, w] = q;
  // Welt-Hochachse ins Würfelsystem drehen (konjugierte Drehung von (0, 1, 0)).
  const ux = 2 * (x * y + w * z);
  const uy = 1 - 2 * (x * x + z * z);
  const uz = 2 * (y * z - w * x);
  // Flächen wie in `scene/Toys.tsx`: +x 1, −x 6, +y 2, −y 5, +z 3, −z 4 (Gegenseiten ergeben 7).
  const faces: [number, number][] = [
    [ux, 1],
    [-ux, 6],
    [uy, 2],
    [-uy, 5],
    [uz, 3],
    [-uz, 4],
  ];
  return faces.reduce((best, f) => (f[0] > best[0] ? f : best))[1];
}

type Listener = () => void;

/** Gemeinsamer Speicher: ob die Physik die Spielsachen trägt, Würfe und Aufräumen. */
class ToyStore {
  /** Die Physik-Welt zeigt die Spielsachen als Körper (die stillen Bilder verschwinden). */
  live = false;
  /** Physik wird gebraucht (jemand hat ein Spielzeug angetippt). */
  wanted = false;
  /** Würfe, die auf die Physik warten oder gerade ausgeführt werden (Id → laufende Nummer). */
  readonly tosses = new Map<string, number>();
  private counts = new Map<string, number>();
  /** Hochzählen bei jedem Aufräumen. */
  tidyRequest = 0;
  private listeners = new Set<Listener>();

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  toss(id: string): void {
    const n = (this.counts.get(id) ?? 0) + 1;
    this.counts.set(id, n);
    this.tosses.set(id, n);
    this.wanted = true;
    this.emit();
  }
  /** Die Physik hat den Wurf ausgeführt. */
  done(id: string): void {
    this.tosses.delete(id);
  }
  setLive(live: boolean): void {
    if (this.live === live) return;
    this.live = live;
    this.emit();
  }
  /** Physik laden, ohne selbst zu werfen (etwa, weil jemand anderes geworfen hat, #1121). */
  want(): void {
    if (this.wanted) return;
    this.wanted = true;
    this.emit();
  }
  /** Nach einem Aufräumen hier am Gerät (nicht nach einem fremden): `toy-sync.ts` sagt es den anderen. */
  afterLocalTidy: (() => void) | null = null;
  tidy(remote = false): void {
    this.tidyRequest += 1;
    if (!remote) this.afterLocalTidy?.();
    this.emit();
  }
}

export const toyStore = new ToyStore();

// Für Tests und Messungen im Browser lesbar (keine Geheimnisse).
if (typeof window !== 'undefined') (window as unknown as { __xrSpielsachen?: ToyStore }).__xrSpielsachen = toyStore;
