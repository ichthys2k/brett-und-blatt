import { useEffect, useMemo } from 'react';
import { BoxGeometry, CylinderGeometry, MeshStandardMaterial, SphereGeometry } from 'three';
import { standHoehe } from '../bruecke';
import type { Welt } from '../welt';
import { klotzFigur } from './figurenKloetze';
import { GeberFigur3D } from './GeberFigur3D';
import { netz, type Teil } from './netz';

/*
 * „Das Fest“ (#2452): was auf der Festwiese westlich vom Brunnen zu sehen ist, je nach Stand. Nur Zierde in **einem** Netz
 * (ein Zeichenaufruf), ohne Kollision und nirgends gespeichert. Wo Gebautes oder ein fester Körper steht, fehlt das Teil.
 */
export interface FestBild {
  buehne: boolean;
  schmuck: 'laternen' | 'kraenze' | null;
  /** Das Finale ist geschafft: Die Gäste sind da. */
  gefeiert: boolean;
}

/** Zwei Leinen quer über die Wiese, je vier Pfosten. */
const PFOSTEN: readonly (readonly [number, number])[][] = [14.5, 29].map((z) => [-23, -18, -13, -8].map((x) => [x, z] as const));
const FARBEN = ['#e8473f', '#f2b134', '#3f8f5a', '#3f7fb5', '#a05bb5'];
const BLUETEN = ['#f4f0e2', '#e8617f', '#f2b134', '#8d6fd1'];

/** Die Gäste am Tisch: nördlich vom Tisch nach Süden, südlich nach Norden. */
const GAESTE = [
  ['emmi', 'emmi', -11.2, 28.3, Math.PI / 2],
  ['maus', 'mimi', -9.8, 28.3, Math.PI / 2],
  ['dachs', 'dachs', -11.2, 30.8, -Math.PI / 2],
  ['ente', 'ente', -9.8, 30.8, -Math.PI / 2],
] as const;

const festHoehe = (welt: Welt, x: number, z: number) => standHoehe(welt.relief, x, z);
const festFrei = (welt: Welt, x: number, z: number) => !welt.kollision.blockedAt(x, z, 0.3, festHoehe(welt, x, z)) && !welt.relief.bearbeitet?.(x - 0.5, z - 0.5, x + 0.5, z + 0.5);

function teile(welt: Welt, bild: FestBild, klotz: boolean): Teil[] {
  const out: Teil[] = [];
  const hoehe = (x: number, z: number) => festHoehe(welt, x, z);
  const frei = (x: number, z: number) => festFrei(welt, x, z);
  const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number) => out.push([new BoxGeometry(w, h, d), farbe, [x, y, z]]);
  if (bild.buehne && frei(-15, 9)) {
    const y = hoehe(-15, 9);
    for (let i = 0; i < 8; i += 1) kiste(0.45, 0.14, 2.6, i % 2 ? '#a5713a' : '#8a5a2e', -16.6 + i * 0.46, y + 0.07, 9);
    for (const x of [-16.8, -13.2]) kiste(0.12, 2.1, 0.12, '#5a3517', x, y + 1.05, 7.7);
    kiste(3.7, 0.14, 0.14, '#5a3517', -15, y + 2.1, 7.7);
  }
  if (bild.schmuck) {
    const laternen = bild.schmuck === 'laternen';
    for (const reihe of PFOSTEN) {
      const stehen = reihe.filter(([x, z]) => frei(x, z));
      for (const [x, z] of stehen) {
        const y = hoehe(x, z);
        kiste(0.12, 3.8, 0.12, '#7a4a24', x, y + 1.9, z);
        if (!laternen) out.push([new CylinderGeometry(0.34, 0.34, 0.18, 10, 1, true), '#4a8a3a', [x, y + 3, z]], ...BLUETEN.map((c, i): Teil => [new SphereGeometry(0.11, 6, 5), c, [x + Math.cos((i * Math.PI) / 2) * 0.34, y + 3, z + Math.sin((i * Math.PI) / 2) * 0.34]]));
      }
      for (let i = 1; i < stehen.length; i += 1) {
        const [ax, az] = stehen[i - 1]!;
        const [bx] = stehen[i]!;
        const ya = hoehe(ax, az) + 3.75;
        kiste(bx - ax, 0.04, 0.04, laternen ? '#5a5048' : '#4a8a3a', (ax + bx) / 2, ya, az);
        for (let k = 1; k < 7; k += 1) {
          const x = ax + ((bx - ax) * k) / 7;
          if (laternen) {
            out.push([new SphereGeometry(0.2, 8, 6), FARBEN[k % FARBEN.length]!, [x, ya - 0.34, az], undefined, [1, 1.3, 1]]);
            kiste(0.03, 0.14, 0.03, '#3a2a1a', x, ya - 0.05, az);
            kiste(0.14, 0.05, 0.14, '#f2d67a', x, ya - 0.62, az);
          } else {
            out.push([new SphereGeometry(0.17, 6, 5), BLUETEN[k % BLUETEN.length]!, [x, ya - 0.12, az]]);
            kiste(0.3, 0.1, 0.1, '#4a8a3a', x + 0.14, ya - 0.04, az);
          }
        }
      }
    }
  }
  if (bild.gefeiert && frei(-10.5, 29.5)) {
    const y = hoehe(-10.5, 29.5);
    kiste(2.2, 0.1, 1, '#a5713a', -10.5, y + 0.8, 29.5);
    for (const dx of [-0.95, 0.95]) kiste(0.12, 0.8, 0.7, '#7a4a24', -10.5 + dx, y + 0.4, 29.5);
    for (let i = 0; i < 6; i += 1) out.push([new SphereGeometry(0.14, 6, 5), '#c9853a', [-11.35 + i * 0.34, y + 0.95, 29.5], undefined, [1, 0.6, 1]]);
    if (klotz) for (const [wer, , x, z, drehung] of GAESTE) if (frei(x, z)) out.push(...klotzFigur(wer, { x, y: hoehe(x, z), z }, drehung));
  }
  return out;
}

export function FestSchmuck({ welt, bild, vr }: { welt: Welt; bild: FestBild; vr: boolean }) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => material.dispose(), [material]);
  const { buehne, schmuck, gefeiert } = bild;
  const geo = useMemo(() => {
    const t = teile(welt, { buehne, schmuck, gefeiert }, vr);
    return t.length ? netz(t) : null;
  }, [welt, buehne, schmuck, gefeiert, vr]);
  useEffect(() => () => geo?.dispose(), [geo]);
  const gaeste = !vr && gefeiert && festFrei(welt, -10.5, 29.5) ? GAESTE.filter(([, , x, z]) => festFrei(welt, x, z)) : [];
  return (
    <>
      {geo && <mesh geometry={geo} material={material} />}
      {gaeste.map(([, wer, x, z, drehung]) => (
        <GeberFigur3D key={wer} wer={wer} x={x} y={festHoehe(welt, x, z)} z={z} drehung={drehung} />
      ))}
    </>
  );
}
