/*
 * Graben in der offenen Welt, allein und nur über `#/welt/mutschelbach?graben=1` (#2577, D1). Ohne diesen Link ist in der Stadt
 * nirgends etwas zu graben, und nichts davon geht ins Netz.
 */
import { askConfirm } from '@brett-und-blatt/ui';
import { DIG_START, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt, withGrove, type DigBinding } from '@brett-und-blatt/world-mutschelbach';
import type { Deed, DigWork } from '@brett-und-blatt/graben';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import type { DigSource } from './useDigSave';
import { useDigging } from './useDigging';
import { useDigQuests } from './useDigQuests';

/** Eigene Kennung in der Ablage: Bis die Landschaft umgestellt ist, berührt die Probe nie den Werkort eines Passes. */
const PROBE_ID = 'graben-probe-welt';
const START = { start: DIG_START, inhalt: null };

function openSource(): DigSource {
  const welt = holeSpielWelt();
  return { id: PROBE_ID, world: DIG_VERSIONS, place: digPlace(welt), fresh: () => freshDigSite(welt, PROBE_ID), upgrade: (saved) => withGrove(welt, saved) };
}

export function DigWorld() {
  const [source, setSource] = useState<DigSource | null>(null);
  // Erst nach dem ersten Bild, sonst bliebe der Ladebildschirm aus, solange die Welt entsteht.
  useEffect(() => {
    const timer = window.setTimeout(() => setSource(openSource()));
    return () => window.clearTimeout(timer);
  }, []);
  const { work, bag, gear, make, dropWood, chosen, warning, restart, dug, choose, step } = useDigging(source);
  const countDeeds = useDigQuests(LOBBY_WORLD_ID);
  const onDeeds = useCallback((deeds: readonly Deed[]) => {
    dug(deeds);
    countDeeds(deeds);
  }, [dug, countDeeds]);
  const onMake = useCallback((how: (work: DigWork) => Deed | null) => {
    const deed = make(how);
    if (deed) countDeeds([deed]);
    return deed;
  }, [make, countDeeds]);
  const graben = useMemo<DigBinding | undefined>(
    () => (work && bag && gear ? { work, bag, gear, chosen, onMake, onDropWood: dropWood, warning, onChoose: choose, onStep: step, onDeeds, onRestart: () => void askRestart(restart) } : undefined),
    [work, bag, gear, onMake, dropWood, chosen, warning, choose, step, onDeeds, restart],
  );
  return <ConsoleWorld worldId={LOBBY_WORLD_ID} werk={START} graben={graben} />;
}

async function askRestart(restart: () => void): Promise<void> {
  if (await askConfirm({ title: 'Neu anfangen?', text: 'Gelände, Wald, Beutel, Werkzeug und Werkstatt dieser Probe stehen dann wieder am Anfang.', action: 'Neu anfangen', danger: true })) restart();
}
