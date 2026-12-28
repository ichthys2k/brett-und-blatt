/*
 * Graben in der offenen Welt, allein und nur über `#/welt/mutschelbach?graben=1` (#2577, D1). Ohne diesen Link ist in der Stadt
 * nirgends etwas zu graben, und nichts davon geht ins Netz.
 *
 * `?abbauberg=<Kennung>` beginnt an einem gemeinsamen Berg (Schalter `abbauberge`): eigener Stand, und an allen vier Bergen graben
 * alle, die gerade da sind. Der Hang ist derselbe, für Werkbank und Holz.
 */
import { askConfirm } from '@brett-und-blatt/ui';
import { DIG_START, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt, nearDigSite, withGrove, MINE_STARTS, type DigBinding } from '@brett-und-blatt/world-mutschelbach';
import { GUIDE_SPEAKER, type Deed, type DigWork } from '@brett-und-blatt/graben';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QUEST_FIGURES } from '../../lib/questFigures';
import { useQuestVoice } from '../../lib/questVoice';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import type { DigSource } from './useDigSave';
import { useDigging } from './useDigging';
import { useMines } from './useMines';
import { useDigQuests } from './useDigQuests';

/** Eigene Kennung in der Ablage: Bis die Landschaft umgestellt ist, berührt die Probe nie den Werkort eines Passes. */
const PROBE_ID = 'graben-probe-welt';
const START = { start: DIG_START, inhalt: null };

const MINES_ID = 'abbauberg-probe';

function openSource(mines: boolean): DigSource {
  const welt = holeSpielWelt();
  // Am Konto des Bergs hängt die Kennung des Werkorts, deshalb ist sie hier jedes Mal neu und zufällig.
  if (mines) return { id: MINES_ID, world: DIG_VERSIONS, place: digPlace(welt), fresh: () => freshDigSite(welt, crypto.randomUUID()) };
  return { id: PROBE_ID, world: DIG_VERSIONS, place: digPlace(welt), fresh: () => freshDigSite(welt, PROBE_ID), upgrade: (saved) => withGrove(welt, saved) };
}

/** `mine`: Kennung des Bergs, an dem es losgeht. */
export function DigWorld({ mine }: { mine?: string | undefined }) {
  const mines = mine !== undefined && MINE_STARTS[mine] !== undefined;
  const [source, setSource] = useState<DigSource | null>(null);
  // Erst nach dem ersten Bild, sonst bliebe der Ladebildschirm aus, solange die Welt entsteht.
  useEffect(() => {
    const timer = window.setTimeout(() => setSource(openSource(mines)));
    return () => window.clearTimeout(timer);
  }, [mines]);
  const { work, bag, gear, make, dropWood, chosen, warning, saves, refresh, restart, dug, choose, step } = useDigging(source);
  const { near: nearMine, note, forget } = useMines(mines, work, source?.place ?? null, saves, refresh);
  const near = useCallback((x: number, z: number) => nearMine(x, z) || nearDigSite(x, z), [nearMine]);
  const again = useCallback(() => {
    if (mines) forget();
    restart();
  }, [mines, forget, restart]);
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
  const [line, setLine] = useState<string | null>(null);
  const items = useMemo(() => (line ? [{ speaker: GUIDE_SPEAKER, text: line }] : []), [line]);
  const { speaks, say } = useQuestVoice(items);
  const sayRef = useRef(() => undefined as void);
  sayRef.current = () => say(items);
  const guide = useMemo(() => ({ portrait: QUEST_FIGURES[GUIDE_SPEAKER]!.portrait!, onSay: setLine, onRepeat: speaks ? () => sayRef.current() : undefined }), [speaks]);
  const graben = useMemo<DigBinding | undefined>(
    () => (work && bag && gear ? { work, bag, gear, chosen, onMake, onDropWood: dropWood, warning: warning ?? note, onChoose: choose, onStep: step, onDeeds, onRestart: () => void askRestart(again, mines), ...(mines ? { near } : { guide }) } : undefined),
    [work, bag, gear, onMake, dropWood, chosen, warning, note, choose, step, onDeeds, guide, again, mines, near],
  );
  const werk = useMemo(() => (mines ? { start: MINE_STARTS[mine]!, inhalt: null } : START), [mines, mine]);
  return <ConsoleWorld worldId={LOBBY_WORLD_ID} werk={werk} graben={graben} />;
}

async function askRestart(restart: () => void, mines: boolean): Promise<void> {
  if (await askConfirm({ title: 'Neu anfangen?', text: `Gelände, Wald, Beutel, Werkzeug und Werkstatt dieser Probe stehen dann wieder am Anfang.${mines ? ' Auch dein Eintrag an den gemeinsamen Bergen wird gelöscht; die Berge selbst bleiben, wie sie sind.' : ''}`, action: 'Neu anfangen', danger: true })) restart();
}
