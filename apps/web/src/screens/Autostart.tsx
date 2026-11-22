import { t } from '../i18n';
import { useGameScene } from '../lib/gameScene';
import { useSetupDraft } from '../lib/useSetupDraft';
import { ConsoleFailed, ConsoleLoading } from '../console/ConsoleState';

/**
 * Sofortstart (`#/neu/<id>?autostart=1`, Übungslinks und QR-Codes): lädt das Spiel, startet die Partie mit der
 * gespeicherten bzw. vorgegebenen Einstellung und geht ohne Zwischenbild an den Tisch (`useSetupDraft`). Seit #697
 * ersetzt er dafür die klassische Setup-Seite.
 */
export function Autostart({ gameId, params }: { gameId: string; params: Record<string, string> }) {
  useGameScene(gameId);
  const { failed } = useSetupDraft(gameId, params);
  return <div className="kns-page kns-state-page">{failed ? <ConsoleFailed onRetry={() => window.location.reload()} /> : <ConsoleLoading title={t('setup.loading')} />}</div>;
}
