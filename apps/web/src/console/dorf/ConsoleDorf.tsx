import { KnsBanner, KnsButton, KnsInfoRow, KnsLinkRow, KnsPage, KnsSection, askAlert } from '@brett-und-blatt/ui';
import { useCallback, useState } from 'react';
import { createRoom, GAME_SERVER } from '../../lib/online';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Das alte Dorf Mutschelland ist ein Experiment (D2 #2161): keine öffentlichen Instanzen mehr, nur noch der Rundgang
 * allein, private Räume mit Raumcode und das Klassendorf (das die Klasse selbst öffnet). Öffentlich treffen sich alle
 * in der Stadt Mutschelbach.
 */
export function ConsoleDorf() {
  const [busy, setBusy] = useState(false);

  const openPrivate = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const code = await createRoom({ isPublic: false, world: true });
      navigate(paths.worldRoom('dorf', code));
    } catch {
      await askAlert({ title: 'Online-Tisch nicht erreichbar', text: 'Der Spieleserver hat nicht geantwortet. Bitte Verbindung prüfen und erneut versuchen.' });
    } finally {
      setBusy(false);
    }
  }, [busy]);

  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Dorf Mutschelland" subtitle="Ein Experiment: das alte Dorf zum Erkunden, allein oder an einem privaten Tisch">
        <KnsBanner tone="info" title="Öffentlich geht es in Mutschelbach weiter">
          Die offene Stadt mit Tischen, Portalen und allen, die gerade da sind, ist Mutschelbach. Das Dorf bleibt als Experiment erhalten.
        </KnsBanner>
        <KnsSection title="Allein oder mit Freunden">
          <KnsLinkRow label="Rundgang allein" hint="Das Dorf ohne andere erkunden." href={paths.world('dorf')} />
          {GAME_SERVER && (
            <KnsButton variant="primary" size="l" data-kns-autofocus="" disabled={busy} onClick={() => void openPrivate()}>
              {busy ? 'Einen Moment …' : 'Privaten Tisch eröffnen'}
            </KnsButton>
          )}
          <KnsInfoRow label="Privater Tisch" hint="Nur wer den Tischcode kennt, kommt hinein. Den Code gibst du selbst weiter." value="" />
        </KnsSection>
        <KnsSection title="Zur Stadt">
          <KnsLinkRow label="Mutschelbach betreten" hint="Die öffentliche Hauptlobby für alle." href={paths.world('mutschelbach')} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}
