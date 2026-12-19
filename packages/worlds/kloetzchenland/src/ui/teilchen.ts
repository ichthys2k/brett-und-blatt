import { BufferAttribute, BufferGeometry, Color, Points, PointsMaterial } from 'three';

/*
 * Kleine Teilchen-Effekte (Welten-Ausbau 3.H, #1849): Brösel beim Abbauen in Blockfarbe, ein paar Körnchen beim
 * Setzen, Spritzer im Wasser. Ein gemeinsamer Puffer, ein `Points`-Objekt, also ein Zeichenaufruf (und keine Dreiecke).
 * Gehört zum Schalter `?wetter=1`; ohne Schalter wird der Puffer nie angelegt.
 */

export const TEILCHEN_POOL = 192;
const GRAVITY = 12;
const LIFETIME = 0.6;
/** Verborgene Teilchen liegen weit unter der Welt. */
const PARKED = -10_000;

export const TEILCHEN_ABBAUEN = 8;
export const TEILCHEN_SETZEN = 4;
export const TEILCHEN_SPRITZER = 6;

export class Teilchen {
  readonly points: Points;
  private readonly pos = new Float32Array(TEILCHEN_POOL * 3);
  private readonly col = new Float32Array(TEILCHEN_POOL * 3);
  private readonly vel = new Float32Array(TEILCHEN_POOL * 3);
  private readonly life = new Float32Array(TEILCHEN_POOL);
  private readonly geometry = new BufferGeometry();
  private readonly material: PointsMaterial;
  private readonly tmp = new Color();
  private cursor = 0;
  private seed = 4242;
  private alive = 0;
  /** Bei `prefers-reduced-motion` nur eine Andeutung (höchstens 2 Teilchen je Effekt). */
  readonly calm: boolean;

  constructor() {
    this.calm =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (let i = 0; i < TEILCHEN_POOL; i += 1) this.pos[i * 3 + 1] = PARKED;
    this.geometry.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('color', new BufferAttribute(this.col, 3));
    this.material = new PointsMaterial({ size: 0.13, sizeAttenuation: true, vertexColors: true, depthWrite: true });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
  }

  private rnd(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** `count` Teilchen der Farbe `color` aus der Mitte des Blocks bei `pos`; `up` = Spritzer nach oben. */
  burst(pos: readonly [number, number, number], color: string, count: number, up = 0): void {
    const n = this.calm ? Math.min(2, count) : count;
    this.tmp.set(color);
    for (let k = 0; k < n; k += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % TEILCHEN_POOL;
      this.pos[i * 3] = pos[0] + 0.2 + this.rnd() * 0.6;
      this.pos[i * 3 + 1] = pos[1] + 0.2 + this.rnd() * 0.6;
      this.pos[i * 3 + 2] = pos[2] + 0.2 + this.rnd() * 0.6;
      this.vel[i * 3] = (this.rnd() - 0.5) * 2.6;
      this.vel[i * 3 + 1] = 1.6 + up + this.rnd() * 2.4;
      this.vel[i * 3 + 2] = (this.rnd() - 0.5) * 2.6;
      this.col[i * 3] = this.tmp.r;
      this.col[i * 3 + 1] = this.tmp.g;
      this.col[i * 3 + 2] = this.tmp.b;
      this.life[i] = LIFETIME;
    }
    this.points.visible = true;
    this.geometry.getAttribute('color').needsUpdate = true;
  }

  update(dt: number): void {
    if (!this.points.visible) return;
    let alive = 0;
    for (let i = 0; i < TEILCHEN_POOL; i += 1) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) {
        this.pos[i * 3 + 1] = PARKED;
        continue;
      }
      alive += 1;
      this.vel[i * 3 + 1]! -= GRAVITY * dt;
      this.pos[i * 3]! += this.vel[i * 3]! * dt;
      this.pos[i * 3 + 1]! += this.vel[i * 3 + 1]! * dt;
      this.pos[i * 3 + 2]! += this.vel[i * 3 + 2]! * dt;
    }
    this.alive = alive;
    this.geometry.getAttribute('position').needsUpdate = true;
    if (alive === 0) this.points.visible = false;
  }

  /** Wie viele Teilchen gerade fliegen (für Tests und Messung). */
  get active(): number {
    return this.alive;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
