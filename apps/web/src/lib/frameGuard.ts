/*
 * Abwehr gegen Einrahmen durch fremde Seiten (Clickjacking, WEB-S-8). GitHub Pages kann weder `X-Frame-Options` noch `frame-ancestors`
 * senden, und in einer Meta-CSP gilt `frame-ancestors` nicht; darum prüft die App selbst. Eingebettet werden dürfen nur die Ansichten,
 * für die es Einbettungs-Code gibt (Turnier und Serie).
 */
export const EMBEDDABLE_ROUTES: readonly string[] = ['tournamentEmbed', 'seriesEmbed'];

/** Steckt die Seite in einem Rahmen? Ein Zugriff, der wegen eines fremden Ursprungs scheitert, zählt als Rahmen. */
export function isFramed(win: Pick<Window, 'self' | 'top'> = window): boolean {
  try {
    return win.top !== win.self;
  } catch {
    return true;
  }
}

/** Soll diese Route im Rahmen nichts Bedienbares zeigen? */
export const blockedInFrame = (routeName: string, framed: boolean = isFramed()): boolean => framed && !EMBEDDABLE_ROUTES.includes(routeName);
