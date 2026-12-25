import { KnsButton, KnsEmpty } from '@brett-und-blatt/ui';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ConsoleStatePage } from '../console/ConsoleState';
import { discardGame } from '../lib/activeGame';
import { reportError } from '../lib/errorReport';
import { navigate, paths, type Route } from '../lib/router';
import { hasSavedGame, setAsideSavedGame } from '../lib/setAsideGame';

interface Props {
  route: Route;
  children: ReactNode;
}

interface State {
  failed: boolean;
  /** Adresse, zu der der Zustand gehört. */
  seen: string;
}

/**
 * Fehlergrenze um die Seiten ohne Konsolen-Rahmen (Spieltisch, Raum, Tisch-Bildschirm, Beamer, Einbettungen): Statt
 * einer weißen Seite erscheint eine Erklärung mit Auswegen. Ein Seitenwechsel versucht es neu.
 */
export class TableErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false, seen: '' };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    const seen = JSON.stringify(props.route);
    return seen === state.seen ? null : { failed: false, seen };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Seite fehlgeschlagen', error, info.componentStack);
    reportError(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    const { name } = this.props.route;
    // Eingebettet in fremden Seiten führt kein Weg ins Menü.
    const embedded = name === 'tournamentEmbed' || name === 'seriesEmbed';
    const savedGame = name === 'play' && hasSavedGame();
    return (
      <ConsoleStatePage>
        <KnsEmpty
          icon="⚠️"
          title="Das hat nicht geklappt"
          text={savedGame ? 'Beim Anzeigen der Partie ist ein Fehler aufgetreten. Passiert das immer wieder, lege die Partie beiseite; sie wird dabei nicht gelöscht.' : 'Beim Anzeigen dieser Seite ist ein Fehler aufgetreten.'}
          role="alert"
          action={
            <div className="kns-state-actions">
              <KnsButton variant="primary" data-bub-autofocus="" onClick={() => window.location.reload()}>
                Noch einmal versuchen
              </KnsButton>
              {!embedded && <KnsButton onClick={() => navigate(paths.menu)}>Zurück zum Menü</KnsButton>}
              {savedGame && (
                <KnsButton
                  onClick={() => {
                    if (!setAsideSavedGame()) return;
                    discardGame();
                    navigate(paths.menu);
                  }}
                >
                  Partie beiseitelegen
                </KnsButton>
              )}
            </div>
          }
        />
      </ConsoleStatePage>
    );
  }
}
