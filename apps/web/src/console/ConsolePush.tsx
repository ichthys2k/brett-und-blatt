import { KnsBanner, KnsLinkRow, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../i18n';
import { useFeature } from '../lib/features';
import { disablePush, enablePush, pushAvailability, type PushSubscribeMessage } from '../lib/push';
import { paths } from '../lib/router';

/**
 * „Hinweise aufs Gerät“ (Web Push, #242) als Abschnitt der Konsole (#635): Nachbau von `components/PushToggle.tsx`
 * aus `Kns…`-Zeilen. Unsichtbar ohne Schlüssel im Build oder ohne Unterstützung im Browser; Berechtigung und Abo
 * gibt es nur auf Knopfdruck.
 */
export function ConsolePush({ enabled, onEnable, onDisable, note, explain }: { enabled: boolean; onEnable: (message: PushSubscribeMessage) => void; onDisable: () => void; note?: string; explain?: string }) {
  const [problem, setProblem] = useState<'denied' | 'error' | null>(null);
  const [busy, setBusy] = useState(false);
  const hints = useFeature('push-hinweise');
  const availability = hints ? pushAvailability() : 'hidden';
  if (availability === 'hidden') return null;
  const toggle = async (on: boolean) => {
    setBusy(true);
    setProblem(null);
    if (on) {
      const result = await enablePush();
      setBusy(false);
      if (result.ok) onEnable(result.message);
      else if (result.reason !== 'unavailable') setProblem(result.reason);
    } else {
      await disablePush();
      setBusy(false);
      onDisable();
    }
  };
  return (
    <KnsSection title={`🔔 ${t('push.title')}`} hint={[explain ?? t('push.explain'), note].filter(Boolean).join(' ')}>
      {availability === 'needsInstall' && <KnsBanner>{t('push.ios')}</KnsBanner>}
      {availability === 'blocked' && <KnsBanner tone="warning">{t('push.blocked')}</KnsBanner>}
      {availability === 'ready' && <KnsToggleRow label={t('push.title')} hint={t('push.noGuarantee')} checked={enabled} disabled={busy} onChange={(on) => void toggle(on)} />}
      {problem === 'denied' && <KnsBanner tone="warning">{t('push.denied')}</KnsBanner>}
      {problem === 'error' && <KnsBanner tone="danger">{t('push.error')}</KnsBanner>}
      <KnsLinkRow label={t('push.privacy')} href={paths.privacy} />
    </KnsSection>
  );
}
