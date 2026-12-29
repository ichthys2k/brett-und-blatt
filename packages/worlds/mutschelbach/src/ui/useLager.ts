/** Rohstofflager beim Graben: was unter den Füßen noch liegt, die Zeichen für die Karte und eine Meldung bei jedem Fund. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DigWork } from '@brett-und-blatt/graben';
import { materialOf } from '@brett-und-blatt/gelaende';
import { Lagerbuch, bekannteLager, lagerEintraege, lagerSatz, lagerStufen, lagerUnter, type LagerStufe } from '../lagerstand';
import type { Erkundung } from '../karte/erkundet';
import type { KartenEintrag } from '../karte/namen';

/** So oft wird beim Graben nachgerechnet. */
const EVERY_MS = 1000;
const VOLL: ReadonlyMap<string, LagerStufe> = new Map();
const KEINE: readonly KartenEintrag[] = [];

/** `feet`: wo die Figur zu Fuß steht, sonst `null`. Ohne `work` gibt es nichts zu graben und auch keine Zeichen. */
export function useLager(work: DigWork | undefined, feet: readonly [number, number] | null, erkundet: Erkundung, melde: (text: string) => void): { note: string | null; eintraege: readonly KartenEintrag[] } {
  const [stufen, setStufen] = useState(VOLL);
  useEffect(() => {
    if (!work) return undefined;
    const buch = new Lagerbuch((i, j) => work.mayChange(i, j));
    let gerechnet = -1;
    const rechne = () => {
      if (work.changes === gerechnet) return;
      gerechnet = work.changes;
      const neu = lagerStufen(buch, work.pitStates());
      setStufen((alt) => (alt.size === neu.size && [...neu].every(([id, s]) => alt.get(id) === s) ? alt : neu));
    };
    rechne();
    const timer = window.setInterval(rechne, EVERY_MS);
    return () => {
      window.clearInterval(timer);
      setStufen(VOLL);
    };
  }, [work]);

  // Was beim Ankommen schon auf der Karte steht, ist kein Fund.
  const bekannt = useRef<Set<string> | null>(null);
  const meldeRef = useRef(melde);
  meldeRef.current = melde;
  const { version } = erkundet;
  const an = work !== undefined;
  useEffect(() => {
    if (!an) return;
    const jetzt = bekannteLager(erkundet);
    const vorher = bekannt.current;
    bekannt.current = new Set(jetzt.map((v) => v.id));
    if (vorher) for (const v of jetzt) if (!vorher.has(v.id)) meldeRef.current(`${materialOf(v.stoff).name} gefunden! Das Lager steht jetzt auf deiner Karte.`);
  }, [an, erkundet, version]);

  const eintraege = useMemo(() => (an ? lagerEintraege(stufen) : KEINE), [an, stufen]);
  const hier = an && feet ? lagerUnter(feet[0], feet[1]) : null;
  return { eintraege, note: hier && lagerSatz(hier, stufen.get(hier.id) ?? 'voll') };
}
