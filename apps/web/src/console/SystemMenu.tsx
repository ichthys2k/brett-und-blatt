import { KnsActionRow, KnsDialog, KnsLinkRow, KnsSection, KnsSliderRow, KnsToggleRow } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { BrezelbachSettingsToggles } from './brezelbach/SettingsToggles';
import { useBrezelbachAllowed } from '../lib/useBrezelbachAllowed';
import { t } from '../i18n';
import { paths, useRoute } from '../lib/router';
import { BREZELBACH_SETTINGS_EVENT } from './brezelbach/settingsEvent';
import { setSoundSettings, useSoundSettings } from '../lib/sound';
import { storage } from '../lib/storage';
import { publishedWorlds } from '../lib/worlds';

const percent = (value: number) => `${Math.round(value * 100)} %`;

/**
 * Systemmenü der Konsole (#638 U3, seit #1883 N2 überall dasselbe): Start ☰ oder der Knopf „☰“ in der Kopfleiste
 * öffnen es im Menü, am Spieltisch öffnen es Start und „⋯“. Oben steht, wo es einen gibt, der Abschnitt des Ortes
 * (`context`, am Spieltisch: Neu starten, Aufgeben, Figurensatz, Einstellungen des Spiels), darunter der feste
 * Systemabschnitt. Dieselben Setzer wie die Optionen (`lib/sound.ts`).
 */
export function SystemMenu({ onClose, context, contextTitle, inGame = false, leave }: { onClose: () => void; context?: ReactNode; contextTitle?: string; inGame?: boolean; leave?: { label: string; hint?: string; onLeave: () => void } }) {
  const settings = useSoundSettings();
  const profile = storage.loadProfile();
  const brezelbach = useBrezelbachAllowed();
  const onBrezelbachPage = useRoute().name === 'brezelbach';
  const running = !inGame && storage.loadActive() !== null;
  return (
    <KnsDialog title={t('console.quick')} size="s" onClose={onClose} className="kns-quick">
      {context && (
        <KnsSection title={contextTitle}>
          <div
            className="kns-system-context bub-more-sheet"
            onClick={(event) => {
              // Ein Knopf löst aus und schließt; Aufklappfelder (Figurensatz) und Einstellungen eines Spiels lassen das Menü offen.
              const button = (event.target as HTMLElement).closest('button');
              if (button && !button.closest('details, [data-bub-keep-open]')) onClose();
            }}
          >
            {context}
          </div>
        </KnsSection>
      )}
      <KnsSection>
        <KnsToggleRow label={t('console.quick.effectsOn')} checked={!settings.effectsOff} onChange={(on) => setSoundSettings({ effectsOff: !on })} />
        <KnsSliderRow
          label={t('console.quick.effects')}
          value={Math.round(settings.effects * 100)}
          min={0}
          max={100}
          step={5}
          disabled={settings.effectsOff}
          format={(value) => percent(value / 100)}
          onChange={(value) => setSoundSettings({ effects: value / 100 })}
        />
        <KnsToggleRow label={t('console.quick.musicOn')} checked={!settings.musicOff} onChange={(on) => setSoundSettings({ musicOff: !on })} />
        <KnsSliderRow
          label={t('console.quick.music')}
          value={Math.round(settings.music * 100)}
          min={0}
          max={100}
          step={5}
          disabled={settings.musicOff}
          format={(value) => percent(value / 100)}
          onChange={(value) => setSoundSettings({ music: value / 100 })}
        />
      </KnsSection>
      {brezelbach && onBrezelbachPage && (
        <KnsSection>
          <KnsActionRow
            label="Einstellungen von Mutschelland"
            hint="Backstube benennen, Feste, Glöckchen und mehr."
            action="Öffnen"
            onAction={() => {
              onClose();
              window.dispatchEvent(new Event(BREZELBACH_SETTINGS_EVENT));
            }}
          />
        </KnsSection>
      )}
      {brezelbach && <BrezelbachSettingsToggles withSeasons={false} />}
      <KnsSection>
        {leave && <KnsActionRow className="kns-leave-row" label={leave.label} hint={leave.hint} action={t('console.quick.leaveDo')} onAction={() => { onClose(); leave.onLeave(); }} />}
        {running && <KnsLinkRow label={t('console.quick.resume')} href={paths.play} onClick={onClose} data-bub-autofocus="" />}
        {publishedWorlds.length > 0 && (
          <KnsLinkRow label="Welten & Abenteuer" href={`${paths.home}?filter=worlds`} value={`${publishedWorlds.length}`} onClick={onClose} />
        )}
        <KnsLinkRow label={t('console.quick.pass')} href={paths.pass} value={profile?.name ?? t('console.quick.noPass')} onClick={onClose} />
        <KnsLinkRow label={t('console.quick.options')} href={paths.sound} onClick={onClose} />
      </KnsSection>
    </KnsDialog>
  );
}
