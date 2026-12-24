import { KnsActionRow, KnsDialog, KnsLinkRow, KnsNavRow, KnsSection } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { useBrezelbachAllowed } from '../lib/useBrezelbachAllowed';
import { t } from '../i18n';
import { paths, useRoute } from '../lib/router';
import { BREZELBACH_SETTINGS_EVENT } from './brezelbach/settingsEvent';
import { storage } from '../lib/storage';
import { QuickTiles, useDarkTile, type QuickTile } from './QuickMenu';

/**
 * Systemmenü der Konsole (#638 U3, seit #1883 N2 überall dasselbe): Start ☰ oder der Knopf „☰“ in der Kopfleiste
 * öffnen es im Menü, am Spieltisch öffnen es Start und „⋯“. Aufbau überall gleich: oben, wo es sie gibt, die Knöpfe
 * des Ortes (`context`), darunter die Schnellschalter, dann die Verweise und ganz unten „Verlassen“.
 */
export function SystemMenu({ onClose, context, contextTitle, inGame = false, leave, tile, onSettings }: {
  onClose: () => void;
  context?: ReactNode;
  contextTitle?: string;
  inGame?: boolean;
  leave?: { label: string; hint?: string; onLeave: () => void };
  /** Dritter Schnellschalter; ohne Angabe „Dunkel“. */
  tile?: QuickTile;
  /** Am Spieltisch: Einstellungen als Fenster statt als Seite, damit die Partie offen bleibt. */
  onSettings?: () => void;
}) {
  const profile = storage.loadProfile();
  const brezelbach = useBrezelbachAllowed();
  const onBrezelbachPage = useRoute().name === 'brezelbach';
  const running = !inGame && storage.loadActive() !== null;
  const dark = useDarkTile();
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
      <QuickTiles third={tile ?? dark} />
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
      <KnsSection>
        {running && <KnsLinkRow icon="abspielen" label={t('console.quick.resume')} href={paths.play} onClick={onClose} data-bub-autofocus="" />}
        {!inGame && <KnsLinkRow icon="person" label={t('console.quick.pass')} href={paths.pass} value={profile?.name ?? t('console.quick.noPass')} onClick={onClose} />}
        {onSettings ? (
          <KnsNavRow
            icon="werkzeug"
            label={t('console.quick.options')}
            onClick={() => {
              onClose();
              onSettings();
            }}
          />
        ) : (
          <KnsLinkRow icon="werkzeug" label={t('console.quick.options')} href={paths.sound} onClick={onClose} />
        )}
      </KnsSection>
      {leave && (
        <KnsSection>
          <KnsActionRow className="kns-leave-row" label={leave.label} hint={leave.hint} action={t('console.quick.leaveDo')} onAction={() => { onClose(); leave.onLeave(); }} />
        </KnsSection>
      )}
    </KnsDialog>
  );
}
