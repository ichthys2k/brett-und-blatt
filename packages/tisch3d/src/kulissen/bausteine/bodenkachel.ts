/*
 * Anschluss für die Bodenkachel der 3D-Welten (`@brett-und-blatt/welt3d/boden`). Die Web-App meldet sie an
 * (`apps/web/src/lib/kulissenBoden.ts`): So hängt der Tisch-Baukasten, den jedes Spiel lädt, nicht an den Welten.
 * Ohne Anmeldung bleibt der Boden ohne Halme und Körner.
 */
import type { Texture } from 'three';

export interface Bodenkachel {
  /** Shader-Stück mit `uKachel`, `kachelFein` und `kachelGrob`. */
  glsl: string;
  textur: () => Texture;
  /** Schlichter Boden (Handy, Grafikstufe „Sparsam“); wird als Hook aufgerufen. */
  useSchlicht: () => boolean;
}

const keine: () => boolean = () => true;
let kachel: Bodenkachel | null = null;

export function setzeBodenkachel(k: Bodenkachel): void {
  kachel = k;
}

export function useBodenkachel(): Bodenkachel | null {
  const schlicht = (kachel?.useSchlicht ?? keine)();
  return schlicht ? null : kachel;
}

/** Handy oder Tablet: Dort werden die Bodenbilder halb so fein gezeichnet. */
export const fingerGeraet = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
