/*
 * Stoffe und Lampen des Spieltischs in zwei Stufen. Auf schwachen Geräten (Kindle) kostet die Beleuchtung je Bildpunkt den
 * größten Teil jedes Bildes: mit `SchlichtContext` werden aus `Stoff` matte Stoffe ohne Glanz und `Lampe` leuchtet nicht.
 * Himmels- und Sonnenlicht bleiben.
 */
import type { ThreeElements } from '@react-three/fiber';
import { createContext, useContext } from 'react';
import { MeshLambertMaterial, type MeshStandardMaterial } from 'three';

export const SchlichtContext = createContext(false);

export function Stoff(props: ThreeElements['meshStandardMaterial']) {
  if (!useContext(SchlichtContext)) return <meshStandardMaterial {...props} />;
  const { roughness: _r, metalness: _m, roughnessMap: _rm, metalnessMap: _mm, envMapIntensity: _e, ...rest } = props;
  return <meshLambertMaterial {...(rest as ThreeElements['meshLambertMaterial'])} />;
}

/** Matte Fassung eines fertigen Stoffs, etwa aus einer Modelldatei. */
export function matt(m: MeshStandardMaterial): MeshLambertMaterial {
  const { color, map, emissive, emissiveMap, emissiveIntensity, normalMap, transparent, opacity, alphaTest, side, vertexColors, depthWrite, flatShading } = m;
  return new MeshLambertMaterial({ color, map, emissive, emissiveMap, emissiveIntensity, normalMap, transparent, opacity, alphaTest, side, vertexColors, depthWrite, flatShading });
}

export function Lampe(props: ThreeElements['pointLight']) {
  return useContext(SchlichtContext) ? null : <pointLight {...props} />;
}
