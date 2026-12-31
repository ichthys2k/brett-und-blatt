/*
 * Welche Fabrik (allein, `?fabrik=1` und `#/fabrik-gelaende`) zum Pass gehört. Bis zum 30.12.2026 gab es eine je Gerät, unter
 * `OLD_FACTORY`; seither merkt sich jeder Pass unter `FACTORY_KEY` die Kennung seiner eigenen. Die alte bleibt unter ihrer Kennung
 * liegen, wo sie ist: Ein Pass bekommt nur den Verweis darauf (`console/fabrikGelaende/soloFactory.ts`).
 */
import { WORKSITE_PURGE_KEY, idAt, pendingIds } from './worksiteStore';

/** Steht in `SCOPED_KEYS` und `DEVICE_ONLY_KEYS` (`passes.ts`): je Pass, verlässt das Gerät nie. */
export const FACTORY_KEY = 'brett-und-blatt:fabrik';
/** Kennung der einen Fabrik je Gerät. Steht in gespeicherten Ständen: nie ändern. */
export const OLD_FACTORY = 'fabrik-probe-welt';

interface Store {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
}

export const factoryIdAt = (raw: string | null): string | null => idAt(raw);

/** Unter welchem Namen Gleise und Starthilfe zu dieser Fabrik liegen; die alte behält ihren. */
export const scopeOf = (id: string): string => (id === OLD_FACTORY ? 'solo' : id);

const GROWN = 'brett-und-blatt:fabrik:gruen:';
/** Zusatz an den Schlüsseln fürs Zuwachsen; die alte Fabrik hat keinen. */
export const grownSuffix = (id: string): string => (id === OLD_FACTORY ? '' : `:${id}`);

/** Löscht, was neben dem Stand dieser Fabrik liegt: Gleise, Planungen, Starthilfe und die Merker fürs Zuwachsen. */
export function removeBeside(store: Pick<Store, 'remove' | 'keys'>, id: string): void {
  store.remove(`brett-und-blatt:bahn:${scopeOf(id)}`);
  store.remove(`brett-und-blatt:bahnplan:${scopeOf(id)}`);
  store.remove(`brett-und-blatt:starthilfe-fabrik:${scopeOf(id)}`);
  // Hinter dem Gebiet steht ein Doppelpunkt nur, wenn der Merker zu einer Fabrik mit eigener Kennung gehört.
  const mine = (rest: string): boolean => (id === OLD_FACTORY ? !rest.includes(':') : rest.endsWith(grownSuffix(id)));
  for (const key of store.keys()) if (key.startsWith(GROWN) && mine(key.slice(GROWN.length))) store.remove(key);
}

/**
 * Ein Pass wird entfernt (`key`: gewohnter oder beiseite gelegter Schlüssel): Seine Fabrik wird vorgemerkt wie sein Werkort.
 * Die alte Fabrik des Geräts bleibt liegen und ist wieder frei, denn an ihr können mehrere gebaut haben.
 */
export function queueFactoryPurge(store: Store, key: string = FACTORY_KEY): void {
  const id = factoryIdAt(store.get(key));
  if (!id || id === OLD_FACTORY) return;
  store.set(WORKSITE_PURGE_KEY, JSON.stringify([...new Set([...pendingIds(store, WORKSITE_PURGE_KEY), id])]));
  removeBeside(store, id);
}
