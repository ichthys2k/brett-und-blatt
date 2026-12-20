/** Zeichnet das Kenney-Dekor einer Kulisse (K3 #1851): instanziert, je Modell ein Zeichenaufruf, mit Schatten. */
import { KenneyParts } from '@brett-und-blatt/kenney3d';
import { Suspense } from 'react';
import { KENNEY_KULISSEN, kenneyKulisseAktiv } from './platzierungen';

export function KenneyKulisse({ kulisse }: { kulisse: string }) {
  const list = KENNEY_KULISSEN[kulisse];
  if (!list || !kenneyKulisseAktiv()) return null;
  return (
    <Suspense fallback={null}>
      <KenneyParts placements={list} castShadow receiveShadow />
    </Suspense>
  );
}
