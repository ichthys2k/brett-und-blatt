/*
 * Der Berg als Spielfeld (`PointsZone.hill`): Wiese, Hang mit Weg und Trittsteinen, Beete, Blumen, Steine, Zaun und
 * Klappen über den Löchern; oben die Riesenrübe. Alles Feste ist ein Netz mit Eckfarben, Klappen und Rübe sind eigene
 * Netze, damit sie sich bewegen. Die Streuung ist fest (kein Math.random), der Berg sieht immer gleich aus.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HillSpec, PointsZone } from '@brett-und-blatt/engine';
import { BOARD_TOP, hillHeight } from './layout';

type P = readonly [number, number];
const UP = new THREE.Vector3(0, 1, 0);

/** Kleiner fester Zufall (mulberry32). */
function wuerfel(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Form mit einer Farbe, verschoben, gedreht und skaliert. */
function teil(g: THREE.BufferGeometry, farbe: string, pos: THREE.Vector3Tuple = [0, 0, 0], dreh: THREE.Vector3Tuple | THREE.Quaternion = [0, 0, 0], mass: THREE.Vector3Tuple = [1, 1, 1]): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  const q = dreh instanceof THREE.Quaternion ? dreh : new THREE.Quaternion().setFromEuler(new THREE.Euler(...dreh));
  out.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), q, new THREE.Vector3(...mass)));
  const c = new THREE.Color(farbe);
  const n = out.getAttribute('position').count;
  const farben = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) farben.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return out;
}

const eins = (teile: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(teile)!;
  teile.forEach((t) => t.dispose());
  return g;
};

const kegel = (r: number, h: number, n = 6) => new THREE.ConeGeometry(r, h, n);
const kugel = (r: number) => new THREE.SphereGeometry(r, 8, 6);
const walze = (r: number, h: number, n = 16) => new THREE.CylinderGeometry(r, r, h, n);
const quader = (b: number, h: number, t: number) => new THREE.BoxGeometry(b, h, t);

const yAt = (hill: HillSpec, x: number, z: number) => BOARD_TOP + hillHeight(hill, Math.hypot(x, z));

/** Neigung des Hangs an `(x, z)`, als Drehung eines flach liegenden Teils. */
function hang(hill: HillSpec, x: number, z: number): THREE.Quaternion {
  const e = 0.004;
  const dx = yAt(hill, x + e, z) - yAt(hill, x - e, z);
  const dz = yAt(hill, x, z + e) - yAt(hill, x, z - e);
  return new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(-dx / (2 * e), 1, -dz / (2 * e)).normalize());
}

/** Wiese und Berg als Drehkörper mit Erdkante; Grün mit Flecken, zur Kuppe heller. */
function gelaende(hill: HillSpec, rand: number): THREE.BufferGeometry {
  const ecken = 120;
  const ringe: [number, number][] = [];
  for (let i = 0; i <= 44; i += 1) {
    const r = (rand * i) / 44;
    ringe.push([r, BOARD_TOP + hillHeight(hill, r)]);
  }
  ringe.push([rand + 0.008, BOARD_TOP - 0.004], [rand + 0.022, 0.002], [rand + 0.03, 0]);
  const pos: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  const dunkel = new THREE.Color('#5c9138');
  const mitte = new THREE.Color('#77ad45');
  const hell = new THREE.Color('#9cc459');
  const erde = new THREE.Color('#8a5c34');
  const tief = new THREE.Color('#5d3c22');
  const c = new THREE.Color();
  ringe.forEach(([r, y], k) => {
    for (let i = 0; i < ecken; i += 1) {
      const w = (i / ecken) * Math.PI * 2;
      const welle = k > 44 ? 1 + 0.018 * Math.sin(w * 11) + 0.012 * Math.sin(w * 23) : 1;
      const [x, z] = [Math.cos(w) * r * welle, Math.sin(w) * r * welle];
      pos.push(x, y, z);
      if (k > 44) c.copy(erde).lerp(tief, (k - 45) / 2);
      else {
        const hoch = Math.max(0, Math.min(1, (y - BOARD_TOP) / (hill.height || 1)));
        const fleck = 0.5 + 0.25 * Math.sin(x * 61 + Math.sin(z * 47) * 2) + 0.25 * Math.sin(z * 83 - x * 31);
        c.copy(dunkel).lerp(mitte, Math.min(1, hoch * 1.1 + fleck * 0.45)).lerp(hell, hoch * hoch * 0.9 + Math.max(0, fleck - 0.72));
      }
      farbe.push(c.r, c.g, c.b);
    }
  });
  for (let k = 0; k + 1 < ringe.length; k += 1)
    for (let i = 0; i < ecken; i += 1) {
      const a = k * ecken + i;
      const b = k * ecken + ((i + 1) % ecken);
      if (k > 0) index.push(a, b, b + ecken);
      index.push(a, b + ecken, a + ecken);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const flach = g.toNonIndexed();
  g.dispose();
  return flach;
}

/** Erdweg als Band auf dem Hang. */
function weg(hill: HillSpec, punkte: readonly P[], breite: number, hebung: number, farbe: string): THREE.BufferGeometry {
  const kurve = new THREE.CatmullRomCurve3(punkte.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const pos: number[] = [];
  const n = 420;
  let vorher: THREE.Vector3Tuple[] | null = null;
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const p = kurve.getPoint(u);
    const t = kurve.getTangent(u);
    const b = (breite / 2) * (1 + 0.1 * Math.sin(u * 190) + 0.07 * Math.sin(u * 437));
    const q: THREE.Vector3Tuple[] = [-1, 1].map((s) => {
      const [x, z] = [p.x - t.z * s * b, p.z + t.x * s * b];
      return [x, yAt(hill, x, z) + hebung, z];
    });
    if (vorher) pos.push(...vorher[0]!, ...vorher[1]!, ...q[0]!, ...vorher[1]!, ...q[1]!, ...q[0]!);
    vorher = q;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const c = new THREE.Color(farbe);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}

/** Abstand eines Punkts zum Streckenzug. */
function abstand(punkte: readonly P[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < punkte.length; i += 1) {
    const [ax, az] = punkte[i]!;
    const [bx, bz] = punkte[i + 1]!;
    const [dx, dz] = [bx - ax, bz - az];
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return best;
}

/** Gemüse im Beet: Rübe, Möhre oder Salat. */
function pflanze(art: number, x: number, y: number, z: number, k: number, dreh: number): THREE.BufferGeometry[] {
  if (art === 2) return [teil(new THREE.IcosahedronGeometry(0.01 * k, 0), '#9ccc65', [x, y + 0.006, z], [0, dreh, 0], [1, 0.75, 1]), teil(new THREE.IcosahedronGeometry(0.013 * k, 0), '#6a9e3f', [x, y + 0.002, z], [0, dreh * 2, 0], [1, 0.4, 1])];
  return [
    art === 1 ? teil(kegel(0.0055 * k, 0.012 * k, 7), '#f08a24', [x, y + 0.004, z], [Math.PI, 0, 0]) : teil(kugel(0.0065 * k), '#a4508b', [x, y + 0.002, z], [0, 0, 0], [1, 0.8, 1]),
    ...[0, 1, 2].map((i) => {
      const w = dreh + (i * Math.PI * 2) / 3;
      return teil(kegel(0.0045 * k, 0.022 * k, 4), i ? '#3f8f34' : '#55a83c', [x + Math.cos(w) * 0.004 * k, y + 0.015 * k, z + Math.sin(w) * 0.004 * k], [Math.sin(w) * 0.5, 0, -Math.cos(w) * 0.5]);
    }),
  ];
}

interface Lage {
  rand: number;
  punkte: readonly P[];
}

/** Bewuchs, Steine, Zaun, Tor und Trittsteine. */
function schmuck(hill: HillSpec, { rand, punkte }: Lage): THREE.BufferGeometry {
  const zufall = wuerfel(2577);
  const bahn = hill.path.map((i) => punkte[i]!);
  const frei = (x: number, z: number, luft: number) => abstand(bahn, x, z) > luft && (!hill.turnip || Math.hypot(x - hill.turnip.at[0], z - hill.turnip.at[1]) > 0.095);
  const out: THREE.BufferGeometry[] = [weg(hill, bahn, 0.05, 0.0012, '#b98a55'), weg(hill, bahn, 0.03, 0.002, '#cfa56c')];

  // Beetreihen auf dem Hang: in Ringen zwischen den Windungen des Wegs.
  for (let r = hill.top * 0.9; r < hill.foot; r += 0.031) {
    const n = Math.floor((r * Math.PI * 2) / 0.034);
    for (let i = 0; i < n; i += 1) {
      const w = (i / n) * Math.PI * 2 + r * 40;
      const [x, z] = [Math.cos(w) * r, Math.sin(w) * r];
      if (!frei(x, z, 0.046) || Math.sin(w * 3 + r * 25) < -0.25) continue;
      const y = yAt(hill, x, z);
      const art = Math.floor(((w % (Math.PI * 2)) / (Math.PI * 2)) * 7) % 3;
      out.push(teil(walze(0.011, 0.004, 7), '#7a5030', [x, y, z], hang(hill, x, z)), ...pflanze(art, x, y, z, 0.8 + zufall() * 0.45, zufall() * 7));
    }
  }
  // Grasbüschel und Blumen.
  const bluete = ['#ffffff', '#ffd84a', '#f48fb1', '#e0503f', '#8fb8ff'];
  for (let i = 0; i < 520; i += 1) {
    const r = Math.sqrt(zufall()) * (rand - 0.008);
    const w = zufall() * Math.PI * 2;
    const [x, z] = [Math.cos(w) * r, Math.sin(w) * r];
    if (!frei(x, z, 0.036)) continue;
    const y = yAt(hill, x, z);
    if (i % 4) out.push(teil(kegel(0.0028, 0.012 + zufall() * 0.008, 4), i % 3 ? '#6aa93c' : '#86bd4c', [x, y + 0.005, z], [(zufall() - 0.5) * 0.6, 0, (zufall() - 0.5) * 0.6]));
    else {
      const farbe = bluete[Math.floor(zufall() * bluete.length)]!;
      out.push(teil(walze(0.0009, 0.012, 4), '#3f8f34', [x, y + 0.006, z]), teil(kugel(0.0045), farbe, [x, y + 0.013, z], [0, 0, 0], [1, 0.55, 1]), teil(kugel(0.0018), '#ffb300', [x, y + 0.0152, z]));
    }
  }
  // Steinkranz an der Erdkante.
  for (let i = 0; i < 74; i += 1) {
    const w = (i / 74) * Math.PI * 2 + zufall() * 0.04;
    const r = rand + 0.012 + zufall() * 0.006;
    out.push(teil(new THREE.DodecahedronGeometry(0.01 + zufall() * 0.007), i % 3 ? '#a9a296' : '#8d877d', [Math.cos(w) * r, 0.008, Math.sin(w) * r], [zufall() * 3, zufall() * 3, 0], [1, 0.72, 1]));
  }
  // Lattenzaun um die hintere Hälfte der Wiese.
  const pfosten = 34;
  for (let i = 0; i <= pfosten; i += 1) {
    const w = Math.PI * (1.02 + (i / pfosten) * 0.96);
    const r = rand - 0.012;
    const [x, z] = [Math.cos(w) * r, Math.sin(w) * r];
    const y = yAt(hill, x, z);
    out.push(teil(quader(0.007, 0.036, 0.007), '#8a5a33', [x, y + 0.018, z], [0, -w, 0]), teil(kegel(0.0062, 0.009, 4), '#a9743f', [x, y + 0.04, z], [0, Math.PI / 4 - w, 0]));
    if (i < pfosten) {
      const m = w + (Math.PI * 0.96) / pfosten / 2;
      for (const h of [0.014, 0.028]) out.push(teil(quader(0.004, 0.005, (r * Math.PI * 0.96) / pfosten), '#b8864f', [Math.cos(m) * r, y + h, Math.sin(m) * r], [0, -m, 0]));
    }
  }
  // Büsche mit Beeren, Kohlköpfe und eine Schubkarre auf der Wiese.
  for (const [w, k] of [[3.5, 1], [3.75, 0.7], [5.85, 1.1], [6.1, 0.8], [2.75, 0.8], [0.35, 0.9]] as const) {
    const [x, z] = [Math.cos(w) * (rand - 0.035), Math.sin(w) * (rand - 0.035)];
    for (const [dx, dz, s] of [[0, 0, 0.026], [0.022, 0.006, 0.019], [-0.019, 0.01, 0.017]] as const) out.push(teil(new THREE.IcosahedronGeometry(s * k, 1), s > 0.02 ? '#3f7f2f' : '#579a3b', [x + dx * k, BOARD_TOP + s * k * 0.7, z + dz * k]));
    for (let i = 0; i < 5; i += 1) out.push(teil(kugel(0.0035), '#d23b4e', [x + (zufall() - 0.5) * 0.05 * k, BOARD_TOP + (0.024 + zufall() * 0.014) * k, z + 0.014 * k + zufall() * 0.008]));
  }
  for (let i = 0; i < 5; i += 1) {
    const w = 2.78 + i * 0.085;
    const [x, z] = [Math.cos(w) * (rand - 0.036), Math.sin(w) * (rand - 0.036)];
    out.push(teil(new THREE.IcosahedronGeometry(0.015, 1), '#8fc06a', [x, BOARD_TOP + 0.009, z], [0, i, 0], [1, 0.8, 1]), teil(new THREE.IcosahedronGeometry(0.019, 0), '#5f9a45', [x, BOARD_TOP + 0.003, z], [0, i * 2, 0], [1, 0.35, 1]));
  }
  // Schubkarre mit Ernte rechts, Vogelscheuche links hinten, Gießkanne rechts hinten.
  const [kx, kz] = [0.385, 0.07];
  out.push(
    teil(quader(0.06, 0.025, 0.045), '#b5483a', [kx, BOARD_TOP + 0.028, kz], [0, -0.6, 0]),
    teil(walze(0.015, 0.008, 12), '#4a3524', [kx + 0.036, BOARD_TOP + 0.015, kz + 0.025], [Math.PI / 2, 0, -0.6]),
    ...[-1, 1].map((s) => teil(quader(0.05, 0.004, 0.004), '#8a5a33', [kx - 0.044 + s * 0.01, BOARD_TOP + 0.026, kz - 0.03 + s * 0.015], [0, -0.6, 0])),
    ...[[-0.014, 0], [0.006, 0.008], [0.012, -0.01]].map(([dx, dz]) => teil(kugel(0.012), '#a4508b', [kx + dx!, BOARD_TOP + 0.045, kz + dz!])),
  );
  const [sx, sz] = [-0.33, -0.2];
  const sy = yAt(hill, sx, sz);
  out.push(
    teil(walze(0.005, 0.09, 7), '#8a5a33', [sx, sy + 0.045, sz]),
    teil(quader(0.085, 0.007, 0.007), '#8a5a33', [sx, sy + 0.07, sz]),
    teil(kegel(0.026, 0.05, 8), '#3b73c4', [sx, sy + 0.055, sz]),
    teil(kugel(0.017), '#f0dfb6', [sx, sy + 0.095, sz]),
    teil(walze(0.027, 0.003, 14), '#c9a227', [sx, sy + 0.108, sz]),
    teil(kegel(0.016, 0.022, 12), '#c9a227', [sx, sy + 0.12, sz]),
    ...[-0.006, 0.006].map((x) => teil(kugel(0.0025), '#2b1b10', [sx + x, sy + 0.097, sz + 0.016])),
    ...[-0.044, 0.044].map((x) => teil(kegel(0.007, 0.02, 5), '#e0b02e', [sx + x, sy + 0.07, sz], [0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2])),
  );
  const [gx, gz] = [0.32, -0.23];
  const gy = yAt(hill, gx, gz);
  out.push(
    teil(walze(0.022, 0.036, 14), '#7fa7b8', [gx, gy + 0.019, gz]),
    teil(walze(0.005, 0.045, 8), '#7fa7b8', [gx - 0.032, gy + 0.03, gz], [0, 0, 0.9]),
    teil(walze(0.009, 0.005, 10), '#6a8f9e', [gx - 0.05, gy + 0.044, gz], [0, 0, 0.9]),
    teil(new THREE.TorusGeometry(0.018, 0.004, 6, 14, Math.PI), '#6a8f9e', [gx + 0.004, gy + 0.037, gz]),
  );
  // Trittsteine: heller Rand auf dunkler Unterseite, dem Hang folgend.
  const klappen = new Set(hill.doors?.map((d) => d.at));
  for (const i of hill.path.slice(1, -1)) {
    if (klappen.has(i)) continue;
    const [x, z] = punkte[i]!;
    const q = hang(hill, x, z);
    const y = yAt(hill, x, z);
    out.push(teil(walze(0.03, 0.006, 18), '#9d7a4e', [x, y + 0.001, z], q), teil(walze(0.025, 0.008, 18), '#f0dfb6', [x, y + 0.0015, z], q));
  }
  // Erdhügel des Maulwurfs (neben dem Feld, damit ein Hase darauf Platz behält) und Zaunpfähle.
  const neben = (i: number, d: number): P => {
    const [x, z] = punkte[i]!;
    const r = Math.hypot(x, z) || 1;
    return [x + (x / r) * d, z + (z / r) * d];
  };
  for (const { at, size } of hill.mounds ?? []) {
    const k = size * 1.3;
    const [x, z] = neben(at, 0);
    const y = yAt(hill, x, z);
    out.push(teil(kegel(0.036 * k, 0.032 * k, 11), '#6b4a2f', [x, y + 0.016 * k, z]), teil(kugel(0.01 * k), '#2b1b10', [x, y + 0.031 * k, z], [0, 0, 0], [1, 0.5, 1]));
    // Aus dem frischen Hügel schaut der Maulwurf heraus.
    if (size >= 1)
      out.push(
        teil(kugel(0.019), '#4a3a42', [x, y + 0.044, z], [0, 0, 0], [1, 1.15, 1]),
        teil(kugel(0.0065), '#f29ca0', [x, y + 0.046, z + 0.019]),
        ...[-0.007, 0.007].map((dx) => teil(kugel(0.003), '#120a06', [x + dx, y + 0.056, z + 0.015])),
        ...[-0.019, 0.019].map((dx) => teil(kugel(0.007), '#f2b8a8', [x + dx, y + 0.035, z + 0.018], [0, 0, 0], [1, 0.55, 1])),
      );
    for (let i = 0; i < 7; i += 1) out.push(teil(new THREE.DodecahedronGeometry(0.006 * k), '#8a6238', [x + Math.cos(i) * 0.038 * k, y + 0.004, z + Math.sin(i) * 0.038 * k]));
  }
  for (const at of hill.posts ?? []) {
    const [x, z] = neben(at, 0.036);
    const y = yAt(hill, x, z);
    out.push(teil(walze(0.006, 0.05, 8), '#8a5a33', [x, y + 0.025, z]), teil(kegel(0.009, 0.014, 8), '#c9433a', [x, y + 0.056, z]));
  }
  return eins(out);
}

/** Riesenrübe mit Blattschopf; die hellen Streifen zeigen die Drehung. */
function ruebe(): THREE.BufferGeometry {
  const linie = (pkt: number[][]) => pkt.map(([r, h]) => new THREE.Vector2(r, h));
  const unten = linie([[0, 0], [0.018, 0.006], [0.043, 0.027], [0.054, 0.052]]);
  const oben = linie([[0.054, 0.052], [0.049, 0.075], [0.03, 0.091], [0, 0.095]]);
  const blaetter = Array.from({ length: 9 }, (_, i) => {
    const w = (i / 9) * Math.PI * 2;
    const neig = i % 2 ? 0.65 : 0.3;
    const lang = i % 2 ? 0.07 : 0.088;
    return teil(kugel(0.5), i % 3 ? '#4c9a38' : '#66b447', [Math.cos(w) * Math.sin(neig) * lang * 0.5, 0.09 + Math.cos(neig) * lang * 0.48, Math.sin(w) * Math.sin(neig) * lang * 0.5], new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(Math.cos(w) * Math.sin(neig), Math.cos(neig), Math.sin(w) * Math.sin(neig))), [0.028, lang, 0.01]);
  });
  const rillen = [0, 1, 2, 3].map((i) => {
    const w = (i * Math.PI) / 2 + 0.4;
    return teil(kugel(0.5), '#f6e6ee', [Math.cos(w) * 0.052, 0.062, Math.sin(w) * 0.052], [0, -w, 0], [0.005, 0.03, 0.009]);
  });
  const g = eins([teil(new THREE.LatheGeometry(unten, 28), '#f4ebdc'), teil(new THREE.LatheGeometry(oben, 28), '#a4508b'), ...blaetter, ...rillen]);
  return g.scale(1.15, 1.15, 1.15);
}

/** Klappe über einem Loch: dunkle Grube mit Erdrand, Deckel mit Scharnier hinten (zur Kuppe). */
function Klappe({ hill, at, offen, stoff }: { hill: HillSpec; at: P; offen: boolean; stoff: THREE.Material }) {
  const formen = useMemo(
    () => ({
      grube: eins([
        teil(walze(0.028, 0.003, 20), '#1b0f07', [0, 0.002, 0]),
        teil(new THREE.TorusGeometry(0.03, 0.0055, 6, 22), '#7a5030', [0, 0.003, 0], [Math.PI / 2, 0, 0]),
      ]),
      // Ursprung im Scharnier, der Deckel reicht nach vorn (+z).
      deckel: eins([
        teil(walze(0.028, 0.005, 20), '#c08a4c', [0, 0, 0.028]),
        ...[-0.01, 0.01].map((x) => teil(quader(0.0025, 0.0012, 0.048), '#8a5a2e', [x, 0.0028, 0.028])),
        teil(quader(0.042, 0.002, 0.007), '#6b4a2f', [0, 0.0032, 0.015]),
        teil(new THREE.TorusGeometry(0.005, 0.0015, 5, 10), '#4a3524', [0, 0.0035, 0.043], [Math.PI / 2, 0, 0]),
      ]),
    }),
    [],
  );
  useEffect(() => () => Object.values(formen).forEach((g) => g.dispose()), [formen]);
  const scharnier = useRef<THREE.Group>(null);
  const winkel = useRef(offen ? 1.9 : 0);
  useFrame((_, dt) => {
    const soll = offen ? 1.9 : 0;
    if (!scharnier.current || winkel.current === soll) return;
    winkel.current += (soll - winkel.current) * Math.min(1, dt * 6);
    if (Math.abs(soll - winkel.current) < 0.005) winkel.current = soll;
    scharnier.current.rotation.x = -winkel.current;
  });
  const [x, z] = at;
  const q = useMemo(() => hang(hill, x, z).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(x, z))), [hill, x, z]);
  return (
    <group position={[x, yAt(hill, x, z), z]} quaternion={q}>
      <mesh geometry={formen.grube} material={stoff} />
      <group ref={scharnier} position={[0, 0.006, -0.028]} rotation={[-winkel.current, 0, 0]}>
        <mesh geometry={formen.deckel} material={stoff} />
      </group>
    </group>
  );
}

function Ruebe({ hill, stoff }: { hill: HillSpec; stoff: THREE.Material }) {
  const form = useMemo(ruebe, []);
  useEffect(() => () => form.dispose(), [form]);
  const { at, turned } = hill.turnip!;
  const soll = (turned * Math.PI) / 6;
  const ref = useRef<THREE.Mesh>(null);
  const start = useRef(soll);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m || m.rotation.y === soll) return;
    m.rotation.y += (soll - m.rotation.y) * Math.min(1, dt * 2.5);
    if (Math.abs(soll - m.rotation.y) < 0.002) m.rotation.y = soll;
  });
  return <mesh ref={ref} geometry={form} material={stoff} position={[at[0], yAt(hill, at[0], at[1]) - 0.004, at[1]]} rotation-y={start.current} />;
}

export function HillBoard({ zone }: { zone: PointsZone }) {
  const hill = zone.hill!;
  const rand = zone.plate[0] / 2;
  // Die Tischbeschreibung ist nach jedem Zug neu; das große Netz nur bauen, wenn sich etwas Festes ändert.
  const fest = JSON.stringify([zone.points, rand, hill.foot, hill.top, hill.height, hill.path, hill.doors?.map((d) => d.at), hill.mounds, hill.posts, hill.turnip?.at]);
  const land = useMemo(
    () => eins([gelaende(hill, rand), schmuck(hill, { rand, punkte: zone.points })]),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fest` fasst alle Eingaben zusammen
    [fest],
  );
  useEffect(() => () => land.dispose(), [land]);
  const stoff = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), []);
  useEffect(() => () => stoff.dispose(), [stoff]);
  return (
    <group>
      <mesh geometry={land} material={stoff} receiveShadow />
      {hill.doors?.map((d) => (
        <Klappe key={d.at} hill={hill} at={zone.points[d.at]!} offen={d.open} stoff={stoff} />
      ))}
      {hill.turnip && <Ruebe hill={hill} stoff={stoff} />}
    </group>
  );
}
