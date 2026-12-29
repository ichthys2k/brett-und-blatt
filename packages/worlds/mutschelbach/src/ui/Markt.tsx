import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, MeshStandardMaterial, Vector3, type Group } from 'three';
import { MARKT_STATIONEN, type Markt, type MarktStation } from '../markt';
import { klotzFigur } from './figurenKloetze';
import { GeberFigur3D } from './GeberFigur3D';
import { netz, type Teil } from './netz';
import { Zeichen } from './Zeichen';

/*
 * Der Markttag (#2452) zum Ansehen: Bäckerin Gans, Emmi Eichhorn, Herr Igel und die Preistafel als **ein** Netz, dazu
 * ein Zeichen über den nächsten Zielen. In VR nur ein Zeichen.
 */

const NAH = 60;

/** Alle blicken nach Norden, zum Brunnen hin (Figuren sind mit Blick nach −x gebaut). */
const NORDEN = -Math.PI / 2;

function marktGeo(m: Markt, klotz: boolean) {
  const { gans, tafel, emmi, igel } = m.stationen;
  // Der Igel steht an der Ostseite und blickt nach Westen.
  const teile: Teil[] = klotz ? [...klotzFigur('gans', gans, NORDEN), ...klotzFigur('emmi', emmi, NORDEN), ...klotzFigur('igel', igel)] : [];
  const kiste = (w: number, h: number, d: number, farbe: string, x: number, y: number, z: number): Teil => [new BoxGeometry(w, h, d), farbe, [tafel.x + x, tafel.y + y, tafel.z + z]];
  // Preistafel: zwei Pfosten, ein Brett und je Ware eine Zeile (Mutschel und Preisstrich).
  for (const s of [-1, 1]) teile.push(kiste(0.1, 1.5, 0.1, '#7a4a24', s * 0.55, 0.75, 0.25));
  teile.push(kiste(1.3, 0.95, 0.08, '#2f4a37', 0, 1.3, 0.25));
  for (let i = 0; i < 4; i += 1) {
    const y = 1.62 - i * 0.21;
    teile.push(kiste(0.14, 0.12, 0.04, ['#d9a441', '#e8c477', '#b97a2e', '#c0392b'][i]!, -0.45, y, 0.2), kiste(0.45, 0.05, 0.02, '#f4ead0', -0.05, y, 0.2), kiste(0.2, 0.07, 0.02, '#ffcf33', 0.42, y, 0.2));
  }
  return netz(teile);
}

export function MarktZeichnung({ markt: m, ziele, vr }: { markt: Markt; ziele: readonly MarktStation[]; vr: boolean }) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  const geo = useMemo(() => marktGeo(m, vr), [m, vr]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => material.dispose(), [material]);
  const alles = useRef<Group>(null);
  const [auge] = useState(() => new Vector3());
  useFrame(({ camera }) => {
    camera.getWorldPosition(auge);
    if (alles.current) alles.current.visible = Math.hypot(auge.x, auge.z) < NAH;
  });
  const stellen = MARKT_STATIONEN.filter((id) => ziele.includes(id)).map((id) => ({ ...m.stationen[id], id, hoehe: 2.3 }));
  return (
    <group ref={alles}>
      <mesh geometry={geo} material={material} />
      {!vr && (
        <>
          <GeberFigur3D wer="gans" {...m.stationen.gans} drehung={NORDEN} />
          <GeberFigur3D wer="emmi" {...m.stationen.emmi} drehung={NORDEN} />
          <GeberFigur3D wer="igel" {...m.stationen.igel} />
        </>
      )}
      <Zeichen stellen={vr ? stellen.slice(0, 1) : stellen} />
    </group>
  );
}
