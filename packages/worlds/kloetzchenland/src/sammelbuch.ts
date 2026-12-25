import type { CollectionData, CollectionEntry, HudIcon } from '@brett-und-blatt/hud/light';
import { BAUPLAENE, bauplanFindName, bauplanName, bauplanOf, recipeUnlocked } from './bauplaene';
import { ANIMAL_KINDS } from './tiere';
import { KLOETZCHEN_ITEMS, KLOETZCHEN_RECIPES, isSurvivalItem, type ItemKey } from './hud';
import { isToolKey } from './werkzeug';

/*
 * Sammelbuch von Klötzchenland (G5 #1970): was man an Funden gesammelt, gebastelt und an Tieren gesehen hat. Reine Daten ohne
 * three, React und DOM. Es liest nur, was die Welt ohnehin speichert (`gesammelt` und `gebastelt` im Kreislauf-Stand) und die
 * kleine Merkliste der gesehenen Tierarten (`@brett-und-blatt/hud` `markCollected`, nur auf diesem Gerät). Nichts wird gezählt,
 * um zu vergleichen; ein Eintrag ist „gefunden“ oder „noch nicht gefunden“.
 */

/** Welt und Abschnitt der Merkliste für gesehene Tierarten. */
export const SAMMELBUCH_WORLD = 'kloetzchenland';
export const SAMMELBUCH_TIERE = 'tiere';

/** Tierart → deutscher Name und ein farbiges Mini-Icon (`packages/ui/src/icons/farbig`) als Erinnerung, was das Tier gibt oder frisst. */
export const SAMMELBUCH_TIERE_DATEN: Readonly<Record<string, { name: string; icon: string }>> = {
  hase: { name: 'Hase', icon: 'karotte' },
  schaf: { name: 'Schaf', icon: 'wolle' },
  kuh: { name: 'Kuh', icon: 'milch' },
  schwein: { name: 'Schwein', icon: 'apfel' },
  ente: { name: 'Ente', icon: 'wasser' },
  hahn: { name: 'Hahn', icon: 'ei' },
  taube: { name: 'Taube', icon: 'blatt' },
  eichhoernchen: { name: 'Eichhörnchen', icon: 'samen' },
  ziege: { name: 'Ziege', icon: 'rasen' },
  fuchs: { name: 'Fuchs', icon: 'stern' },
};

/** Fundstück → farbiges Mini-Icon; ohne Eintrag bleibt das Farbfeld des Fundstücks. */
const ICON_OF: Readonly<Partial<Record<ItemKey, string>>> = {
  holz: 'holz',
  stein: 'stein',
  erde: 'erde',
  sand: 'sand',
  eis: 'eis',
  erz: 'erz',
  laub: 'blatt',
  zweig: 'holz',
  gras: 'rasen',
  pilz: 'sprungpilz',
  planken: 'planken',
  backstein: 'backstein',
  fachwerk: 'fachwerk',
  dachziegel: 'dach',
  glas: 'glas',
  leiter: 'leiter',
  band: 'foerderband',
  kiste: 'kiste',
  'spitzhacke-holz': 'spitzhacke',
  'spitzhacke-stein': 'spitzhacke',
  'spitzhacke-erz': 'spitzhacke',
  'schaufel-holz': 'schaufel',
  'schaufel-stein': 'schaufel',
  'schaufel-erz': 'schaufel',
  'axt-holz': 'saege',
  'axt-stein': 'saege',
  'axt-erz': 'saege',
  werkbank: 'hammer',
  leuchtstein: 'laterne',
  gluehpilz: 'pilz',
};

/** Geschenkte Baupläne zählen nicht mit: Schnee, Erde und Kaktus bleiben Funde. */
const MADE = new Set<string>(KLOETZCHEN_RECIPES.filter((r) => !r.station?.startsWith('werkbank-') && !bauplanOf(r.id)).flatMap((r) => r.makes.map((m) => m.item)));

function iconFor(id: ItemKey, fallback: HudIcon): HudIcon {
  const name = ICON_OF[id];
  return name ? { kind: 'item', name } : fallback;
}

export interface SammelbuchStand {
  /** Insgesamt gesammelte Funde je Fundstück (`KreislaufState.gesammelt`). */
  gesammelt: Readonly<Partial<Record<string, number>>>;
  /** Hergestellte Stücke je Fundstück (`KreislaufState.gebastelt`). */
  gebastelt: Readonly<Partial<Record<string, number>>>;
  /** Gesehene Tierarten (Merkliste); `null`, wenn es in dieser Welt keine Tiere gibt (dann fehlt der Abschnitt). */
  tiere: ReadonlySet<string> | null;
  /** Der Überlebensmodus läuft (#2230): auch Ausrüstung, Pfeile und Essen zeigen; Gefundenes davon bleibt immer sichtbar. */
  ueberleben?: boolean;
}

const shown = (stand: SammelbuchStand, id: string): boolean => stand.ueberleben === true || !isSurvivalItem(id) || (stand.gesammelt[id] ?? 0) > 0 || (stand.gebastelt[id] ?? 0) > 0;

function fundEntries(stand: SammelbuchStand): CollectionEntry[] {
  return KLOETZCHEN_ITEMS.filter((def) => shown(stand, def.id) && !MADE.has(def.id) && !isToolKey(def.id) && def.id !== 'brezel').map((def) => {
    const count = stand.gesammelt[def.id] ?? 0;
    return { id: def.id, name: def.name, found: count > 0, ...(count > 0 ? { count } : {}), ...(def.text ? { text: def.text } : {}), icon: iconFor(def.id as ItemKey, def.icon) };
  });
}

function bastelEntries(stand: SammelbuchStand): CollectionEntry[] {
  return KLOETZCHEN_ITEMS.filter((def) => shown(stand, def.id) && MADE.has(def.id)).map((def) => {
    const count = stand.gebastelt[def.id] ?? 0;
    return { id: def.id, name: def.name, found: count > 0, ...(count > 0 ? { count } : {}), ...(def.text ? { text: def.text } : {}), icon: iconFor(def.id as ItemKey, def.icon) };
  });
}

function bauplanEntries(stand: SammelbuchStand): CollectionEntry[] {
  return BAUPLAENE.map((plan) => {
    const found = recipeUnlocked(stand.gesammelt, plan.recipe);
    const made = KLOETZCHEN_RECIPES.find((r) => r.id === plan.recipe)!.makes[0]!.item as ItemKey;
    const def = KLOETZCHEN_ITEMS.find((i) => i.id === made)!;
    const find = bauplanFindName(plan);
    return { id: plan.recipe, name: bauplanName(plan), found, text: found ? `Geschenkt von deinem Fund: ${find}` : `Finde einmal ${find}`, icon: iconFor(made, def.icon) };
  });
}

/** Das Sammelbuch aus dem Stand: Funde, Gebasteltes, Baupläne und – wenn es Tiere gibt – Tiere. */
export function kloetzchenSammelbuch(stand: SammelbuchStand): CollectionData {
  const sections: CollectionData['sections'][number][] = [
    { id: 'funde', title: 'Funde', noun: 'Funde', entries: fundEntries(stand) },
    { id: 'gebastelt', title: 'Gebastelt', noun: 'Gebasteltes', entries: bastelEntries(stand) },
    { id: 'bauplaene', title: 'Baupläne', noun: 'Baupläne', entries: bauplanEntries(stand) },
  ];
  if (stand.tiere) {
    sections.push({
      id: 'tiere',
      title: 'Tiere',
      noun: 'Tiere',
      entries: ANIMAL_KINDS.filter((k) => SAMMELBUCH_TIERE_DATEN[k]).map((kind) => ({
        id: kind,
        name: SAMMELBUCH_TIERE_DATEN[kind]!.name,
        found: stand.tiere!.has(kind),
        text: stand.tiere!.has(kind) ? 'Schon gesehen' : 'Lauf durch Wiesen und Wälder, sie kommen von allein',
        icon: { kind: 'item', name: SAMMELBUCH_TIERE_DATEN[kind]!.icon },
      })),
    });
  }
  return { title: 'Sammelbuch', sections };
}

/** Tierarten, die so nah sind, dass man sie „gesehen“ hat (Blöcke). */
export const TIER_SICHT = 9;

/** Welche Arten aus der Liste sichtbarer Tiere in Sichtweite des Spielers liegen. */
export function gesehenTierarten(tiere: readonly { kind: string; x: number; z: number }[], at: { x: number; z: number }, radius = TIER_SICHT): string[] {
  const out = new Set<string>();
  for (const t of tiere) if (Math.hypot(t.x - at.x, t.z - at.z) <= radius && SAMMELBUCH_TIERE_DATEN[t.kind]) out.add(t.kind);
  return [...out];
}
