import { geberVon } from '@brett-und-blatt/figur3d/geber';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { useEffect, useState } from 'react';

/**
 * Das feste Bild eines Questgebers im neuen Figuren-Look (Brustbild oder ganz). Der Zeichner (three.js) wird erst bei Bedarf
 * geladen; bis dahin, und ohne WebGL, bleibt das gemalte Bild `ersatz`.
 */
export function useGeberBild(name: string, kopf: boolean, ersatz: string | undefined): string | undefined {
  const [bild, setBild] = useState<{ name: string; url: string } | null>(null);
  useEffect(() => {
    const geber = geberVon(name);
    if (!geber || !canUseWebGL()) return;
    let weg = false;
    void import('@brett-und-blatt/figur3d').then((m) => {
      const url = weg ? null : m.geberBild(geber, kopf);
      if (url) setBild({ name, url });
    });
    return () => {
      weg = true;
    };
  }, [name, kopf]);
  return bild?.name === name ? bild.url : ersatz;
}
