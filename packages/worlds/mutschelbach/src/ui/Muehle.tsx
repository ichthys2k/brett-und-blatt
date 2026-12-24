import type { FigureSpec } from '@brett-und-blatt/engine';
import { KenneyParts } from '@brett-und-blatt/kenney3d';
import { AvatarRig3D, prefersReducedMotion, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BoxGeometry, ConeGeometry, CylinderGeometry, MeshStandardMaterial, OctahedronGeometry, Vector3, type Group, type Mesh } from 'three';
import { RAD_SKALA, type Muehle, type MuehleStation } from '../muehle';
import { WASSER_Y } from '../relief';
import { netz, type Teil } from './netz';

/*
 * Die Mühle an der Echaz (#2452) zum Ansehen: das Wasserrad (einzig bewegtes Teil), Pegel, Schieber und Welle als ein Netz,
 * Baumeister Biber und Bäckerin Gans als Figuren und je ein Zeichen über den nächsten Zielen. Alles, was sich durch die
 * Geschichte ändert (`offen`), sieht nur diese Person. Wer weniger Bewegung wünscht, sieht Rad und Zeichen ruhig; am
 * offenen Schieber, am Pegel und an den Wimpeln erkennt man den Stand trotzdem.
 */

const HOLZ = '#7a4a24';
const HELL = '#c99a5b';
/** Bis hierher werden Rad, Pegel und Figuren gezeichnet (Meter). */
const NAH = 90;
const FIGUREN_NAH = 45;
const RAD = [{ kit: 'fantasy-town-kit', model: 'watermill', pos: [0, 0, 0] as [number, number, number], scale: RAD_SKALA }];

/** Pegel, Schieber und Welle, nach dem Finale mit offenem Schieber, höherem Wasserstand und Festwimpeln. */
function bautenGeo(m: Muehle, offen: boolean) {
  const { pegelPfosten: p, schieberTor: s, rad } = m;
  const teile: Teil[] = [];
  // Pegel: heller Pfosten mit Viertel-Strichen; die blaue Leiste zeigt den Stand (1/2 oder 3/4).
  const fuss = Math.min(p.y, WASSER_Y);
  teile.push([new BoxGeometry(0.22, 2.4, 0.12), '#f4ead0', [p.x, fuss + 1.2, p.z]]);
  for (let i = 0; i <= 4; i += 1) teile.push([new BoxGeometry(0.42, 0.05, 0.16), '#3a2a1c', [p.x, fuss + 0.5 + i * 0.45, p.z]]);
  const stand = (offen ? 0.75 : 0.5) * 1.8;
  teile.push([new BoxGeometry(0.1, stand, 0.16), '#2f7fc2', [p.x - 0.16, fuss + 0.5 + stand / 2, p.z]]);
  // Schieber: zwei Pfosten, Querbalken und zwei Bretter, die offen hochgezogen sind.
  for (const seite of [-1, 1]) teile.push([new BoxGeometry(0.2, 2, 0.2), HOLZ, [s.x + seite * 1.3, s.y + 0.9, s.z]]);
  teile.push([new BoxGeometry(2.9, 0.18, 0.24), HOLZ, [s.x, s.y + 1.85, s.z]]);
  for (const seite of [-1, 1]) {
    const y = s.y + (offen ? 1.35 : 0.35);
    teile.push([new BoxGeometry(1.1, 0.75, 0.1), HELL, [s.x + seite * 0.62, y, s.z]]);
    teile.push([new CylinderGeometry(0.04, 0.04, 0.55, 6), '#3a2a1c', [s.x + seite * 0.62, y + 0.6, s.z]]);
  }
  // Welle vom Rad ins Haus.
  teile.push([new CylinderGeometry(0.16, 0.16, 1.6, 8), HOLZ, [rad.x, rad.y, rad.z - 0.7], [Math.PI / 2, 0, 0]]);
  if (offen) {
    // Mühlenfest: eine Wimpelkette vom Haus zum Pegel.
    const von: [number, number, number] = [m.x - 2.6, m.y + 3, m.z + 1.8];
    const nach: [number, number, number] = [p.x, fuss + 2.4, p.z];
    const farben = ['#d9534f', '#f0b429', '#3f8f5a', '#3b6fb6'];
    for (let i = 0; i <= 8; i += 1) {
      const t = i / 8;
      const y = von[1] + (nach[1] - von[1]) * t - Math.sin(Math.PI * t) * 0.35;
      teile.push([new ConeGeometry(0.17, 0.42, 3), farben[i % farben.length]!, [von[0] + (nach[0] - von[0]) * t, y - 0.2, von[2] + (nach[2] - von[2]) * t], [Math.PI, 0, 0], [1, 1, 0.2]]);
    }
  }
  return netz(teile);
}

export interface MuehleZeichnungProps {
  muehle: Muehle;
  /** Nach dem Finale: Das Rad dreht sich, der Schieber ist offen. */
  offen: boolean;
  gans: boolean;
  figuren: { biber: FigureSpec; gans: FigureSpec };
  /** Die nächsten Ziele; über ihnen schwebt ein Zeichen. */
  ziele: readonly MuehleStation[];
  /** In VR ohne Figuren aus der Ferne (Zeichenaufrufe). */
  vr: boolean;
}

export function MuehleZeichnung({ muehle: m, offen, gans, figuren, ziele, vr }: MuehleZeichnungProps) {
  const [ruhig] = useState(prefersReducedMotion);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  const zeichen = useMemo(() => ({ geo: new OctahedronGeometry(0.32).scale(0.75, 1.3, 0.75), mat: new MeshStandardMaterial({ color: '#ffcf33', emissive: '#8a5a00', roughness: 0.4 }) }), []);
  const bauten = useMemo(() => bautenGeo(m, offen), [m, offen]);
  useEffect(() => () => bauten.dispose(), [bauten]);
  useEffect(
    () => () => {
      material.dispose();
      zeichen.geo.dispose();
      zeichen.mat.dispose();
    },
    [material, zeichen],
  );
  const alles = useRef<Group>(null);
  const leute = useRef<Group>(null);
  const radRef = useRef<Group>(null);
  const zeichenRefs = useRef(new Map<MuehleStation, Mesh>());
  const auge = useMemo(() => new Vector3(), []);
  useFrame(({ camera, clock }, dt) => {
    camera.getWorldPosition(auge);
    const d = Math.hypot(auge.x - m.x, auge.z - m.z);
    if (alles.current) alles.current.visible = d < (vr ? FIGUREN_NAH : NAH);
    if (leute.current) leute.current.visible = d < (vr ? 22 : FIGUREN_NAH);
    // Unterschlächtiges Rad: unten läuft es mit dem Wasser nach Westen.
    if (radRef.current && offen && !ruhig && d < NAH) radRef.current.rotation.z -= Math.min(dt, 0.05) * 0.8;
    for (const [id, mesh] of zeichenRefs.current) {
      const s = m.stationen[id];
      mesh.position.y = s.y + (id === 'biber' || id === 'gans' ? 2.7 : 2.4) + (ruhig ? 0 : Math.sin(clock.elapsedTime * 2.5) * 0.12);
      if (!ruhig) mesh.rotation.y += dt;
    }
  });
  const person = (id: 'biber' | 'gans') => {
    const s = m.stationen[id];
    // Beide blicken nach Westen, dorthin, von wo man kommt.
    const pose: AvatarPoseRefState = { pos: [s.x, s.y, s.z], vel: [0, 0, 0], yaw: -Math.PI / 2, grounded: true, action: null, clip: 'stehen' };
    return <AvatarRig3D spec={figuren[id]} poseRef={{ current: pose } as RefObject<AvatarPoseRefState>} quality="einfach" />;
  };
  return (
    <>
      <group ref={alles}>
        <mesh geometry={bauten} material={material} />
        <group position={[m.rad.x, m.rad.y, m.rad.z]}>
          <group ref={radRef}>
            {/* Die Achse des Modells liegt auf x; gedreht zeigt sie ins Haus. */}
            <group rotation={[0, Math.PI / 2, 0]}>
              <Suspense fallback={null}>
                <KenneyParts placements={RAD} />
              </Suspense>
            </group>
          </group>
        </group>
      </group>
      <group ref={leute}>
        <Suspense fallback={null}>
          {person('biber')}
          {gans && person('gans')}
        </Suspense>
      </group>
      {ziele.map((id) => (
        <mesh
          key={id}
          geometry={zeichen.geo}
          material={zeichen.mat}
          position={[m.stationen[id].x, m.stationen[id].y + 2.4, m.stationen[id].z]}
          ref={(mesh) => {
            if (mesh) zeichenRefs.current.set(id, mesh);
            else zeichenRefs.current.delete(id);
          }}
        />
      ))}
    </>
  );
}
