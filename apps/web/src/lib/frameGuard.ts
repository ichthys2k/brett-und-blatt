/*
 * Abwehr gegen Einrahmen durch fremde Seiten (Clickjacking, WEB-S-8). GitHub Pages kann weder `X-Frame-Options` noch `frame-ancestors`
 * senden, und in einer Meta-CSP gilt `frame-ancestors` nicht; darum prüft die App selbst. Eingebettet werden dürfen nur die Ansichten,
 * für die es Einbettungs-Code gibt (Turnier und Serie) – und die Stationen des Benchmarks im Rahmen der eigenen App.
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

/** Rahmt der eigene Benchmark (`#/benchmark`, gleiche Herkunft, direkt darüber) die Seite ein? Fremde Rahmen werfen beim Zugriff. */
export function inOwnBenchmark(win: Pick<Window, 'parent' | 'top' | 'location'> = window): boolean {
  try {
    const parent = win.parent;
    return parent === win.top && parent.location.origin === win.location.origin && /^#\/benchmark(?:$|\?)/.test(parent.location.hash);
  } catch {
    return false;
  }
}

/** Soll diese Route im Rahmen nichts Bedienbares zeigen? */
export const blockedInFrame = (routeName: string, framed: boolean = isFramed() && !inOwnBenchmark()): boolean => framed && !EMBEDDABLE_ROUTES.includes(routeName);
