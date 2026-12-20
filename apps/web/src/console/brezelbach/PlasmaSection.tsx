import { askAlert, askConfirm, askText, KnsActionRow, KnsSection } from '@brett-und-blatt/ui';
import { makeWidgetCode } from '../../../../plasma/src/code';
import { brezelbachAllowed } from '../../lib/classFlags';
import { FAVORITES_KEY, parseFavorites } from '../../lib/favorites';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';

/** Anleitung zum Installieren, solange das Widget nicht im KDE Store steht. */
const GUIDE_URL = 'https://github.com/ichthys2k/brett-und-blatt/tree/main/apps/plasma#readme';

/** Linux-Desktop (kein Android): Nur dort gibt es KDE Plasma. */
export function plasmaSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Linux|X11/.test(ua) && !/Android|Mobile|CrOS/.test(ua);
}

function favorites(): string[] {
  try {
    return parseFavorites(window.localStorage.getItem(FAVORITES_KEY));
  } catch {
    return [];
  }
}

async function copyCode(): Promise<void> {
  const passKey = storage.loadPassKey();
  if (!passKey || !GAME_SERVER) {
    await askAlert({ title: 'Erst einen Pass anlegen', text: 'Das Widget gleicht dein Dorf über den Spielerpass ab. Lege unter „Pass“ einen an oder öffne deinen, dann gibt es hier den Code.' });
    return;
  }
  const ok = await askConfirm({
    title: 'Verbindungscode kopieren?',
    text: 'Der Code ist der Schlüssel zu deinem Pass. Füge ihn nur in dein eigenes Mutschelland-Widget ein (Rechtsklick auf die Mutschel › Mutschelland einrichten) und gib ihn nicht weiter.',
    action: 'Kopieren',
  });
  if (!ok) return;
  const code = makeWidgetCode({ passKey, server: GAME_SERVER, origin: window.location.origin, allowed: brezelbachAllowed(), favorites: favorites() });
  try {
    await navigator.clipboard.writeText(code);
    await askAlert({ title: 'Code kopiert', text: 'Jetzt in den Einstellungen des Widgets einfügen. Ändern sich Lieblingsspiele oder der Schalter deiner Klasse, kopiere den Code einfach neu.' });
  } catch {
    // Ohne Zugriff auf die Zwischenablage: zum Markieren und Kopieren zeigen.
    await askText({ title: 'Verbindungscode', text: 'Markieren und kopieren, dann im Widget einfügen.', action: 'Fertig' }, code);
  }
}

/**
 * Abschnitt „Brezel in der KDE-Leiste“ (#1028): gibt den Verbindungscode für das Plasma-Widget aus (`apps/plasma`).
 * Nur auf dem Linux-Desktop.
 */
export function PlasmaSection() {
  if (!plasmaSupported()) return null;
  return (
    <KnsSection title="Mutschel in der KDE-Leiste" hint="Unter KDE Plasma gibt es die Mutschel auch als Widget für die Kontrollleiste: Ein Klick backt eine Mutschel, das Ausklappfenster zeigt Schwarzes Brett und offene Runden.">
      <KnsActionRow label="Widget installieren" hint="Noch nicht im KDE Store – die Anleitung erklärt, wie es trotzdem geht." action="Anleitung" onAction={() => window.open(GUIDE_URL, '_blank', 'noopener')} />
      <KnsActionRow label="Verbindungscode" hint="Damit wird das Widget ein eigenes Gerät deines Passes: Seine Mutscheln landen in diesem Dorf." action="Kopieren" variant="primary" onAction={() => void copyCode()} />
    </KnsSection>
  );
}
