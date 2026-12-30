/* Zustand der Stocherkahnfahrt für die Bühne: Einsteigen, Stange übernehmen und abgeben, Anzeige, Aussteigen. */
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import { abgeben, kannAnlegen, LIEGEPLATZ, neueFahrt, STECKT, uebernehmen, WEIT, type Kahnfahrt, type Phase, type Tour } from '../stocherkahn';

export interface KahnStand {
  selbst: boolean;
  phase: Phase;
  /** Wie weit die Stange schon schräg steht (0 bis 1; über `WARNUNG` wird es Zeit loszulassen). */
  druck: number;
  kmh: number;
  anlegen: boolean;
}

export const WARNUNG = WEIT / STECKT;

/** Was die Bühne vom Kahn braucht. */
export interface KahnSzene {
  ref: RefObject<Kahnfahrt | null>;
  /** Kähne der anderen im Raum. */
  fremde: RefObject<Map<string, { x: number; z: number; yaw: number; sitzt: boolean }>>;
  /** Große Knöpfe der Anzeige (Finger und Maus). */
  knopf: RefObject<{ stossen: boolean; ruder: number }>;
  /** Liegt ein Fenster über der Welt? Dann ruht die Eingabe. */
  offen: RefObject<boolean>;
  nah: (da: boolean) => void;
  melde: (f: Kahnfahrt, satz: string | null) => void;
  ende: (angelegt: boolean) => void;
}

export function useStocherkahn(push: (satz: string) => void, platsch: () => void) {
  const ref = useRef<Kahnfahrt | null>(null);
  const fremde = useRef(new Map<string, { x: number; z: number; yaw: number; sitzt: boolean }>());
  const knopf = useRef({ stossen: false, ruder: 0 });
  const offen = useRef(false);
  const [stand, setStand] = useState<KahnStand | null>(null);
  const [amSteg, setAmSteg] = useState(false);
  const kennung = useRef('');
  const pushRef = useRef(push);
  pushRef.current = push;
  const platschRef = useRef(platsch);
  platschRef.current = platsch;
  const stoesse = useRef(0);

  const melde = useCallback((f: Kahnfahrt, satz: string | null) => {
    if (satz) pushRef.current(satz);
    const k = f.kahn;
    if (k.stoesse > stoesse.current) platschRef.current();
    stoesse.current = k.stoesse;
    const neu: KahnStand = {
      selbst: f.tour === null,
      phase: k.phase,
      druck: k.phase === 'druecken' || k.phase === 'steckt' ? Math.max(0, Math.min(1, Math.round((k.neigung / STECKT) * 20) / 20)) : 0,
      kmh: Math.round(Math.abs(k.v) * 3.6),
      anlegen: kannAnlegen(f),
    };
    const key = Object.values(neu).join('|');
    if (key === kennung.current) return;
    kennung.current = key;
    setStand(neu);
  }, []);

  const ende = useCallback((angelegt: boolean) => {
    ref.current = null;
    knopf.current = { stossen: false, ruder: 0 };
    kennung.current = '';
    setStand(null);
    if (angelegt) pushRef.current('Angelegt. Der Kahn liegt wieder am Steg.');
  }, []);

  // Die Bühne meldet jedes Bild; weitergegeben wird nur ein Wechsel.
  const amStegJetzt = useRef(false);
  const nah = useCallback((da: boolean) => {
    if (da === amStegJetzt.current) return;
    amStegJetzt.current = da;
    setAmSteg(da);
  }, []);
  const szene = useMemo<KahnSzene>(() => ({ ref, fremde, knopf, offen, nah, melde, ende }), [nah, melde, ende]);

  const los = (tour: Tour | null) => {
    ref.current = neueFahrt(tour);
    nah(false);
    melde(ref.current, null);
    pushRef.current(tour ? 'Leinen los! Der Stocherer stößt ab.' : `Leinen los! Halte „Stoßen“ (Leertaste, A oder W), lass los und lenke mit der Stange. Der Steg liegt bei dir am Start.`);
  };
  const stange = () => {
    const f = ref.current;
    if (!f) return;
    if (f.tour) {
      uebernehmen(f);
      pushRef.current('Du hast die Stange. Halte „Stoßen“ und lass los, bevor sie im Schlamm steckt.');
    } else {
      abgeben(f);
      pushRef.current('Der Stocherer übernimmt wieder.');
    }
    melde(f, null);
  };

  return { ref, szene, stand, an: stand !== null, amSteg, los, stange, ende, liegeplatz: LIEGEPLATZ };
}
