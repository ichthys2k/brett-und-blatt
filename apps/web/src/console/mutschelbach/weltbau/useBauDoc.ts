import { WELT_ID, WELT_SEED } from '@brett-und-blatt/world-mutschelbach';
import { festhalten, leeresBau, neuerVerlauf, rueckgaengig, wiederholen, type WeltBau } from '@brett-und-blatt/weltbau';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BaustellenVerbindung, type BaustellenStand } from '../../../lib/baustelle';
import { ladeBau } from '../../../lib/weltbauStore';

/*
 * Das bearbeitete Dokument des Editors (#2116): entweder der eigene Bau dieses Geräts mit Verlauf, oder mit Einladung die
 * gemeinsame Baustelle. Für den Editor sieht beides gleich aus.
 */
const LEER: WeltBau = leeresBau(WELT_ID, WELT_SEED);

export function useBauDoc(einladung: string | null) {
  const [verlauf, setVerlauf] = useState(() => neuerVerlauf(ladeBau()));
  const [live, setLive] = useState<BaustellenStand | null>(null);
  const verbindung = useRef<BaustellenVerbindung | null>(null);

  useEffect(() => {
    if (!einladung) return;
    const v = new BaustellenVerbindung(einladung, setLive);
    verbindung.current = v;
    const druecken = () => v.halte(true);
    // Erst nach den Handlern der 3D-Fläche loslassen: Diese übernehmen beim Loslassen den Strich.
    const loslassen = () => window.setTimeout(() => v.halte(false), 0);
    window.addEventListener('pointerdown', druecken, true);
    window.addEventListener('pointerup', loslassen);
    window.addEventListener('pointercancel', loslassen);
    return () => {
      window.removeEventListener('pointerdown', druecken, true);
      window.removeEventListener('pointerup', loslassen);
      window.removeEventListener('pointercancel', loslassen);
      v.beende();
      verbindung.current = null;
      setLive(null);
    };
  }, [einladung]);

  const gemeinsam = einladung !== null;
  const doc = gemeinsam ? (live?.doc ?? LEER) : verlauf.jetzt;
  return {
    doc,
    live: gemeinsam ? live : null,
    gemeinsam,
    setze: useCallback(
      (next: WeltBau) => (einladung !== null ? verbindung.current?.setze(next) : setVerlauf((v) => festhalten(v, next))),
      [einladung],
    ),
    zurueck: useCallback(() => (einladung !== null ? verbindung.current?.zurueck() : setVerlauf(rueckgaengig)), [einladung]),
    vor: useCallback(() => (einladung !== null ? verbindung.current?.vor() : setVerlauf(wiederholen)), [einladung]),
    zeiger: useCallback((x: number, y: number, z: number) => verbindung.current?.zeiger({ x, y, z }), []),
    kannZurueck: gemeinsam ? (live?.kannZurueck ?? false) : verlauf.zurueck.length > 0,
    kannVor: gemeinsam ? (live?.kannVor ?? false) : verlauf.vor.length > 0,
  };
}
