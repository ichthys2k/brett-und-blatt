/** Führt das Sammelbuch des Aufbauspiels: merkt Funde aus Taten und vom Weg und meldet, was neu ist. */
import type { Deed } from '@brett-und-blatt/graben';
import { loadCollectionBook, markCollected } from '@brett-und-blatt/hud';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AUFBAUBUCH_WORLD, Fundsucher, aufbauBuch, aufbauZahl, fundMeldung, fundeAusTaten, neueFunde, type AufbauStand, type Sache } from '../aufbaubuch';
import type { Welt } from '../welt';

const laden = (): AufbauStand => loadCollectionBook()[AUFBAUBUCH_WORLD] ?? {};

export function useAufbaubuch({ welt, an, hier, melde }: {
  welt: Welt;
  /** Nur im Aufbauspiel. */
  an: boolean;
  /** Wo die Figur zu Fuß steht; `null`, solange sie fliegt oder fährt. */
  hier: readonly [number, number] | null;
  melde: (text: string) => void;
}) {
  const [stand, setStand] = useState<AufbauStand>(laden);
  const gemerkt = useRef(stand);
  const sucher = useRef<Fundsucher | null>(null);
  const meldeRef = useRef(melde);
  meldeRef.current = melde;

  const merke = useCallback((funde: readonly Sache[]) => {
    const neu = neueFunde(gemerkt.current, funde);
    if (neu.length === 0) return;
    const weiter: Record<string, readonly string[]> = { ...gemerkt.current };
    for (const s of neu) weiter[s.abschnitt] = [...(weiter[s.abschnitt] ?? []), s.id];
    // Auch bei vollem Speicher gilt der Fund bis zum Neuladen.
    for (const abschnitt of new Set(neu.map((s) => s.abschnitt))) markCollected(AUFBAUBUCH_WORLD, abschnitt, weiter[abschnitt]!);
    gemerkt.current = weiter;
    setStand(weiter);
    meldeRef.current(fundMeldung(neu));
  }, []);

  const x = hier?.[0];
  const z = hier?.[1];
  useEffect(() => {
    if (!an || x === undefined || z === undefined) return;
    sucher.current ??= new Fundsucher(welt);
    merke(sucher.current.an(x, z));
  }, [an, x, z, welt, merke]);
  // Eine umgebaute Welt hat andere Pflanzen.
  useEffect(() => () => void (sucher.current = null), [welt]);

  const taten = useCallback((deeds: readonly Deed[]) => {
    if (an) merke(fundeAusTaten(deeds));
  }, [an, merke]);

  return { taten, zahl: aufbauZahl(stand), buch: () => aufbauBuch(stand) };
}
