import links from './serloLinks.json';

/*
 * Serlo-Verweise im Lernen-Hub (#1787): Je Mathe-Themenordner (`content/mathe/<stufe>/<nn>-<thema>`) ein Thema der Serlo-Taxonomie
 * (de.serlo.org, Inhalte CC BY-SA 4.0). Es wird nur verlinkt, nichts übernommen. `de.serlo.org/<id>` leitet auf die Adresse des Themas.
 * Die Tabelle stammt aus der Serlo-API (`api.serlo.org/graphql`, Taxonomie ab „Mathe“) und wurde auf Erreichbarkeit geprüft.
 */

export interface SerloLink {
  /** Name des Serlo-Themas. */
  name: string;
  url: string;
}

const TABLE = links as Readonly<Record<string, { id: number; name: string }>>;

/** Serlo-Thema zu einer Quelle wie `bub:mathe/sek6/01-brueche-…/fragen`; `null`, wenn es keins gibt. */
export function serloLinkForSource(sourceKey: string): SerloLink | null {
  const m = /^bub:mathe\/([a-z0-9]+\/\d\d-[a-z0-9-]+)(?:\/|$)/.exec(sourceKey);
  const hit = m ? TABLE[m[1]!] : undefined;
  return hit ? { name: hit.name, url: `https://de.serlo.org/${hit.id}` } : null;
}

/** Erstes passendes Serlo-Thema zu einer Liste von Quellen. */
export function serloLinkForSources(keys: readonly string[]): SerloLink | null {
  for (const key of keys) {
    const link = serloLinkForSource(key);
    if (link) return link;
  }
  return null;
}
