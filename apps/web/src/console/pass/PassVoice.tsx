import { KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { t } from '../../i18n';
import { useFeature } from '../../lib/features';
import { saveVoiceAllowed, useVoiceAllowed } from '../../lib/voiceAllowed';

/**
 * Elternschalter „Sprache in Welten“ (#1873): Sprache gibt es auf diesem Gerät erst, wenn Eltern oder die Lehrkraft sie hier erlauben
 * (Standard: aus). Erscheint nur, solange der Freigabe-Schalter `weltsprache` an ist; sonst gibt es nichts zu entscheiden.
 */
export function PassVoice() {
  const wide = useFeature('weltsprache');
  const town = useFeature('klassenstadt-sprache');
  const feature = wide || town;
  const allowed = useVoiceAllowed();
  if (!feature) return null;
  return (
    <KnsSection title={t('voice.parents.title')} hint={t('voice.parents.hint')}>
      <KnsToggleRow label={t('voice.parents.label')} hint={allowed ? t('voice.parents.on') : t('voice.parents.off')} checked={allowed} onChange={saveVoiceAllowed} />
    </KnsSection>
  );
}
