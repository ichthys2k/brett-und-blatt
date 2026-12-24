import type { WorldMenuAppParts } from '@brett-und-blatt/hud/menu-app';
import { SettingsDialog } from './ConsoleOptions';
import { QuickTiles, useDarkTile } from './QuickMenu';

/* Schnellschalter und Einstellungen im Menü der 3D-Welten: dieselben Bausteine wie im übrigen Menü. */
function Quick() {
  return <QuickTiles third={useDarkTile()} />;
}

function Settings({ onClose }: { onClose: () => void }) {
  return <SettingsDialog gameId="" ownMusic onClose={onClose} />;
}

export const worldMenuApp: WorldMenuAppParts = { Quick, Settings };
