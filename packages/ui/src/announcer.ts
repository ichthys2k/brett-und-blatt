/*
 * Ansager der 3D-Spiele: eine eigene Stimme (nicht der Vorleser) sagt Spielmomente an. Die Spiele nennen nur die Kennung
 * (`announce('sturm')`); Datei, Vorrang und Warteschlange regelt dieses Modul, abgespielt wird von der Web-App
 * (`registerAnnouncer`). Ohne Anmeldung bleibt alles still. Die Dateien liegen im privaten Klang-Repo unter `ansager/`
 * (Unterstriche, weitere Fassungen mit `_2`, `_3`). Bewusst ohne React, damit auch reine Logik es einbinden kann.
 */

/** 3 = Ergebnis (verfällt nicht), 2 = Warnung, 1 = Meldung. */
export type AnnouncementPriority = 1 | 2 | 3;

interface Line {
  file: string;
  variants?: number;
  priority: AnnouncementPriority;
}

export const ANNOUNCEMENTS = {
  countdown: { file: 'drei_zwei_eins_los', priority: 2 },
  minute: { file: 'noch_eine_minute', priority: 2 },
  sekunden30: { file: 'noch_dreissig_sekunden', priority: 2 },
  sekunden10: { file: 'noch_zehn_sekunden', priority: 2 },
  endspurt: { file: 'endspurt', priority: 1 },
  fuehrung: { file: 'du_fuehrst', variants: 3, priority: 1 },
  ueberholt: { file: 'du_wurdest_ueberholt', variants: 3, priority: 1 },
  imZiel: { file: 'im_ziel', variants: 3, priority: 3 },
  duImZiel: { file: 'du_bist_im_ziel', priority: 3 },
  ersterPlatz: { file: 'erster_platz', priority: 3 },
  bestzeit: { file: 'neue_bestzeit', priority: 3 },
  gewonnen: { file: 'gewonnen', variants: 3, priority: 3 },
  verloren: { file: 'leider_verloren', variants: 3, priority: 3 },
  unentschieden: { file: 'unentschieden', priority: 3 },
  sturm: { file: 'der_sturm_zieht_an', variants: 3, priority: 2 },
  paketballon: { file: 'ein_paketballon_ist_unterwegs', priority: 1 },
  eingeschneit: { file: 'du_bist_eingeschneit', variants: 3, priority: 2 },
  aufgetaut: { file: 'wieder_aufgetaut', priority: 2 },
  ausgeschieden: { file: 'ausgeschieden', priority: 3 },
  dreiSquads: { file: 'nur_noch_drei_squads', priority: 2 },
  schneemann: { file: 'ein_schneemann_ist_gefallen', priority: 1 },
  fahneOffen: { file: 'die_fahne_ist_offen', priority: 2 },
  tauwetter: { file: 'tauwetter', priority: 2 },
  klatschnass: { file: 'klatschnass', priority: 1 },
  flaecheFast: { file: 'die_flaeche_ist_fast_erobert', priority: 2 },
  geliefert: { file: 'geliefert', variants: 3, priority: 1 },
  serie: { file: 'serie', priority: 1 },
  goldenerEndspurt: { file: 'goldener_endspurt_alles_zaehlt_doppelt', priority: 2 },
  hoppla: { file: 'hoppla', variants: 3, priority: 1 },
  eingelocht: { file: 'eingelocht', variants: 3, priority: 3 },
  ass: { file: 'ass', priority: 3 },
  platsch: { file: 'platsch_ins_wasser', variants: 3, priority: 1 },
  rastplatz: { file: 'rastplatz_erreicht', priority: 1 },
  abgestuerzt: { file: 'abgestuerzt_weiter_gehts', priority: 1 },
  geist: { file: 'schneller_als_der_geist', priority: 3 },
  wasserSteigt: { file: 'das_wasser_steigt', priority: 2 },
  gipfel: { file: 'gipfel_erreicht', priority: 3 },
  kampf: { file: 'der_kampf_beginnt', priority: 2 },
  rundeGewonnen: { file: 'runde_gewonnen', priority: 2 },
  rundeVerloren: { file: 'runde_verloren', priority: 2 },
} as const satisfies Record<string, Line>;

export type AnnouncementId = keyof typeof ANNOUNCEMENTS;

/** Alle Dateien (ohne Ordner), die der Ansager kennt. */
export function announcementFiles(id: AnnouncementId): string[] {
  const line: Line = ANNOUNCEMENTS[id];
  return Array.from({ length: line.variants ?? 1 }, (_, i) => `${line.file}${i ? `_${i + 1}` : ''}.mp3`);
}

/** Dieselbe Ansage nicht gleich noch einmal. */
const REPEAT_MS = 6000;
/** Eine wartende Ansage, die so alt ist, passt nicht mehr zum Spiel (Ergebnisse ausgenommen). */
const STALE_MS = 3000;
/** Atempause zwischen zwei Ansagen. */
const GAP_MS = 150;

export interface AnnouncerDeps {
  /** Spielt eine Datei und meldet ihre Länge in Sekunden (0: nichts zu hören). */
  play: (file: string) => Promise<number>;
  /** Ob gerade angesagt werden soll (Schalter, Reiter sichtbar). */
  enabled?: () => boolean;
  now?: () => number;
  later?: (fn: () => void, ms: number) => void;
  random?: () => number;
}

/** Eine Stimme: immer nur ein Satz; höchstens einer wartet, der wichtigere gewinnt. */
export function createAnnouncer({ play, enabled = () => true, now = Date.now, later = (fn, ms) => void setTimeout(fn, ms), random = Math.random }: AnnouncerDeps): (id: AnnouncementId) => void {
  let busy = false;
  let waiting: { id: AnnouncementId; since: number } | null = null;
  const last = new Map<AnnouncementId, number>();

  const next = (): void => {
    busy = false;
    const item = waiting;
    waiting = null;
    if (item && (ANNOUNCEMENTS[item.id].priority === 3 || now() - item.since <= STALE_MS) && enabled()) speak(item.id);
  };

  const speak = (id: AnnouncementId): void => {
    busy = true;
    const files = announcementFiles(id);
    void play(files[Math.floor(random() * files.length)]!)
      .catch(() => 0)
      .then((seconds) => later(next, seconds * 1000 + GAP_MS));
  };

  return (id) => {
    const at = now();
    if (!enabled() || at - (last.get(id) ?? -REPEAT_MS) < REPEAT_MS) return;
    last.set(id, at);
    if (!busy) speak(id);
    else if (!waiting || ANNOUNCEMENTS[id].priority >= ANNOUNCEMENTS[waiting.id].priority) waiting = { id, since: at };
  };
}

let speaker: ((id: AnnouncementId) => void) | null = null;

export function registerAnnouncer(fn: ((id: AnnouncementId) => void) | null): void {
  speaker = fn;
}

export function announce(id: AnnouncementId): void {
  speaker?.(id);
}

/** Restzeit: sagt Minute, 30 und 10 Sekunden beim Überschreiten an (beides in Sekunden, vorher und jetzt). */
export function announceTimeLeft(before: number, left: number): void {
  if (left <= 0) return;
  for (const [mark, id] of [[10, 'sekunden10'], [30, 'sekunden30'], [60, 'minute']] as const) {
    if (before > mark && left <= mark) return announce(id);
  }
}
