import { WorldVrButton, type WorldVrStore } from '@brett-und-blatt/welt3d';

/** Knopf „In VR betreten“ des Rumpelpfads; eigene Datei, damit three erst mit der Bühne geladen wird (#2063). */
export function RumpelVrButton({ store, onEnter, onError }: { store: WorldVrStore; onEnter: () => void; onError: (message: string) => void }) {
  return <WorldVrButton store={store} className="rmp-btn" onEnter={onEnter} onError={onError} />;
}
