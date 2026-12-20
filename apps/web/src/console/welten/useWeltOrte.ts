import { chainDone } from '@brett-und-blatt/quests';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TafelModel } from '@brett-und-blatt/hud/light';
import { askAlert } from '@brett-und-blatt/ui';
import { BACKSTUBE_ID, builtinChain, matchesAnswer } from '../../lib/escapeQuests';
import { loadStand, newStandDay, serveCustomer, type StandState } from '../../lib/brezelstand';
import { riddleModel, riddlePress, riddleStart, standModel, standPress, standStart, type RiddleUi, type StandUi } from '../../lib/ortTafel';
import { reportLockOpened, saveRun, useRunOf } from '../../lib/raetsel';
import { brezelNehmen, loadTruheGeholt, truheZustand, weltOrtAuskunft, type TruheZustand } from '../../lib/weltOrte';

/** Fenster, das die Welt öffnen kann (liegt über der Welt, die Welt bleibt stehen). */
export type OrtFenster = 'raetsel' | 'kasse' | null;

/**
 * Rätsel-Truhe und Brezelstand in Klötzchenland (Refs #1770, #1769): Zustand der Truhe aus dem Rätsel-Stand dieses Geräts, Auskunft zu
 * den Orten und was die Knöpfe tun. Nur aktiv in der Welt `kloetzchenland` (`active`); sonst tut der Hook nichts.
 */
export function useWeltOrte(active: boolean) {
  const chain = useMemo(() => (active ? builtinChain(BACKSTUBE_ID) : null), [active]);
  const run = useRunOf(chain);
  const [geholt, setGeholt] = useState(() => loadTruheGeholt());
  const [fenster, setFenster] = useState<OrtFenster>(null);
  const zustand: TruheZustand = truheZustand(Boolean(chain && run && chainDone(chain, run)), geholt);
  const auskunft = useCallback((placeId: string) => weltOrtAuskunft(placeId, zustand), [zustand]);
  const aktion = useCallback(
    (placeId: string, actionId: string) => {
      if (placeId === 'truhe' && actionId === 'raetsel') setFenster('raetsel');
      else if (placeId === 'brezelstand' && actionId === 'kasse') setFenster('kasse');
      else if (placeId === 'truhe' && actionId === 'nehmen') {
        if (brezelNehmen() === 'genommen') setGeholt(true);
        else void askAlert({ title: 'Mutschel mitnehmen', text: 'Mit einem eigenen Pass kommt die Mutschel in deinen Beutel. Als Gast bleibt sie in der Truhe liegen.' });
      }
    },
    [],
  );
  // VR (Refs #1770, #1769): dieselben Speicher und Ereignisse wie im Fenster, bedient über die Tafel im Raum.
  const [vr, setVr] = useState(false);
  const [riddleUi, setRiddleUi] = useState<RiddleUi | null>(null);
  const [standUi, setStandUi] = useState<StandUi>(() => standStart());
  const [stand, setStand] = useState<StandState>(() => loadStand());
  useEffect(() => {
    if (fenster === 'raetsel' && chain && run) setRiddleUi(riddleStart(chain, run));
    if (fenster === 'kasse') {
      setStand(loadStand());
      setStandUi(standStart());
    }
    // Nur beim Öffnen eines Fensters neu beginnen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fenster]);
  const schliessen = useCallback(() => setFenster(null), []);
  const press = useCallback(
    (id: string) => {
      if (fenster === 'raetsel' && chain && run && riddleUi) {
        const step = riddlePress(chain, run, riddleUi, id, matchesAnswer);
        if (step.run !== run) saveRun(chain, step.run);
        if (step.opened !== null) reportLockOpened(chain.id, step.opened);
        setRiddleUi(step.ui);
        if (step.close) setFenster(null);
      } else if (fenster === 'kasse') {
        const step = standPress(stand, standUi, id);
        setStandUi(step.ui);
        if (step.serve) setStand(serveCustomer(stand));
        if (step.newDay) setStand(newStandDay(stand));
        if (step.close) setFenster(null);
      }
    },
    [fenster, chain, run, riddleUi, stand, standUi],
  );
  const tafel = useMemo<{ model: TafelModel; onPress: (id: string) => void } | null>(() => {
    if (!vr || !fenster) return null;
    if (fenster === 'raetsel' && chain && run && riddleUi) return { model: riddleModel(chain, run, riddleUi), onPress: press };
    if (fenster === 'kasse') return { model: standModel(stand, standUi), onPress: press };
    return null;
  }, [vr, fenster, chain, run, riddleUi, stand, standUi, press]);
  return { zustand, auskunft, aktion, fenster, schliessen, tafel, setVr, vr };
}
