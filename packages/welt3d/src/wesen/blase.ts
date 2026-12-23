import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

/** Sprechblase bzw. Schild als Bild für ein Sprite (768 × 112, mittig). */
export function useBlase(text: string): CanvasTexture {
  const map = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 112;
    const g = c.getContext('2d');
    if (g) {
      g.font = '600 44px system-ui, sans-serif';
      const breit = Math.min(752, g.measureText(text).width + 56);
      g.fillStyle = 'rgba(255,250,236,.95)';
      g.beginPath();
      g.roundRect((768 - breit) / 2, 8, breit, 92, 30);
      g.fill();
      g.fillStyle = '#2b1d0e';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 384, 56, 720);
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text]);
  useEffect(() => () => map.dispose(), [map]);
  return map;
}
