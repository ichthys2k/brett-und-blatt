import { KnsActionRow, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { countdownText, spielabendAt, spielabendDateText } from '../lib/spielabend';

/** Die Uhrzeit, neu zu jeder vollen Minute. */
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 60_000 - (Date.now() % 60_000));
    return () => window.clearTimeout(timer);
  }, [now]);
  return now;
}

/**
 * Karte „Spielabend“ auf „Jetzt“: Tag, Uhrzeit und Countdown; während des Abends ein Knopf zu einem Tisch.
 * `openTables`: wartet ein Tisch auf Mitspieler? `null`, solange die Liste noch kommt (dann ohne Knopf).
 */
export function SpielabendCard({ openTables, busy, onShowTables, onCreate }: { openTables: boolean | null; busy: boolean; onShowTables(): void; onCreate(): void }) {
  const now = useMinute();
  const abend = spielabendAt(now);
  return (
    <KnsSection title={abend.running ? t('console.evening.running') : t('console.evening.title')}>
      <KnsInfoRow label={spielabendDateText(abend)} value={countdownText(abend, now)} />
      {abend.running && openTables !== null && (
        <KnsActionRow
          label={openTables ? t('console.evening.open') : t('console.evening.none')}
          action={openTables ? t('console.evening.show') : t('console.online.create')}
          variant="primary"
          disabled={!openTables && busy}
          onAction={openTables ? onShowTables : onCreate}
        />
      )}
    </KnsSection>
  );
}
