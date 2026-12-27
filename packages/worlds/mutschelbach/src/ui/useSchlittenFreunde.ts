/*
 * Einladung zum Schlittenrennen mit Freunden. Nur in privaten Räumen und unter Leuten der eigenen Party; wer mitfahren
 * will, sagt ausdrücklich zu. Die Fahrt selbst rechnet `useSchlitten`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { FAHRER_MAX, RUF_SEKUNDEN, type SchlittenNachricht } from '../schlitten/gemeinsam';

export type Ruf =
  | { art: 'aus' }
  | { art: 'ruft'; dabei: readonly string[] }
  | { art: 'eingeladen'; von: string }
  | { art: 'zugesagt'; von: string };

export interface FreundeUmfeld {
  ich: string | null;
  /** Darf diese Person einladen und eingeladen werden? */
  erlaubt: (id: string) => boolean;
  name: (id: string) => string | undefined;
  sende: (n: SchlittenNachricht) => void;
  melde: (text: string) => void;
  /** Sitzt man schon auf dem Schlitten? */
  unterwegs: () => boolean;
  starte: (wer: { id: string; name: string }[]) => void;
  fahrt: (von: string, n: SchlittenNachricht) => void;
}

export function useSchlittenFreunde(umfeld: FreundeUmfeld) {
  const u = useRef(umfeld);
  u.current = umfeld;
  const [ruf, setRuf] = useState<Ruf>({ art: 'aus' });
  const rufRef = useRef(ruf);
  const setze = useCallback((r: Ruf) => {
    rufRef.current = r;
    setRuf(r);
  }, []);

  const starte = useCallback((wer: readonly string[]) => {
    const { ich, name } = u.current;
    u.current.starte(wer.map((id) => ({ id, name: id === ich ? 'Du' : (name(id) ?? 'Jemand') })));
  }, []);

  const rufen = useCallback(() => {
    u.current.sende({ k: 'ruf' });
    setze({ art: 'ruft', dabei: [] });
  }, [setze]);

  /** Als Gastgeber losfahren. */
  const los = useCallback(() => {
    const r = rufRef.current;
    const { ich, sende, melde } = u.current;
    if (r.art !== 'ruft' || !ich) return;
    setze({ art: 'aus' });
    const dabei = r.dabei.filter((id) => u.current.name(id) !== undefined);
    if (dabei.length === 0) {
      sende({ k: 'ab' });
      melde('Gerade fährt niemand mit.');
      return;
    }
    const wer = [ich, ...dabei];
    sende({ k: 'los', wer });
    starte(wer);
  }, [setze, starte]);

  const mitfahren = useCallback(() => {
    const r = rufRef.current;
    if (r.art !== 'eingeladen') return;
    u.current.sende({ k: 'mit', zu: r.von });
    setze({ art: 'zugesagt', von: r.von });
  }, [setze]);

  /** Einladung ablehnen, Zusage oder eigenen Ruf zurücknehmen. */
  const abbrechen = useCallback(() => {
    const r = rufRef.current;
    if (r.art === 'ruft') u.current.sende({ k: 'ab' });
    else if (r.art === 'zugesagt') u.current.sende({ k: 'doch', zu: r.von });
    setze({ art: 'aus' });
  }, [setze]);

  const empfang = useCallback(
    (von: string, n: SchlittenNachricht) => {
      const { ich, erlaubt, name, melde, unterwegs } = u.current;
      const r = rufRef.current;
      if (n.k === 'stand' || n.k === 'ziel' || n.k === 'raus') {
        u.current.fahrt(von, n);
        return;
      }
      if (!ich || !erlaubt(von) || name(von) === undefined) return;
      if (n.k === 'ruf') {
        if (unterwegs() || r.art !== 'aus') return;
        setze({ art: 'eingeladen', von });
        melde(`${name(von)} lädt dich zum Schlittenrennen ein.`);
      } else if (n.k === 'mit' && n.zu === ich && r.art === 'ruft') {
        if (!r.dabei.includes(von) && r.dabei.length < FAHRER_MAX - 1) setze({ art: 'ruft', dabei: [...r.dabei, von] });
      } else if (n.k === 'doch' && n.zu === ich && r.art === 'ruft') {
        setze({ art: 'ruft', dabei: r.dabei.filter((id) => id !== von) });
      } else if (n.k === 'ab' && (r.art === 'eingeladen' || r.art === 'zugesagt') && r.von === von) {
        setze({ art: 'aus' });
      } else if (n.k === 'los' && r.art !== 'aus' && r.art !== 'ruft' && r.von === von) {
        setze({ art: 'aus' });
        // Nur wer zugesagt hat, wird mitgenommen.
        if (r.art === 'zugesagt' && n.wer.includes(ich)) starte(n.wer);
      }
    },
    [setze, starte],
  );

  // Einladungen verfallen; der Gastgeber fährt dann mit denen los, die zugesagt haben.
  const art = ruf.art;
  useEffect(() => {
    if (art === 'aus') return;
    const t = window.setTimeout(() => (art === 'ruft' ? los() : setze({ art: 'aus' })), (RUF_SEKUNDEN + (art === 'ruft' ? 0 : 5)) * 1000);
    return () => window.clearTimeout(t);
  }, [art, los, setze]);

  return { ruf, rufen, los, mitfahren, abbrechen, empfang };
}
