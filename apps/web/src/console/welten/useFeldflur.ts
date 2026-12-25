import { PLANTS, harvest, plantById, plotAt, plotCount, plotStatus, sow, unlockedPlants, water, waterBalance, type HofState, type PlantId } from '@brett-und-blatt/hof';
import { FRUCHT_FARBEN, type FeldBeet, type FeldflurBindung } from '@brett-und-blatt/world-mutschelbach';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { syncHofToBrezelbach } from '../../lib/hofBrezelbach';
import { loadHof, updateHof, useHof } from '../../lib/hofStore';
import { passSyncSoon } from '../../lib/playerPass';
import { sound } from '../../lib/sound';

/*
 * Die Feldflur in der Stadt: Beete der eigenen Parzelle aus dem Hofstand (derselbe wie unter `#/hof`). Säen, Gießen und
 * Ernten laufen über die Regeln aus `packages/hof`.
 */

const FARBEN: Partial<Record<PlantId, string>> = { weizen: FRUCHT_FARBEN[0], honig: FRUCHT_FARBEN[1], salz: FRUCHT_FARBEN[2], aepfel: FRUCHT_FARBEN[3], kuerbis: FRUCHT_FARBEN[4] };
const fruchtFarbe = (id: PlantId): string => FARBEN[id] ?? FARBEN[plantById(id)?.parents?.[0] ?? 'weizen'] ?? FRUCHT_FARBEN[0];

const wartezeit = (ms: number): string => {
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `${min} Min.`;
  return min % 60 === 0 ? `${min / 60} Std.` : `${Math.floor(min / 60)} Std. ${min % 60} Min.`;
};

/** Ein Beet, wie die Welt es zeigt; rein, damit es sich prüfen lässt. */
export function feldBeet(state: HofState, index: number, now: number, saat: PlantId, tun: (aktion: 'saeen' | 'giessen' | 'ernten') => void, andere: () => void): FeldBeet {
  const stand = plotStatus(state, index, now);
  const plot = plotAt(state, index);
  const plant = plantById(plot?.plant);
  const titel = `Beet ${index + 1}`;
  if (stand === 'empty' || !plant || !plot) {
    const wahl = plantById(saat)!;
    return {
      stand: 'leer',
      stufe: 0,
      titel: `${titel}: leer`,
      text: `${wahl.name} wächst ${wartezeit(wahl.growMs)} und braucht ${wahl.water} Wasser.`,
      knoepfe: [{ label: `${wahl.name} säen`, run: () => tun('saeen') }, ...(unlockedPlants(state).length > 1 ? [{ label: 'Andere Pflanze', run: andere }] : [])],
    };
  }
  const farbe = fruchtFarbe(plant.id);
  if (stand === 'ready') return { stand: 'reif', stufe: 3, farbe, titel: `${plant.name} ist reif`, text: `Bringt ${plant.yield} Ernte in deinen Vorrat.`, knoepfe: [{ label: 'Ernten', run: () => tun('ernten') }] };
  const rest = Math.max(0, (plot.sownAt ?? now) + plant.growMs - now);
  const nass = plot.watered ?? 0;
  const text = `${nass} von ${plant.water} gegossen, ${waterBalance(state)} Wasser in der Kanne.`;
  const knoepfe = nass < plant.water && waterBalance(state) > 0 ? [{ label: 'Gießen', run: () => tun('giessen') }] : [];
  if (stand === 'thirsty') return { stand: 'durstig', stufe: 2, farbe, titel: `${plant.name} braucht Wasser`, text: waterBalance(state) > 0 ? text : `${text} Eine gespielte Partie füllt die Kanne.`, knoepfe };
  return { stand: 'waechst', stufe: rest > plant.growMs / 2 ? 1 : 2, farbe, titel: `${plant.name} wächst noch ${wartezeit(rest)}`, text, knoepfe };
}

/** `aktiv`: nur in der Stadt läuft die Uhr. */
export function useFeldflur(aktiv: boolean, hofOeffnen: () => void): FeldflurBindung {
  const state = useHof();
  const [now, setNow] = useState(() => Date.now());
  const [saat, setSaat] = useState<PlantId>(PLANTS[0]!.id);
  useEffect(() => {
    if (!aktiv) return;
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [aktiv]);
  const tun = useCallback(
    (index: number, aktion: 'saeen' | 'giessen' | 'ernten') => {
      const at = Date.now();
      const before = loadHof();
      const after = aktion === 'saeen' ? sow(before, 'hof', index, saat, at) : aktion === 'giessen' ? water(before, 'hof', index, at) : harvest(before, 'hof', index, at);
      setNow(at);
      if (after === before) return;
      updateHof(() => after);
      syncHofToBrezelbach();
      sound.play('poker-call');
      passSyncSoon(3000);
    },
    [saat],
  );
  const andere = useCallback(() => {
    const frei = unlockedPlants(loadHof());
    setSaat((s) => frei[(frei.findIndex((p) => p.id === s) + 1) % frei.length]!.id);
  }, []);
  return useMemo(
    () => ({
      beete: Array.from({ length: plotCount(state) }, (_, i) => feldBeet(state, i, now, saat, (a) => tun(i, a), andere)),
      wasser: waterBalance(state),
      hofOeffnen,
    }),
    [state, now, saat, tun, andere, hofOeffnen],
  );
}
