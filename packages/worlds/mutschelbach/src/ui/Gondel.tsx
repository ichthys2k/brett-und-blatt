/* Zeichnet die Seilbahn: Stationen, Stützen, Seil und die umlaufenden Kabinen samt der, in der man sitzt. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, CylinderGeometry, MeshStandardMaterial, Vector3, type Group } from 'three';
import { GONDEL_TEMPO, KABINE_TIEF, amSeil, type Trasse } from '../schlitten/gondel';
import type { SchlittenLage } from './useSchlitten';

const KABINEN = 6;
/** Abstand der beiden Seile (auf- und abwärts) von der Mitte. */
const SPUR = 2.6;

export function Gondelbahn({ seil, lageRef }: { seil: Trasse; lageRef: RefObject<SchlittenLage> }) {
  const teile = useMemo(
    () => ({
      box: new BoxGeometry(1, 1, 1),
      rund: new CylinderGeometry(1, 1, 1, 8),
      stahl: new MeshStandardMaterial({ color: '#8b95a3', roughness: 0.4, metalness: 0.6 }),
      holz: new MeshStandardMaterial({ color: '#7a5434', roughness: 0.9 }),
      rot: new MeshStandardMaterial({ color: '#c8372d', roughness: 0.5 }),
      dunkel: new MeshStandardMaterial({ color: '#30363f', roughness: 0.6 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(teile).forEach((t) => t.dispose()), [teile]);
  const dreh = useMemo(() => {
    const [a, b] = [seil.punkte[0]!, seil.punkte[seil.punkte.length - 1]!];
    return Math.atan2(b.x - a.x, b.z - a.z);
  }, [seil]);
  const quer: [number, number] = [Math.cos(dreh) * SPUR, -Math.sin(dreh) * SPUR];
  const seile = useMemo(
    () =>
      seil.punkte.slice(1).flatMap((b, i) => {
        const a = seil.punkte[i]!;
        const v = new Vector3(b.x - a.x, b.seil - a.seil, b.z - a.z);
        const lang = v.length();
        return [-1, 1].map((seite) => ({
          key: `${i}:${seite}`,
          mitte: [(a.x + b.x) / 2 + Math.cos(dreh) * SPUR * seite, (a.seil + b.seil) / 2, (a.z + b.z) / 2 - Math.sin(dreh) * SPUR * seite] as const,
          lang,
          // Erst kippen (um die Querachse), dann in die Richtung drehen.
          neigung: Math.acos(v.y / lang),
        }));
      }),
    [seil, dreh],
  );
  const kabinen = useRef<(Group | null)[]>([]);
  const eigene = useRef<Group>(null);
  useFrame(({ clock }) => {
    const umlauf = seil.laenge * 2;
    kabinen.current.forEach((k, i) => {
      if (!k) return;
      const weg = (clock.elapsedTime * GONDEL_TEMPO * 0.35 + (i * umlauf) / KABINEN) % umlauf;
      const auf = weg < seil.laenge;
      const o = amSeil(seil, auf ? weg : umlauf - weg);
      const seite = auf ? 1 : -1;
      k.position.set(o.x + quer[0] * seite, o.y, o.z + quer[1] * seite);
    });
    const e = eigene.current;
    const sitzt = lageRef.current.gondel;
    if (!e) return;
    e.visible = sitzt !== null;
    if (sitzt === null) return;
    const o = amSeil(seil, sitzt);
    e.position.set(o.x, o.y, o.z);
  });
  // Offene Kabine: Boden, halbhohe Wände und Dach; die Figur bleibt zu sehen.
  const kabine = (
    <>
      <mesh geometry={teile.box} material={teile.dunkel} position={[0, -0.25, 0]} scale={[0.12, 0.9, 0.12]} />
      <mesh geometry={teile.box} material={teile.rot} position={[0, -0.75, 0]} scale={[1.8, 0.16, 1.8]} />
      <mesh geometry={teile.box} material={teile.rot} position={[0, -KABINE_TIEF - 0.06, 0]} scale={[1.7, 0.12, 1.7]} />
      {[-0.8, 0.8].flatMap((x) => [-0.8, 0.8].map((z) => <mesh key={`${x}:${z}`} geometry={teile.box} material={teile.stahl} position={[x, -(KABINE_TIEF + 0.75) / 2, z]} scale={[0.07, KABINE_TIEF - 0.75, 0.07]} />))}
      {[-0.82, 0.82].map((x) => (
        <mesh key={x} geometry={teile.box} material={teile.rot} position={[x, -KABINE_TIEF + 0.3, 0]} scale={[0.07, 0.6, 1.7]} />
      ))}
    </>
  );
  const [tal, berg] = [seil.punkte[0]!, seil.punkte[seil.punkte.length - 1]!];
  return (
    <>
      {[tal, berg].map((p, i) => (
        <group key={i} position={[p.x, p.boden, p.z]} rotation={[0, dreh, 0]}>
          {[-4.6, 4.6].flatMap((x) => [-3, 3].map((z) => <mesh key={`${x}:${z}`} geometry={teile.box} material={teile.holz} position={[x, 3.2, z]} scale={[0.45, 6.4, 0.45]} />))}
          <mesh geometry={teile.box} material={teile.rot} position={[0, 6.6, 0]} scale={[11, 0.4, 8]} />
          <mesh geometry={teile.rund} material={teile.stahl} position={[0, 5.1, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.6, SPUR * 2 + 0.6, 0.6]} />
        </group>
      ))}
      {seil.punkte.slice(1, -1).map((p, i) => (
        <group key={i} position={[p.x, p.boden, p.z]} rotation={[0, dreh, 0]}>
          <mesh geometry={teile.rund} material={teile.stahl} position={[0, (p.seil - p.boden) / 2 - 1, 0]} scale={[0.45, p.seil - p.boden + 2, 0.45]} />
          <mesh geometry={teile.box} material={teile.stahl} position={[0, p.seil - p.boden + 0.25, 0]} scale={[SPUR * 2 + 1, 0.3, 0.5]} />
        </group>
      ))}
      {seile.map((t) => (
        <group key={t.key} position={t.mitte} rotation={[0, dreh, 0]}>
          <mesh geometry={teile.rund} material={teile.dunkel} rotation={[t.neigung, 0, 0]} scale={[0.07, t.lang, 0.07]} />
        </group>
      ))}
      {Array.from({ length: KABINEN }, (_, i) => (
        <group key={i} ref={(g) => void (kabinen.current[i] = g)}>
          {kabine}
        </group>
      ))}
      <group ref={eigene} visible={false}>
        {kabine}
      </group>
    </>
  );
}
