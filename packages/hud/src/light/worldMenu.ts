/*
 * Weltmenü und Leuteband (Vorhaben #1964, G1 #1966), leichter Teil: Abschnitte des Weltmenüs, Daten einer Person im
 * Leuteband und ihre Reihenfolge. Ohne React und DOM (Leitplanke 10). Die React-Bausteine `WorldMenu` und `PeopleBand`
 * liegen in `../WorldMenu.tsx` und `../PeopleBand.tsx`; Zonenordnung je Genre in docs/spiele/hud-genres.md.
 */

/**
 * Abschnitte des Weltmenüs in fester Reihenfolge. `back` (Zurück) ist Pflicht für jede Welt mit Menüknopf, `layout`
 * (Größe der Knöpfe, Linkshänder) macht die Aufstellung in allen Welten erreichbar.
 */
export const WORLD_MENU_SECTIONS = ['back', 'view', 'figure', 'touch', 'keys', 'layout', 'room', 'restart', 'world'] as const;
export type WorldMenuSectionKind = (typeof WORLD_MENU_SECTIONS)[number];

/** Überschriften der festen Abschnitte (deutsch, ohne Emoji). */
export const WORLD_MENU_TITLES: Readonly<Record<WorldMenuSectionKind, string>> = {
  back: 'Welt verlassen',
  view: 'Kamera und Ansicht',
  figure: 'Figur',
  touch: 'Touch',
  keys: 'Tasten am Controller',
  layout: 'Knöpfe am Bildschirm',
  room: 'Online-Raum',
  restart: 'Neu starten',
  world: 'Diese Welt',
};

/** Was das Weltmenü einer Welt anbietet (Teil der `HudSpec`, geprüft von `hudContractChecks` Punkt 11). */
export interface WorldMenuSpec {
  /** Abschnitte, die die Welt füllt; `back` und `layout` sind Pflicht. */
  sections: readonly WorldMenuSectionKind[];
}

/** Abschnitte sortiert nach `WORLD_MENU_SECTIONS`, unbekannte zuletzt, doppelte nur einmal. */
export function sortMenuSections<T extends { id: string }>(sections: readonly T[]): T[] {
  const rank = (id: string) => {
    const i = (WORLD_MENU_SECTIONS as readonly string[]).indexOf(id);
    return i < 0 ? WORLD_MENU_SECTIONS.length : i;
  };
  const seen = new Set<string>();
  return [...sections]
    .filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)))
    .sort((a, b) => rank(a.id) - rank(b.id));
}

/** Probleme eines Weltmenüs als Sätze (leer = in Ordnung). */
export function worldMenuProblems(menu: WorldMenuSpec | undefined): string[] {
  if (!menu) return ['Weltmenü fehlt (HudSpec.menu)'];
  const problems: string[] = [];
  if (!menu.sections.includes('back')) problems.push('Weltmenü ohne Zurück (Abschnitt back)');
  if (!menu.sections.includes('layout')) problems.push('Weltmenü ohne Wahl der Knöpfe (Abschnitt layout)');
  for (const s of menu.sections) if (!(WORLD_MENU_SECTIONS as readonly string[]).includes(s)) problems.push(`Weltmenü: unbekannter Abschnitt ${s}`);
  if (new Set(menu.sections).size !== menu.sections.length) problems.push('Weltmenü: Abschnitt doppelt');
  return problems;
}

/** Eine Person im Leuteband. Daten kommen von der App (Party, Raum, Sprache); das Paket kennt kein Netz. */
export interface PeoplePerson {
  /** Eindeutig im Band (die App setzt z. B. `party:` bzw. `room:` davor). */
  id: string;
  name: string;
  /** In meiner Party (steht vor den übrigen Mitspielern). */
  party?: boolean;
  /** Das bin ich (steht in seiner Gruppe zuerst, ohne Stummschalten und Melden). */
  you?: boolean;
  /** Spricht gerade. */
  speaking?: boolean;
  /** Für mich stumm geschaltet. */
  muted?: boolean;
  /** Hat das eigene Mikrofon aus bzw. ist von der Leitung stumm gestellt. */
  micOff?: boolean;
  /** Bereit (z. B. im Rennen am Start). */
  ready?: boolean;
  /** Nicht verbunden. */
  away?: boolean;
  /** Für mich ausgeblendet. */
  hidden?: boolean;
  /** Schon gemeldet. */
  reported?: boolean;
  /** Was die App für diese Person erlaubt (fehlt = nicht angeboten). */
  canMute?: boolean;
  canHide?: boolean;
  canReport?: boolean;
  /** Kann in die eigene Party eingeladen werden. */
  canInvite?: boolean;
  /** Die eigene Figur kann von selbst hinterherlaufen. */
  canFollow?: boolean;
  /** Ihr wird gerade gefolgt. */
  following?: boolean;
}

/** Höchstens 4 Aktualisierungen je Sekunde (Leitplanke 8). */
export const PEOPLE_UPDATE_MS = 250;

/** Reihenfolge im Band: Party vor den übrigen, in jeder Gruppe ich zuerst, sonst wie geliefert (stabil). */
export function orderPeople<T extends PeoplePerson>(people: readonly T[]): T[] {
  const group = (p: PeoplePerson) => (p.party ? 0 : 2) + (p.you ? 0 : 1);
  return people.map((p, i) => ({ p, i })).sort((a, b) => group(a.p) - group(b.p) || a.i - b.i).map((x) => x.p);
}

/** Kurztext des Bands für Vorlesegeräte: „Party 2, Mitspieler 3, Lena spricht“. */
export function peopleSummary(people: readonly PeoplePerson[]): string {
  const party = people.filter((p) => p.party).length;
  const others = people.filter((p) => !p.party && !p.you).length;
  const speaking = people.filter((p) => p.speaking && !p.you).map((p) => p.name);
  const parts: string[] = [];
  if (party > 0) parts.push(`Party ${party}`);
  parts.push(others === 1 ? '1 Mitspieler' : `${others} Mitspieler`);
  if (speaking.length > 0) parts.push(`${speaking.join(', ')} ${speaking.length === 1 ? 'spricht' : 'sprechen'}`);
  return parts.join(', ');
}

/** Zustand einer Person in Worten (für die aufgeklappte Liste und Vorlesegeräte). */
export function personStatus(p: PeoplePerson): string {
  const out: string[] = [];
  if (p.you) out.push('du');
  if (p.party) out.push('Party');
  if (p.away) out.push('nicht verbunden');
  if (p.speaking) out.push('spricht');
  if (p.micOff) out.push('Mikrofon aus');
  if (p.muted) out.push('für dich stumm');
  if (p.ready) out.push('bereit');
  if (p.hidden) out.push('ausgeblendet');
  if (p.reported) out.push('gemeldet');
  return out.join(' · ');
}
