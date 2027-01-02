/*
 * Weltkrümmung in Mutschelbach: auf starken Geräten mittlere Stärke. Mit dem Testlink `kruemmung=…` (aus, leicht, mittel,
 * stark, kugel) wechselt eine kleine Tafel die Stärke (auch Taste K), schaltet das Weglassen hinter dem Horizont um und
 * zeigt, was je Bild gezeichnet wird.
 */

import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { KRUEMMUNG_STANDARD, KRUEMMUNG_STUFEN, folgeAuge, installiereKruemmung, kVon, setzeKruemmung, stufeAusAdresse, wirksameStufe, type KruemmungStufe } from '@brett-und-blatt/welt3d/kruemmung';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { WASSER_Y } from '../geo/hoehe';

export interface Kruemmung {
  /** Mit Testlink: Tafel, Taste K und Messzeile. */
  test: boolean;
  stufe: KruemmungStufe;
  horizont: boolean;
  setStufe: (s: KruemmungStufe) => void;
  setHorizont: (an: boolean) => void;
  /** Messzeile, von der Szene direkt beschrieben. */
  zahlen: RefObject<HTMLDivElement | null>;
}

export function useKruemmung(): Kruemmung {
  // Vor dem ersten Bild einbauen: Stoffe, die schon übersetzt sind, krümmen sich nicht.
  const [start] = useState(() => {
    installiereKruemmung();
    return typeof window === 'undefined' ? null : stufeAusAdresse(window.location.href);
  });
  const test = start !== null;
  const [stufe, setStufe] = useState<KruemmungStufe>(start ?? KRUEMMUNG_STANDARD);
  const [horizont, setHorizont] = useState(true);
  const zahlen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!test) return;
    const taste = (e: KeyboardEvent) => {
      if (e.code !== 'KeyK' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      setStufe((s) => KRUEMMUNG_STUFEN[(KRUEMMUNG_STUFEN.findIndex((x) => x.id === s) + 1) % KRUEMMUNG_STUFEN.length]!.id);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [test]);
  return { test, stufe, horizont, setStufe, setHorizont, zahlen };
}

export function KruemmungSzene({ probe, brille }: { probe: Kruemmung; brille: boolean }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const { stufe } = useGrafik();
  const k = kVon(wirksameStufe(probe.stufe, probe.test, stufe, brille));
  useEffect(() => {
    setzeKruemmung(k, { horizont: probe.horizont, boden: WASSER_Y - 1 });
    return () => setzeKruemmung(0);
  }, [k, probe.horizont]);
  useEffect(() => folgeAuge(scene), [scene]);
  useEffect(() => {
    if (!probe.test) return;
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl, probe.test]);
  const takt = useRef({ seit: 0, bilder: 0 });
  useFrame(() => {
    if (!probe.test) return;
    // Die Zähler stehen noch auf dem vorigen Bild, samt Schatten.
    const { calls, triangles } = gl.info.render;
    gl.info.reset();
    const t = takt.current;
    t.bilder += 1;
    const jetzt = performance.now();
    if (jetzt - t.seit < 1000) return;
    const bps = Math.round((t.bilder * 1000) / (jetzt - t.seit));
    t.seit = jetzt;
    t.bilder = 0;
    const el = probe.zahlen.current;
    if (el) el.textContent = `${calls} Aufrufe · ${Math.round(triangles / 1000)}k Dreiecke · ${bps} Bilder/s`;
  }, -100);
  return null;
}

const KNOPF: CSSProperties = { minWidth: 44, minHeight: 44, padding: '0 0.6rem', border: '2px solid #1b2631', borderRadius: 10, background: '#fffdf5', color: '#1b2631', font: '700 14px system-ui', cursor: 'pointer' };
const AN: CSSProperties = { ...KNOPF, background: '#1b2631', color: '#fffdf5' };

export function KruemmungTafel({ probe }: { probe: Kruemmung }) {
  return (
    <div style={{ position: 'absolute', left: '50%', top: 64, transform: 'translateX(-50%)', zIndex: 7, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, width: 'max-content', maxWidth: 'calc(100% - 180px)' }}>
      <div style={{ ...KNOPF, minHeight: 0, padding: '0.2rem 0.5rem', cursor: 'default' }}>Krümmung (K)</div>
      {KRUEMMUNG_STUFEN.map((s) => (
        <button key={s.id} type="button" style={probe.stufe === s.id ? AN : KNOPF} aria-pressed={probe.stufe === s.id} onClick={() => probe.setStufe(s.id)}>
          {s.name}
        </button>
      ))}
      <button type="button" style={probe.horizont ? AN : KNOPF} aria-pressed={probe.horizont} onClick={() => probe.setHorizont(!probe.horizont)}>
        Horizont weglassen
      </button>
      <div ref={probe.zahlen} style={{ ...KNOPF, minHeight: 0, padding: '0.2rem 0.5rem', cursor: 'default', font: '600 12px system-ui', flexBasis: '100%', textAlign: 'center' }} />
    </div>
  );
}
