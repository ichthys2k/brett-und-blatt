import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/*
 * Spielmenü-Steckplatz: Ein Spiel hängt eigene Abschnitte (z. B. „Am Tisch“ am ruhigen Tisch des Märchenstammtischs)
 * ins Menü ☰ der Partie, statt ein zweites Menü ⋯ aufs Spielfeld zu legen. Die Partie (`Play.tsx`) stellt mit
 * `GameMenuProvider` die Stelle im Menü bereit; ohne Anbieter (andere Rahmen, Tests) meldet `useGameMenu()` `false`,
 * und das Spiel zeigt seine Einstellungen wie bisher selbst.
 */

interface GameMenuValue {
  host: HTMLElement | null;
}

const GameMenuContext = createContext<GameMenuValue | null>(null);

export function GameMenuProvider({ host, children }: { host: HTMLElement | null; children: ReactNode }) {
  return <GameMenuContext.Provider value={{ host }}>{children}</GameMenuContext.Provider>;
}

/** Gibt es ein Menü ☰, in das das Spiel Abschnitte einhängen kann? */
export function useGameMenu(): boolean {
  return useContext(GameMenuContext) !== null;
}

/** Ein Abschnitt im Menü ☰ mit Überschrift. Ist das Menü gerade nicht da (z. B. ⋯ zugeklappt), erscheint nichts. */
export function GameMenuSection({ title, children }: { title: string; children: ReactNode }) {
  const menu = useContext(GameMenuContext);
  if (!menu?.host) return null;
  return createPortal(
    <section className="bub-game-menu-section" aria-label={title} data-bub-keep-open>
      <h2 className="bub-game-menu-title">{title}</h2>
      {children}
    </section>,
    menu.host,
  );
}
