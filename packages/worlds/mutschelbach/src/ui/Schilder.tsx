import { useThree } from '@react-three/fiber';
import { MAP_ICON_PATHS, type MapIconId } from '@brett-und-blatt/hud/light';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ATLAS_MAX_HOEHE, packeSeiten, schildPpm, zellGroesse } from '../atlas';
import { tischSchildLage, type Ort } from '../orte';
import { SCHILDER, type Schild } from '../schilder';
import type { Relief } from '../relief';

/*
 * Schilder und Fahnen der Stadt (Feinschliff, #2161): alle Texte stehen in einem Atlas und werden als ein Netz mit zwei Flächen
 * je Schild (Vorder- und Rückseite) gezeichnet. Passt nicht alles auf eine Seite von 4096 Pixeln Höhe (Texturgrenze alter
 * Tablets), beginnt eine zweite Seite mit eigenem Netz, also ein Zeichenaufruf je Seite.
 */

const ATLAS_BREITE = 2048;

type Zeichner = (g: CanvasRenderingContext2D, w: number, h: number, text: string, sub: string | undefined) => void;

function abgerundet(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function anpassen(g: CanvasRenderingContext2D, text: string, maxB: number, start: number, gewicht = 700): number {
  let size = start;
  g.font = `${gewicht} ${size}px system-ui, sans-serif`;
  while (g.measureText(text).width > maxB && size > 12) {
    size -= 2;
    g.font = `${gewicht} ${size}px system-ui, sans-serif`;
  }
  return size;
}

/** Aussehen „Sticker“ der App: helle Schilder mit dunkler Kontur statt Holz. */
const stickerLook = (): boolean => typeof document !== 'undefined' && document.documentElement?.dataset.look === 'sticker';

/** Papierschild wie ein Aufkleber: weißer Rand, Tintenkontur, Farbstreifen des Viertels. */
function aufkleber(g: CanvasRenderingContext2D, w: number, h: number, farbe: string, text: string, sub?: string): void {
  const r = Math.min(h * 0.24, 24);
  const rand = Math.max(3, h * 0.05);
  abgerundet(g, 1, 1, w - 2, h - 2, r);
  g.fillStyle = '#ffffff';
  g.fill();
  abgerundet(g, rand, rand, w - rand * 2, h - rand * 2, r * 0.8);
  g.fillStyle = '#fffdf8';
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = farbe;
  g.fillRect(0, h * 0.82, w, h * 0.18);
  g.restore();
  g.lineWidth = Math.max(3, h * 0.045);
  g.strokeStyle = '#26211c';
  g.stroke();
  g.fillStyle = '#26211c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (sub) {
    anpassen(g, text, w * 0.88, h * 0.42);
    g.fillText(text, w / 2, h * 0.32);
    anpassen(g, sub, w * 0.84, h * 0.25, 600);
    g.fillText(sub, w / 2, h * 0.65);
  } else {
    anpassen(g, text, w * 0.88, h * 0.52);
    g.fillText(text, w / 2, h * 0.47);
  }
}

function brett(g: CanvasRenderingContext2D, w: number, h: number, rand: string, text: string, sub?: string): void {
  if (stickerLook()) return aufkleber(g, w, h, rand, text, sub);
  const r = Math.min(h * 0.22, 22);
  abgerundet(g, 2, 2, w - 4, h - 4, r);
  g.fillStyle = 'rgba(42,28,18,1)';
  g.fill();
  g.lineWidth = Math.max(4, h * 0.06);
  g.strokeStyle = rand;
  g.stroke();
  g.fillStyle = '#fff4d8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (sub) {
    const s1 = anpassen(g, text, w * 0.9, h * 0.46);
    g.fillText(text, w / 2, h * 0.38);
    void s1;
    anpassen(g, sub, w * 0.86, h * 0.26, 600);
    g.fillStyle = rand;
    g.fillText(sub, w / 2, h * 0.76);
  } else {
    anpassen(g, text, w * 0.9, h * 0.56);
    g.fillText(text, w / 2, h * 0.53);
  }
}

function fahne(g: CanvasRenderingContext2D, w: number, h: number, farbe: string, zeichen: Schild['zeichen']): void {
  g.fillStyle = farbe;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 0, w, h * 0.04);
  g.fillRect(0, h * 0.96, w, h * 0.04);
  g.fillStyle = '#fff4d8';
  g.fillRect(w * 0.08, h * 0.12, w * 0.84, h * 0.025);
  g.fillRect(w * 0.08, h * 0.84, w * 0.84, h * 0.025);
  g.save();
  g.translate(w / 2, h / 2);
  const u = w * 0.3;
  g.fillStyle = '#fff4d8';
  g.strokeStyle = '#fff4d8';
  g.lineWidth = u * 0.28;
  if (zeichen === 'schach') {
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) if ((i + j) % 2 === 0) g.fillRect(i * u * 0.7 - u * 0.35, j * u * 0.7 - u * 0.35, u * 0.7, u * 0.7);
  } else if (zeichen === 'kreuz') {
    g.fillRect(-u * 0.15, -u * 1.1, u * 0.3, u * 2.2);
    g.fillRect(-u * 0.7, -u * 0.5, u * 1.4, u * 0.3);
  } else if (zeichen === 'buch') {
    g.fillRect(-u * 1.0, -u * 0.6, u * 0.95, u * 1.2);
    g.fillRect(u * 0.05, -u * 0.6, u * 0.95, u * 1.2);
  } else {
    g.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rr = i % 2 === 0 ? u * 1.1 : u * 0.45;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  }
  g.restore();
  if (stickerLook()) {
    g.lineWidth = w * 0.09;
    g.strokeStyle = '#ffffff';
    g.strokeRect(0, 0, w, h);
    g.lineWidth = w * 0.025;
    g.strokeStyle = '#26211c';
    g.strokeRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1);
  }
}

/** Anteil der Brettlänge, den die Spitze einnimmt. */
const SPITZE = 0.12;

/** Wegweiser-Brett: zugespitzt, Zeichen an der Spitze, dahinter groß der Name. `links`: Wohin die Spitze zeigt. */
function pfeilBrett(g: CanvasRenderingContext2D, w: number, h: number, farbe: string, text: string, zeichen: MapIconId, links: boolean, weit?: string): void {
  const s = w * SPITZE;
  const sticker = stickerLook();
  g.save();
  g.beginPath();
  const punkte: [number, number][] = [[2, h / 2], [s, 2], [w - 2, 2], [w - 2, h - 2], [s, h - 2]];
  punkte.forEach(([x, y], i) => {
    const px = links ? x : w - x;
    if (i === 0) g.moveTo(px, y);
    else g.lineTo(px, y);
  });
  g.closePath();
  g.fillStyle = sticker ? '#fffdf8' : '#8a5a32';
  g.fill();
  g.lineWidth = Math.max(4, h * 0.09);
  g.lineJoin = 'round';
  g.strokeStyle = sticker ? '#26211c' : '#2a1c12';
  g.stroke();
  g.restore();
  // Farbfeld mit Zeichen, gleich hinter der Spitze.
  const k = h * 0.76;
  const kx = links ? s * 0.75 : w - s * 0.75 - k;
  abgerundet(g, kx, (h - k) / 2, k, k, k * 0.22);
  g.fillStyle = farbe;
  g.fill();
  g.save();
  g.translate(kx + k * 0.1, (h - k) / 2 + k * 0.1);
  g.scale((k * 0.8) / 24, (k * 0.8) / 24);
  g.fillStyle = '#ffffff';
  g.fill(new Path2D(MAP_ICON_PATHS[zeichen]));
  g.restore();
  const von = links ? kx + k + h * 0.15 : h * 0.2;
  const bis = links ? w - h * 0.2 : kx - h * 0.15;
  g.fillStyle = sticker ? '#26211c' : '#fff4d8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (!weit) {
    anpassen(g, text, bis - von, h * 0.58);
    g.fillText(text, (von + bis) / 2, h * 0.53);
    return;
  }
  // Die Entfernung steht am stumpfen Ende, dem Zeichen gegenüber.
  const platz = (bis - von) * 0.27;
  const mitteWeit = links ? bis - platz / 2 : von + platz / 2;
  anpassen(g, weit, platz, h * 0.42);
  g.fillText(weit, mitteWeit, h * 0.55);
  const [a, b] = links ? [von, bis - platz - h * 0.15] : [von + platz + h * 0.15, bis];
  anpassen(g, text, b - a, h * 0.58);
  g.fillText(text, (a + b) / 2, h * 0.53);
}

function pfosten(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = stickerLook() ? '#b9854f' : '#6b4426';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, 0, w * 0.12, h);
  g.fillRect(w * 0.88, 0, w * 0.12, h);
}

function zeichnerFuer(s: Schild): Zeichner {
  if (s.stil === 'pfosten') return pfosten;
  const zeichen = s.pfeil;
  if (zeichen) return (g, w, h, text, sub) => pfeilBrett(g, w, h, s.stil, text, zeichen, sub !== 'rechts', s.weit);
  if (s.stil === 'banner') return (g, w, h) => fahne(g, w, h, s.sub ?? '#888', s.zeichen);
  const rand = s.stil === 'holz' ? '#e8c27a' : s.stil;
  return (g, w, h, text, sub) => brett(g, w, h, rand, text, sub);
}

interface Quelle {
  schild: Schild;
  /** Text der Vorderseite und Rückseite (Wegweiser). */
  vorn: string;
  hinten: string;
  rueck: Schild;
}

function schlussel(s: Schild, text: string): string {
  return `${s.stil}|${text}|${s.sub ?? ''}|${s.zeichen ?? ''}|${s.pfeil ?? ''}|${s.weit ?? ''}|${s.breite}|${s.hoehe}`;
}

function tischSchilder(tische: readonly { o: Ort; name: string }[]): Schild[] {
  return tische.map(({ o, name }) => {
    const l = tischSchildLage(o);
    const rad = (l.drehung * Math.PI) / 180;
    return { id: `schild-${o.id}`, text: name, x: l.x + Math.sin(rad) * 0.25, y: l.y, z: l.z + Math.cos(rad) * 0.25, drehung: l.drehung, breite: 3.2, hoehe: 0.85, stil: '#c98f4b' };
  });
}

/** Baut Atlas-Seiten und Netze für alle Schilder (und die Tischschilder des Tages). */
export function baueSchilderNetz(tische: readonly { o: Ort; name: string }[], hoeheAn: (x: number, z: number) => number, weitere: readonly Schild[] = [], mitStadt = true): { canvas: HTMLCanvasElement; geo: THREE.BufferGeometry }[] {
  const alle: Schild[] = [...(mitStadt ? SCHILDER : []), ...tischSchilder(tische), ...weitere];
  // Die Rückseite eines Wegweisers braucht die gespiegelte Spitze, also eine eigene Zelle.
  const quellen: Quelle[] = alle.map((schild) => ({ schild, vorn: schild.text, hinten: schild.textRueck ?? schild.text, rueck: schild.pfeil ? { ...schild, sub: 'rechts' } : schild }));
  // Zellen deduplizieren: gleiche Schilder teilen sich eine Zelle.
  const zellen = new Map<string, { s: Schild; text: string; w: number; h: number }>();
  const zelleVon = (s: Schild, text: string) => {
    const key = schlussel(s, text);
    if (!zellen.has(key)) zellen.set(key, { s, text, // Wegweiser gibt es viele verschiedene: etwas gröber, damit der Atlas klein bleibt.
      ...zellGroesse(s.breite, s.hoehe, schildPpm(s)) });
    return key;
  };
  const keys = quellen.map((q) => [zelleVon(q.schild, q.vorn), zelleVon(q.rueck, q.hinten)] as const);
  const liste = [...zellen.entries()];
  const { plaetze, hoehen } = packeSeiten(liste.map(([, z]) => ({ w: z.w, h: z.h })), ATLAS_BREITE, ATLAS_MAX_HOEHE);
  const seiten = hoehen.map((hoehe) => {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_BREITE;
    canvas.height = 2 ** Math.ceil(Math.log2(Math.max(64, hoehe)));
    return { canvas, g: canvas.getContext('2d')!, pos: [] as number[], uv: [] as number[], idx: [] as number[] };
  });
  const platz = new Map<string, { x: number; y: number; w: number; h: number; seite: number }>();
  liste.forEach(([key, z], i) => {
    const p = plaetze[i]!;
    platz.set(key, { x: p.x, y: p.y, w: z.w, h: z.h, seite: p.seite });
    const g = seiten[p.seite]!.g;
    g.save();
    g.translate(p.x, p.y);
    g.beginPath();
    g.rect(0, 0, z.w, z.h);
    g.clip();
    zeichnerFuer(z.s)(g, z.w, z.h, z.text, z.s.sub);
    g.restore();
  });
  const flaeche = (s: Schild, key: string, rueck: boolean) => {
    const p = platz.get(key)!;
    const { canvas, pos, uv, idx } = seiten[p.seite]!;
    const H = canvas.height;
    const rad = (s.drehung * Math.PI) / 180;
    let nx = Math.sin(rad);
    let nz = Math.cos(rad);
    if (rueck) {
      nx = -nx;
      nz = -nz;
    }
    const rx = nz;
    const rz = -nx;
    const cx = s.x - (rueck ? nx : -nx) * 0.0 + nx * 0.015;
    const cz = s.z + nz * 0.015;
    const y0 = hoeheAn(...(s.boden ?? ([s.x, s.z] as const))) + s.y;
    const hw = s.breite / 2;
    const hh = s.hoehe / 2;
    const u0 = (p.x + 1) / ATLAS_BREITE;
    const u1 = (p.x + p.w - 1) / ATLAS_BREITE;
    const v0 = 1 - (p.y + p.h - 1) / H;
    const v1 = 1 - (p.y + 1) / H;
    const base = pos.length / 3;
    // Eckpunkte in (Breite −1…1, Höhe −1…1); beim Wegweiser ein Fünfeck mit der Spitze vorn links, hinten rechts.
    const ecken: [number, number][] = s.pfeil
      ? ([[-1, 0], [-1 + 2 * SPITZE, -1], [1, -1], [1, 1], [-1 + 2 * SPITZE, 1]] as [number, number][]).map(([a, b]) => [rueck ? -a : a, b])
      : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    if (s.pfeil && rueck) ecken.reverse();
    for (const [a, b] of ecken) {
      pos.push(cx + rx * hw * a, y0 + hh * b, cz + rz * hw * a);
      uv.push(u0 + ((u1 - u0) * (a + 1)) / 2, v0 + ((v1 - v0) * (b + 1)) / 2);
    }
    for (let i = 2; i < ecken.length; i += 1) idx.push(base, base + i - 1, base + i);
  };
  alle.forEach((s, i) => {
    flaeche(s, keys[i]![0], false);
    if (!s.einseitig) flaeche(s, keys[i]![1], true);
  });
  return seiten.map(({ canvas, pos, uv, idx }) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    return { canvas, geo };
  });
}

export function SchilderZeichnung({ relief, tische, weitere, mitStadt = true }: { relief: Pick<Relief, 'y'>; tische: readonly { o: Ort; name: string }[]; weitere?: readonly Schild[] | undefined; mitStadt?: boolean }) {
  const gl = useThree((s) => s.gl);
  const seiten = useMemo(
    () =>
      baueSchilderNetz(tische, (x, z) => relief.y(x, z), weitere, mitStadt).map(({ canvas, geo }) => {
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
        return { tex, geo };
      }),
    [relief, tische, weitere, mitStadt, gl],
  );
  useEffect(
    () => () => {
      for (const { tex, geo } of seiten) {
        tex.dispose();
        geo.dispose();
      }
    },
    [seiten],
  );
  return (
    <>
      {seiten.map(({ tex, geo }) => (
        <mesh key={geo.uuid} geometry={geo} frustumCulled={false}>
          <meshBasicMaterial map={tex} alphaTest={0.4} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
