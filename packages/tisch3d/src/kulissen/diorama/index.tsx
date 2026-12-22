/** Steckbrief der Probekulisse „Bauernhof“: eine Kulissendatei, gezeichnet vom gemeinsamen Diorama. */
import type { Backdrop, BackdropCamera, BackdropProps, Footprint } from '../types';
import bauernhofDaten from './bauernhof.json';
import { Diorama, dioramaMass } from './Diorama';
import type { KulisseDoc } from './doc';

export const BAUERNHOF = bauernhofDaten as unknown as KulisseDoc;

export function dioramaCamera(footprint: Footprint, doc: KulisseDoc = BAUERNHOF): BackdropCamera {
  const k = dioramaMass(doc, footprint);
  // Flacher als sonst, damit hinten Landschaft und Himmel zu sehen sind; drehen nur im Bogen.
  return { polar: 0.98, radius: 1.3 * k, lookY: 0.04, lookZ: -0.06, minPolar: 0.55, maxPolar: 1.12, minRadius: 0.6 * k, maxRadius: 1.7 * k, maxAzimuth: 0.6, followGame: true };
}

function Bauernhof(props: BackdropProps) {
  return <Diorama {...props} doc={BAUERNHOF} />;
}

export const bauernhof: Backdrop = {
  id: 'bauernhof',
  name: 'Bauernhof (Probe)',
  description: 'Ein Hof mit Feldern, Weide, Teich, Windmühle und Tieren, der direkt am Brett beginnt.',
  kinds: ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf'],
  camera: (footprint) => dioramaCamera(footprint),
  budget: { pointLights: 0 },
  Component: Bauernhof,
};
