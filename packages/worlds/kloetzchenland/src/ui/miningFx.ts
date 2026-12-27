import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { CRACK_STAGES } from '../kreislauf';

/*
 * Riss und Splitter fürs Schürfen (#1637): ein Riss-Überzug auf dem anvisierten Block
 * (zehn Stufen, Pixel-Linien aus Zufallszahlen mit festem Startwert) und ein kleiner Pool
 * Splitter-Würfel, die bei jedem Schlag aufspringen. Nur three, kein React.
 */

const SPLINTER_POOL = 32;
const GRAVITY = 14;
const LIFETIME = 0.55;
const PULSE_SECONDS = 0.12;

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Rissbild einer Stufe (1..CRACK_STAGES-1) als 16×16-Pixeltextur; dieselben Linien wachsen mit. */
function makeCrackTexture(stage: number): Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rnd = lcg(1337);
  const segments = 2 + stage * 3;
  ctx.fillStyle = 'rgba(12, 8, 4, 0.95)';
  let x = 8;
  let y = 8;
  for (let i = 0; i < segments; i += 1) {
    if (i % 7 === 0) {
      x = 3 + Math.floor(rnd() * 10);
      y = 3 + Math.floor(rnd() * 10);
    }
    x = Math.max(0, Math.min(size - 1, x + Math.floor(rnd() * 3) - 1));
    y = Math.max(0, Math.min(size - 1, y + Math.floor(rnd() * 3) - 1));
    ctx.fillRect(x, y, 1, 1);
  }
  const tex = new CanvasTexture(canvas);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

interface Splinter {
  mesh: Mesh;
  material: MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  /** Funkeln: steht still und blitzt, statt zu fallen. */
  still?: boolean;
}

export class MiningFx {
  readonly group = new Group();
  private readonly crack: Mesh;
  private readonly crackMaterial: MeshBasicMaterial;
  private readonly textures: (Texture | null)[] = [];
  private stage = 0;
  private readonly splinterGeometry = new BoxGeometry(0.09, 0.09, 0.09);
  private readonly splinters: Splinter[] = [];
  private cursor = 0;
  /** Restzeit des Zuckens nach einem Schlag (Sekunden). */
  private pulse = 0;
  private rnd = lcg(42);
  private readonly calm: boolean;

  constructor() {
    this.calm =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.crackMaterial = new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.crack = new Mesh(new BoxGeometry(1.012, 1.012, 1.012), this.crackMaterial);
    this.crack.visible = false;
    this.crack.renderOrder = 4;
    this.group.add(this.crack);
    for (let i = 0; i < SPLINTER_POOL; i += 1) {
      const material = new MeshBasicMaterial({ color: '#ffffff' });
      const mesh = new Mesh(this.splinterGeometry, material);
      mesh.visible = false;
      this.group.add(mesh);
      this.splinters.push({ mesh, material, vx: 0, vy: 0, vz: 0, life: 0 });
    }
  }

  /** Riss auf dem Block bei `pos` zeigen (Stufe 0 oder `null` = aus). */
  setCrack(pos: readonly [number, number, number] | null, stage: number): void {
    const s = Math.max(0, Math.min(CRACK_STAGES - 1, Math.trunc(stage)));
    if (!pos || s === 0) {
      this.crack.visible = false;
      return;
    }
    if (s !== this.stage) {
      this.stage = s;
      if (this.textures[s] === undefined) this.textures[s] = makeCrackTexture(s);
      this.crackMaterial.map = this.textures[s] ?? null;
      this.crackMaterial.needsUpdate = true;
    }
    this.crack.position.set(pos[0] + 0.5, pos[1] + 0.5, pos[2] + 0.5);
    this.crack.visible = this.crackMaterial.map !== null;
  }

  /** Der Block zuckt kurz: der Riss-Überzug bläht sich auf und geht zurück. */
  hit(): void {
    if (!this.calm) this.pulse = PULSE_SECONDS;
  }

  /**
   * Splitter in `color` werfen: mit `face` (Richtung zur getroffenen Seite) von dieser Seite ab, sonst aus der Mitte des Blocks
   * bei `pos`.
   */
  burst(pos: readonly [number, number, number], color: string, count: number, face?: readonly [number, number, number]): void {
    const n = this.calm ? Math.min(2, count) : count;
    for (let i = 0; i < n; i += 1) {
      const sp = this.splinters[this.cursor]!;
      this.cursor = (this.cursor + 1) % this.splinters.length;
      sp.material.color.set(color);
      const at = (axis: 0 | 1 | 2): number => {
        const out = face?.[axis] ?? 0;
        return pos[axis] + (out > 0 ? 1.05 : out < 0 ? -0.05 : 0.15 + this.rnd() * 0.7);
      };
      sp.mesh.position.set(at(0), at(1), at(2));
      sp.vx = (this.rnd() - 0.5) * 3 + (face?.[0] ?? 0) * 1.6;
      sp.vy = 2 + this.rnd() * 3 + (face?.[1] ?? 0);
      sp.vz = (this.rnd() - 0.5) * 3 + (face?.[2] ?? 0) * 1.6;
      sp.life = LIFETIME;
      sp.still = false;
      sp.mesh.scale.setScalar(1);
      sp.mesh.visible = true;
    }
  }

  /** Erz-Funkeln: ein heller Punkt auf einer freien Seite, der an Ort und Stelle aufblitzt und vergeht. */
  glint(pos: readonly [number, number, number], face: readonly [number, number, number]): void {
    const sp = this.splinters[this.cursor]!;
    this.cursor = (this.cursor + 1) % this.splinters.length;
    sp.material.color.set('#fff6b0');
    const at = (axis: 0 | 1 | 2): number => pos[axis] + (face[axis] > 0 ? 1.03 : face[axis] < 0 ? -0.03 : 0.15 + this.rnd() * 0.7);
    sp.mesh.position.set(at(0), at(1), at(2));
    sp.vx = sp.vy = sp.vz = 0;
    sp.life = LIFETIME;
    sp.still = true;
    sp.mesh.visible = true;
  }

  update(dt: number): void {
    if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt);
    this.crack.scale.setScalar(1 + (this.pulse / PULSE_SECONDS) * 0.07);
    for (const sp of this.splinters) {
      if (sp.life <= 0) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.mesh.visible = false;
        continue;
      }
      if (sp.still) {
        sp.mesh.scale.setScalar(Math.sin((sp.life / LIFETIME) * Math.PI) * 1.4);
        continue;
      }
      sp.vy -= GRAVITY * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.scale.setScalar(Math.max(0.2, sp.life / LIFETIME));
    }
  }

  dispose(): void {
    this.splinterGeometry.dispose();
    this.crack.geometry.dispose();
    this.crackMaterial.dispose();
    for (const t of this.textures) t?.dispose();
    for (const sp of this.splinters) sp.material.dispose();
  }
}
