import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, MeshStandardMaterial, Vector3, type Group } from 'three';
import { GLOCKE_STATIONEN, type GlockeStation, type GlockenOrt } from '../glocke';
import { klotzFigur } from './figurenKloetze';
import { GeberFigur3D } from './GeberFigur3D';
import { netz, type Teil } from './netz';
import { Zeichen } from './Zeichen';

/*
 * „Wer hat die Glocke versteckt?“ (#2452) zum Ansehen: die Figuren, die Turmtür mit Zettelrest und, sobald die Geschichte
 * dorthin führt, Bibers Werkschuppen mit der Glocke unter dem blauen Tuch (nach dem Finale ohne Tuch), alles als **ein** Netz,
 * dazu ein Zeichen über den nächsten Zielen. In VR nur ein Zeichen.
 */

/** Weiter weg als so viele Meter von der Mitte der Stellen wird nichts gezeichnet. */
const NAH = 60;
const MITTE = [18, -15] as const;

/** Figuren sind mit Blick nach −x gebaut: so blicken sie nach Süden bzw. Norden. */
const SUEDEN = Math.PI / 2;

function glockeGeo(g: GlockenOrt, schuppen: boolean, gefunden: boolean, klotz: boolean) {
  const { eule, turm, gans, igel, emmi, biber } = g.stationen;
  const teile: Teil[] = klotz ? [...klotzFigur('eule', eule, SUEDEN), ...klotzFigur('gans', gans, SUEDEN), ...klotzFigur('emmi', emmi, SUEDEN), ...klotzFigur('igel', igel)] : [];
  const kiste = (s: { x: number; y: number; z: number }, w: number, h: number, d: number, farbe: string, x: number, y: number, z: number): Teil => [new BoxGeometry(w, h, d), farbe, [s.x + x, s.y + y, s.z + z]];
  // Turm: Maus Mimi auf einer Stufe, daneben eine Tür mit Reißnagel und Papierecke (Osten = zum Turm hin).
  if (klotz) teile.push(...klotzFigur('maus', { x: turm.x, y: turm.y + 0.15, z: turm.z - 0.6 }));
  teile.push(kiste(turm, 0.7, 0.15, 1.9, '#9a938a', 0.5, 0.08, 0), kiste(turm, 0.12, 1.9, 1, '#6e4321', 0.85, 1.1, 0.2), kiste(turm, 0.02, 0.16, 0.14, '#f4ead0', 0.78, 1.45, 0.2), kiste(turm, 0.03, 0.06, 0.06, '#c0392b', 0.76, 1.51, 0.2));
  if (schuppen) {
    if (klotz) teile.push(...klotzFigur('biber', { x: biber.x - 1, y: biber.y, z: biber.z }, SUEDEN));
    // Dach auf vier Pfosten, darunter ein Werktisch.
    for (const [dx, dz] of [[-0.2, -1.3], [1.5, -1.3], [-0.2, -0.4], [1.5, -0.4]] as const) teile.push(kiste(biber, 0.1, 1.8, 0.1, '#7a4a24', dx, 0.9, dz));
    teile.push(kiste(biber, 2.1, 0.12, 1.3, '#a0522d', 0.65, 1.86, -0.85), kiste(biber, 1.3, 0.14, 0.7, '#8a5a2e', 0.65, 0.5, -0.85));
    if (gefunden) teile.push(kiste(biber, 0.6, 0.12, 0.6, '#f0b429', 0.65, 0.63, -0.85), kiste(biber, 0.44, 0.45, 0.44, '#f6c23e', 0.65, 0.9, -0.85), kiste(biber, 0.18, 0.16, 0.18, '#d99a1f', 0.65, 1.2, -0.85));
    else teile.push(kiste(biber, 0.75, 0.55, 0.65, '#2f5f9e', 0.65, 0.84, -0.85), kiste(biber, 0.45, 0.2, 0.4, '#3a6fb3', 0.65, 1.2, -0.85));
  }
  return netz(teile);
}

export function GlockeZeichnung({ ort: g, ziele, schuppen, gefunden, vr }: { ort: GlockenOrt; ziele: readonly GlockeStation[]; schuppen: boolean; gefunden: boolean; vr: boolean }) {
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  const geo = useMemo(() => glockeGeo(g, schuppen, gefunden, vr), [g, schuppen, gefunden, vr]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => material.dispose(), [material]);
  const alles = useRef<Group>(null);
  const [auge] = useState(() => new Vector3());
  useFrame(({ camera }) => {
    camera.getWorldPosition(auge);
    if (alles.current) alles.current.visible = Math.hypot(auge.x - MITTE[0], auge.z - MITTE[1]) < NAH;
  });
  const stellen = GLOCKE_STATIONEN.filter((id) => ziele.includes(id)).map((id) => ({ ...g.stationen[id], id, hoehe: id === 'biber' || id === 'turm' ? 2.5 : 2.3 }));
  return (
    <group ref={alles}>
      <mesh geometry={geo} material={material} />
      {!vr && (
        <>
          <GeberFigur3D wer="eule" {...g.stationen.eule} drehung={SUEDEN} />
          <GeberFigur3D wer="gans" {...g.stationen.gans} drehung={SUEDEN} />
          <GeberFigur3D wer="emmi" {...g.stationen.emmi} drehung={SUEDEN} />
          <GeberFigur3D wer="igel" {...g.stationen.igel} />
          <GeberFigur3D wer="mimi" x={g.stationen.turm.x} y={g.stationen.turm.y + 0.15} z={g.stationen.turm.z - 0.6} />
          {schuppen && <GeberFigur3D wer="biber" x={g.stationen.biber.x - 1} y={g.stationen.biber.y} z={g.stationen.biber.z} drehung={SUEDEN} />}
        </>
      )}
      <Zeichen stellen={vr ? stellen.slice(0, 1) : stellen} />
    </group>
  );
}
