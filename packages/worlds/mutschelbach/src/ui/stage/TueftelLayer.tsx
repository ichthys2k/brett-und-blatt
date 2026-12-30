import { heightAt } from '@brett-und-blatt/gelaende';
import type { DigWork } from '@brett-und-blatt/graben';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, ConeGeometry, MeshStandardMaterial } from 'three';
import { TUEFTEL_PLAETZE, type TueftelTafel } from '../../tueftelOrte';
import { netz, type Teil } from '../netz';
import { useChanges } from '../useAnliegen';

/* Die Tafeln der Tüftelrätsel: Pfosten, Brett mit Zahnrad-Zeichen und obendrauf eine Spitze, lila solange offen, grün wenn gelöst. */

const WOOD = '#a5713a';
const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, turn = 0): Teil => [new BoxGeometry(w, h, d), color, [x, y, z], [0, turn, 0]];

export function TueftelLayer({ work, tafeln }: { work: DigWork; tafeln: readonly TueftelTafel[] }) {
  const changes = useChanges(work);
  const geometry = useMemo(() => netz(tafeln.flatMap(({ id, done }): Teil[] => {
    const at = TUEFTEL_PLAETZE[id];
    if (!at) return [];
    const [x, z] = at;
    const y = heightAt(work, x, z);
    const face = done ? '#5f9e4a' : '#7b5ea7';
    return [
      box(0.14, 1.3, 0.14, WOOD, x - 0.55, y + 0.65, z),
      box(0.14, 1.3, 0.14, WOOD, x + 0.55, y + 0.65, z),
      box(1.45, 0.95, 0.1, '#f4ead0', x, y + 1.55, z),
      box(0.42, 0.42, 0.14, face, x, y + 1.55, z),
      box(0.42, 0.42, 0.14, face, x, y + 1.55, z, Math.PI / 4),
      [new ConeGeometry(0.22, 0.4, 4), face, [x, y + 2.3, z]],
    ];
    // `changes`: unter der Tafel darf gegraben werden.
  })), [work, tafeln, changes]);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh name="tueftel-tafeln" geometry={geometry} material={material} />;
}
