import { KnsList, KnsListItem, KnsPage } from '@brett-und-blatt/ui';
import { t } from '../i18n';
import { EXTERNAL_APPS } from '../lib/externalApps';
import { ConsoleFrame } from './ConsoleFrame';

/**
 * Bibliothek → Apps: weitere Projekte auf eigenen Seiten (`lib/externalApps.ts`). Jede Zeile öffnet die App in
 * einem neuen Tab; Name und Beschreibung stehen in der Zeile, damit man ohne Ausprobieren weiß, was einen erwartet.
 */
export function ConsoleApps() {
  return (
    <ConsoleFrame tab="library">
      <KnsPage title={t('console.apps.title')} subtitle={t('console.apps.subtitle')}>
        <KnsList>
          {EXTERNAL_APPS.map((app) => (
            <KnsListItem
              key={app.id}
              className="kns-apps-item"
              focusId={`app:${app.id}`}
              leading={app.emoji}
              title={app.title}
              meta={app.description}
              trailing="↗"
              href={app.url}
              external
              label={`${app.title}: ${app.description} (${t('console.apps.newTab')})`}
            />
          ))}
        </KnsList>
      </KnsPage>
    </ConsoleFrame>
  );
}
