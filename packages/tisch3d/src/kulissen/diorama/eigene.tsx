/**
 * Die selbst gebaute Kulisse aus dem Kulissenmodus: dieselbe Zeichnung wie jede Kulissendatei, nur kommt die Datei zur
 * Laufzeit von der App (`eigeneKulisse.set`). Ohne Entwurf steht hier der Bauernhof.
 */
import { useSyncExternalStore } from 'react';
import type { Backdrop, BackdropProps } from '../types';
import { BAUERNHOF, dioramaCamera } from './index';
import { Diorama } from './Diorama';
import type { KulisseDoc } from './doc';

let aktuell: KulisseDoc = BAUERNHOF;
const hoerer = new Set<() => void>();

export const eigeneKulisse = {
  get: (): KulisseDoc => aktuell,
  set(doc: KulisseDoc): void {
    aktuell = doc;
    hoerer.forEach((f) => f());
  },
  subscribe(f: () => void): () => void {
    hoerer.add(f);
    return () => hoerer.delete(f);
  },
};

function Eigene(props: BackdropProps) {
  const doc = useSyncExternalStore(eigeneKulisse.subscribe, eigeneKulisse.get);
  return <Diorama {...props} doc={doc} />;
}

export const eigene: Backdrop = {
  id: 'eigene',
  name: 'Eigene Kulisse',
  description: 'Selbst gebaut im Kulissenmodus, auf diesem Gerät gespeichert.',
  kinds: ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf'],
  camera: (footprint) => dioramaCamera(footprint, aktuell),
  budget: { pointLights: 0 },
  Component: Eigene,
};
