/**
 * Die gezeichneten Figuren aus dem Weg zum Drachenei als kleine Aufsteller auf dem VR-Tisch, vor der Tafel.
 * Gespielt wird weiter über die Knöpfe im Fenster; die Figuren zeigen nur, wer da ist.
 */
import { buildFigure } from '@brett-und-blatt/buehne2d/three';
import type { GameMessage } from '@brett-und-blatt/online';
import { useEffect, useMemo } from 'react';
import {
  BufferAttribute, type BufferGeometry, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Mesh, type MeshLambertMaterial, SphereGeometry, TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type CastMember, eggCast } from './egg-cast';
import { TABLE_CENTER } from './Tavern';

/** Figuren sind rund 3 Einheiten hoch, auf dem Tisch also gut 20 cm. */
const SCALE = 0.07;

/** Runde Teile neu und grob bauen: Bei 20 cm Höhe sieht man die Kanten nicht, die Dreiecke zählen aber je Auge. */
function coarse(geometry: BufferGeometry): BufferGeometry {
  if (geometry instanceof SphereGeometry) {
    const { radius, phiStart, phiLength, thetaStart, thetaLength } = geometry.parameters;
    return new SphereGeometry(radius, 10, 7, phiStart, phiLength, thetaStart, thetaLength);
  }
  if (geometry instanceof ConeGeometry) {
    const { radius, height, openEnded, thetaStart, thetaLength } = geometry.parameters;
    return new ConeGeometry(radius, height, 8, 1, openEnded, thetaStart, thetaLength);
  }
  if (geometry instanceof CylinderGeometry) {
    const { radiusTop, radiusBottom, height, openEnded, thetaStart, thetaLength } = geometry.parameters;
    return new CylinderGeometry(radiusTop, radiusBottom, height, 8, 1, openEnded, thetaStart, thetaLength);
  }
  if (geometry instanceof CapsuleGeometry) return new CapsuleGeometry(geometry.parameters.radius, geometry.parameters.height, 2, 8);
  if (geometry instanceof TorusGeometry) return new TorusGeometry(geometry.parameters.radius, geometry.parameters.tube, 5, 16, geometry.parameters.arc);
  if (geometry instanceof CircleGeometry) return new CircleGeometry(geometry.parameters.radius, 16);
  return geometry.clone();
}

/** Alle Teile einer Figur zu einer Form mit Eckfarben verschmolzen: ein Zeichenaufruf je Figur und Auge. */
function mergedFigure(id: CastMember['id'], mood: CastMember['mood']): BufferGeometry {
  const figure = buildFigure(id, mood);
  figure.group.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  figure.group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const mesh = object as Mesh<BufferGeometry, MeshLambertMaterial>;
    let part = coarse(mesh.geometry);
    if (part.index) part = part.toNonIndexed();
    part.applyMatrix4(mesh.matrixWorld);
    for (const name of Object.keys(part.attributes)) if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
    const { r, g, b } = new Color().copy(mesh.material.color);
    const colors = new Float32Array(part.attributes.position!.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
    part.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(part);
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  figure.dispose();
  return merged;
}

function Standee({ id, mood, x }: CastMember) {
  const geometry = useMemo(() => mergedFigure(id, mood), [id, mood]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[TABLE_CENTER[0] + x, TABLE_CENTER[1] + 0.004, TABLE_CENTER[2] - 0.17]} scale={SCALE}>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

export function EggFigures({ game }: { game: GameMessage }) {
  return (
    <>
      {eggCast(game).map((member, i) => (
        <Standee key={`${i}-${member.id}`} {...member} />
      ))}
    </>
  );
}
