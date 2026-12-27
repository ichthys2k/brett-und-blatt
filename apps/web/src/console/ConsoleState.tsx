import { EMPTY_PICTURES } from './pictures';
import { KnsButton, KnsEmpty } from '@brett-und-blatt/ui';
import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../i18n';
import { reportError } from '../lib/errorReport';
import { navigate, paths, useRoute } from '../lib/router';
import { ConsoleFrame } from './ConsoleFrame';
import { placeForRoute } from './consoleTabs';

/*
 * Einheitliche Zustände der Konsole (#653, U15): Laden mit ruhiger Bewegung (ohne bei `prefers-reduced-motion`),
 * Fehler mit „Nochmal“, keine Verbindung – jeweils als ganze Seite im Rahmen.
 */

/** Ladeanzeige innerhalb einer Seite; erscheint erst nach 300 ms, damit kurzes Laden nicht flackert (Styleguide 13). */
export function ConsoleLoading({ title }: { title?: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(true), 300);
    return () => window.clearTimeout(id);
  }, []);
  if (!shown) return <div className="kns-loading" aria-busy="true" />;
  return <KnsEmpty className="kns-loading" icon="⏳" title={title ?? t('console.state.loading')} aria-busy="true" />;
}

/** Fehler bzw. keine Verbindung, mit „Nochmal“ und „Zum Start“. */
export function ConsoleFailed({ onRetry }: { onRetry?: () => void }) {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <KnsEmpty
      image={offline ? EMPTY_PICTURES.offline : EMPTY_PICTURES.fehler}
      title={offline ? t('console.state.offline') : t('console.state.failed')}
      text={offline ? t('console.state.offlineText') : t('console.state.failedText')}
      role="alert"
      action={
        <div className="kns-state-actions">
          {onRetry && (
            <KnsButton variant="primary" data-bub-autofocus="" onClick={onRetry}>
              {t('console.state.retry')}
            </KnsButton>
          )}
          <KnsButton onClick={() => navigate(paths.menu)}>{t('console.state.home')}</KnsButton>
        </div>
      }
    />
  );
}

/** Ganze Seite im Rahmen, am passenden Reiter der aktuellen Route. */
export function ConsoleStatePage({ children }: { children: ReactNode }) {
  const route = useRoute();
  return (
    <ConsoleFrame tab={placeForRoute(route.name)?.tab ?? null}>
      <div className="kns-page kns-state-page">{children}</div>
    </ConsoleFrame>
  );
}

/** Rückfall beim Nachladen einer Seite (`React.lazy`). */
export function ConsoleLoadingPage() {
  return (
    <ConsoleStatePage>
      <ConsoleLoading />
    </ConsoleStatePage>
  );
}

/**
 * Fehlergrenze um jeden Konsolen-Bildschirm: Statt einer weißen Seite erscheint „Das hat nicht geklappt“ mit
 * „Nochmal“. Auch ein fehlgeschlagenes Nachladen (offline nach einem Update) landet hier.
 */
export class ConsoleErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Konsolen-Seite fehlgeschlagen', error, info.componentStack);
    reportError(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ConsoleStatePage>
        <ConsoleFailed
          onRetry={() => {
            // Ein fehlgeschlagenes Nachladen merkt sich React; nur ein Neuladen holt die Datei erneut.
            if (navigator.onLine === false) return;
            window.location.reload();
          }}
        />
      </ConsoleStatePage>
    );
  }
}
