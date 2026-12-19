import { WorldVrButton, type WorldVrStore } from '@brett-und-blatt/welt3d';

/**
 * Knopf „In VR betreten“ für Menüseiten von Welten (#2063). Eigene Datei, damit three erst mit der Bühne nachgeladen wird:
 * `lazy(() => import('../welten/WorldVrEntry'))` im Menü, den Speicher legt die Seite mit `createWorldVrStore` aus
 * `welt3d/light` an und reicht ihn an Knopf und Bühne weiter.
 */
export function WorldVrEntry({ store, className, onError }: { store: WorldVrStore; className?: string; onError?: (message: string) => void }) {
  return <WorldVrButton store={store} {...(className ? { className } : {})} {...(onError ? { onError } : {})} />;
}
