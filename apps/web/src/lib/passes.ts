import { cleanCrest } from '@brett-und-blatt/engine';
import { TERRAIN_BOOK_KEY } from '@brett-und-blatt/hud/light';
import { queueMapPurge } from '@brett-und-blatt/hud/map-data';
import { MEDIA_BOOK_KEY, queueMediaPurge } from '../../../../packages/games/grosser-preis/src/mediaStore';
import { FACTORY_KEY, queueFactoryPurge } from './factoryStore';
import { WORKSITE_KEY, queueWorksitePurge } from './worksiteStore';
import { parseStored } from './damagedBackup';
import { cleanPinLock, type PinLock } from './passLock';
import { rawStorage } from './rawStorage';
import { sanitizeItems, SYNCED_KEYS } from './settingsBlock';

/*
 * Mehrere Pässe an einem Gerät (Vorhaben #135, Schritt #139).
 *
 * Alles, was zu einer Person gehört (Profil, Raum-Kennung, Spielercode, Turniere, Passschlüssel, Schloss, Lieblingsspiele,
 * Einstellungen je Spiel, Narrenhof- und Drachenspiel-Stand, Sicherungsverbindung), liegt für den **aktiven** Pass unter
 * den gewohnten Schlüsseln – der übrige Code ändert sich nicht. Die Daten der anderen Pässe liegen beiseite unter
 * `brett-und-blatt:pass:<Kennung>:<Schlüssel>`. Ein Wechsel räumt den aktiven Pass beiseite, holt den gewählten
 * hervor und lädt die Seite neu; das trennt von selbst alle Online-Verbindungen und Zwischenspeicher.
 * Gerätedaten (Lautstärke, Grafikstufe, Geräte-Zähler) bleiben unberührt. Welche Schlüssel zum Gerät gehören und warum, steht in
 * `apps/web/test/passScope.test.ts`; ein neuer Schlüssel muss dort oder in `SCOPED_KEYS` stehen.
 */

export interface Store {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
}

export interface PassEntry {
  id: string;
  name: string;
  avatar: string;
  /** Wappen des Passes (Beschreibung), für die Passwahl. */
  crest?: string;
  /** Gibt es einen Spielercode oder Rettungscode? Ohne ginge der Pass mit dem Gerät verloren. */
  hasCode: boolean;
  /** Gast: zeichnet nichts auf, seine Daten werden beim Wechsel gelöscht. */
  guest?: boolean;
  /** Geräte-PIN für den Wechsel in diesen Pass (nur Hash, nur lokal, #559). */
  lock?: PinLock;
  /** Wann dieser Pass zuletzt auf diesem Gerät benutzt wurde (ms, nur lokal); die Stillarbeits-Wiese zeigt die Begleittiere der zuletzt benutzten zuerst. */
  usedAt?: number;
  /** Fassung von `SCOPED_KEYS`, mit der dieser Pass abgelegt ist (`PASS_SCOPE`); fehlt sie, stammt die Ablage von vor dem 25.12.2026. */
  scope?: number;
}

/** Ein Pass zum Übertragen auf ein anderes Gerät (#732): Anzeigedaten und alle Werte, die zum Pass gehören. */
export interface TransferPass {
  entry: Omit<PassEntry, 'id'>;
  data: Record<string, string>;
}

/**
 * Der Gerätespeicher hat einen Wechsel nicht mitgemacht (voll oder gesperrt). Der Wechsel ist abgebrochen, der vorige
 * Pass ist weiter aktiv und vollständig; die Oberfläche sagt es der Person.
 */
export class PassStorageError extends Error {
  constructor() {
    super('Der Gerätespeicher ist voll: Der Pass wurde nicht gewechselt.');
    this.name = 'PassStorageError';
  }
}

/** Raum-Kennung des Passes (`storage.deviceToken`); daran erkennt ein Gerät dieselbe Person wieder. */
const DEVICE_TOKEN_KEY = 'brett-und-blatt:geraet';

export const PASSES_KEY = 'brett-und-blatt:paesse';
export const ACTIVE_PASS_KEY = 'brett-und-blatt:pass-aktiv';
const STASH_PREFIX = 'brett-und-blatt:pass:';
const MAX_PASSES = 12;
/** Stand der Einstellungen beim letzten Abgleich (`passBlocks.ts`), je Pass. */
const KNOWN_SETTINGS_KEY = 'brett-und-blatt:einstellungen-staende';

/**
 * Schlüssel, die bis zum 25.12.2026 nur einmal je Gerät lagen und seither zum Pass gehören. Der vorhandene Wert bleibt beim
 * aktiven Pass; für beiseite liegende Pässe siehe `adoptScope`.
 */
export const LATE_SCOPED_KEYS = [
  // Aussehen der Person; reist im Block `einstellungen` (`SYNCED_KEYS`).
  'brett-und-blatt:rahmen',
  'brett-und-blatt:figuren',
  'brett-und-blatt:kulissen',
  // Klassendaten je Kind: Strichbuch, Fehlerarten, Haken, noch nicht gesendete Beiträge und Schilder, Einwilligung, gemeinsame Quests.
  'brett-und-blatt:aufgaben-zaehler',
  'brett-und-blatt:klassenfehler',
  'brett-und-blatt:aufgaben-erledigt',
  'brett-und-blatt:klassen-beitrag',
  'brett-und-blatt:klassen-maibaum-schild',
  'brett-und-blatt:klassenfaellig',
  'brett-und-blatt:klassen-koop',
  // Party: Code und eigener Schlüssel darin.
  'brett-und-blatt:party',
  'brett-und-blatt:party-schluessel',
  // Merklisten der Person.
  'brett-und-blatt:turniere-entfernt',
  'brett-und-blatt:meine-raeume',
  'brett-und-blatt:einladungen',
  'brett-und-blatt:startname',
] as const;
const PARTY_KEYS: readonly string[] = ['brett-und-blatt:party', 'brett-und-blatt:party-schluessel'];
/** Fassung von `SCOPED_KEYS`; 1 = mit `LATE_SCOPED_KEYS`. */
const PASS_SCOPE = 1;

/** Schlüssel, die zu einem Pass gehören und beim Wechsel mitwandern. */
export const SCOPED_KEYS = [
  'brett-und-blatt:profil',
  'brett-und-blatt:geraet',
  'brett-und-blatt:spielercode',
  'brett-und-blatt:turniere',
  'brett-und-blatt:passschluessel',
  'brett-und-blatt:spiel-schluessel',
  'brett-und-blatt:spielname',
  'brett-und-blatt:schloss',
  'brett-und-blatt:konten',
  'brett-und-blatt:lieblingsspiele',
  'brett-und-blatt:musik',
  'brett-und-blatt:aussehen',
  'brett-und-blatt:aussehen-taverne',
  'brett-und-blatt:jahreszeiten',
  'brett-und-blatt:weihnachtsgeschichte',
  'brett-und-blatt:schnee',
  'brett-und-blatt:weihnachtsmusik',
  'brett-und-blatt:bildkarten',
  'brett-und-blatt:kartenruecken',
  'brett-und-blatt:belohnungen',
  'brett-und-blatt:stufe-gesehen',
  'brett-und-blatt:botvorschlag',
  'brett-und-blatt:farbensortierer:kartenbild',
  'bub-go-zoom',
  'bub-four-player-chess-zoom',
  'brett-und-blatt:einstellungen-staende',
  // Freunde und Anwesenheit (#1120): gehören zum Pass, nicht zum Gerät.
  'brett-und-blatt:freunde',
  'brett-und-blatt:anwesenheit',
  // Mitteilung bei Freundes-Einladungen (#2383): Zustimmung je Pass auf diesem Gerät.
  'brett-und-blatt:freunde-mitteilung',
  'brett-und-blatt:partiebuch',
  // Gelöste Tüftelrätsel (`console/tueftel`), nur auf diesem Gerät.
  'brett-und-blatt:tueftel',
  // Frühere Lösungen und Kursstand der Tüftelwerkstatt (#2606), nur auf diesem Gerät.
  'brett-und-blatt:tueftelwerkstatt',
  'brett-und-blatt:tueftelwerkstatt-kurs',
  // Eigene Bestwerte fester Blätter (#2369), nur auf diesem Gerät.
  'brett-und-blatt:blattwerte',
  // Rangliste der Tafelrunde: Zahlen und die beiden Zustimmungen gehören zum Pass.
  'brett-und-blatt:tafelrunde-rang',
  'brett-und-blatt:tafelrunde-freunde',
  'brett-und-blatt:tafelrunde-oeffentlich',
  'brett-und-blatt:wappen',
  'brett-und-blatt:spielfigur',
  'brett-und-blatt:reaktionsrad',
  'brett-und-blatt:figur-ruhig',
  // Profilbild: Begleittier oder Spielfigur (`profilePicture.ts`, reist im Block `einstellungen`).
  'brett-und-blatt:profilbild',
  'brett-und-blatt:rettung',
  'brett-und-blatt:pass-teilweise',
  'brett-und-blatt:konto-angebot',
  'brett-und-blatt:zweites-geraet',
  'brett-und-blatt:album',
  'brett-und-blatt:chronik',
  'brett-und-blatt:pokale',
  'brett-und-blatt:chronik-ablage',
  'brett-und-blatt:farbensortierer',
  'brett-und-blatt:farbensortierer:sicherung',
  'brett-und-blatt:drachenspiel:decks',
  // Gespeicherter Lauf im Karten-Abenteuer (#2184, reist als Pass-Block `drachenei`).
  'brett-und-blatt:dragon-egg:lauf',
  'brett-und-blatt:teilen',
  'brett-und-blatt:klassen',
  // Eigene Kiste der Welten (Item-System A2, #2039): gehört zum Pass, verfällt nie.
  'brett-und-blatt:welt:kloetzchenland:eigene-kiste',
  // Merkzettel der Beute, die beim Alleinspielen noch am Boden liegt: gehört in den Beutel desselben Passes.
  'brett-und-blatt:welt:kloetzchenland:beute',
  // Vorgabe der Klasse für das Subtraktionsverfahren (#1839): je Pass die zuletzt bekannte, damit sie offline gilt.
  'brett-und-blatt:antwortwerkzeug-klasse',
  'brett-und-blatt:organisationen',
  'brett-und-blatt:klassen-ausblenden',
  'brett-und-blatt:klassenausweise',
  'brett-und-blatt:bibliothek',
  'brett-und-blatt:lernen',
  'brett-und-blatt:paketarchive',
  'brett-und-blatt:klassenschluessel',
  'brett-und-blatt:ki-schluessel',
  'brett-und-blatt:klassenpakete',
  'brett-und-blatt:klassenlernen',
  'brett-und-blatt:paketteilen',
  'brett-und-blatt:brezelbach',
  // Wartende Backzeit-Gutscheine aus den Hausaufträgen (docs/spiele/hausauftraege-backzeit.md): gehören zum Pass, nur auf diesem Gerät.
  'brett-und-blatt:gutscheine',
  // Verbindung mit dem Backzeit-Briefkasten von zu Hause und Liste der Missions-Belohnungen (ebd., Abschnitt 9): je Pass, nur auf diesem Gerät.
  'brett-und-blatt:briefkasten',
  'brett-und-blatt:briefkasten-karte',
  'brett-und-blatt:missionsbelohnungen',
  // Lob von zu Hause (#1578, reist zusätzlich als Pass-Block `lob`) und was zuletzt an den Briefkasten gemeldet wurde (#1575, #1576).
  'brett-und-blatt:lob',
  'brett-und-blatt:briefkasten-meldung',
  // Quests von zu Hause und Elternschalter „erst Aufgabe, dann spielen“ (Q3, #1655): je Pass, nur auf diesem Gerät.
  'brett-und-blatt:quests-heim',
  'brett-und-blatt:brezelbach-erfolge',
  'brett-und-blatt:hof',
  // Quest-Stand (#1650, reist zusätzlich als Pass-Block `quests`).
  'brett-und-blatt:quests',
  // Stickerbuch: eingeklebte Sticker und angeheftete Ziele (reist zusätzlich als Pass-Block `stickerbuch`).
  'brett-und-blatt:stickerbuch',
  // Fakten der Geschichten (#2452, reist zusätzlich als Pass-Block `geschichten`).
  'brett-und-blatt:geschichten',
  // Eigenes Pferd in Mutschelbach (reist zusätzlich als Pass-Block `pferd`).
  'brett-und-blatt:pferd',
  // Inventar der Welten (HUD H0, #1803; reist zusätzlich als Pass-Block `inventar`).
  'brett-und-blatt:inventar',
  // Geheimnis der Welt-Plätze auf dem Server (#1850): reist mit dem Pass, sonst fände ein anderes Gerät seine Welten nicht.
  'brett-und-blatt:welten-plaetze',
  'brett-und-blatt:welten-weitere',
  // Auf welchem Welt-Platz die Klötzchenland-Welt dieses Geräts liegt (`worldSync.ts`), nur auf diesem Gerät.
  'brett-und-blatt:welten-platz',
  // Geteilte Welten (`sharedWorlds.ts`): Mitgliedschaften (Pass-Block) und geladener Stand (nur auf dem Gerät).
  // Früher die Schlüssel der Gruppen im Aufbauspiel, seit 30.12.2026 ohne Nutzen.
  'brett-und-blatt:aufbau-gruppen',
  // Private Welten mit Freunden: Schlüssel je Welt (reist als Pass-Block `freundeswelten`).
  'brett-und-blatt:freundeswelten',
  'brett-und-blatt:welten-geteilt',
  'brett-und-blatt:welten-geteilt-stand',
  // Arbeitsblätter aus Lernstoff (#2247, reist zusätzlich als Pass-Block `arbeitsblaetter`).
  'brett-und-blatt:arbeitsblaetter',
  // Unterrichtsstunden (#2247, Etappe 5; reist zusätzlich als Pass-Block `stunden`).
  'brett-und-blatt:stunden',
  // Kennung des Kartenbuchs der Welten (Geländekarte; die erkundeten Kacheln liegen darunter in IndexedDB, nur auf diesem Gerät).
  'brett-und-blatt:karte',
  // Wegpunkte der Geländekarte und dort entdeckte Dungeons (je Welt, nur auf diesem Gerät).
  'brett-und-blatt:karte-punkte',
  'brett-und-blatt:karte-dungeons',
  // Erkundetes Land der Karte von Mutschelland (nur auf diesem Gerät).
  'brett-und-blatt:karte-mutschelland',
  // Arbeitsblätter am Gerät lösen (#2247, Etappe 6): Antworten und empfangene Blätter (nur auf diesem Gerät, siehe `DEVICE_ONLY_KEYS`)
  // sowie die Links, mit denen eine Lehrkraft Blätter weitergegeben hat.
  'brett-und-blatt:blatt-antworten',
  'brett-und-blatt:blatt-empfangen',
  // Eigene Tafeln von „Der große Preis“ (#2297): enthalten Lösungen, je Pass, nur auf diesem Gerät.
  'brett-und-blatt:preis-tafeln',
  // Kennung des Dateibuchs dazu: Bilder, Ton und Video liegen in IndexedDB, nur auf diesem Gerät.
  'brett-und-blatt:preis-medien',
  // Kennung des Werkorts in der offenen Welt (Gruben, Fabrik, Beutel): Er liegt in IndexedDB, nur auf diesem Gerät.
  'brett-und-blatt:werkort',
  // Kennung der eigenen Fabrik (`factoryStore.ts`), ebenso.
  'brett-und-blatt:fabrik',
  // Welche Aufträge am Ersatzplatz vor der neuen Stadt liegen (`stadt=neu`, `console/graben/DigWorld.tsx`), ebenso.
  'brett-und-blatt:anliegen-ersatz',
  'brett-und-blatt:blatt-links',
  // Einwilligung je Klasse, Antworten abzugeben (#2247, Weg C); die Abgaben selbst liegen nicht auf dem Gerät.
  'brett-und-blatt:blatt-abgabe',
  // Offene Schritte von „Pass überall löschen“ (#2574), nur auf diesem Gerät.
  'brett-und-blatt:pass-loeschen',
  // Partien aus der VR-Brille: Verbindungsnummer (nur auf diesem Gerät) und die schon übernommenen Partien (reist als Pass-Block `vr-partien`).
  'brett-und-blatt:vr-verbindung',
  'brett-und-blatt:vr-uebernommen',
  ...LATE_SCOPED_KEYS,
] as const;
/** Gehören zum Pass, verlassen aber nie das Gerät: auch nicht beim Übertragen eines Passes (#732). */
export const DEVICE_ONLY_KEYS: readonly string[] = ['brett-und-blatt:blatt-antworten', 'brett-und-blatt:blatt-empfangen', 'brett-und-blatt:karte-punkte', 'brett-und-blatt:karte-dungeons', 'brett-und-blatt:karte-mutschelland', 'brett-und-blatt:preis-tafeln', 'brett-und-blatt:preis-medien', 'brett-und-blatt:werkort', 'brett-und-blatt:fabrik', 'brett-und-blatt:anliegen-ersatz', 'brett-und-blatt:aufbau-gruppen', 'brett-und-blatt:freundeswelten', 'brett-und-blatt:welten-platz', 'brett-und-blatt:welten-geteilt', 'brett-und-blatt:welten-geteilt-stand', 'brett-und-blatt:vr-verbindung', 'brett-und-blatt:pass-loeschen', ...LATE_SCOPED_KEYS.filter((key) => !Object.values(SYNCED_KEYS).includes(key))];
/**
 * Was eine Person nach außen ausweist: Kennung, Schlüssel zu Sicherung und Ausweis, Freundschaften, Verbindungen nach Hause und
 * Schlüssel der Leitung. Wer beim Trennen verschmolzener Pässe eine eigene Kennung bekommt, nimmt nichts davon mit.
 */
export const IDENTITY_KEYS: readonly string[] = [
  'brett-und-blatt:geraet',
  'brett-und-blatt:passschluessel',
  'brett-und-blatt:farbensortierer:sicherung',
  'brett-und-blatt:spielercode',
  'brett-und-blatt:schloss',
  'brett-und-blatt:konten',
  'brett-und-blatt:rettung',
  'brett-und-blatt:pass-teilweise',
  'brett-und-blatt:zweites-geraet',
  'brett-und-blatt:konto-angebot',
  'brett-und-blatt:einstellungen-staende',
  'brett-und-blatt:freunde',
  'brett-und-blatt:freunde-mitteilung',
  'brett-und-blatt:anwesenheit',
  'brett-und-blatt:party',
  'brett-und-blatt:party-schluessel',
  'brett-und-blatt:tafelrunde-freunde',
  'brett-und-blatt:tafelrunde-oeffentlich',
  'brett-und-blatt:briefkasten',
  'brett-und-blatt:briefkasten-karte',
  'brett-und-blatt:briefkasten-meldung',
  'brett-und-blatt:welten-plaetze',
  'brett-und-blatt:welten-weitere',
  'brett-und-blatt:vr-verbindung',
  'brett-und-blatt:pass-loeschen',
  'brett-und-blatt:klassenschluessel',
  'brett-und-blatt:klassenausweise',
  'brett-und-blatt:ki-schluessel',
];
/** Was `separate` einem Eintrag abgenommen hat, je neuer Kennung: nichts davon wird gelöscht. */
const BEFORE_SPLIT_PREFIX = 'brett-und-blatt:vor-trennung:';

export const SCOPED_PREFIXES = ['brett-und-blatt:einstellungen:'] as const;

function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function sanitizeList(value: unknown): PassEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: PassEntry[] = [];
  for (const item of value) {
    const { id, name, avatar, hasCode, guest, crest, lock, usedAt, scope } = (item ?? {}) as Record<string, unknown>;
    const cleanedCrest = cleanCrest(crest);
    const cleanedLock = guest === true ? undefined : cleanPinLock(lock);
    if (typeof id !== 'string' || !/^[0-9a-f]{12}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: typeof name === 'string' ? name.slice(0, 40) : '', avatar: typeof avatar === 'string' ? avatar.slice(0, 20) : '', hasCode: hasCode === true, ...(cleanedCrest ? { crest: cleanedCrest } : {}), ...(guest === true ? { guest: true } : {}), ...(cleanedLock ? { lock: cleanedLock } : {}), ...(typeof usedAt === 'number' && Number.isFinite(usedAt) && usedAt > 0 ? { usedAt: Math.floor(usedAt) } : {}), ...(typeof scope === 'number' && Number.isInteger(scope) && scope > 0 ? { scope } : {}) });
  }
  return out.slice(0, MAX_PASSES);
}

export function createPassBook(store: Store) {
  const list = (): PassEntry[] => {
    try {
      return sanitizeList(parseStored(PASSES_KEY, store.get(PASSES_KEY), store));
    } catch {
      return [];
    }
  };
  const saveList = (entries: PassEntry[]) => store.set(PASSES_KEY, JSON.stringify(entries));
  const activeId = (): string | null => {
    const id = store.get(ACTIVE_PASS_KEY);
    return id && list().some((entry) => entry.id === id) ? id : null;
  };

  const isScoped = (key: string) => !key.startsWith(STASH_PREFIX) && ((SCOPED_KEYS as readonly string[]).includes(key) || SCOPED_PREFIXES.some((prefix) => key.startsWith(prefix)));

  /** Schreibt und liest zurück: true nur, wenn der Wert danach wirklich im Speicher steht (ein voller Speicher schluckt das Schreiben sonst still). */
  function setChecked(key: string, value: string): boolean {
    try {
      store.set(key, value);
    } catch {
      return false;
    }
    return store.get(key) === value;
  }

  type Move = readonly [from: string, to: string];

  /** Verschiebt einen Wert. Das Original verschwindet erst, wenn die Kopie nachweislich geschrieben ist. */
  function moveKey([from, to]: Move): boolean {
    const value = store.get(from);
    if (value !== null && !setChecked(to, value)) return false;
    store.remove(from);
    return true;
  }

  /**
   * Verschiebt alle Werte oder keinen: Scheitert einer, wandern die schon verschobenen in umgekehrter Reihenfolge zurück
   * (dafür reicht der Platz, der vorher gereicht hat). Ergebnis: die Verschiebungen zum späteren Zurücknehmen, sonst null.
   */
  function moveAll(moves: Move[]): Move[] | null {
    const done: Move[] = [];
    for (const move of moves) {
      if (!moveKey(move)) {
        undoMoves(done);
        return null;
      }
      done.push(move);
    }
    return done;
  }
  function undoMoves(done: Move[]): void {
    // Gelingt ein Rückweg nicht, bleibt der Wert an seinem neuen Platz liegen – gelöscht wird nie ohne geschriebene Kopie.
    for (const [from, to] of [...done].reverse()) moveKey([to, from]);
  }

  /** Räumt die Daten des aktiven Passes beiseite; null, wenn der Speicher es nicht hergibt (dann ist nichts verändert). */
  function stash(id: string): Move[] | null {
    return moveAll(store.keys().filter(isScoped).map((key) => [key, `${STASH_PREFIX}${id}:${key}`] as const));
  }
  /** Holt die Daten eines Passes hervor; null, wenn der Speicher es nicht hergibt (dann ist nichts verändert). */
  function unstash(id: string): Move[] | null {
    const prefix = `${STASH_PREFIX}${id}:`;
    return moveAll(store.keys().filter((k) => k.startsWith(prefix)).map((key) => [key, key.slice(prefix.length)] as const));
  }
  /** Werte, die der Abgleich eines Passes zuletzt kannte (`known`), für Schlüssel, die in seiner Ablage noch fehlen. */
  function lateSettings(known: string | null): [key: string, value: string][] {
    if (known === null) return [];
    try {
      const items = sanitizeItems({ items: JSON.parse(known) });
      return Object.entries(SYNCED_KEYS).flatMap(([name, key]) => {
        const value = items[name]?.v;
        return (LATE_SCOPED_KEYS as readonly string[]).includes(key) && typeof value === 'string' ? [[key, value] as [string, string]] : [];
      });
    } catch {
      return [];
    }
  }
  /**
   * Ergänzt die Ablage eines Passes um seine zuletzt abgeglichenen Werte. Ohne sie hielte der nächste Abgleich das Fehlen für eine
   * Löschung und trüge sie in die Sicherung. true: Alles liegt bereit.
   */
  function restoreLateSettings(id: string): boolean {
    const prefix = `${STASH_PREFIX}${id}:`;
    return lateSettings(store.get(`${prefix}${KNOWN_SETTINGS_KEY}`))
      .filter(([key]) => store.get(`${prefix}${key}`) === null)
      .every(([key, value]) => setChecked(`${prefix}${key}`, value));
  }

  /** Bevor ein Pass hervorgeholt wird: Ist er noch nicht übernommen (`adoptScope` scheiterte am Platz), jetzt nachholen. */
  function restoreLateSettingsIfOld(id: string): boolean {
    return list().some((entry) => entry.id === id && entry.scope === PASS_SCOPE) || restoreLateSettings(id);
  }

  /**
   * Übergang für Pässe aus der Zeit, als `LATE_SCOPED_KEYS` noch zum Gerät gehörten (einmal je Pass, wiederholbar): Der aktive Pass
   * behält, was da ist. Beiseite liegende bekommen ihre zuletzt abgeglichenen Einstellungen, alles Übrige beginnt bei ihnen leer.
   * Ist gerade ein Gast aktiv, gehören die Werte dem zuletzt benutzten Pass und kommen in dessen Ablage – ein Gast hinterlässt nichts,
   * sie verschwänden sonst mit ihm. Nur die Party bleibt beim Gast, er kann sie selbst begonnen haben.
   */
  function adoptScope(): void {
    const entries = list();
    if (entries.every((entry) => entry.scope === PASS_SCOPE)) return;
    const active = activeId();
    const ready = new Set(entries.filter((entry) => entry.scope !== PASS_SCOPE && (entry.id === active || restoreLateSettings(entry.id))).map((entry) => entry.id));
    if (active && ready.has(active) && entries.some((entry) => entry.id === active && entry.guest)) {
      const owner = entries.filter((entry) => !entry.guest).sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0))[0];
      if (owner) {
        const moves = LATE_SCOPED_KEYS.filter((key) => !PARTY_KEYS.includes(key) && store.get(key) !== null).map((key) => [key, `${STASH_PREFIX}${owner.id}:${key}`] as const);
        if (!moveAll(moves.filter(([, to]) => store.get(to) === null))) ready.delete(active);
      }
    }
    if (ready.size > 0) saveList(entries.map((entry) => (ready.has(entry.id) ? { ...entry, scope: PASS_SCOPE } : entry)));
  }

  function purgeStashed(id: string): void {
    const prefix = `${STASH_PREFIX}${id}:`;
    // Die erkundeten Kacheln liegen in IndexedDB: Kennung vormerken, bevor der Schlüssel verschwindet.
    queueMapPurge(store, `${prefix}${TERRAIN_BOOK_KEY}`);
    queueMediaPurge(store, `${prefix}${MEDIA_BOOK_KEY}`);
    queueWorksitePurge(store, `${prefix}${WORKSITE_KEY}`);
    queueFactoryPurge(store, `${prefix}${FACTORY_KEY}`);
    for (const key of store.keys().filter((k) => k.startsWith(prefix))) store.remove(key);
    store.remove(`${BEFORE_SPLIT_PREFIX}${id}`);
  }
  /** Daten des aktiven Passes endgültig löschen. */
  function purgeActiveData(): void {
    queueMapPurge(store);
    queueMediaPurge(store);
    queueWorksitePurge(store);
    queueFactoryPurge(store);
    for (const key of store.keys().filter(isScoped)) store.remove(key);
  }

  /**
   * Der aktive Pass bekommt einen Eintrag (beim ersten Mal wird das bisherige Profil des Geräts zum ersten Pass, mit derselben
   * Kennung) und frische Anzeigedaten. Ohne Profil und ohne bisherige Pässe gibt es noch nichts einzutragen.
   */
  function touch(info: { name: string; avatar: string; hasCode: boolean; crest?: string }): string | null {
    adoptScope();
    const entries = list();
    let id = activeId();
    if (!id) {
      if (!info.name && !info.avatar && !info.hasCode) return null;
      id = randomId();
      entries.push({ id, name: '', avatar: '', hasCode: false, scope: PASS_SCOPE });
      store.set(ACTIVE_PASS_KEY, id);
    }
    saveList(entries.map((entry) => (entry.id === id ? { ...entry, name: info.name || entry.name, avatar: info.avatar || entry.avatar, hasCode: info.hasCode, usedAt: Date.now(), ...(info.crest ? { crest: info.crest } : {}) } : entry)));
    return id;
  }

  /**
   * Der aktive Pass, bevor er das Feld räumt: mit frischem Eintrag. Steht der Eintrag danach nicht in der Liste (Speicher voll),
   * darf nichts beiseite geräumt werden – die Ablage wäre sonst keinem Pass mehr zugeordnet.
   */
  function leavingPass(current: { name: string; avatar: string; hasCode: boolean; crest?: string }): PassEntry | null {
    const id = touch(current);
    if (!id) return null;
    const entry = list().find((e) => e.id === id);
    if (!entry || store.get(ACTIVE_PASS_KEY) !== id) throw new PassStorageError();
    // Bei einem Gast liegen noch Werte des vorigen Passes, die `adoptScope` nicht umlegen konnte: Sie dürfen nicht mit ihm verschwinden.
    if (entry.guest && entry.scope !== PASS_SCOPE) throw new PassStorageError();
    return entry;
  }

  /**
   * Auf einen anderen Pass wechseln. Danach muss die Seite neu geladen werden. false: Den Pass gibt es nicht.
   * Wirft `PassStorageError`, wenn der Speicher den Wechsel nicht hergibt; dann ist der vorige Pass unverändert aktiv.
   */
  function switchTo(targetId: string, current: { name: string; avatar: string; hasCode: boolean; crest?: string }): boolean {
    if (!list().some((entry) => entry.id === targetId)) return false;
    const leaving = leavingPass(current);
    if (leaving?.id === targetId) return true;
    if (!restoreLateSettingsIfOld(targetId)) throw new PassStorageError();
    let stashed: Move[] = [];
    if (leaving && !leaving.guest) {
      const moved = stash(leaving.id);
      if (!moved) throw new PassStorageError();
      stashed = moved;
    } else purgeActiveData(); // Gast oder noch kein Pass: Was hier lag, wird nicht aufgehoben.
    const fetched = unstash(targetId);
    if (!fetched || !setChecked(ACTIVE_PASS_KEY, targetId)) {
      if (fetched) undoMoves(fetched);
      undoMoves(stashed);
      if (leaving) store.set(ACTIVE_PASS_KEY, leaving.id);
      throw new PassStorageError();
    }
    saveList(list().filter((entry) => !(leaving?.guest && entry.id === leaving.id)).map((entry) => (entry.id === targetId ? { ...entry, usedAt: Date.now() } : entry)));
    return true;
  }

  /**
   * Neuer, leerer Pass (oder Gast) und sofort aktiv. Danach muss die Seite neu geladen werden. null: Die Höchstzahl ist erreicht.
   * Wirft `PassStorageError`, wenn der Speicher es nicht hergibt; dann ist der vorige Pass unverändert aktiv.
   */
  function createNew(current: { name: string; avatar: string; hasCode: boolean; crest?: string }, options: { guest?: boolean } = {}): string | null {
    if (list().length >= MAX_PASSES) return null;
    const leaving = leavingPass(current);
    const id = randomId();
    const before = list();
    // Erst der Eintrag: Ohne ihn gälte der neue Pass nach dem Wechsel als unbekannt.
    saveList([...before, { id, name: '', avatar: '', hasCode: false, usedAt: Date.now(), scope: PASS_SCOPE, ...(options.guest ? { guest: true, name: 'Gast', avatar: '👤' } : {}) }]);
    if (!list().some((entry) => entry.id === id)) throw new PassStorageError();
    let stashed: Move[] = [];
    if (leaving && !leaving.guest) {
      const moved = stash(leaving.id);
      if (!moved) {
        saveList(before);
        throw new PassStorageError();
      }
      stashed = moved;
    }
    if (!setChecked(ACTIVE_PASS_KEY, id)) {
      undoMoves(stashed);
      saveList(before);
      if (leaving) store.set(ACTIVE_PASS_KEY, leaving.id);
      throw new PassStorageError();
    }
    if (leaving?.guest) {
      // Ein Gast hinterlässt nichts: Daten und Eintrag verschwinden, sobald der neue Pass gilt.
      purgeActiveData();
      saveList(list().filter((entry) => entry.id !== leaving.id));
    }
    return id;
  }

  /** Pass von diesem Gerät entfernen. Ist es der aktive, geht das Gerät auf einen anderen oder auf „leer“. Danach neu laden. */
  function remove(id: string): void {
    adoptScope();
    const entries = list();
    if (activeId() === id) {
      purgeActiveData();
      const next = entries.find((entry) => entry.id !== id);
      saveList(entries.filter((entry) => entry.id !== id));
      // Lässt sich der nächste Pass nicht hervorholen (Speicher voll), bleibt er unversehrt beiseite liegen und das Gerät ohne aktiven Pass.
      const fetched = next && restoreLateSettingsIfOld(next.id) ? unstash(next.id) : null;
      if (next && fetched && setChecked(ACTIVE_PASS_KEY, next.id)) return;
      if (fetched) undoMoves(fetched);
      store.remove(ACTIVE_PASS_KEY);
      return;
    }
    purgeStashed(id);
    saveList(entries.filter((entry) => entry.id !== id));
  }

  /**
   * Ändert einen Wert eines Passes, auch wenn er gerade nicht aktiv ist (Hot-Seat: Das Ergebnis geht an den Pass des Platzes).
   * `id` null oder der aktive Pass: der gewohnte Schlüssel; sonst der beiseite gelegte.
   */
  function updateStored(id: string | null, key: string, change: (raw: string | null) => string): void {
    const target = id === null || id === activeId() || !list().some((entry) => entry.id === id) ? key : `${STASH_PREFIX}${id}:${key}`;
    // Ein Gast zeichnet nichts auf (#558): Schreiben auf den gewohnten Schlüsseln, solange ein Gast aktiv ist, entfällt.
    if (target === key && activeIsGuest()) return;
    store.set(target, change(store.get(target)));
  }

  /** Ist der aktive Pass ein Gast? Dann wird nichts aufgezeichnet. */
  /** Wert eines Passes lesen, ohne etwas zu schreiben (der aktive liegt unter dem Schlüssel selbst, die anderen in ihrer Ablage). */
  function readStored(id: string, key: string): string | null {
    return store.get(id === activeId() ? key : `${STASH_PREFIX}${id}:${key}`);
  }

  function activeIsGuest(): boolean {
    const id = activeId();
    return id !== null && list().some((entry) => entry.id === id && entry.guest === true);
  }

  /** Setzt oder entfernt die Geräte-PIN-Sperre eines Passes (Gäste bekommen keine). */
  function setLock(id: string, lock: PinLock | null): boolean {
    const entries = list();
    const entry = entries.find((e) => e.id === id);
    if (!entry || entry.guest) return false;
    saveList(
      entries.map((e) => {
        if (e.id !== id) return e;
        const { lock: _old, ...rest } = e;
        return lock ? { ...rest, lock } : rest;
      }),
    );
    return true;
  }

  /** Alle Daten eines Passes (aktiv oder beiseite gelegt) zum Übertragen auf ein anderes Gerät (#732). Gäste gibt es nicht. */
  function exportPass(id: string): TransferPass | null {
    adoptScope();
    const entry = list().find((e) => e.id === id);
    if (!entry || entry.guest) return null;
    const data: Record<string, string> = {};
    if (id === activeId()) {
      for (const key of store.keys().filter(isScoped)) {
        const value = store.get(key);
        if (value !== null) data[key] = value;
      }
    } else {
      const prefix = `${STASH_PREFIX}${id}:`;
      for (const key of store.keys().filter((k) => k.startsWith(prefix))) {
        const value = store.get(key);
        if (value !== null) data[key.slice(prefix.length)] = value;
      }
    }
    for (const key of DEVICE_ONLY_KEYS) delete data[key];
    const { id: _id, ...rest } = entry;
    return { entry: rest, data };
  }

  /** Raum-Kennung eines Passes auf diesem Gerät; erkennt dieselbe Person wieder. */
  function tokenOf(id: string): string | null {
    const raw = id === activeId() ? store.get(DEVICE_TOKEN_KEY) : store.get(`${STASH_PREFIX}${id}:${DEVICE_TOKEN_KEY}`);
    return raw;
  }

  /**
   * Nimmt einen übertragenen Pass auf (#732). Gibt es dieselbe Person (gleiche Raum-Kennung) schon, kommen nur fehlende
   * Werte dazu – der Abgleich der Pass-Blöcke führt den Rest zusammen. Sonst wird ein neuer Pass angelegt; hat das Gerät
   * noch keinen aktiven Pass, wird er gleich aktiv (dann neu laden). Ergebnis: Kennung, ob es ihn schon gab, ob er aktiv wurde.
   */
  function importPass(item: TransferPass): { id: string; existed: boolean; activated: boolean } | null {
    adoptScope();
    const data = cleanTransferData(item.data);
    // Von einem Gerät mit älterer Fassung fehlen die Werte von `LATE_SCOPED_KEYS`: aus dem letzten Abgleich ergänzen.
    if (item.entry.scope !== PASS_SCOPE) for (const [key, value] of lateSettings(data[KNOWN_SETTINGS_KEY] ?? null)) data[key] ??= value;
    const token = data[DEVICE_TOKEN_KEY] ?? null;
    const entries = list();
    const existing = token ? entries.find((e) => tokenOf(e.id) === token) : undefined;
    const fill = (id: string) => {
      const active = id === activeId();
      for (const [key, value] of Object.entries(data)) {
        const target = active ? key : `${STASH_PREFIX}${id}:${key}`;
        if (store.get(target) === null) store.set(target, value);
      }
    };
    if (existing) {
      fill(existing.id);
      if (!existing.lock && item.entry.lock) setLock(existing.id, cleanPinLock(item.entry.lock) ?? null);
      return { id: existing.id, existed: true, activated: false };
    }
    if (entries.length >= MAX_PASSES) return null;
    const id = randomId();
    const lock = cleanPinLock(item.entry.lock);
    const crest = cleanCrest(item.entry.crest);
    const entry: PassEntry = { id, name: String(item.entry.name ?? '').slice(0, 40), avatar: String(item.entry.avatar ?? '').slice(0, 20), hasCode: item.entry.hasCode === true, scope: PASS_SCOPE, ...(crest ? { crest } : {}), ...(lock ? { lock } : {}) };
    if (activeId() === null) {
      // Noch kein Pass auf diesem Gerät: Was hier ohne Pass lag (z. B. eine frische Kennung), weicht dem übertragenen Pass.
      purgeActiveData();
      for (const [key, value] of Object.entries(data)) store.set(key, value);
      saveList([...list(), entry]);
      store.set(ACTIVE_PASS_KEY, id);
      return { id, existed: false, activated: true };
    }
    for (const [key, value] of Object.entries(data)) store.set(`${STASH_PREFIX}${id}:${key}`, value);
    saveList([...list(), entry]);
    return { id, existed: false, activated: false };
  }

  /** Nur Schlüssel, die zu einem Pass gehören, mit Textwerten; alles andere wird verworfen. */
  function cleanTransferData(value: unknown): Record<string, string> {
    const out: Record<string, string> = {};
    if (!value || typeof value !== 'object') return out;
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) if (isScoped(key) && !DEVICE_ONLY_KEYS.includes(key) && typeof raw === 'string') out[key] = raw;
    return out;
  }

  /** Einträge, die sich ihre Kennung mit einem anderen an diesem Gerät teilen: ein sicheres Zeichen, dass zwei verschmolzen sind. */
  function sharingIdentity(): PassEntry[] {
    const entries = list().filter((entry) => !entry.guest);
    const tokens = entries.map((entry) => tokenOf(entry.id));
    return entries.filter((_, i) => tokens[i] !== null && tokens.indexOf(tokens[i]!) !== tokens.lastIndexOf(tokens[i]!));
  }

  /**
   * Gibt einem Eintrag, der sich die Kennung mit einem anderen teilt, eine eigene. Stempel und Stände bleiben bei ihm; was ihn als
   * die andere Person auswiese (`IDENTITY_KEYS`), wird beiseitegelegt. Der Eintrag bekommt auch eine neue Nummer in der Liste, damit
   * andere Fenster den Wechsel bemerken (`passGuard.ts`). Ist er der aktive, muss die Seite danach neu geladen werden.
   */
  function separate(id: string, name: string, token: string): boolean {
    const entry = sharingIdentity().find((e) => e.id === id);
    if (!entry) return false;
    const active = id === activeId();
    const next = randomId();
    const at = (key: string) => (active ? key : `${STASH_PREFIX}${id}:${key}`);
    const aside: Record<string, string> = {};
    for (const key of IDENTITY_KEYS) {
      const value = store.get(at(key));
      if (value !== null) aside[key] = value;
    }
    if (!setChecked(`${BEFORE_SPLIT_PREFIX}${next}`, JSON.stringify(aside))) throw new PassStorageError();
    for (const key of IDENTITY_KEYS) store.remove(at(key));
    if (!active) {
      for (const key of store.keys().filter((k) => k.startsWith(`${STASH_PREFIX}${id}:`))) {
        if (!moveKey([key, `${STASH_PREFIX}${next}:${key.slice(`${STASH_PREFIX}${id}:`.length)}`])) throw new PassStorageError();
      }
    }
    const to = (key: string) => (active ? key : `${STASH_PREFIX}${next}:${key}`);
    store.set(to(DEVICE_TOKEN_KEY), JSON.stringify(token));
    store.set(to('brett-und-blatt:profil'), JSON.stringify({ name, avatar: entry.avatar, at: Date.now() }));
    saveList(list().map((e) => (e.id === id ? { ...e, id: next, name, hasCode: false } : e)));
    if (active) store.set(ACTIVE_PASS_KEY, next);
    return true;
  }

  /**
   * Zwei Personen in einem einzigen Pass: Der bisherige bleibt, wie er ist (für die andere). Daneben entsteht ein Pass mit eigener
   * Kennung und einer Kopie der Stempel und Stände, aber ohne Fabrik: Sonst schrieben beide in dieselbe. Er wird noch nicht aktiv. null: Die Höchstzahl ist erreicht.
   */
  function copyBeside(current: { name: string; avatar: string; hasCode: boolean; crest?: string }, name: string, token: string): string | null {
    const source = leavingPass(current);
    if (!source || source.guest) return null;
    const before = list();
    if (before.length >= MAX_PASSES) return null;
    const id = randomId();
    const data = store.keys().filter((key) => isScoped(key) && !IDENTITY_KEYS.includes(key) && key !== FACTORY_KEY).map((key) => [key, store.get(key)!] as const);
    data.push([DEVICE_TOKEN_KEY, JSON.stringify(token)], ['brett-und-blatt:profil', JSON.stringify({ name, avatar: source.avatar, at: Date.now() })]);
    saveList([...before, { id, name, avatar: source.avatar, hasCode: false, scope: PASS_SCOPE, ...(source.crest ? { crest: source.crest } : {}) }]);
    if (!list().some((entry) => entry.id === id) || !data.every(([key, value]) => setChecked(`${STASH_PREFIX}${id}:${key}`, value))) {
      for (const [key] of data) store.remove(`${STASH_PREFIX}${id}:${key}`);
      saveList(before);
      throw new PassStorageError();
    }
    return id;
  }

  return { sharingIdentity, separate, copyBeside, list, activeId, activeIsGuest, setLock, touch, switchTo, createNew, remove, updateStored, readStored, exportPass, importPass };
}

// ---------------------------------------------------------------- Browser

const browserStore: Store = {
  get: (key) => {
    try {
      return rawStorage.get(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      rawStorage.set(key, value);
    } catch {
      // Speicher voll oder gesperrt
    }
  },
  remove: (key) => {
    try {
      rawStorage.remove(key);
    } catch {
      // ignorieren
    }
  },
  keys: () => {
    try {
      return Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)).filter((key): key is string => key !== null);
    } catch {
      return [];
    }
  },
};

export const passBook = createPassBook(browserStore);
