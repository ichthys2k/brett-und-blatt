/* Mats' Karte für den eigenen Zug: Aussehen wie in der Starthilfe, mit Vorlesen, wo es eine Aufnahme gibt. */
import { Icon } from '@brett-und-blatt/ui';
import { useMemo, useSyncExternalStore } from 'react';
import { useGeberBild } from '../../lib/useGeberBild';
import { QUEST_FIGURES } from '../../lib/questFigures';
import { useQuestVoice } from '../../lib/questVoice';
import { useRecorded } from '../fabrikGelaende/useFactoryGuide';
import { nearLine, needOf } from './railGuide';

const SPEAKER = 'Maulwurf Mats';

/** `step` lässt den passenden Knopf blinken (`data-schritt`). */
export function MatsCard({ line, step }: { line: string; step?: string | undefined }) {
  const items = useMemo(() => [{ speaker: SPEAKER, text: line }], [line]);
  const { speaks, say } = useQuestVoice(items);
  const recorded = useRecorded(line);
  const portrait = useGeberBild(SPEAKER, true, QUEST_FIGURES[SPEAKER]!.portrait)!;
  return (
    <div className="mutschelbach-mats hfa-mats" data-mats="" data-schritt={step}>
      <img src={portrait} alt="" width={44} height={44} />
      <span role="status">{line}</span>
      {speaks && recorded && (
        <button type="button" aria-label="Noch einmal vorlesen" onClick={() => say(items)}><Icon name="lautsprecher" size={20} /></button>
      )}
    </div>
  );
}

/** Die Karte draußen und in der Bauansicht. */
export function RailMats({ runner, rails, building, earth }: {
  runner: { subscribe: (l: () => void) => () => void; version: number; works: Parameters<typeof needOf>[0] };
  rails: number;
  building: boolean;
  /** Was der Erdbau einer Planung gerade braucht; geht vor. */
  earth?: (() => string | null) | undefined;
}) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const need = needOf(runner.works, rails);
  const line = earth?.();
  return line ? <MatsCard line={line} /> : <MatsCard line={nearLine(need, building)} step={need} />;
}
