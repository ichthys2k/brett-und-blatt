/**
 * Spielflächen (Partie, Raum, Welten): Dort markiert langes Drücken auf dem iPad keinen Text und öffnet weder Lupe
 * noch „Kopieren / Nachschlagen“ (Cornelius, 29.12.2026). Die gewöhnlichen Seiten bleiben markierbar, Eingabefelder
 * auch auf Spielflächen. Die Stile dazu stehen in `styles.css` unter `data-spielflaeche`.
 *
 * Eine neue Route mit Spiel oder begehbarer Welt gehört in `PLAY_ROUTES`.
 */
import type { Route } from './router';

const PLAY_ROUTES: ReadonlySet<Route['name']> = new Set<Route['name']>([
  'play', 'room', 'display', 'world', 'mutschelbachKenney', 'mutschelbachBau', 'dorf', 'demo', 'dig', 'hillFactory',
  'abbauProbe', 'echazwerk', 'minigolf', 'figurenzauber', 'obstacleRace', 'playground', 'movementLab', 'brezelbach',
  'hof', 'faltwerkstatt', 'lernmodule', 'benchmark', 'fabrikMessung',
]);

export function isPlaySurface(route: Route): boolean {
  // Sofortstart und geführter Einstieg zeigen unter der Spielseiten-Adresse schon das Brett.
  if (route.name === 'setup') return route.params?.autostart === '1' || Boolean(route.params?.einstieg);
  return PLAY_ROUTES.has(route.name);
}
