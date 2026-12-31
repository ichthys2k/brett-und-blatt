/*
 * Der Texturatlas der neuen Häuser, zur Laufzeit gemalt (keine Datei): Putz, Holz, Ziegel, Stein, Tür, Fenster und je Gefach
 * ein Bild aus denselben Balkenlisten, aus denen die nahe Stufe Körper baut.
 */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { ATLAS_KACHEL as KACHEL, ATLAS_REIHE, FELD } from '../fachwerk/bauen';
import { BH, BW, GEFACHE, GIEBEL, zufall, type Balken, type Gefach, type GefachBild } from '../fachwerk/rezept';

function male(c: HTMLCanvasElement): void {
  const g = c.getContext('2d')!;
  const r = zufall(5);
  const feld = (i: number, f: () => void) => {
    g.save();
    g.translate((i % ATLAS_REIHE) * KACHEL, Math.floor(i / ATLAS_REIHE) * KACHEL);
    g.beginPath();
    g.rect(0, 0, KACHEL, KACHEL);
    g.clip();
    f();
    g.restore();
  };
  const fuellen = (farbe: string, x = 0, y = 0, w = KACHEL, h = KACHEL) => {
    g.fillStyle = farbe;
    g.fillRect(x, y, w, h);
  };
  const flecken = (farben: readonly string[], n: number, max: number) => {
    for (let i = 0; i < n; i++) {
      const s = 1 + r() * max;
      fuellen(farben[Math.floor(r() * farben.length)]!, r() * KACHEL, r() * KACHEL, s, s * (0.5 + r()));
    }
  };
  const putz = () => {
    fuellen('#f7f2e6');
    flecken(['#0000000a', '#ffffff55', '#8a6d4a12'], 900, 7);
  };
  const holz = () => {
    fuellen('#4e3422');
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = r() < 0.5 ? '#2c1c1066' : '#8a664440';
      g.lineWidth = 0.5 + r() * 2;
      const y = r() * KACHEL, x = r() * KACHEL;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + 20, y + r() * 4 - 2, x + 50, y + r() * 4 - 2, x + 40 + r() * 90, y + r() * 3 - 1);
      g.stroke();
    }
  };
  const scheibe = (x: number, y: number, w: number, h: number) => {
    const verlauf = g.createLinearGradient(x, y, x + w, y + h);
    verlauf.addColorStop(0, '#2a3f52');
    verlauf.addColorStop(0.55, '#5f7f95');
    verlauf.addColorStop(1, '#1c2a38');
    g.fillStyle = verlauf;
    g.fillRect(x, y, w, h);
    // Bleiruten als Rauten.
    g.strokeStyle = '#c9c2a866';
    g.lineWidth = 2;
    for (let k = -h; k < w; k += 18) {
      for (const [y0, sg] of [[y, 1], [y + h, -1]] as const) {
        g.beginPath();
        g.moveTo(x + Math.max(0, k), y0 + sg * Math.max(0, -k));
        g.lineTo(x + Math.min(w, k + h), y0 + sg * Math.min(h, w - k));
        g.stroke();
      }
    }
  };
  const balken = (liste: readonly Balken[], px: (x: number) => number, py: (y: number) => number, jeMeter: number) => {
    for (const [x0, y0, x1, y1, b] of liste) {
      g.strokeStyle = '#4a3120';
      g.lineWidth = b * jeMeter;
      g.beginPath();
      g.moveTo(px(x0), py(y0));
      g.lineTo(px(x1), py(y1));
      g.stroke();
      g.strokeStyle = '#ffffff14';
      g.lineWidth = 1.5;
      g.stroke();
    }
  };
  for (const name of Object.keys(GEFACHE) as Gefach[]) {
    feld(FELD[name], () => {
      putz();
      const d: GefachBild = GEFACHE[name];
      const px = (x: number) => (x / BW) * KACHEL, py = (y: number) => (1 - y / BH) * KACHEL;
      balken(d.balken, px, py, (KACHEL / BW) * 0.95);
      const f = d.fenster;
      if (!f) return;
      const x = px(f.x0), y = py(f.y1), w = px(f.x1) - x, h = py(f.y0) - y;
      fuellen('#6b4a2c', x, y, w, h);
      scheibe(x + 7, y + 5, w / 2 - 10, h - 10);
      scheibe(x + w / 2 + 3, y + 5, w / 2 - 10, h - 10);
    });
  }
  feld(FELD.putz, putz);
  feld(FELD.holz, holz);
  feld(FELD.dach, () => {
    fuellen('#7a2f1f');
    const h = KACHEL / 8, w = KACHEL / 8;
    for (let z = 0; z < 9; z++) {
      for (let s = -1; s < 9; s++) {
        const x = s * w + ((z % 2) * w) / 2, y = z * h - h;
        const hell = 70 + r() * 30;
        g.fillStyle = `hsl(${10 + r() * 10} 55% ${hell * 0.55}%)`;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + w - 1, y);
        g.lineTo(x + w - 1, y + h * 1.6);
        g.quadraticCurveTo(x + w / 2, y + h * 2.15, x, y + h * 1.6);
        g.fill();
        g.strokeStyle = '#0004';
        g.lineWidth = 2;
        g.stroke();
      }
    }
  });
  const quader = () => {
    fuellen('#8c8474');
    let y = 0, z = 0;
    while (y < KACHEL) {
      const h = 38 + r() * 16;
      let x = -(z % 2) * 30;
      while (x < KACHEL) {
        const w = 50 + r() * 50;
        fuellen(`hsl(40 ${10 + r() * 10}% ${58 + r() * 16}%)`, x + 2, y + 2, w - 4, h - 4);
        fuellen('#fff3', x + 2, y + 2, w - 4, 3);
        fuellen('#0002', x + 2, y + h - 6, w - 4, 4);
        x += w;
      }
      y += h;
      z++;
    }
    flecken(['#0000001a', '#ffffff22'], 500, 4);
  };
  feld(FELD.stein, quader);
  const bogen = (farbe: string, x0: number, x1: number, y: number) => {
    g.fillStyle = farbe;
    g.beginPath();
    g.moveTo(x0, KACHEL);
    g.lineTo(x0, y);
    g.arc((x0 + x1) / 2, y, (x1 - x0) / 2, Math.PI, 0);
    g.lineTo(x1, KACHEL);
    g.fill();
  };
  feld(FELD.tuer, () => {
    quader();
    bogen('#d8d0bd', 40, 216, 110);
    bogen('#4a2f1c', 58, 198, 112);
    g.strokeStyle = '#2a180c';
    g.lineWidth = 3;
    for (let x = 78; x < 198; x += 23) {
      g.beginPath();
      g.moveTo(x, 60);
      g.lineTo(x, KACHEL);
      g.stroke();
    }
    fuellen('#222', 64, 120, 80, 8);
    fuellen('#222', 64, 210, 80, 8);
    g.beginPath();
    g.arc(170, 170, 7, 0, 7);
    g.fill();
  });
  feld(FELD.steinfenster, () => {
    quader();
    fuellen('#d8d0bd', 62, 62, 132, 130);
    scheibe(76, 76, 104, 102);
    fuellen('#3a2a1a', 124, 76, 8, 102);
  });
  feld(FELD.giebel, () => {
    putz();
    balken(GIEBEL, (x) => ((x + 1) / 2) * KACHEL, (y) => (1 - y) * KACHEL, KACHEL / 2);
    scheibe(96, 150, 28, 44);
    scheibe(132, 150, 28, 44);
  });
  feld(FELD.glas, () => scheibe(0, 0, KACHEL, KACHEL));
}

let atlas: CanvasTexture | null = null;

/** Der Atlas, einmal je Sitzung gemalt. */
export function fachwerkAtlas(): CanvasTexture {
  if (atlas) return atlas;
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS_REIHE * KACHEL;
  male(c);
  atlas = new CanvasTexture(c);
  atlas.colorSpace = SRGBColorSpace;
  atlas.anisotropy = 4;
  return atlas;
}
