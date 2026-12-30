/* Die festen Dinge an der Stocherkahnstrecke: Steg, vertäute Kähne, Brückenpfeiler, Neckarfront, Turm und Platanen. */
import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, MeshStandardMaterial, SphereGeometry } from 'three';
import { WASSER_Y } from '../relief';
import { PFEILER, STEG } from '../stocherkahn/strecke';
import { FRONT_HAEUSER, FRONT_X0, FRONT_X1, INSEL_LINIE, TURM_AM_NECKAR } from '../stocherkahn/ufer';
import type { Welt } from '../welt';
import { kahnGeo } from './kahnModell';
import { netz, type Teil } from './netz';

const STEIN = '#b9ac93';
const DACH = '#9c4a35';
const HOLZ = '#7a4a24';

function stegTeile(welt: Welt): Teil[] {
  const teile: Teil[] = [];
  for (let x = STEG.x0; x < STEG.x1; x += 0.42) teile.push([new BoxGeometry(0.38, 0.09, STEG.breit), '#a87a4a', [x + 0.2, STEG.oben - 0.05, STEG.z]]);
  for (const x of [STEG.x0 + 0.1, STEG.x0 + 2.4, STEG.x0 + 4.8]) {
    for (const s of [-1, 1]) teile.push([new CylinderGeometry(0.11, 0.13, 3.4, 8), HOLZ, [x, STEG.oben - 1.45, STEG.z + s * (STEG.breit / 2)]]);
  }
  // Uferring fürs Stahlseil und ein Schild.
  const y = welt.relief.y(STEG.x1, STEG.z + 2);
  teile.push([new CylinderGeometry(0.07, 0.07, 1.9, 6), HOLZ, [STEG.x1, y + 0.95, STEG.z + 1.7]]);
  teile.push([new BoxGeometry(0.1, 0.55, 1.5), '#e8d9b0', [STEG.x1, y + 1.75, STEG.z + 1.7]]);
  teile.push([new BoxGeometry(0.12, 0.09, 1.0), '#2b5d76', [STEG.x1, y + 1.85, STEG.z + 1.7]]);
  teile.push([new BoxGeometry(0.12, 0.09, 0.7), '#2b5d76', [STEG.x1, y + 1.65, STEG.z + 1.7]]);
  return teile;
}

/** Steinpfeiler unter der Neckarbrücke, mit Spitze gegen die Strömung. */
function pfeilerTeile(): Teil[] {
  return PFEILER.flatMap(([x, z]): Teil[] => [
    [new BoxGeometry(1.1, 4.9, 5.6), STEIN, [x, -0.45, z]],
    [new CylinderGeometry(0.78, 0.78, 3.2, 4), STEIN, [x, -1.1, z - 2.8]],
    [new CylinderGeometry(0.78, 0.78, 3.2, 4), STEIN, [x, -1.1, z + 2.8]],
    [new BoxGeometry(1.4, 0.3, 6), '#cfc3a8', [x, 1.95, z]],
  ]);
}

function hausTeile(welt: Welt): Teil[] {
  const tiefe = FRONT_X1 - FRONT_X0;
  const mitte = (FRONT_X0 + FRONT_X1) / 2;
  const teile: Teil[] = [];
  FRONT_HAEUSER.forEach((h, i) => {
    const unten = Math.min(-1, welt.relief.y(FRONT_X0, h.z) - 0.4);
    teile.push([new BoxGeometry(tiefe, h.hoch - unten, h.breit - 0.08), h.farbe, [mitte, (h.hoch + unten) / 2, h.z]]);
    // Steinsockel und Giebeldach (Giebel zum Wasser).
    teile.push([new BoxGeometry(tiefe + 0.3, 1.1 - unten, h.breit), STEIN, [mitte, (1.1 + unten) / 2, h.z]]);
    const dach = new CylinderGeometry(1, 1, tiefe + 0.5, 3, 1).rotateX(Math.PI).rotateZ(Math.PI / 2);
    teile.push([dach, i % 3 === 1 ? '#6e4a3a' : DACH, [mitte, h.hoch + 0.55, h.z], [0, 0, 0], [1, 1.15, h.breit / 1.73]]);
    for (let y = 2.1; y < h.hoch - 0.7; y += 1.65) {
      for (const q of [-0.7, 0.7]) {
        teile.push([new BoxGeometry(0.08, 0.95, 0.66), '#f6f1e2', [FRONT_X0 - 0.03, y, h.z + q]]);
        teile.push([new BoxGeometry(0.09, 0.8, 0.5), '#3b4a5a', [FRONT_X0 - 0.05, y, h.z + q]]);
        if ((i + Math.round(y)) % 2 === 0) teile.push([new BoxGeometry(0.34, 0.16, 0.6), '#4f7a3c', [FRONT_X0 - 0.2, y - 0.55, h.z + q]], [new SphereGeometry(0.13, 6, 4), '#d6455a', [FRONT_X0 - 0.25, y - 0.45, h.z + q]]);
      }
    }
  });
  return teile;
}

function turmTeile(): Teil[] {
  const { x, z, r, hoch } = TURM_AM_NECKAR;
  const teile: Teil[] = [
    [new CylinderGeometry(r + 0.15, r + 0.25, 3, 16), STEIN, [x, -0.4, z]],
    [new CylinderGeometry(r, r, hoch - 1, 16), '#e8b640', [x, (hoch + 1) / 2, z]],
    [new CylinderGeometry(r + 0.12, r + 0.12, 0.2, 16), '#f3e6c0', [x, 4.4, z]],
    [new ConeGeometry(r + 0.45, 3.4, 16), '#5d4a44', [x, hoch + 1.7, z]],
    [new SphereGeometry(0.2, 8, 6), '#d9b13b', [x, hoch + 3.55, z]],
  ];
  for (const y of [2.6, 5.9]) {
    for (let a = 0; a < 5; a += 1) {
      // Fenster auf der Wasserseite.
      const w = Math.PI * (1.1 + a * 0.2);
      const p = [x + Math.cos(w) * r, y, z + Math.sin(w) * r] as const;
      teile.push([new BoxGeometry(0.1, 1.15, 0.72), '#f6f1e2', p, [0, -w, 0]], [new BoxGeometry(0.14, 0.95, 0.54), '#3b4a5a', p, [0, -w, 0]]);
    }
  }
  return teile;
}

/** Platanen (gefleckter Stamm, breite Krone) auf der Insel und zwei Weiden am Wasser. */
function baumTeile(welt: Welt): Teil[] {
  const teile: Teil[] = [];
  let rest = 0;
  for (let i = 1; i < INSEL_LINIE.length; i += 1) {
    const [a, b] = [INSEL_LINIE[i - 1]!, INSEL_LINIE[i]!];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: [number, number] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    for (let d = rest; d < len; d += 9) {
      for (const seite of [-2.6, 2.6]) {
        const x = a[0] + ((b[0] - a[0]) * d) / len + n[0] * seite;
        const z = a[1] + ((b[1] - a[1]) * d) / len + n[1] * seite;
        const y = welt.relief.y(x, z);
        if (y < WASSER_Y + 0.5) continue;
        const h = 4.2 + ((Math.abs(Math.round(x * 7 + z * 3)) % 10) / 10) * 1.4;
        teile.push([new CylinderGeometry(0.22, 0.34, h, 7), '#b7b49a', [x, y + h / 2, z]], [new CylinderGeometry(0.3, 0.3, 0.6, 7), '#8f8a6c', [x, y + h * 0.35, z]]);
        for (const [dx, dy, dz, r, farbe] of [[0, 0.9, 0, 2.3, '#5f8f43'], [1.3, 0.2, 0.5, 1.5, '#6ea24b'], [-1.2, 0.3, -0.6, 1.6, '#56833d']] as const) {
          teile.push([new SphereGeometry(r, 8, 6), farbe, [x + dx, y + h + dy, z + dz], [0, 0, 0], [1, 0.75, 1]]);
        }
      }
    }
    rest = (rest - len) % 9;
    if (rest < 0) rest += 9;
  }
  for (const [x, z] of [[-1124, -860.5], [-1127, -908]] as const) {
    const y = welt.relief.y(x, z);
    teile.push([new CylinderGeometry(0.2, 0.3, 2.6, 7), '#6d5a3c', [x, y + 1.3, z]], [new SphereGeometry(1.7, 9, 7), '#9bbd55', [x - 0.3, y + 3, z]]);
    for (let a = 0; a < 9; a += 1) {
      const w = (a / 9) * Math.PI * 2;
      teile.push([new ConeGeometry(0.28, 2.4, 5), '#8fb34c', [x - 0.3 + Math.cos(w) * 1.6, y + 1.9, z + Math.sin(w) * 1.6], [Math.PI, 0, 0]]);
    }
  }
  return teile;
}

/** Zwei Kähne liegen mit Kette am Steg. */
const VERTAEUT: readonly (readonly [number, number, number])[] = [[-1117.6, -809, Math.PI], [-1120.2, -809.3, 0]];

export function StocherUfer({ welt }: { welt: Welt }) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide }), []);
  const netze = useMemo(
    (): BufferGeometry[] => [netz([...stegTeile(welt), ...pfeilerTeile()]), netz(hausTeile(welt)), netz(turmTeile()), netz(baumTeile(welt))],
    [welt],
  );
  const kahn = useMemo(() => kahnGeo(true), []);
  useEffect(
    () => () => {
      netze.forEach((n) => n.dispose());
    },
    [netze],
  );
  useEffect(
    () => () => {
      kahn.dispose();
      material.dispose();
    },
    [kahn, material],
  );
  return (
    <>
      {netze.map((geometry, i) => (
        <mesh key={i} geometry={geometry} material={material} />
      ))}
      {VERTAEUT.map(([x, z, yaw], i) => (
        <mesh key={i} geometry={kahn} material={material} position={[x, WASSER_Y, z]} rotation={[0, yaw, 0]} />
      ))}
    </>
  );
}
