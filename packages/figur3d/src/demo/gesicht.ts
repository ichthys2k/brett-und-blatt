/* Gezeichnete Gesichter der Stil-Demos: je Ausdruck eine Textur, gewölbt vor den Kopf gelegt. */
import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { INK } from './teile';

export type Mood = 'ruhig' | 'froh' | 'lachen' | 'staunen' | 'eifer' | 'zwinkern' | 'skeptisch' | 'zu' | 'traurig';

export interface FaceLook {
  iris: string;
  brow: string;
  lashes: boolean;
  animal: boolean;
}

function draw(mood: Mood, look: FaceLook): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = (p: number[], w: number, color = INK) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(p[0]!, p[1]!);
    if (p.length === 4) g.lineTo(p[2]!, p[3]!);
    else g.quadraticCurveTo(p[2]!, p[3]!, p[4]!, p[5]!);
    g.stroke();
  };
  const eyeY = 114;
  for (const s of [-1, 1]) {
    const x = 128 + s * 52;
    if (mood === 'zu' || (mood === 'zwinkern' && s === 1)) line([x - 26, eyeY, x, eyeY + 14, x + 26, eyeY], 11);
    else if (mood === 'lachen') line([x - 28, eyeY + 8, x, eyeY - 24, x + 28, eyeY + 8], 13);
    else {
      const h = mood === 'staunen' ? 40 : mood === 'eifer' || (mood === 'skeptisch' && s === -1) ? 21 : 33;
      g.fillStyle = '#fff';
      g.beginPath();
      g.ellipse(x, eyeY, 28, h, 0, 0, 7);
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = INK;
      g.stroke();
      g.save();
      g.clip();
      for (const [color, rx, ry] of [[look.iris, 19, 26], [INK, 11, 16]] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(x - s * 4, eyeY + 3, rx, mood === 'staunen' ? rx : ry, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x - s * 4 + 8, eyeY - 9, 8, 0, 7);
      g.fill();
      g.restore();
      if (look.lashes) line([x + s * 27, eyeY - h + 8, x + s * 43, eyeY - h - 6], 8);
    }
    const sad = mood === 'traurig';
    const inner = sad ? -18 : mood === 'eifer' ? 14 : mood === 'skeptisch' && s === 1 ? -14 : -3;
    const by = mood === 'staunen' ? 50 : 64;
    line([x - s * 24, by + inner, x + s * 26, by + (sad ? 6 : 0)], 13, look.brow);
  }
  if (!look.animal) {
    g.fillStyle = 'rgba(232,110,100,0.45)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(128 + s * 88, 164, 18, 11, 0, 0, 7);
      g.fill();
    }
  }
  const my = look.animal ? 222 : 188;
  const open = (w: number, h: number) => {
    g.fillStyle = '#4a1620';
    g.beginPath();
    g.moveTo(128 - w, my - 10);
    g.quadraticCurveTo(128, my - 4, 128 + w, my - 10);
    g.quadraticCurveTo(128 + w * 0.6, my + h, 128, my + h);
    g.quadraticCurveTo(128 - w * 0.6, my + h, 128 - w, my - 10);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = '#f07a7a';
    g.beginPath();
    g.ellipse(128, my + h, w * 0.6, h * 0.5, 0, 0, 7);
    g.fill();
    g.restore();
    g.lineWidth = 7;
    g.strokeStyle = INK;
    g.stroke();
  };
  if (mood === 'lachen') open(44, 36);
  else if (mood === 'froh' || mood === 'zwinkern') open(32, 20);
  else if (mood === 'staunen') open(18, 24);
  else if (mood === 'traurig') line([104, my + 12, 128, my - 8, 152, my + 12], 9);
  else if (mood === 'eifer') line([106, my + 2, 128, my - 4, 152, my + 4], 9);
  else if (mood === 'skeptisch') line([106, my + 6, 134, my + 6, 154, my - 8], 9);
  else line([104, my - 4, 128, my + 14, 152, my - 4], 9);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Face {
  private readonly textures = new Map<Mood, CanvasTexture>();
  private readonly material = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  private readonly geometry: PlaneGeometry;
  private mood: Mood | null = null;

  /** Fläche der Breite `size` vor einem Ei mit den Halbmessern `r`; `lift` hebt sie ab (kantiger Kopf). */
  constructor(head: Group, private readonly look: FaceLook, r: readonly [number, number, number], size: number, lift = 0.012) {
    this.geometry = new PlaneGeometry(size, size, 20, 20);
    const p = this.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setZ(i, r[2] * Math.sqrt(Math.max(0.08, 1 - (x / r[0]) ** 2 - (y / r[1]) ** 2)) + lift);
    }
    const mesh = new Mesh(this.geometry, this.material);
    mesh.name = 'gesicht';
    mesh.renderOrder = 2;
    head.add(mesh);
    this.set('ruhig');
  }

  set(mood: Mood): void {
    // Ohne Zeichenfläche (Tests unter Node) bleibt das Gesicht leer.
    if (mood === this.mood || typeof document === 'undefined') return;
    this.mood = mood;
    let t = this.textures.get(mood);
    if (!t) this.textures.set(mood, (t = draw(mood, this.look)));
    this.material.map = t;
    this.material.needsUpdate = true;
  }

  dispose(): void {
    for (const t of this.textures.values()) t.dispose();
    this.material.dispose();
    this.geometry.dispose();
  }
}
