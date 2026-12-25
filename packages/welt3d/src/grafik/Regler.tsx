/*
 * Gehört in jeden Welt-`<Canvas>`: misst die Bildrate für „Automatisch“, schärft die Texturen passend zur Stufe und zeigt
 * auf Wunsch Bilder je Sekunde an.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { LinearMipmapLinearFilter, LinearMipmapNearestFilter, NearestMipmapLinearFilter, NearestMipmapNearestFilter, Texture, type Material, type Mesh, type MinificationTextureFilter } from 'three';
import { setzeBodenWeite } from '@brett-und-blatt/kenney3d';
import { ZIEL, darfSelbstSchalten, meldeStufe, regler, useGrafik } from './store';
import { STUFEN, zaehleBild } from './stufen';

const MIT_MIPMAPS = new Set<MinificationTextureFilter>([LinearMipmapLinearFilter, LinearMipmapNearestFilter, NearestMipmapLinearFilter, NearestMipmapNearestFilter]);
/** So oft werden neu geladene Texturen nachgezogen. */
const SCHAERFEN_S = 2;

function texturenVon(material: Material): Texture[] {
  const funde: unknown[] = [...Object.values(material)];
  const uniforms = (material as { uniforms?: Record<string, { value: unknown }> }).uniforms;
  if (uniforms) for (const u of Object.values(uniforms)) funde.push(u.value);
  return funde.filter((w): w is Texture => w instanceof Texture);
}

export function GrafikRegler() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const { wahl, stufe, anzeige } = useGrafik();
  const schaerfenIn = useRef(0);
  const zaehler = useRef({ zeit: 0, bilder: 0 });
  const feld = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setzeBodenWeite(STUFEN[stufe]!.weite);
    schaerfenIn.current = 0;
  }, [stufe]);

  useEffect(() => {
    if (!anzeige) return;
    const div = document.createElement('div');
    div.dataset.bildrate = '';
    div.style.cssText = 'position:fixed;left:50%;top:4px;transform:translateX(-50%);white-space:nowrap;z-index:2147483000;padding:2px 8px;border-radius:6px;background:rgba(0,0,0,.65);color:#fff;font:12px/1.6 monospace;pointer-events:none';
    (document.fullscreenElement ?? document.body).appendChild(div);
    feld.current = div;
    return () => {
      div.remove();
      feld.current = null;
    };
  }, [anzeige]);

  useFrame((_, dt) => {
    const vr = gl.xr.isPresenting;
    if (wahl === 'auto' && !vr && darfSelbstSchalten() && zaehleBild(regler, ZIEL, dt)) meldeStufe();

    if (feld.current) {
      const z = zaehler.current;
      z.zeit += dt;
      z.bilder += 1;
      if (z.zeit >= 0.5) {
        feld.current.textContent = `${Math.round(z.bilder / z.zeit)} Bilder/s · Stufe ${stufe + 1} · ${gl.getPixelRatio().toFixed(2)}×`;
        z.zeit = 0;
        z.bilder = 0;
      }
    }

    schaerfenIn.current -= dt;
    if (schaerfenIn.current > 0) return;
    schaerfenIn.current = SCHAERFEN_S;
    const aniso = Math.min(vr ? 4 : STUFEN[stufe]!.aniso, gl.capabilities.getMaxAnisotropy());
    scene.traverse((o) => {
      const m = (o as Mesh).material;
      if (!m) return;
      for (const material of Array.isArray(m) ? m : [m])
        for (const tex of texturenVon(material))
          // Gerenderte Texturen (Spiegelungen) nie neu hochladen: ohne Bilddaten bricht das Zeichnen ab.
          if (tex.image && !tex.isRenderTargetTexture && !(tex as { isCubeTexture?: boolean }).isCubeTexture && MIT_MIPMAPS.has(tex.minFilter) && tex.anisotropy !== aniso) {
            tex.anisotropy = aniso;
            tex.needsUpdate = true;
          }
    });
  });

  return null;
}
