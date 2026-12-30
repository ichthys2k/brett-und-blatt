/* Das Gestüt Marbach aus Code: Häuser, Mauern, Zäune, Allee und Brunnen in einem Netz, die Weidepferde in einem zweiten. */
import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Matrix4, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace } from 'three';
import { FELLE } from '../pferd/akte';
import { BAEUME, BRUNNEN, GESTUET, HAEUSER, HERDE, MARBACH, MAUERN, sockel, STANGEN, ZAEUNE, type Haus, type Strecke } from '../pferd/marbach';
import { netz, type Teil } from './netz';
import { pferdGeometrie } from './pferdModell';

const HOLZ = '#7a5230';
const BALKEN = '#4f3320';
const PUTZ = '#eee6d3';
const STEIN = '#b9b2a2';
const DACH = '#9c3b2e';
const TOR = '#2f5a3c';
const GLAS = '#3b4a5a';
const LAUB = '#4f7a35';
const KIES = '#b8ab90';
const SAND = '#cdb27a';
const WASSER = '#5b93a8';
const BRONZE = { fell: '#7b5a32', dunkel: '#5d4325', maehne: '#43301a', decke: '#7b5a32' };

type Boden = (x: number, z: number) => number;

/** Fläche, die dem Gelände folgt, knapp darüber. */
function flaeche(boden: Boden, x: number, z: number, w: number, d: number, farbe: string): Teil {
  const g = new PlaneGeometry(w, d, Math.ceil(w / 3), Math.ceil(d / 3));
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) p.setY(i, boden(x + p.getX(i), z + p.getZ(i)) + 0.07);
  g.computeVertexNormals();
  return [g, farbe, [x, 0, z]];
}

/** Ein Balken von `a` nach `b`. */
function balken(a: readonly [number, number, number], b: readonly [number, number, number], dicke: number, farbe: string): Teil {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const g = new BoxGeometry(dicke, dicke, Math.hypot(dx, dy, dz));
  g.applyMatrix4(new Matrix4().makeRotationX(-Math.atan2(dy, Math.hypot(dx, dz))));
  g.applyMatrix4(new Matrix4().makeRotationY(Math.atan2(dx, dz)));
  return [g, farbe, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]];
}

function zaun(boden: Boden, s: Strecke): Teil[] {
  const laenge = Math.hypot(s.bis[0] - s.von[0], s.bis[1] - s.von[1]);
  const n = Math.max(1, Math.round(laenge / 3));
  const punkte = Array.from({ length: n + 1 }, (_, i) => {
    const [x, z] = [s.von[0] + ((s.bis[0] - s.von[0]) * i) / n, s.von[1] + ((s.bis[1] - s.von[1]) * i) / n];
    return [x, boden(x, z), z] as const;
  });
  return punkte.flatMap(([x, y, z], i): Teil[] => {
    const pfosten: Teil = [new BoxGeometry(0.14, 1.2, 0.14), HOLZ, [x, y + 0.55, z]];
    const vor = punkte[i - 1];
    return vor ? [pfosten, ...[0.55, 0.95].map((h) => balken([vor[0], vor[1] + h, vor[2]], [x, y + h, z], 0.08, HOLZ))] : [pfosten];
  });
}

function mauer(boden: Boden, s: Strecke): Teil[] {
  const [x, z] = [(s.von[0] + s.bis[0]) / 2, (s.von[1] + s.bis[1]) / 2];
  const w = Math.abs(s.bis[0] - s.von[0]);
  const [tief, oben] = sockel(boden, x, z, w, 0.4);
  const h = oben - tief + 1.4;
  return [
    [new BoxGeometry(w, h, 0.4), PUTZ, [x, tief - 0.1 + h / 2, z]],
    [new BoxGeometry(w + 0.1, 0.16, 0.56), DACH, [x, tief + h, z]],
  ];
}

/** Satteldach als Prisma über `w` × `d`; der First läuft längs der längeren Seite. */
function dach(x: number, y: number, z: number, w: number, d: number, h: number): Teil {
  const laengsX = w >= d;
  const [lang, quer] = [laengsX ? w : d, laengsX ? d : w];
  const [l, q] = [lang / 2 + 0.4, quer / 2 + 0.6];
  const a = [-l, 0, -q];
  const b = [l, 0, -q];
  const c = [l, 0, q];
  const e = [-l, 0, q];
  const f = [-l, h, 0];
  const g = [l, h, 0];
  const dreiecke = [a, f, g, a, g, b, c, g, f, c, f, e, a, e, f, b, g, c].flat();
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(dreiecke), 3));
  geo.computeVertexNormals();
  return [geo, DACH, [x, y, z], [0, laengsX ? 0 : Math.PI / 2, 0]];
}

function haus(boden: Boden, h: Haus): Teil[] {
  const [tief, oben] = sockel(boden, h.x, h.z, h.w, h.d);
  const hoch = oben - tief + h.h;
  const teile: Teil[] = [
    [new BoxGeometry(h.w + 0.2, oben - tief + 0.9, h.d + 0.2), STEIN, [h.x, tief - 0.3 + (oben - tief + 0.9) / 2, h.z]],
    [new BoxGeometry(h.w, hoch, h.d), PUTZ, [h.x, tief + hoch / 2, h.z]],
    [new BoxGeometry(h.w + 0.12, 0.18, h.d + 0.12), BALKEN, [h.x, tief + hoch - 0.1, h.z]],
    dach(h.x, tief + hoch, h.z, h.w, h.d, h.dach),
  ];
  // Türen und Fenster reihum an der Hofseite.
  const quer = h.front === 'n' || h.front === 's';
  const lang = quer ? h.w : h.d;
  const aussen = h.front === 'n' || h.front === 'w' ? -1 : 1;
  const stelle = (entlang: number, y: number): [number, number, number] =>
    quer ? [h.x + entlang, y, h.z + aussen * (h.d / 2 + 0.03)] : [h.x + aussen * (h.w / 2 + 0.03), y, h.z + entlang];
  const platte = (entlang: number, y: number, breit: number, hochP: number, farbe: string): Teil => [new BoxGeometry(quer ? breit : 0.08, hochP, quer ? 0.08 : breit), farbe, stelle(entlang, y)];
  const n = Math.floor(lang / 4.2);
  for (let i = 0; i < n; i += 1) {
    const e = (i - (n - 1) / 2) * 4.2;
    if (h.art === 'halle') {
      if (i === Math.floor(n / 2)) teile.push(platte(e, oben + 1.8, 3.8, 3.6, TOR));
      else teile.push(platte(e, oben + 3.6, 2, 1.4, GLAS));
    } else if (i % 2 === 0) {
      teile.push(platte(e, oben + 1.2, 1.5, 2.4, TOR), platte(e, oben + 1.75, 1.6, 0.1, BALKEN), platte(e, oben + 2.55, 1.8, 0.16, BALKEN));
    } else teile.push(platte(e, oben + 1.8, 1, 0.9, GLAS), platte(e, oben + 2.35, 1.2, 0.12, BALKEN));
    if (h.art === 'haupt') teile.push(platte(e, oben + 4.2, 1.1, 1.3, GLAS), platte(e, oben + 4.95, 1.3, 0.12, BALKEN));
  }
  // Uhrgiebel am Haupthaus.
  if (h.art === 'haupt') {
    const zf = h.z + aussen * (h.d / 2 - 1.4);
    const y = tief + hoch;
    teile.push(
      [new BoxGeometry(6, 3, 3.2), PUTZ, [h.x, y + 1.5, zf]],
      dach(h.x, y + 3, zf, 3.2, 6, 2),
      [new CylinderGeometry(0.85, 0.85, 0.1, 20), BALKEN, [h.x, y + 1.7, zf + aussen * 1.64], [Math.PI / 2, 0, 0]],
      [new CylinderGeometry(0.72, 0.72, 0.12, 20), '#f7f2e2', [h.x, y + 1.7, zf + aussen * 1.66], [Math.PI / 2, 0, 0]],
      [new BoxGeometry(0.07, 0.55, 0.05), BALKEN, [h.x, y + 1.95, zf + aussen * 1.74]],
      [new BoxGeometry(0.4, 0.07, 0.05), BALKEN, [h.x + 0.17, y + 1.7, zf + aussen * 1.74]],
    );
  }
  return teile;
}

function baum(boden: Boden, x: number, z: number): Teil[] {
  const y = boden(x, z);
  return [
    [new CylinderGeometry(0.18, 0.28, 2.6, 8), BALKEN, [x, y + 1.3, z]],
    [new SphereGeometry(1.7, 10, 8), LAUB, [x, y + 3.7, z], undefined, [1, 1.15, 1]],
    [new SphereGeometry(1.1, 9, 7), '#5c8a3e', [x + 0.5, y + 4.8, z - 0.3]],
  ];
}

function hof(boden: Boden): Teil[] {
  const [mx, mz] = MARBACH;
  const b = boden(BRUNNEN.x, BRUNNEN.z);
  const [gx, gz] = GESTUET;
  const g = boden(gx - 3, gz);
  return [
    flaeche(boden, mx, mz + 1.5, 45, 33, KIES),
    flaeche(boden, mx, mz - 36, 5, 42, KIES),
    flaeche(boden, mx - 50, mz - 3, 23, 29, SAND),
    // Tor: zwei Pfeiler und der Balken für das Schild.
    ...[-4.2, 4.2].flatMap((dx): Teil[] => {
      const y = boden(mx + dx, mz - 15);
      return [
        [new BoxGeometry(0.8, 4, 0.8), STEIN, [mx + dx, y + 1.9, mz - 15]],
        [new ConeGeometry(0.6, 0.6, 4), DACH, [mx + dx, y + 4.2, mz - 15], [0, Math.PI / 4, 0]],
      ];
    }),
    // Stutenbrunnen.
    [new CylinderGeometry(BRUNNEN.r, BRUNNEN.r + 0.15, 0.9, 24, 1, true), STEIN, [BRUNNEN.x, b + 0.3, BRUNNEN.z]],
    [new CylinderGeometry(BRUNNEN.r - 0.1, BRUNNEN.r - 0.1, 0.1, 24), WASSER, [BRUNNEN.x, b + 0.55, BRUNNEN.z]],
    [new CylinderGeometry(0.9, 1.1, 1.8, 12), STEIN, [BRUNNEN.x, b + 0.9, BRUNNEN.z]],
    [new BoxGeometry(2.6, 0.25, 2.2), STEIN, [BRUNNEN.x, b + 1.9, BRUNNEN.z]],
    // Anbindebalken und Heu, wo das eigene Pferd wartet.
    ...[-1.6, 0, 1.6].map((dz): Teil => [new BoxGeometry(0.16, 1.1, 0.16), HOLZ, [gx - 3, g + 0.55, gz + dz]]),
    [new BoxGeometry(0.12, 0.12, 3.6), HOLZ, [gx - 3, g + 1.05, gz]],
    ...[-3.4, -4.6].map((dz): Teil => [new CylinderGeometry(0.55, 0.55, 0.9, 12), '#d8b95a', [gx - 3, g + 0.55, gz + dz], [0, 0, Math.PI / 2]]),
    // Cavaletti.
    ...STANGEN.flatMap(([x, z]): Teil[] => {
      const y = boden(x, z);
      return [
        [new BoxGeometry(2.6, 0.1, 0.1), '#e8e2d4', [x, y + 0.32, z]],
        [new BoxGeometry(0.8, 0.1, 0.12), '#b83a32', [x, y + 0.32, z + 0.02]],
        [new BoxGeometry(0.12, 0.4, 0.4), HOLZ, [x - 1.3, y + 0.2, z]],
        [new BoxGeometry(0.12, 0.4, 0.4), HOLZ, [x + 1.3, y + 0.2, z]],
      ];
    }),
  ];
}

/** Alle Weidepferde und die Bronzegruppe auf dem Brunnen als ein Netz. */
function herde(boden: Boden): BufferGeometry {
  const sockelY = boden(BRUNNEN.x, BRUNNEN.z) + 2;
  const tiere = [
    ...HERDE.map((p) => {
      const fell = FELLE.find((f) => f.name === p.fell)!;
      return { farben: { ...fell, decke: fell.fell }, x: p.x, y: boden(p.x, p.z), z: p.z, yaw: p.yaw, s: p.s };
    }),
    { farben: BRONZE, x: BRUNNEN.x - 0.3, y: sockelY, z: BRUNNEN.z, yaw: Math.PI, s: 0.95 },
    { farben: BRONZE, x: BRUNNEN.x + 0.75, y: sockelY, z: BRUNNEN.z - 0.3, yaw: Math.PI - 0.4, s: 0.55 },
  ];
  const netze = tiere.map((t) => pferdGeometrie(t.farben).applyMatrix4(new Matrix4().makeRotationY(t.yaw)).scale(t.s, t.s, t.s).translate(t.x, t.y, t.z));
  const out = new BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const felder = netze.map((n) => n.getAttribute(name).array as Float32Array);
    const alle = new Float32Array(felder.reduce((s, f) => s + f.length, 0));
    felder.reduce((ab, f) => (alle.set(f, ab), ab + f.length), 0);
    out.setAttribute(name, new BufferAttribute(alle, 3));
  }
  for (const n of netze) n.dispose();
  return out;
}

function schildBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4ecd6';
  g.fillRect(0, 0, 512, 80);
  g.fillStyle = '#4f3320';
  g.font = 'bold 48px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Gestüt Marbach', 256, 42);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function Gestuet({ boden }: { boden: Boden }) {
  const bau = useMemo(
    () => netz([...HAEUSER.flatMap((h) => haus(boden, h)), ...MAUERN.flatMap((s) => mauer(boden, s)), ...ZAEUNE.flatMap((s) => zaun(boden, s)), ...BAEUME.flatMap(([x, z]) => baum(boden, x, z)), ...hof(boden)]),
    [boden],
  );
  const tiere = useMemo(() => herde(boden), [boden]);
  const bild = useMemo(schildBild, []);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: 2 }), []);
  useEffect(() => () => bau.dispose(), [bau]);
  useEffect(() => () => tiere.dispose(), [tiere]);
  useEffect(
    () => () => {
      material.dispose();
      bild.dispose();
    },
    [material, bild],
  );
  const [mx, mz] = MARBACH;
  const torY = boden(mx, mz - 15) + 4.2;
  return (
    <>
      <mesh geometry={bau} material={material} />
      <mesh geometry={tiere} material={material} />
      {/* Das Schild über dem Tor, von beiden Seiten lesbar. */}
      {[0, Math.PI].map((yaw) => (
        <mesh key={yaw} position={[mx, torY, mz - 15 + (yaw === 0 ? 0.06 : -0.06)]} rotation={[0, yaw, 0]}>
          <planeGeometry args={[7.6, 1.2]} />
          <meshStandardMaterial map={bild} roughness={0.8} />
        </mesh>
      ))}
    </>
  );
}
