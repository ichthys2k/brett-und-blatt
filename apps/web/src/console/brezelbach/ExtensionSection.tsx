import { askAlert, KnsActionRow, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { connectExtension, disconnectExtension, extensionSupported, useExtension } from '../../lib/extensionBridge';

/** Anleitung zum Installieren, solange die Erweiterung in keinem Store steht. */
const GUIDE_URL = 'https://github.com/ichthys2k/brett-und-blatt/tree/main/apps/erweiterung#readme';

function syncText(lastSync: number): string {
  if (lastSync <= 0) return 'noch nicht abgeglichen';
  return `zuletzt abgeglichen ${new Date(lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}

/**
 * Abschnitt „Brezel in der Symbolleiste“ (#1027): verbindet die Browser-Erweiterung für Chrome und Edge mit dem aktiven
 * Pass. Ohne Erweiterung nur ein Hinweis, und auch der nur in Desktop-Chrome und -Edge.
 */
export function ExtensionSection() {
  const ext = useExtension();
  if (!ext.present && !extensionSupported()) return null;
  const hint = 'Die Mutschel gibt es auch als Erweiterung für Chrome und Edge: Ein Klick auf die Mutschel oben im Browser backt eine Mutschel, ein Rechtsklick öffnet Mutschelstube, Schwarzes Brett und offene Runden.';
  if (!ext.present) {
    return (
      <KnsSection title="Mutschel in der Symbolleiste" hint={hint}>
        <KnsActionRow label="Erweiterung installieren" hint="Noch nicht im Store – die Anleitung erklärt, wie es trotzdem geht." action="Anleitung" onAction={() => window.open(GUIDE_URL, '_blank', 'noopener')} />
      </KnsSection>
    );
  }
  const connect = () => {
    if (!connectExtension()) void askAlert({ title: 'Erst einen Pass anlegen', text: 'Die Erweiterung gleicht dein Dorf über den Spielerpass ab. Lege unter „Pass“ einen an oder öffne deinen, dann klappt das Verbinden.' });
  };
  const pinHint = `${hint} Tipp: Heft sie an – Puzzle-Symbol 🧩 oben rechts im Browser, dann die Pin-Nadel neben „Mutschelland“ (in Edge: „In Symbolleiste anzeigen“).`;
  return (
    <KnsSection title="Mutschel in der Symbolleiste" hint={pinHint}>
      {ext.here ? (
        <>
          <KnsInfoRow label="Erweiterung" value={ext.error ? `verbunden – ${ext.error}` : `verbunden, ${syncText(ext.lastSync)}`} />
          <KnsActionRow label="Trennen" hint="Die Mutschel in der Symbolleiste backt dann nicht mehr für diesen Pass. Schon Gebackenes bleibt im Dorf." action="Trennen" onAction={disconnectExtension} />
        </>
      ) : (
        <>
          <KnsInfoRow label="Erweiterung" value={ext.pass ? 'mit einem anderen Pass verbunden' : 'installiert, noch nicht verbunden'} />
          <KnsActionRow label="Mit diesem Pass verbinden" hint="Die Erweiterung wird ein eigenes Gerät deines Passes: Ihre Mutscheln landen in diesem Dorf." action="Verbinden" variant="primary" onAction={connect} />
        </>
      )}
    </KnsSection>
  );
}
