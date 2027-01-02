/*
 * Gezeichnete Gesichter: je Ausdruck eine Textur, gewölbt vor den Kopf gelegt. Im ruhigen Ausdruck zeigt es genau die
 * gewählten Augen, Brauen und den Mund der Figur.
 */
import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { INK } from './teile';

export type Mood = 'ruhig' | 'froh' | 'lachen' | 'staunen' | 'eifer' | 'zwinkern' | 'skeptisch' | 'zu' | 'traurig' | 'unschuldig' | 'finster' | 'schelmisch' | 'genervt';

export interface FaceLook {
  iris: string;
  brow: string;
  lashes: boolean;
  animal: boolean;
  /** Gewählte Formen der Figur (`FIGURE_EYES`, `FIGURE_BROWS`, `FIGURE_MOUTHS`). */
  eyes?: string;
  brows?: string;
  mouth?: string;
  skin?: string;
  /** Der Mund sitzt an der Figur selbst (bewegliches Maul bzw. Schnabel). */
  noMouth?: boolean;
}

/** Mundform beim Sprechen: 0 zu (Ausdruck), 1 halb, 2 weit, 3 rund (o, u), 4 breit (e, i), 5 Zähne auf der Lippe. */
export type Speak = 0 | 1 | 2 | 3 | 4 | 5;

function draw(mood: Mood, look: FaceLook, speak: Speak = 0): CanvasTexture {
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
  const calm = mood === 'ruhig';
  const eyes = calm ? (look.eyes ?? 'gross') : 'gross';
  for (const s of [-1, 1]) {
    const x = 128 + s * 52;
    const wink = s === 1 && (mood === 'zwinkern' || eyes === 'zwinker');
    if (mood === 'zu' || (mood === 'zwinkern' && wink)) line([x - 26, eyeY, x, eyeY + 14, x + 26, eyeY], 11);
    else if (mood === 'lachen' || wink || eyes === 'froh') line([x - 28, eyeY + 8, x, eyeY - 24, x + 28, eyeY + 8], 13);
    else if (eyes === 'punkt') {
      g.fillStyle = INK;
      g.beginPath();
      g.ellipse(x, eyeY, 14, 18, 0, 0, 7);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x + 5, eyeY - 6, 5, 0, 7);
      g.fill();
    } else {
      const h = mood === 'staunen' || mood === 'unschuldig' ? 40 : mood === 'finster' || mood === 'schelmisch' || mood === 'genervt' ? 24 : mood === 'eifer' || (mood === 'skeptisch' && s === -1) ? 21 : 33;
      // Blick zur Seite bzw. leicht zur Nase.
      // Unschuldig schaut nach oben, genervt ebenfalls, mit halben Lidern.
      const gaze = eyes === 'seitenblick' || mood === 'schelmisch' ? 11 : -s * 4;
      g.fillStyle = '#fff';
      g.beginPath();
      g.ellipse(x, eyeY, 28, h, 0, 0, 7);
      g.fill();
      g.save();
      g.clip();
      for (const [color, rx, ry] of [[look.iris, 19, 26], [INK, 11, 16]] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(x + gaze, eyeY + (mood === 'unschuldig' || mood === 'genervt' ? -8 : 3), rx, mood === 'staunen' ? rx : ry, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = '#fff';
      g.beginPath();
      if (eyes === 'sterne') {
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * Math.PI * 2;
          const r = i % 2 ? 7 : 17;
          g.lineTo(x + gaze + Math.sin(a) * r, eyeY + 3 - Math.cos(a) * r);
        }
      } else g.arc(x + gaze + 8, eyeY - 9, 8, 0, 7);
      g.fill();
      // Halb gesenkte Lider: lässig gerade, entschlossen schräg zur Nase.
      const lid = mood === 'finster' ? 'entschlossen' : mood === 'schelmisch' || mood === 'genervt' ? 'laessig' : eyes;
      if (lid === 'laessig' || lid === 'entschlossen') {
        const outer = eyeY - (lid === 'laessig' ? 4 : 26);
        const near = eyeY - (lid === 'laessig' ? 4 : 8);
        const left = s === -1 ? outer : near;
        const right = s === -1 ? near : outer;
        g.fillStyle = look.skin ?? '#e8b48a';
        g.beginPath();
        g.moveTo(x - 32, eyeY - 42);
        g.lineTo(x + 32, eyeY - 42);
        g.lineTo(x + 32, right);
        g.lineTo(x - 32, left);
        g.fill();
        line([x - 30, left, x + 30, right], 8);
      }
      g.restore();
      g.beginPath();
      g.ellipse(x, eyeY, 28, h, 0, 0, 7);
      g.lineWidth = 6;
      g.strokeStyle = INK;
      g.stroke();
      if (look.lashes) line([x + s * 27, eyeY - h + 8, x + s * 43, eyeY - h - 6], 8);
    }
    const brows = calm ? (look.brows ?? 'keine') : '';
    if (look.animal && calm && brows === 'keine') continue;
    const sad = mood === 'traurig';
    const inner = sad ? -18 : mood === 'eifer' || brows === 'wild' ? 14 : mood === 'finster' ? 22 : mood === 'unschuldig' ? -12 : mood === 'genervt' ? 0 : (mood === 'skeptisch' || brows === 'skeptisch') && s === 1 ? -14 : -3;
    const by = mood === 'staunen' || mood === 'unschuldig' ? 48 : mood === 'finster' || mood === 'genervt' ? 74 : 64;
    line([x - s * 24, by + inner, x + s * 26, by + (sad ? 6 : 0)], brows === 'keine' ? 8 : brows === 'wild' ? 19 : 13, look.brow);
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
  const open = (w: number, h: number, teeth = false, gap = false) => {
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
    if (teeth) {
      g.fillStyle = '#fff';
      g.fillRect(128 - w, my - 14, w * 2, 16);
      if (gap) {
        g.fillStyle = '#4a1620';
        g.fillRect(132, my - 14, 11, 16);
      }
    }
    g.restore();
    g.lineWidth = 7;
    g.strokeStyle = INK;
    g.stroke();
  };
  const mouth = calm ? (look.mouth ?? 'laecheln') : '';
  if (look.noMouth) {
    // nichts: das Maul ist gebaut
  } else if (speak === 1) open(24, 12);
  else if (speak === 2) open(34, 28);
  else if (speak === 3) open(15, 20);
  else if (speak === 4) open(36, 13, true);
  else if (speak === 5) open(26, 7, true);
  else if (mood === 'lachen' || mouth === 'lachen') open(mouth ? 40 : 44, mouth ? 32 : 36);
  else if (mood === 'froh' || mood === 'zwinkern') open(32, 20);
  else if (mood === 'unschuldig') open(9, 10);
  else if (mood === 'finster') line([104, my + 10, 128, my - 6, 152, my + 10], 11);
  else if (mood === 'schelmisch') line([100, my - 2, 134, my + 18, 160, my - 14], 10);
  else if (mood === 'genervt') line([106, my + 4, 128, my + 2, 150, my + 5], 9);
  else if (mood === 'staunen') open(18, 24);
  else if (mood === 'traurig') line([104, my + 12, 128, my - 8, 152, my + 12], 9);
  else if (mood === 'eifer') line([106, my + 2, 128, my - 4, 152, my + 4], 9);
  else if (mood === 'skeptisch' || mouth === 'schief') line([106, my + 6, 134, my + 8, 156, my - 8], 9);
  else if (mouth === 'grinsen') open(42, 18, true);
  else if (mouth === 'zahnluecke') open(40, 22, true, true);
  else if (mouth === 'staunen') open(14, 18);
  else if (mouth === 'gerade') line([108, my + 2, 148, my + 2], 9);
  else {
    if (mouth === 'zunge') {
      g.fillStyle = '#f07a7a';
      g.beginPath();
      g.ellipse(136, my + 17, 14, 17, 0, 0, 7);
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = INK;
      g.stroke();
    }
    line([104, my - 4, 128, my + 14, 152, my - 4], 9);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Face {
  private readonly textures = new Map<string, CanvasTexture>();
  private readonly material = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  private readonly geometry: PlaneGeometry;
  private shown: string | null = null;

  /** Fläche der Breite `size` vor einem Ei mit den Halbmessern `r`; `lift` hebt sie ab. */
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

  set(mood: Mood, speak: Speak = 0): void {
    const key = `${mood}.${speak}`;
    // Ohne Zeichenfläche (Tests unter Node) bleibt das Gesicht leer.
    if (key === this.shown || typeof document === 'undefined') return;
    this.shown = key;
    let t = this.textures.get(key);
    if (!t) this.textures.set(key, (t = draw(mood, this.look, speak)));
    this.material.map = t;
    this.material.needsUpdate = true;
  }

  dispose(): void {
    for (const t of this.textures.values()) t.dispose();
    this.material.dispose();
    this.geometry.dispose();
  }
}
