import { createContext, type ComponentType } from 'react';

/*
 * Was die App jedem Weltmenü mitgibt, damit es wie das Menü überall sonst aufgebaut ist (Optionsmenü, Etappe 4):
 * Schnellschalter und die Einstellungen als Fenster über der Welt. Eigene Datei ohne weitere Importe, damit die App
 * den Kontext setzen kann, ohne das HUD vorab zu laden (`@brett-und-blatt/hud/menu-app`).
 */
export interface WorldMenuAppParts {
  Quick?: ComponentType;
  Settings?: ComponentType<{ onClose: () => void }>;
}

export const WorldMenuApp = createContext<WorldMenuAppParts>({});
