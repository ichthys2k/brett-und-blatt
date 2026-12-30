import { KnsActionRow, KnsBanner, KnsSection } from '@brett-und-blatt/ui';
import { useState, useSyncExternalStore } from 'react';
import { disableVoiceReview, downloadReviewKey, enableVoiceReview, subscribeVoiceReview, voiceReviewOn, voiceReviewVersion } from '../../lib/voiceReview';

/** Betreiber: „Vorleser prüfen“ auf diesem Gerät ein- oder ausschalten. */
export function OperatorVoiceReview({ operatorKey }: { operatorKey: string }) {
  useSyncExternalStore(subscribeVoiceReview, voiceReviewVersion);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const on = voiceReviewOn();
  return (
    <KnsSection title="Vorleser prüfen" hint="Zeigt auf diesem Gerät einen Knopf mit den zuletzt vorgelesenen Sätzen. Antippen merkt einen Satz zum neuen Aufnehmen vor.">
      {on ? (
        <>
          <KnsActionRow label="Eingeschaltet" action="Ausschalten" onAction={disableVoiceReview} />
          <KnsActionRow label="Schlüsseldatei für den PC" hint="Einmal in den Downloads-Ordner des PCs, der neu aufnimmt." action="Herunterladen" onAction={downloadReviewKey} />
        </>
      ) : (
        <KnsActionRow
          label="Auf diesem Gerät einschalten"
          hint="Braucht den Betreiber-Schlüssel oben, gespeichert wird er nicht."
          action="Einschalten"
          disabled={busy || operatorKey.trim().length < 16}
          onAction={() => {
            setBusy(true);
            setMessage(null);
            void enableVoiceReview(operatorKey)
              .then(setMessage)
              .finally(() => setBusy(false));
          }}
        />
      )}
      {message && <KnsBanner>{message}</KnsBanner>}
    </KnsSection>
  );
}
