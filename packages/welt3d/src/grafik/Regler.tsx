/*
 * Gehört in jeden Welt-`<Canvas>`: misst die Bildrate für „Automatisch“, begrenzt sie auf sparsamen Geräten, schärft die
 * Texturen passend zur Stufe und zeigt auf Wunsch Bilder je Sekunde an.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { LinearMipmapLinearFilter, LinearMipmapNearestFilter, NearestMipmapLinearFilter, NearestMipmapNearestFilter, MeshBasicMaterial, Texture, type Material, type Mesh, type MinificationTextureFilter } from 'three';
import { setzeBodenWeite } from '@brett-und-blatt/kenney3d';
import { BENCH, BENCH_KLEIN_DPR, BENCH_OHNE, type BenchProbe } from './bench';
import { ZIEL, darfSelbstSchalten, meldeStufe, regler, useGrafik } from './store';
import { STUFEN, naechsterTakt, zaehleBild } from './stufen';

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
  const clock = useThree((s) => s.clock);
  const invalidate = useThree((s) => s.invalidate);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const setDpr = useThree((s) => s.setDpr);
  const { wahl, stufe, takt, anzeige } = useGrafik();
  const schaerfenIn = useRef(0);
  const zaehler = useRef({ zeit: 0, bilder: 0 });
  const feld = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setzeBodenWeite(STUFEN[stufe]!.weite);
    schaerfenIn.current = 0;
  }, [stufe]);

  // Begrenzte Bildrate: r3f zeichnet nur noch auf Zuruf, und den gibt es im gewünschten Takt.
  useEffect(() => {
    if (!takt) return;
    const schalte = (art: 'always' | 'demand') => {
      // r3f stellt beim Umschalten die Uhr auf null; Bewegungen, die an ihr hängen, sollen nicht springen.
      const zeit = clock.elapsedTime;
      setFrameloop(art);
      clock.elapsedTime = zeit;
      invalidate();
    };
    schalte('demand');
    let bild = 0;
    let faellig = 0;
    const lauf = (jetzt: number) => {
      bild = requestAnimationFrame(lauf);
      const naechste = naechsterTakt(faellig, jetzt, takt);
      if (naechste === null) return;
      faellig = naechste;
      invalidate();
    };
    bild = requestAnimationFrame(lauf);
    return () => {
      cancelAnimationFrame(bild);
      schalte('always');
    };
  }, [takt, clock, invalidate, setFrameloop]);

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

  // Benchmark: Zähler über alle Durchgänge eines Bildes (auch Schatten und Leuchten) statt nur über den letzten.
  useEffect(() => {
    if (!BENCH) return;
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);

  // Vergleichsmessung: ein Teil des Zeichnens fällt weg (siehe `BENCH_OHNE`).
  useEffect(() => {
    if (BENCH_OHNE !== 'flach' && BENCH_OHNE !== 'leer') return;
    const flach = BENCH_OHNE === 'flach' ? new MeshBasicMaterial({ color: '#9aa57f' }) : null;
    if (flach) scene.overrideMaterial = flach;
    else scene.visible = false;
    return () => {
      scene.overrideMaterial = null;
      scene.visible = true;
      flach?.dispose();
    };
  }, [scene]);

  useFrame((_, dt) => {
    // Die Ansicht setzt ihre Pixeldichte bei Änderungen neu, deshalb je Bild geprüft.
    if (BENCH_OHNE === 'klein' && gl.getPixelRatio() !== BENCH_KLEIN_DPR) setDpr(BENCH_KLEIN_DPR);
    const vr = gl.xr.isPresenting;
    if (BENCH) {
      const w = window as Window & { __bubBench?: BenchProbe };
      w.__bubBench = { frames: (w.__bubBench?.frames ?? 0) + 1, calls: gl.info.render.calls, triangles: gl.info.render.triangles, stufe, dpr: gl.getPixelRatio() };
      gl.info.reset();
    }
    if (wahl === 'auto' && !vr && darfSelbstSchalten() && zaehleBild(regler, ZIEL, dt)) meldeStufe();

    if (feld.current) {
      const z = zaehler.current;
      z.zeit += dt;
      z.bilder += 1;
      if (z.zeit >= 0.5) {
        feld.current.textContent = `${Math.round(z.bilder / z.zeit)} Bilder/s · Stufe ${stufe + 1} · ${gl.getPixelRatio().toFixed(2)}×${takt ? ` · Takt ${takt}` : ''}`;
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
