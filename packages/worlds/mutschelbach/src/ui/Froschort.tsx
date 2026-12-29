import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, CylinderGeometry, MeshStandardMaterial, Vector3, type Group } from 'three';
import { FROSCH_STATIONEN, TUEMPEL_ABSTAND, TUEMPEL_R, type FroschOrt, type FroschStation } from '../froschort';
import { klotzFigur } from './figurenKloetze';
import { GeberFigur3D } from './GeberFigur3D';
import { netz, type Teil } from './netz';
import { Zeichen } from './Zeichen';

/*
 * „Die Echaz-Auen“ (#2452) zum Ansehen: Herr Igel und Biber, der Wiesentümpel mit Schilf, Laub und Weiden und die Wiese mit
 * kurzem und hohem Gras, alles als **ein** Netz, dazu ein Zeichen über den nächsten Zielen. In VR nur ein Zeichen.
 */

/** Weiter weg als so viele Meter von der Mitte der Stellen wird nichts gezeichnet. */
const NAH = 60;
const MITTE = [70, 247] as const;

function froschGeo(o: FroschOrt, hoehe: (x: number, z: number) => number, klotz: boolean) {
  const { igel, tuempel, wiese, biber } = o.stationen;
  // Figuren sind mit Blick nach −x gebaut: so blicken sie nach Norden, zu den Ankommenden.
  const teile: Teil[] = klotz ? [...klotzFigur('igel', igel, -Math.PI / 2), ...klotzFigur('biber', biber, -Math.PI / 2)] : [];
  const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number): Teil => [new BoxGeometry(w, h, d), farbe, [x, y, z]];
  // Tümpel: eine flache Scheibe auf der höchsten Stelle darunter, nichts wird ins Gelände gegraben.
  const mz = tuempel.z + TUEMPEL_ABSTAND;
  const rand = [0, 1, 2, 3].map((i) => hoehe(tuempel.x + Math.cos((i * Math.PI) / 2) * TUEMPEL_R, mz + Math.sin((i * Math.PI) / 2) * TUEMPEL_R));
  const oben = Math.max(hoehe(tuempel.x, mz), ...rand) + 0.04;
  teile.push([new CylinderGeometry(TUEMPEL_R, TUEMPEL_R, 0.4, 14), '#4b7f8c', [tuempel.x, oben - 0.2, mz]]);
  // Schilf, altes Laub und ein Laichrest.
  for (let i = 0; i < 9; i += 1) {
    const w = (i / 9) * Math.PI * 2 + 0.4;
    teile.push(kiste(0.07, 0.7 + (i % 3) * 0.2, 0.07, '#6f8a35', tuempel.x + Math.cos(w) * TUEMPEL_R, oben + 0.3, mz + Math.sin(w) * TUEMPEL_R));
    teile.push(kiste(0.22, 0.03, 0.16, '#8a6a32', tuempel.x + Math.cos(w * 1.7) * 1.2, oben + 0.02, mz + Math.sin(w * 1.7) * 1.2));
  }
  // Weiden am Südrand: Stamm und Krone.
  for (const [dx, dz] of [[-1.7, 1.5], [0.2, 2.3], [1.8, 1.4]] as const) {
    const x = tuempel.x + dx;
    const z = mz + dz;
    const y = hoehe(x, z);
    teile.push(kiste(0.22, 1.3, 0.22, '#6e5233', x, y + 0.6, z), kiste(1.3, 0.8, 1.3, '#6c9440', x, y + 1.6, z), kiste(0.8, 0.5, 0.8, '#7ea94c', x, y + 2.2, z));
  }
  // Wiese: links kurz gemäht, rechts hohes Gras.
  for (let i = 0; i < 24; i += 1) {
    const spalte = i % 4;
    const x = wiese.x - 1.2 + spalte * 0.8;
    const z = wiese.z + 1 + Math.floor(i / 4) * 0.5;
    const h = spalte < 2 ? 0.1 : 0.55 + (i % 3) * 0.1;
    teile.push(kiste(spalte < 2 ? 0.3 : 0.12, h, spalte < 2 ? 0.3 : 0.12, spalte < 2 ? '#a9b96a' : '#5f8f3a', x, hoehe(x, z) + h / 2, z));
  }
  return netz(teile);
}

export function FroschZeichnung({ ort: o, hoehe, ziele, vr }: { ort: FroschOrt; hoehe: (x: number, z: number) => number; ziele: readonly FroschStation[]; vr: boolean }) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  const geo = useMemo(() => froschGeo(o, hoehe, vr), [o, hoehe, vr]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => material.dispose(), [material]);
  const alles = useRef<Group>(null);
  const [auge] = useState(() => new Vector3());
  useFrame(({ camera }) => {
    camera.getWorldPosition(auge);
    if (alles.current) alles.current.visible = Math.hypot(auge.x - MITTE[0], auge.z - MITTE[1]) < NAH;
  });
  const stellen = FROSCH_STATIONEN.filter((id) => ziele.includes(id)).map((id) => ({ ...o.stationen[id], id, hoehe: 2.3 }));
  return (
    <group ref={alles}>
      <mesh geometry={geo} material={material} />
      {!vr && (
        <>
          <GeberFigur3D wer="igel" {...o.stationen.igel} drehung={-Math.PI / 2} />
          <GeberFigur3D wer="biber" {...o.stationen.biber} drehung={-Math.PI / 2} />
        </>
      )}
      <Zeichen stellen={vr ? stellen.slice(0, 1) : stellen} />
    </group>
  );
}
