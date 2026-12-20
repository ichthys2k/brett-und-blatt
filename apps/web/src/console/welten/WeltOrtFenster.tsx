import { KnsDialog } from '@brett-und-blatt/ui';
import { Suspense, lazy, useMemo } from 'react';
import { BACKSTUBE_ID, builtinChain } from '../../lib/escapeQuests';
import type { OrtFenster } from './useWeltOrte';

const RiddlePlayer = lazy(() => import('../quests/RiddlePlayer').then((m) => ({ default: m.RiddlePlayer })));
const StandPlayer = lazy(() => import('../quests/StandPlayer').then((m) => ({ default: m.StandPlayer })));

/**
 * Fenster über der Welt (Refs #1770, #1769): das Zahlenschloss der Rätsel-Truhe oder die Kasse des Brezelstands. Dieselben Spieler wie im
 * Quest-Buch, nur ohne die Welt zu verlassen. Schließen mit Esc, B am Controller (Fokusfalle des Fensters) oder dem Knopf; die Welt hält
 * solange still (`overlayOpen`).
 */
export function WeltOrtFenster({ fenster, onClose }: { fenster: Exclude<OrtFenster, null>; onClose: () => void }) {
  const chain = useMemo(() => (fenster === 'raetsel' ? builtinChain(BACKSTUBE_ID) : null), [fenster]);
  return (
    <KnsDialog title={fenster === 'raetsel' ? 'Rätsel-Truhe' : 'Mutschelstand'} size="l" onClose={onClose} data-welt-ort={fenster}>
      <Suspense fallback={null}>
        {fenster === 'raetsel' && chain && <RiddlePlayer chain={chain} onBack={onClose} />}
        {fenster === 'kasse' && <StandPlayer onClose={onClose} />}
      </Suspense>
    </KnsDialog>
  );
}
