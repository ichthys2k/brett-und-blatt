/* Finger und Maus in der Bauansicht: rechnet den Zeiger auf die Baufläche um und zeichnet das Geisterbild. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { Bauer, Werkzeug } from './bauer';
import { FLAECHE } from './flaeche';
import { Geist } from './geist';
import type { Werk } from './werk';

/** Ein Finger, der sich weniger bewegt, tippt. */
const TIPPEN_PX = 10;

/** Mit diesen Werkzeugen schiebt ein Finger die Ansicht, Antippen wirkt. */
export const SCHIEBT: ReadonlySet<Werkzeug['art']> = new Set(['schauen', 'tragen', 'esel']);

export interface LupenOrt { x: number; y: number; feld: number }

export function BauZeiger({ bauer, werk, onLupe }: { bauer: Bauer; werk: Werk; onLupe: (ort: LupenOrt | null) => void }) {
  const { camera, gl } = useThree();
  const geist = useMemo(() => new Geist(FLAECHE.x1 - FLAECHE.x0), []);
  useEffect(() => {
    geist.root.position.set(FLAECHE.x0, 0, FLAECHE.z0);
    return () => geist.dispose();
  }, [geist]);

  useEffect(() => {
    const el = gl.domElement;
    const strahl = new Raycaster();
    const boden = new Plane(new Vector3(0, 1, 0), -0.1);
    const punkt = new Vector3();
    const finger = new Set<number>();
    let fuehrt: number | null = null;
    let ab: [number, number] = [0, 0];
    let bewegt = false;

    /** Ort in Feldern; außerhalb der Fläche `null`, mit `innen` stattdessen der nächste Rand. */
    const ort = (e: PointerEvent, innen = false): { x: number; y: number; feld: number } | null => {
      const bau = werk.stand.bau;
      const r = el.getBoundingClientRect();
      strahl.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      if (!bau || !strahl.ray.intersectPlane(boden, punkt)) return null;
      let [x, y] = [punkt.x - FLAECHE.x0, punkt.z - FLAECHE.z0];
      if (!innen && (x < 0 || y < 0 || x >= bau.breite || y >= bau.hoehe)) return null;
      x = Math.min(bau.breite - 0.01, Math.max(0, x));
      y = Math.min(bau.hoehe - 0.01, Math.max(0, y));
      return { x, y, feld: Math.floor(y) * bau.breite + Math.floor(x) };
    };
    const schiebt = (): boolean => SCHIEBT.has(bauer.werkzeug.art);
    const ende = (): void => {
      fuehrt = null;
      onLupe(null);
    };

    const runter = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') finger.add(e.pointerId);
      if (finger.size > 1) {
        bauer.merkeZweiFinger();
        // Zweiter Finger: abbrechen, ab jetzt bewegt sich die Ansicht.
        if (fuehrt !== null) bauer.brich();
        return ende();
      }
      if (e.button !== 0) return;
      const o = ort(e);
      if (!o) return;
      fuehrt = e.pointerId;
      ab = [e.clientX, e.clientY];
      bewegt = false;
      if (!schiebt()) bauer.druecke(o.feld);
    };
    const zieh = (e: PointerEvent): void => {
      if (fuehrt === null) {
        if (e.pointerType === 'mouse' && e.buttons === 0 && e.target === el) bauer.setzeZeiger(ort(e)?.feld ?? null);
        return;
      }
      if (e.pointerId !== fuehrt) return;
      if (Math.hypot(e.clientX - ab[0], e.clientY - ab[1]) > TIPPEN_PX) bewegt = true;
      if (!bewegt || schiebt()) return;
      const o = ort(e, true)!;
      if (!o) return;
      bauer.ziehe(o.feld, o.x, o.y);
      // Rahmen und Plan sieht man ohne Lupe besser.
      if (e.pointerType !== 'touch' || !bauer.zieht || bauer.werkzeug.art === 'kopieren' || bauer.werkzeug.art === 'falten') return;
      const { entwurf, werkzeug } = bauer;
      const r = el.getBoundingClientRect();
      onLupe({ x: e.clientX - r.left, y: e.clientY - r.top, feld: (werkzeug.art === 'bahn' || werkzeug.art === 'schnell') && entwurf ? entwurf[entwurf.length - 1]! : o.feld });
    };
    const hoch = (e: PointerEvent): void => {
      finger.delete(e.pointerId);
      if (e.pointerId !== fuehrt) return;
      ende();
      const o = ort(e, true);
      if (!o) return void bauer.brich();
      if (!schiebt()) bauer.lasseLos(o.feld);
      else if (!bewegt) bauer.tippe(o.feld);
      // Ein Finger schwebt nicht: Nach dem Loslassen gibt es keinen Zeiger mehr.
      if (e.pointerType === 'touch') bauer.setzeZeiger(null);
    };
    const abbruch = (e: PointerEvent): void => {
      finger.delete(e.pointerId);
      if (e.pointerId !== fuehrt) return;
      bauer.brich();
      ende();
    };
    const weg = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && fuehrt === null) bauer.setzeZeiger(null);
    };
    const kein = (e: Event): void => e.preventDefault();
    el.addEventListener('pointerdown', runter);
    window.addEventListener('pointermove', zieh);
    window.addEventListener('pointerup', hoch);
    window.addEventListener('pointercancel', abbruch);
    el.addEventListener('pointerleave', weg);
    el.addEventListener('contextmenu', kein);
    return () => {
      el.removeEventListener('pointerdown', runter);
      window.removeEventListener('pointermove', zieh);
      window.removeEventListener('pointerup', hoch);
      window.removeEventListener('pointercancel', abbruch);
      el.removeEventListener('pointerleave', weg);
      el.removeEventListener('contextmenu', kein);
      onLupe(null);
    };
  }, [camera, gl, bauer, werk, onLupe]);

  useFrame(() => {
    const { bau } = werk.stand;
    if (bau) geist.zeige(bauer.vorschau, bau.breite, !SCHIEBT.has(bauer.werkzeug.art));
  });
  return <primitive object={geist.root} />;
}
