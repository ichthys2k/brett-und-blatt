import type { OpenRoomListing } from '@brett-und-blatt/online';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { Suspense, lazy, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { summarizeLive, useTischLive } from '../../lib/tischLive';

const TischLiveBoard = lazy(() => import('./TischLiveBoard'));

/** Schmale Bildschirme (Handy): dort nur eine Zeile, damit das Panel die Steuerung nicht verdeckt. */
function useNarrow(): boolean {
  const query = '(max-width: 640px), (max-height: 520px)';
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const on = () => setNarrow(list.matches);
    list.addEventListener('change', on);
    return () => list.removeEventListener('change', on);
  }, []);
  return narrow;
}

/**
 * Zuschauen am Tisch (Mutschelbach): zeigt die laufende öffentliche Partie am Tisch live, ohne die Stadt zu verlassen.
 * Verbunden wird als Tisch-Bildschirm (kein Mitglied, kein Name, nur Zuschauersicht); beim Weggehen trennt die
 * Verbindung. „Groß ansehen“ zeigt dieselbe Verbindung in einem Fenster.
 */
export function TischLive({ gameId, rooms }: { gameId: string; rooms: readonly OpenRoomListing[] | null }) {
  const live = useTischLive(rooms, gameId);
  const narrow = useNarrow();
  const [big, setBig] = useState(false);
  const { state } = live;
  if (live.crowded) return <p className="tischlive-note" role="status">Der Tisch ist umringt.</p>;
  if (live.blocked) return null;
  const game = state?.game;
  if (!state || !state.room || !game) return <p className="tischlive-note" role="status" style={{ opacity: 0.75 }}>Einen Moment, die Partie wird geladen.</p>;
  const summary = summarizeLive(game.session.config.seats, game.session.currentSeats(), game.session.result !== null);
  return (
    <div className="tischlive" style={{ display: 'grid', gap: 6 }}>
      <div className="tischlive-line" role="status" style={{ fontWeight: 600 }}>
        {narrow ? summary.line : summary.names.join(' gegen ')}
      </div>
      {!narrow && (
        <>
          <TischLiveSuspense state={state} maxHeight={130} />
          <div style={{ opacity: 0.85, fontSize: 13 }}>{summary.finished ? 'Partie beendet' : summary.turn.length > 0 ? `${summary.turn.join(' und ')} am Zug` : ''}</div>
        </>
      )}
      <div>
        <KnsButton variant="secondary" onClick={() => setBig(true)}>
          Groß ansehen
        </KnsButton>
      </div>
      {/* Das Panel der Bühne ist verschoben (transform): das Fenster gehört deshalb direkt an den Seitenrumpf. */}
      {big && createPortal(
        <KnsDialog title={summary.line} size="l" style={{ width: 'min(94vw, 960px)', maxWidth: '94vw' }} onClose={() => setBig(false)} actions={<KnsButton onClick={() => setBig(false)}>Schließen</KnsButton>}>
          <TischLiveSuspense state={state} />
        </KnsDialog>,
        document.body,
      )}
    </div>
  );
}

function TischLiveSuspense({ state, maxHeight }: { state: NonNullable<ReturnType<typeof useTischLive>['state']>; maxHeight?: number }) {
  return (
    <Suspense fallback={<p style={{ opacity: 0.75 }}>Das Brett wird geladen.</p>}>
      <TischLiveBoard state={state} {...(maxHeight ? { maxHeight } : {})} />
    </Suspense>
  );
}
