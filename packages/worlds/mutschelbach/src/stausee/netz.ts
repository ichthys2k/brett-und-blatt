/*
 * Die festen Flächen des Stausees als Dreiecksnetze. Zeichnung (`../ui/Stausee.tsx`) und Physik nehmen dieselben Punkte,
 * damit man genau an dem Beton stehen bleibt, den man sieht. Rein, ohne three und DOM.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { AUSSEN, FUSS, GRUND_Y, INNEN, KRONE_Y, RAMPE, SEE, rampenY, seeLage, seePunkt } from './form';
import { BRUECKE, EINLAUF, MAST, SEE_TAFEL } from './platz';

export type Punkt = readonly [number, number, number];

export interface Netz {
  positions: number[];
  uv: number[];
  indices: number[];
}

/** Kantenlänge einer Betonplatte auf dem Bild in Metern. */
export const BETON_M = 8;
const SEGMENTE = 96;
/** So hoch liegen Sohle, Auffahrt und Krone über dem Relief. */
export const BELAG = 0.03;
/** Mauer samt Geländer. */
export const MAUER_H = 1.1;
export const MAUER_D = INNEN + 0.3;

const RAD = Math.PI / 180;

/**
 * Band zwischen zwei Ringen (je ein Punkt pro Winkel aus `winkel`, in Grad) mit geteilten Ecken, damit es glatt
 * schattiert. Die Betonplatten laufen bei Wänden entlang und quer (`eben`: stattdessen von oben aufgelegt).
 */
export function band(a: (grad: number) => Punkt, b: (grad: number) => Punkt, winkel: readonly number[], eben = false): Netz {
  const netz: Netz = { positions: [], uv: [], indices: [] };
  let lang = 0;
  let vorher: Punkt | null = null;
  winkel.forEach((grad, i) => {
    const [p, q] = [a(grad), b(grad)];
    if (vorher) lang += Math.hypot(q[0] - vorher[0], q[2] - vorher[2]);
    vorher = q;
    netz.positions.push(...p, ...q);
    if (eben) netz.uv.push(p[0] / BETON_M, p[2] / BETON_M, q[0] / BETON_M, q[2] / BETON_M);
    else netz.uv.push(lang / BETON_M, 0, lang / BETON_M, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / BETON_M);
    if (i < winkel.length - 1) {
      const k = i * 2;
      netz.indices.push(k, k + 3, k + 2, k, k + 1, k + 3);
    }
  });
  return netz;
}

/** Winkel von `von` bis `bis` im Raster des Umrisses, die Enden genau. */
export function winkel(von = 0, bis = 360): number[] {
  const schritt = 360 / SEGMENTE;
  const out = [von];
  for (let i = Math.floor(von / schritt) + 1; i * schritt < bis - 1e-6; i += 1) out.push(i * schritt);
  out.push(bis);
  return out;
}

export const ring = (d: number, y: number) => (grad: number): Punkt => {
  const [x, z] = seePunkt(grad * RAD, d);
  return [x, y, z];
};

export const rampe = (d: number) => (grad: number): Punkt => {
  const [x, z] = seePunkt(grad * RAD, d);
  return [x, (rampenY(grad) ?? GRUND_Y) + BELAG, z];
};

/** Wie weit die Wand in Höhe `y` vom Umriss entfernt ist. */
export const wandAbstand = (y: number): number => FUSS + ((INNEN - FUSS) * (y - GRUND_Y)) / (KRONE_Y - GRUND_Y);

/**
 * Die Wand in Stücken: Ihr Fuß steht auf dem Grund oder auf der äußeren Kante der Auffahrt. Am oberen Ende der Auffahrt
 * springt er, deshalb dort getrennte Bänder.
 */
export function wandNetze(): Netz[] {
  const oben = ring(INNEN, KRONE_Y + BELAG);
  const grund = ring(FUSS, GRUND_Y + BELAG);
  return [
    band(grund, oben, winkel(0, RAMPE.von)),
    band(rampe(FUSS + RAMPE.breite), oben, winkel(RAMPE.von, RAMPE.bis)),
    band(grund, oben, winkel(RAMPE.bis, 360)),
  ];
}

export const bodenNetz = (): Netz => band(() => [SEE.x, GRUND_Y + BELAG, SEE.z], ring(FUSS, GRUND_Y + BELAG), winkel(), true);
export const kronenNetz = (): Netz => band(ring(INNEN, KRONE_Y + BELAG), ring(AUSSEN, KRONE_Y + BELAG), winkel(), true);
export const bahnNetz = (): Netz => band(rampe(FUSS), rampe(FUSS + RAMPE.breite), winkel(RAMPE.von, RAMPE.bis), true);
/** Die Seite der Auffahrt zum Becken hin. */
export const stuetzNetz = (): Netz => band(ring(FUSS, GRUND_Y), rampe(FUSS), winkel(RAMPE.von, RAMPE.bis));

/** Die Stirnwand am oberen Ende der Auffahrt. */
export function stirnNetz(): Netz {
  const ecken = [ring(FUSS, GRUND_Y)(RAMPE.bis), ring(FUSS, KRONE_Y + BELAG)(RAMPE.bis), ring(INNEN, KRONE_Y + BELAG)(RAMPE.bis)];
  const breit = (INNEN - FUSS) / BETON_M;
  const hoch = (KRONE_Y - GRUND_Y) / BETON_M;
  return { positions: ecken.flat(), uv: [0, 0, 0, hoch, breit, hoch], indices: [0, 1, 2] };
}

/** Abstand eines Punkts zur Mittellinie der Brücke. */
function zurBruecke(x: number, z: number): number {
  const [ax, az] = BRUECKE.von;
  const [dx, dz] = [BRUECKE.bis[0] - ax, BRUECKE.bis[1] - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

/** Wo die Mauer offen ist: oben an der Auffahrt und an der Brücke zum Einlaufturm. */
export function mauerOffen(grad: number): boolean {
  if (grad >= RAMPE.bis - 12 && grad <= RAMPE.bis) return true;
  const [x, z] = seePunkt(grad * RAD, MAUER_D);
  return zurBruecke(x, z) < BRUECKE.breite / 2 + 0.3;
}

/** Die Winkel der Mauer in zusammenhängenden Stücken, ohne die Öffnungen. */
export const MAUER_STUECKE: readonly (readonly number[])[] = (() => {
  const stuecke: number[][] = [];
  let lauf: number[] = [];
  for (let grad = 0; grad <= 360; grad += 0.5) {
    if (mauerOffen(grad % 360)) {
      if (lauf.length > 1) stuecke.push(lauf);
      lauf = [];
    } else lauf.push(grad);
  }
  if (lauf.length > 1) stuecke.push(lauf);
  // Nur die Punkte des Rasters und die Enden.
  return stuecke.map((s) => winkel(s[0]!, s.at(-1)!));
})();

/** Zylinder um den Einlaufturm, mit Deckel; Ecken wie bei der Zeichnung (24 Stück). */
function turmNetz(r: number, von: number, bis: number): Netz {
  const netz: Netz = { positions: [], uv: [], indices: [] };
  const n = 24;
  for (let i = 0; i <= n; i += 1) {
    const w = (i / n) * Math.PI * 2;
    const [x, z] = [EINLAUF.x + Math.sin(w) * r, EINLAUF.z + Math.cos(w) * r];
    netz.positions.push(x, von, z, x, bis, z);
    if (i < n) {
      const k = i * 2;
      netz.indices.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
  }
  const mitte = netz.positions.length / 3;
  netz.positions.push(EINLAUF.x, bis, EINLAUF.z);
  for (let i = 0; i < n; i += 1) netz.indices.push(mitte, i * 2 + 1, i * 2 + 3);
  return netz;
}

const collider = (id: string, netz: Netz): WorldStaticColliderSpec => ({ kind: 'trimesh', id, vertices: new Float32Array(netz.positions), indices: new Uint32Array(netz.indices) });

export function seeColliders(y: (x: number, z: number) => number): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [
    { kind: 'cuboid', id: 'see-tafel', position: [SEE_TAFEL.x, y(SEE_TAFEL.x, SEE_TAFEL.z) + 1.2, SEE_TAFEL.z], half: [1.3, 1.2, 0.15] },
    { kind: 'cuboid', id: 'see-mast', position: [MAST.x, y(MAST.x, MAST.z) + 4, MAST.z], half: [1.9, 4, 1.9] },
    collider('see-grund', bodenNetz()),
    ...wandNetze().map((n, i) => collider(`see-wand-${i}`, n)),
    collider('see-krone', kronenNetz()),
    collider('see-bahn', bahnNetz()),
    collider('see-stuetze', stuetzNetz()),
    collider('see-stirn', stirnNetz()),
    collider('see-turm', turmNetz(EINLAUF.r, GRUND_Y, EINLAUF.oben)),
    collider('see-turmfuss', turmNetz(EINLAUF.r + 0.08, GRUND_Y, GRUND_Y + 6)),
  ];
  // Mauer: beide Seiten des Abdecksteins und oben drauf.
  MAUER_STUECKE.forEach((s, i) => {
    const [innen, aussen] = [MAUER_D - 0.28, MAUER_D + 0.28];
    out.push(collider(`see-mauer-i-${i}`, band(ring(innen, KRONE_Y), ring(innen, KRONE_Y + MAUER_H), s)));
    out.push(collider(`see-mauer-a-${i}`, band(ring(aussen, KRONE_Y), ring(aussen, KRONE_Y + MAUER_H), s)));
    out.push(collider(`see-mauer-o-${i}`, band(ring(innen, KRONE_Y + MAUER_H), ring(aussen, KRONE_Y + MAUER_H), s)));
  });
  // Die Brücke läuft schräg: Deck und Geländer als Netze.
  const [ax, az] = BRUECKE.von;
  const [bx, bz] = BRUECKE.bis;
  const lang = Math.hypot(bx - ax, bz - az);
  const [qx, qz] = [(-(bz - az) / lang) * (BRUECKE.breite / 2), ((bx - ax) / lang) * (BRUECKE.breite / 2)];
  const viereck = (id: string, p: readonly Punkt[]) => out.push(collider(id, { positions: p.flat(), uv: [], indices: [0, 1, 2, 0, 2, 3] }));
  const deck = KRONE_Y + BELAG;
  viereck('see-steg', [[ax + qx, deck, az + qz], [bx + qx, deck, bz + qz], [bx - qx, deck, bz - qz], [ax - qx, deck, az - qz]]);
  for (const s of [-1, 1]) {
    const [x, z] = [qx * s, qz * s];
    viereck(`see-steg-gelaender-${s}`, [[ax + x, deck, az + z], [bx + x, deck, bz + z], [bx + x, deck + MAUER_H, bz + z], [ax + x, deck + MAUER_H, az + z]]);
  }
  return out;
}

/**
 * Höhe für das grobe Höhenfeld der Physik (alle 4 m ein Punkt): Im Becken liegt es unter den Netzen, sonst ragte es
 * zwischen den Messpunkten aus dem Beton und man stünde auf unsichtbarem Boden.
 */
export function unterDemBecken(x: number, z: number, y: number): number {
  if (Math.abs(x - SEE.x) > 100 || Math.abs(z - SEE.z) > 100) return y;
  return seeLage(x, z).d < INNEN ? GRUND_Y - 2 : y;
}
