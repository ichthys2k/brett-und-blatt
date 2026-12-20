import manifest from './kits.json';

/*
 * Adressen der Kenney-Modelle (#1851). Die GLBs liegen nicht mehr in diesem Repo, sondern im öffentlichen Repo
 * ichthys2k/brett-und-blatt-kenney (CC0). `apps/web/kenney.ts` legt beim Bauen und im Dev-Server genau die Kits, die
 * `kits.json` nennt, unter `<BASE_URL>kenney/<kit>/<datei>` ab; geladen wird erst, wenn eine Welt ein Modell braucht.
 */

export interface KenneyKitUrls {
  /** Relativer Pfad in der GLB (z. B. `Textures/colormap.png`) → Adresse. */
  textures: Readonly<Record<string, string>>;
  models: Readonly<Record<string, string>>;
}

interface ManifestKit {
  textures: readonly string[];
  models: Readonly<Record<string, unknown>>;
}

const KITS = (manifest as unknown as { kits: Readonly<Record<string, ManifestKit>> }).kits;

/** Wurzel der Kenney-Dateien: `<Basisadresse der App>kenney/`. */
export function kenneyBase(): string {
  const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const base = env?.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}kenney/`;
}

const cache = new Map<string, KenneyKitUrls>();

/** Adressen aller Modelle und Texturen eines Kits laut Manifest; `undefined` für ein unbekanntes Kit. */
export function kenneyKitUrls(kit: string): KenneyKitUrls | undefined {
  const entry = KITS[kit];
  if (!entry) return undefined;
  let urls = cache.get(kit);
  if (!urls) {
    const root = `${kenneyBase()}${kit}/`;
    urls = {
      textures: Object.fromEntries(entry.textures.map((t) => [t, `${root}${t}`])),
      models: Object.fromEntries(Object.keys(entry.models).map((m) => [m, `${root}${m}.glb`])),
    };
    cache.set(kit, urls);
  }
  return urls;
}
