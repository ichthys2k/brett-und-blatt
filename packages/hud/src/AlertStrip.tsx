import { HudIconView } from './HudIconView';
import { symbolIcon, visibleAlerts, type AlertTone, type HudAlert } from './light';

/*
 * Meldungen: höchstens vier, mit Zeichen je Ton (nicht nur Farbe), „Hin“ springt zur Stelle, ✕ blendet aus. Die Liste
 * pflegt der Aufrufer mit `pushAlert`, `dismissAlert` und `expireAlerts`.
 */
export interface AlertStripProps {
  alerts: readonly HudAlert[];
  onDismiss: (id: string) => void;
}

const TONE: Readonly<Record<AlertTone, { symbol: string; word: string }>> = {
  info: { symbol: 'sprechblase', word: 'Hinweis' },
  warn: { symbol: 'ping', word: 'Achtung' },
  good: { symbol: 'stern', word: 'Schön' },
};

export function AlertStrip({ alerts, onDismiss }: AlertStripProps) {
  return (
    <div className="hud-alerts" role="log" aria-live="polite" aria-label="Meldungen" data-hud-alerts="">
      {visibleAlerts(alerts).map((a) => (
        <div key={a.id} className={`hud-alert hud-alert-${a.tone} bub-game-panel`} data-hud-alert={a.id}>
          <span className="hud-alert-icon" aria-hidden="true">
            <HudIconView icon={a.icon ?? symbolIcon(TONE[a.tone].symbol)} />
          </span>
          <span className="hud-alert-text">
            <span className="hud-sr">{TONE[a.tone].word}: </span>
            {a.text}
          </span>
          {a.onGo && (
            <button type="button" className="hud-alert-go bub-game-button" aria-label={`Hin zu: ${a.text}`} onMouseDown={(e) => e.preventDefault()} onClick={a.onGo}>
              Hin
            </button>
          )}
          <button type="button" className="hud-alert-close bub-game-button" aria-label={`Meldung ausblenden: ${a.text}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onDismiss(a.id)}>
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
