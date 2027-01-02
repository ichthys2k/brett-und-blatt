import { useSyncExternalStore } from 'react';
import { trackIdFromPath } from '../../../../packages/games/record-year/src/card-link';
import { HELPER_TOOLS, type HelperTool } from './helpers';

/**
 * Einfache Navigation über den Teil hinter dem # in der Adresse. So funktioniert
 * die App auf jedem einfachen Webspace, ohne Einstellungen am Server.
 */
/** Unterreiter des Lernen-Hubs (#794); „Heute“ ist `#/lernen`. */
export const LEARN_HUB_PARTS = ['stoffe', 'bibliothek', 'erstellen', 'spielen', 'rechnen', 'blaetter', 'klasse', 'auswertung', 'ausgeben'] as const;
export type LearnHubPart = (typeof LEARN_HUB_PARTS)[number];

export type Route =
  | { name: 'menu' }
  | { name: 'home'; filter?: string; players?: number }
  | { name: 'setup'; gameId: string; params?: Record<string, string> }
  | { name: 'play' }
  | { name: 'online' }
  /** Schwarzes Brett „Wer hat Lust?“ (#65). */
  | { name: 'board' }
  | { name: 'friends'; code?: string }
  | { name: 'rank' }
  /** Party-Bühne (#1878). */
  | { name: 'party'; /** Einladung `#/party/<Code>`: dieser Party beitreten. */ code?: string }
  | { name: 'tournaments' }
  | { name: 'classes' }
  | { name: 'orgs' }
  | { name: 'org'; code: string; invite?: string }
  | { name: 'library' }
  /** Eigene Tafeln für „Der große Preis“ (#2297). */
  | { name: 'prizeBoards' }
  | { name: 'learn' }
  | { name: 'learning'; source: string }
  /** Lernen-Hub (#794): Stoffe, Erstellen, Spielen, Klasse, Auswertung, Ausgeben. */
  /** `practice`: der Text einer geteilten Rechenübung (#1777), nur beim Teil „rechnen“. */
  /** `sheet`: Kennung des geöffneten Arbeitsblatts (#2247), nur beim Teil „blaetter“. */
  | { name: 'learnHub'; part: LearnHubPart; practice?: string; sheet?: string; stuff?: boolean; show?: boolean; present?: boolean; lesson?: string; lessons?: boolean }
  | { name: 'collection'; source: string }
  | { name: 'operator' }
  | { name: 'packView'; key: string; archive?: boolean }
  /** Ein Arbeitsblatt am Gerät lösen (#2247): eigenes Blatt (`sheet`) oder empfangenes (`key`). */
  | { name: 'sheetSolve'; sheet?: string; key?: string; version: 'A' | 'B'; classCode?: string; classSheet?: string }
  | { name: 'class'; code: string }
  | { name: 'room'; code: string; knock?: true }
  | { name: 'display'; code: string; leader?: true }
  | { name: 'tournament'; code: string; claim?: string; helper?: string; leader?: string }
  /** Schlichte Ansicht zum Einbetten (iframe): nur lesen, nur Turniere vor Ort mit Zuschaulink. */
  | { name: 'tournamentEmbed'; code: string }
  | { name: 'tournamentBeamer'; code: string }
  | { name: 'series'; code: string; leader?: string }
  | { name: 'seriesEmbed'; code: string }
  /** Optionen; `section` ist die Kategorie der Konsole (`?bereich=…`, #640). */
  | { name: 'sound'; section?: string }
  | { name: 'helpers'; tool?: HelperTool }
  | { name: 'apps' }
  /** Brezelbach blüht, der Emoji-Clicker von Brett & Blatt (#823). */
  | { name: 'brezelbach' }
  /** Backzeit-Gutschein aus den Hausaufträgen einlösen (`#/einloesen/<Code>`, Plan `docs/spiele/hausauftraege-backzeit.md`). */
  | { name: 'redeem'; code?: string }
  /** Pass mit dem Backzeit-Briefkasten von zu Hause verbinden (`#/verbinden/<Kennung>`, ebd. Abschnitt 9). */
  | { name: 'connect'; id: string }
  | { name: 'hof' }
  /** Mein Pass; `tab` ist der Unterreiter der Konsole (`?reiter=…`, #644). */
  | { name: 'pass'; tab?: string }
  | { name: 'account'; ticket?: string; provider?: string; error?: string; reason?: string }
  | { name: 'passView'; key: string }
  /** Pässe per QR-Code oder Kurzcode übertragen (#732): holen (dieses Gerät zeigt den Code), schicken, Code eingelöst. */
  | { name: 'passFetch' }
  | { name: 'passSend' }
  | { name: 'pairing'; code: string; child?: string }
  /** Klassen-Login (#733): Klasse wählen bzw. Gesichter einer Klasse. */
  | { name: 'classLogin'; code?: string; school?: string }
  /** Schulleitung sieht eine Klasse ihrer Schule (#742). */
  | { name: 'schoolClass'; org: string; code: string }
  /** Rettungs- bzw. Klassenkarte eingelöst (#734). */
  | { name: 'rescueOpen'; code: string }
  | { name: 'imprint' }
  | { name: 'privacy' }
  | { name: 'news' }
  | { name: 'riddles'; id?: string }
  /** Schauseite der Konsolen-Bausteine (#636), nur für Entwicklung und Abnahme. */
  | { name: 'gallery' }
  /** Messseite der Fabrik (#2577, K4), unverlinkt über #/fabrik-messung. */
  | { name: 'fabrikMessung' }
  /** Benchmark für alle Geräte (docs/benchmark.md), unverlinkt über #/benchmark. */
  | { name: 'benchmark' }
  /** Handy-Probe zum Abbauen (#2577, A1 des Masterplans), unverlinkt über #/abbau-probe. */
  | { name: 'abbauProbe' }
  /** Graben von Hand auf der Probewiese (#2577, D1), unverlinkt über #/graben. */
  | { name: 'dig' }
  /** Ein Abschnitt eines Großwerks zur Probe (#2577, Z3), unverlinkt über #/grosswerk. */
  | { name: 'greatBuild' }
  /** Alte Links zu den Gruppen im Aufbauspiel (#2577): zeigt, dass es jetzt die gemeinsame Stadt gibt. */
  | { name: 'workGroups' }
  /** Private Welten mit Freunden (#2577, Schalter `freundeswelt`). */
  | { name: 'friendWorlds'; /** Einladung aus dem Link (`?einladung=<Kennung>.<Schlüssel>`). */ invite?: string }
  /** Fabrik im Gelände (#2577, D4, erster Teil), unverlinkt über #/fabrik-gelaende. */
  | { name: 'hillFactory' }
  /** Echazwerk (#2577): freie Fabrik unter #/echazwerk, die gelisteten Spielstufen unter `?stufe=1`. */
  | { name: 'echazwerk'; /** Erste Spielstufe (`?stufe=1`) statt der Vorführfabrik. */ stufe?: true }
  /** Schauseite der 3D-Kulissen (#1498), nur für Entwicklung und Abnahme. */
  | { name: 'backdrops' }
  | { name: 'backdropBuild' }
  /** Prüfstand der Spielfiguren (#1579), Unterreiter „Spielfiguren“ im Pass. */
  | { name: 'figures' }
  | { name: 'learnTools' }
  | { name: 'faltwerkstatt'; topic?: string }
  /** Lernmodule (`#/module`), ein Modul (`id`) oder der Lernweg eines Links (`id: 'weg'`). */
  | { name: 'lernmodule'; id?: string; list?: string; title?: string }
  /** Demo der 3D-Welt-Funktionen (17.12.2026), nur für die Abnahme, unverlinkt. */
  | { name: 'demo' }
  /** Eingang ins öffentliche Dorf Brezelbach (#1837): ohne Raumcode, der Server weist eine Instanz mit freiem Platz zu. */
  | { name: 'dorf' }
  | { name: 'mutschelbachKenney' }
  | { name: 'mutschelbachBau'; /** Schlüssel eines geteilten Baus (E4). */ geteilt?: string; /** Einladung zur gemeinsamen Baustelle. */ einladung?: string; /** Kamerastart aus der Lobby (Stadt-Koordinaten). */ x?: number; z?: number }
  /** Quest-Buch (#1652, Vorhaben #1648): Seiten Offen, Stempel und Pokale, Geschafft (`?seite=…`), Unterreiter „Quest-Buch“ im Pass. */
  | { name: 'quests'; tab?: string; chain?: string; quest?: string }
  | { name: 'stillarbeit' }
  /** Echtzeit-3D-Spielwiese (#1615, #1616, #1587 Phase 6), unverlinkt über #/spielwiese[/<code>]. */
  | { name: 'playground'; code?: string; fallback?: true }
  /** Bewegungslabor (#1759 M0): Parcours mit Messlatten für Sprung und Lauf, unverlinkt über #/bewegungslabor. */
  | { name: 'movementLab' }
  /** Minigolf (#2112), über #/minigolf. */
  | { name: 'minigolf'; code?: string }
  /** Brezelbach 3D: alle 3D-Spiele mit offenen Runden, über #/3d. */
  | { name: 'threeD' }
  /** Figurenzauber (verdeckte Rollen in 3D), über #/figurenzauber[/<code>]; `?vorschau=1` zeigt nur die Karte (Kachelbild). */
  | { name: 'figurenzauber'; code?: string; preview?: true; map?: string }
  /** Hindernisrennen für bis zu 64 Läufer, unverlinkt über #/rumpelpfad[/<code>]. */
  | { name: 'obstacleRace'; code?: string; fallback?: true }
  /** Echtzeit-2D/3D-Welten (#1611, W6 #1618), vor W9 per Direktlink über #/welt/<worldId>[/<code>]. */
  | { name: 'world'; worldId: string; code?: string; fallback?: true; allein?: true; /** Ankunftsort in der Stadt aus dem Link (`?ziel=…`), z. B. `golf-1` oder `reise-achalm`. */ ziel?: string; /** Echazwerk zu Fuß (`?echazwerk=1`, #2577), nur in der Stadt allein. */ echazwerk?: true; /** Frühere Adressen der Fabrik (`?fabrik=1`, `?fabrik=wahl`): führen ins Fabrikspiel. */ oldFactory?: true; /** Eigene Bahn an der Fabrik (`bahn=1` neben `aufbau=1`, `gruppe=…` oder `stadtwelt=…`, #2577, D7). */ bahn?: true; /** Graben am festen Stand dieses Passes (`?graben=1`, #2577), nur in der Stadt allein. */ graben?: true; /** Geländeaufträge planen (`auftrag=1` neben `graben=1`, `aufbau=1` oder `stadtwelt=…`, nicht bei Freunden, #2577, G4/G6). */ auftrag?: true; /** Graben am früheren Teststand (`?graben=probe`). */ grabenProbe?: true; /** Graben und Fabrik mit dem festen Stand dieses Passes (`?aufbau=1`, #2577), nur in der Stadt allein. */ aufbau?: true; /** Gemeinsamer Werkort einer Gruppe (`?gruppe=<Kennung>`, #2577, Schalter `aufbau-gruppen`). */ gruppe?: string; /** Der gemeinsame Stand einer Stadt (`?stadtwelt=offen`, der Klassencode oder `freunde-<Kennung>`, #2577, Schalter `stadtwelt`). */ feld?: string; stadtwelt?: string; /** Gemeinsamer Abbauberg (`?abbauberg=<Kennung>`, #2577), mit dem festen Stand dieses Passes in einem öffentlichen Raum der Stadt. */ abbauberg?: string; /** Vorgewählte Spielart (`?spielart=…`), im Schneegestöber und im Sammelfieber. */ mode?: string; /** Vorgewählte Karte (`?karte=…`), in der Schneeball-Arena. */ karte?: string }
  /** Plattenjahr-Scanner für gedruckte Karten (#1112, unverlinkt); `track` aus einem Kartenlink `#/plattenjahr/k/<Kennung>`. */
  | { name: 'recordScanner'; track?: string };

function parseQuery(query: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!query) return out;
  const search = new URLSearchParams(query);
  for (const [k, v] of search.entries()) {
    out[k] = v;
  }
  return out;
}

/** Wie decodeURIComponent, wirft bei kaputten Prozentfolgen aber nicht (WEB-S-2): dann gilt der Rohtext. */
function decodeSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Der Rettungscode öffnet den ganzen Pass und soll nicht im Verlauf bleiben (WEB-S-5): `ConsoleRescueOpen` ersetzt die Adresse durch
 * `#/rettung/-` und hält den Code hier, damit die Route (und damit der Bildschirm) dieselbe bleibt. Nach einem Neuladen ist er weg.
 */
const RESCUE_HIDDEN = '-';
let heldRescueCode = '';
export function hideRescueCode(code: string): void {
  if (!window.location.hash.startsWith('#/rettung/') || window.location.hash.startsWith(`#/rettung/${RESCUE_HIDDEN}`)) return;
  heldRescueCode = code;
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/rettung/${RESCUE_HIDDEN}`);
}

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '');
  const qIndex = raw.indexOf('?');
  const pathPart = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const queryPart = qIndex >= 0 ? raw.slice(qIndex + 1) : '';
  const parts = pathPart.split('/').filter(Boolean);
  const params = parseQuery(queryPart);

  if (parts[0] === 'neu' && parts[1]) {
    return {
      name: 'setup',
      gameId: decodeSafe(parts[1]),
      ...(Object.keys(params).length > 0 ? { params } : {}),
    };
  }
  if (parts[0] === 'partie') return { name: 'play' };
  if (parts[0] === 'online' || parts[0] === 'mehrspieler') return { name: 'online' };
  if (parts[0] === 'brett' || parts[0] === 'spielersuche') return { name: 'board' };
  if (parts[0] === 'party') return parts[1] ? { name: 'party', code: decodeSafe(parts[1]) } : { name: 'party' };
  if (parts[0] === 'rangliste') return { name: 'rank' };
  if (parts[0] === 'freunde') return parts[1] ? { name: 'friends', code: parts[1].slice(0, 20) } : { name: 'friends' };
  if (parts[0] === 'turniere') return { name: 'tournaments' };
  if (parts[0] === 'klassen') return { name: 'classes' };
  if (parts[0] === 'organisationen') return { name: 'orgs' };
  if (parts[0] === 'org' && parts[1] && parts[2] === 'klasse' && parts[3]) return { name: 'schoolClass', org: decodeSafe(parts[1]), code: decodeSafe(parts[3]) };
  if (parts[0] === 'org' && parts[1]) return { name: 'org', code: decodeSafe(parts[1]), ...(params.einladung ? { invite: params.einladung.slice(0, 20) } : {}) };
  if (parts[0] === 'bibliothek') return { name: 'library', ...(params.rubrik ? { filter: params.rubrik } : {}) };
  if (parts[0] === 'tafeln') return { name: 'prizeBoards' };
  if (parts[0] === 'lernstoff') {
    const part = (LEARN_HUB_PARTS as readonly string[]).includes(parts[1] ?? '') ? (parts[1] as LearnHubPart) : 'stoffe';
    return { name: 'learnHub', part, ...(part === 'rechnen' && params.u ? { practice: params.u.slice(0, 120) } : {}), ...(part === 'blaetter' ? worksheetView(params) : {}) };
  }
  if (parts[0] === 'lernen') return parts[1] ? { name: 'learning', source: decodeSafe(parts[1]) } : { name: 'learn' };
  if (parts[0] === 'sammlung') return { name: 'collection', source: decodeSafe(parts[1] ?? 'meine') };
  if (parts[0] === 'betreiber') return { name: 'operator' };
  if (parts[0] === 'blatt') return { name: 'sheetSolve', ...(params.k ? { key: params.k.slice(0, 80) } : params.id ? { sheet: params.id.slice(0, 40) } : {}), version: params.f === 'B' ? 'B' : 'A', ...(params.k && params.klasse && params.a ? { classCode: params.klasse.slice(0, 40), classSheet: params.a.slice(0, 8) } : {}) };
  if (parts[0] === 'paket') return { name: 'packView', key: params.k ?? '', ...(params.t === 'apkg' ? { archive: true } : {}) };
  if (parts[0] === 'klasse' && parts[1]) return { name: 'class', code: decodeSafe(parts[1]) };
  if (parts[0] === 'raum' && parts[1]) return { name: 'room', code: decodeSafe(parts[1]), ...(params.anklopfen === '1' ? { knock: true as const } : {}) };
  if (parts[0] === 'tisch' && parts[1]) return { name: 'display', code: decodeSafe(parts[1]), ...(params.leitung === '1' ? { leader: true as const } : {}) };
  if (parts[0] === 'serie' && parts[1] && parts[2] === 'ansicht') return { name: 'seriesEmbed', code: decodeSafe(parts[1]) };
  if (parts[0] === 'serie' && parts[1]) return { name: 'series', code: decodeSafe(parts[1]), ...(params.leitung ? { leader: params.leitung } : {}) };
  if (parts[0] === 'turnier' && parts[1] && parts[2] === 'beamer') return { name: 'tournamentBeamer', code: decodeSafe(parts[1]) };
  if (parts[0] === 'turnier' && parts[1] && parts[2] === 'ansicht') return { name: 'tournamentEmbed', code: decodeSafe(parts[1]) };
  if (parts[0] === 'turnier' && parts[1]) return { name: 'tournament', code: decodeSafe(parts[1]), ...(params.neu ? { claim: params.neu } : {}), ...(params.helfer ? { helper: params.helfer } : {}), ...(params.leitung ? { leader: params.leitung } : {}) };
  if (parts[0] === 'ton') return params.bereich ? { name: 'sound', section: params.bereich } : { name: 'sound' };
  if (parts[0] === 'apps') return { name: 'apps' };
  if (parts[0] === 'brezelbach') return { name: 'brezelbach' };
  if (parts[0] === 'verbinden') return { name: 'connect', id: (parts[1] ?? '').slice(0, 80) };
  if (parts[0] === 'einloesen') return parts[1] ? { name: 'redeem', code: parts.slice(1).join('/').slice(0, 120) } : { name: 'redeem' };
  if (parts[0] === 'hof') return { name: 'hof' };
  if (parts[0] === 'helfer') {
    const tool = parts[1];
    const valid = HELPER_TOOLS.find((t) => t === tool);
    return valid ? { name: 'helpers', tool: valid } : { name: 'helpers' };
  }
  if (parts[0] === 'konto') return { name: 'account', ...(params.ticket ? { ticket: params.ticket } : {}), ...(params.anbieter ? { provider: params.anbieter } : {}), ...(params.fehler ? { error: params.fehler } : {}), ...(params.grund ? { reason: params.grund.slice(0, 80).replace(/[^A-Za-z0-9_. -]/g, '') } : {}) };
  if (parts[0] === 'pass' && parts[1] === 'ansehen') return { name: 'passView', key: params.k ?? '' };
  if (parts[0] === 'pass' && parts[1] === 'holen') return { name: 'passFetch' };
  if (parts[0] === 'pass' && parts[1] === 'schicken') return { name: 'passSend' };
  if (parts[0] === 'koppeln' && parts[1]) return { name: 'pairing', code: parts[1].slice(0, 20), ...(params.kind && /^[0-9a-f]{16}$/.test(params.kind) ? { child: params.kind } : {}) };
  if (parts[0] === 'rettung' && parts[1]) return { name: 'rescueOpen', code: parts[1] === RESCUE_HIDDEN ? heldRescueCode : decodeSafe(parts[1]).slice(0, 40) };
  if (parts[0] === 'anmelden' && parts[1] === 'schule' && parts[2]) return { name: 'classLogin', school: decodeSafe(parts[2]) };
  if (parts[0] === 'anmelden') return parts[1] ? { name: 'classLogin', code: decodeSafe(parts[1]) } : { name: 'classLogin' };
  if (parts[0] === 'pass') return params.reiter ? { name: 'pass', tab: params.reiter } : { name: 'pass' };
  if (parts[0] === 'einzelspieler') {
    const count = Number(params.spieler);
    return { name: 'home', ...(params.filter ? { filter: params.filter } : {}), ...(Number.isInteger(count) && count > 0 ? { players: count } : {}) };
  }
  if (parts[0] === 'impressum') return { name: 'imprint' };
  if (parts[0] === 'datenschutz') return { name: 'privacy' };
  if (parts[0] === 'neuigkeiten') return { name: 'news' };
  if (parts[0] === 'tueftel') return parts[1] ? { name: 'riddles', id: decodeSafe(parts[1]) } : { name: 'riddles' };
  if (parts[0] === 'bausteine') return { name: 'gallery' };
  if (parts[0] === 'fabrik-messung') return { name: 'fabrikMessung' };
  if (parts[0] === 'benchmark') return { name: 'benchmark' };
  if (parts[0] === 'abbau-probe') return { name: 'abbauProbe' };
  if (parts[0] === 'graben') return { name: 'dig' };
  if (parts[0] === 'grosswerk') return { name: 'greatBuild' };
  if (parts[0] === 'aufbau-gruppen') return { name: 'workGroups' };
  if (parts[0] === 'freundeswelten') return { name: 'friendWorlds', ...(params.einladung ? { invite: params.einladung.slice(0, 80) } : {}) };
  if (parts[0] === 'fabrik-gelaende') return { name: 'hillFactory' };
  if (parts[0] === 'echazwerk') return { name: 'echazwerk', ...(params.stufe === '1' ? { stufe: true as const } : {}) };
  if (parts[0] === 'kulissen') return { name: parts[1] === 'bauen' ? 'backdropBuild' : 'backdrops' };
  if (parts[0] === 'figuren') return { name: 'figures' };
  if (parts[0] === 'werkzeuge') return { name: 'learnTools' };
  if (parts[0] === 'faltwerkstatt') return { name: 'faltwerkstatt', ...(parts[1] ? { topic: parts[1] } : {}) };
  if (parts[0] === 'module') return { name: 'lernmodule', ...(parts[1] ? { id: parts[1] } : {}), ...(params.m ? { list: params.m.slice(0, 600) } : {}), ...(params.t ? { title: params.t.slice(0, 60) } : {}) };
  if (parts[0] === 'demo') return { name: 'demo' };
  if (parts[0] === 'dorf') return { name: 'dorf' };
  if (parts[0] === 'mutschelbach' && parts[1] === 'bauen') {
    const x = Number(params.x);
    const z = Number(params.z);
    const ort = params.x !== undefined && params.z !== undefined && Number.isFinite(x) && Number.isFinite(z) ? { x: Math.max(-2000, Math.min(2000, x)), z: Math.max(-2000, Math.min(2000, z)) } : {};
    if (params.einladung) return { name: 'mutschelbachBau', einladung: params.einladung.slice(0, 80), ...ort };
    return params.k ? { name: 'mutschelbachBau', geteilt: params.k.slice(0, 64), ...ort } : { name: 'mutschelbachBau', ...ort };
  }
  if (parts[0] === 'mutschelbach') return { name: 'mutschelbachKenney' };
  if (parts[0] === 'questbuch') {
    // `kette`: eine eingebaute Rätselkette (Kennung) oder eine geteilte (Text aus `encodeChain`, #1770); sie gehört auf die Seite „Rätsel“.
    const chain = params.kette ? params.kette.slice(0, 2500) : undefined;
    // `quest`: eine geteilte eigene Quest (Text aus `encodeCustomQuest`, Q6 #1658); sie gehört auf die Seite „Eigene Quests“.
    const quest = params.quest ? params.quest.slice(0, 1300) : undefined;
    const tab = params.seite ?? (chain ? 'raetsel' : quest ? 'eigene' : undefined);
    return { name: 'quests', ...(tab ? { tab } : {}), ...(chain ? { chain } : {}), ...(quest ? { quest } : {}) };
  }
  if (parts[0] === 'stillarbeit') return { name: 'stillarbeit' };
  if (parts[0] === 'bewegungslabor') return { name: 'movementLab' };
  if (parts[0] === 'minigolf') return { name: 'minigolf', ...(parts[1] ? { code: decodeSafe(parts[1]) } : {}) };
  // Die frühere Schneeballwiese (#2107) ist seit 24.12.2026 die Spielart „Arena“ des Schneegestöbers.
  if (parts[0] === 'schneeball') return { name: 'world', worldId: 'schneegestoeber', mode: 'arena' };
  if (parts[0] === '3d') return { name: 'threeD' };
  if (parts[0] === 'figurenzauber') return { name: 'figurenzauber', ...(parts[1] ? { code: decodeSafe(parts[1]) } : params.vorschau === '1' ? { preview: true } : params.karte ? { map: params.karte } : {}) };
  if (parts[0] === 'rumpelpfad') {
    return {
      name: 'obstacleRace',
      ...(parts[1] ? { code: decodeSafe(parts[1]) } : {}),
      ...(params.fallback === '1' ? { fallback: true as const } : {}),
    };
  }
  if (parts[0] === 'spielwiese') {
    return {
      name: 'playground',
      ...(parts[1] ? { code: decodeSafe(parts[1]) } : {}),
      ...(params.fallback === '1' ? { fallback: true as const } : {}),
    };
  }
  if (parts[0] === 'welt' && parts[1]) {
    return {
      name: 'world',
      worldId: decodeSafe(parts[1]),
      ...(parts[2] ? { code: decodeSafe(parts[2]) } : {}),
      ...(params.fallback === '1' ? { fallback: true as const } : {}),
      // `?pferd=1` (Reitprobe) gilt nur allein: Mitspieler sehen das Pferd noch nicht.
      ...(params.allein === '1' || (params.pferd === '1' && !parts[2]) ? { allein: true as const } : {}),
      ...(params.echazwerk === '1' && !parts[2] ? { echazwerk: true as const } : {}),
      ...((params.fabrik === '1' || params.fabrik === 'wahl') && !parts[2] ? { oldFactory: true as const } : {}),
      ...(params.bahn === '1' && !parts[2] ? { bahn: true as const } : {}),
      ...(params.graben === '1' && !parts[2] ? { graben: true as const } : {}),
      ...(params.auftrag === '1' && (params.graben === '1' || params.aufbau === '1' || (params.stadtwelt && !params.stadtwelt.startsWith('freunde-'))) && !parts[2] ? { auftrag: true as const } : {}),
      ...(params.graben === 'probe' && !parts[2] ? { grabenProbe: true as const } : {}),
      ...(params.aufbau === '1' && !parts[2] ? { aufbau: true as const } : {}),
      ...(params.gruppe && !parts[2] && /^[0-9a-f]{32}$/.test(params.gruppe) ? { gruppe: params.gruppe } : {}),
      ...(params.stadtwelt && !parts[2] ? { stadtwelt: params.stadtwelt.slice(0, 60) } : {}),
      ...(params.stadtwelt && params.feld && /^-?\d{1,3},-?\d{1,3}$/.test(params.feld) ? { feld: params.feld } : {}),
      ...(params.abbauberg && !parts[2] && /^[a-z]{1,40}$/.test(params.abbauberg) ? { abbauberg: params.abbauberg } : {}),
      ...(params.spielart ? { mode: params.spielart.slice(0, 40) } : {}),
      ...(params.karte && /^[a-z0-9-]{1,40}$/.test(params.karte) ? { karte: params.karte } : {}),
      ...(params.ziel && /^[a-z0-9-]{1,40}$/.test(params.ziel) ? { ziel: params.ziel } : {}),
    };
  }
  if (parts[0] === 'plattenjahr' && parts[1] === 'k' && trackIdFromPath(parts[2])) return { name: 'recordScanner', track: parts[2] };
  if (parts[0] === 'plattenjahr' && (parts[1] === 'scanner' || parts[1] === 'k')) return { name: 'recordScanner' };
  const players = Number(params.spieler);
  // Alte Links wie #/?filter=mathe oder #/?spieler=8 zeigen weiter die Spielübersicht.
  if (!params.filter && !(Number.isInteger(players) && players > 0)) return { name: 'menu' };
  return {
    name: 'home',
    ...(params.filter ? { filter: params.filter } : {}),
    ...(Number.isInteger(players) && players > 0 ? { players } : {}),
  };
}

/** Ansicht der Arbeitsblätter aus den Parametern hinter `#/lernstoff/blaetter`. */
function worksheetView(params: Record<string, string | undefined>): { sheet?: string; present?: boolean; stuff?: boolean; show?: boolean; lesson?: string; lessons?: boolean } {
  if (params.ansicht === 'stunden') return { lessons: true, ...(params.stunde ? { lesson: params.stunde.slice(0, 40), ...(params.vorfuehren === '1' ? { present: true } : {}) } : {}) };
  if (params.blatt) return { sheet: params.blatt.slice(0, 40), ...(params.vorfuehren === '1' ? { present: true } : {}) };
  if (params.ansicht === 'stoff') return { stuff: true };
  return params.ansicht === 'vorfuehren' ? { show: true } : {};
}

export const paths = {
  /** Hauptmenü (#184). */
  menu: '#/',
  /** Spielübersicht („Lokales Spiel“). */
  home: '#/einzelspieler',
  setup: (gameId: string, params?: Record<string, string>) => {
    const base = `#/neu/${encodeURIComponent(gameId)}`;
    if (!params || Object.keys(params).length === 0) return base;
    return `${base}?${new URLSearchParams(params).toString()}`;
  },
  play: '#/partie',
  online: '#/online',
  /** Schwarzes Brett „Wer hat Lust?“ (#65). */
  board: '#/brett',
  friends: '#/freunde',
  rank: '#/rangliste',
  party: '#/party',
  /** Einladungslink einer Party. */
  partyJoin: (code: string) => `#/party/${encodeURIComponent(code)}`,
  tournaments: '#/turniere',
  classes: '#/klassen',
  /** „Verein oder Schule“ (#217). */
  orgs: '#/organisationen',
  org: (code: string) => `#/org/${encodeURIComponent(code)}`,
  library: '#/bibliothek',
  /** Eigene Tafeln für „Der große Preis“ (#2297). */
  prizeBoards: '#/tafeln',
  /** Lernen mit Karteikasten (#101, L5): Übersicht und eine Quelle (`meine` oder die Kennung eines importierten Pakets). */
  learn: '#/lernen',
  learning: (source: string) => `#/lernen/${encodeURIComponent(source)}`,
  learnHub: (part: LearnHubPart) => `#/lernstoff/${part}`,
  worksheet: (id: string) => `#/lernstoff/blaetter?blatt=${encodeURIComponent(id)}`,
  /** Werkstatt-Überblick: alle Stoffe und Aufgaben (#2247). */
  sheetSolve: (id: string, version: 'A' | 'B' = 'A') => `#/blatt?id=${encodeURIComponent(id)}${version === 'B' ? '&f=B' : ''}`,
  /** Ein Blatt der Klasse (#2247, Weg C): wie ein weitergegebenes, dazu die Klasse zum Abgeben. */
  classSheet: (key: string, version: 'A' | 'B', classCode: string, sheetId: string) => `#/blatt?k=${key}${version === 'B' ? '&f=B' : ''}&klasse=${encodeURIComponent(classCode)}&a=${sheetId}`,
  worksheetStuff: '#/lernstoff/blaetter?ansicht=stoff',
  /** Stundenplaner (#2247, Etappe 5): Liste, eine Stunde und ihr Vorführen am Beamer. */
  lessons: '#/lernstoff/blaetter?ansicht=stunden',
  lesson: (id: string) => `#/lernstoff/blaetter?ansicht=stunden&stunde=${encodeURIComponent(id)}`,
  lessonPresent: (id: string) => `#/lernstoff/blaetter?ansicht=stunden&stunde=${encodeURIComponent(id)}&vorfuehren=1`,
  /** Vorführen am Beamer (#2247): Blätter und Werkzeuge bzw. ein Blatt im Vollbild. */
  worksheetShow: '#/lernstoff/blaetter?ansicht=vorfuehren',
  worksheetPresent: (id: string) => `#/lernstoff/blaetter?blatt=${encodeURIComponent(id)}&vorfuehren=1`,
  /** Geteilte Rechenübung (#1777): die Übung steht ganz im Link. */
  practice: (code: string) => `#/lernstoff/rechnen?u=${encodeURIComponent(code)}`,
  /** Notizen, Notiztypen und Stapel bearbeiten (#101, L4): `meine` oder die Kennung eines importierten Anki-Pakets. */
  collection: (source: string) => `#/sammlung/${encodeURIComponent(source)}`,
  class: (code: string) => `#/klasse/${encodeURIComponent(code)}`,
  room: (code: string) => `#/raum/${encodeURIComponent(code)}`,
  /** Bei einem Freund anklopfen (#1120): privater Raum, die Raumleitung lässt herein. */
  roomKnock: (code: string) => `#/raum/${encodeURIComponent(code)}?anklopfen=1`,
  /** Tisch-Bildschirm für Fernseher, Beamer oder Tablet (#100). */
  display: (code: string) => `#/tisch/${encodeURIComponent(code)}`,
  tournament: (code: string) => `#/turnier/${encodeURIComponent(code)}`,
  /** Turnier-Bildschirm für Fernseher oder Beamer (#212). */
  tournamentBeamer: (code: string) => `#/turnier/${encodeURIComponent(code)}/beamer`,
  tournamentEmbed: (code: string) => `#/turnier/${encodeURIComponent(code)}/ansicht`,
  series: (code: string) => `#/serie/${encodeURIComponent(code)}`,
  seriesEmbed: (code: string) => `#/serie/${encodeURIComponent(code)}/ansicht`,
  sound: '#/ton',
  helpers: '#/helfer',
  /** Weitere Projekte auf eigenen Seiten (Bibliothek → Apps). */
  apps: '#/apps',
  /** Brezelbach blüht (#823). */
  brezelbach: '#/brezelbach',
  connect: (id: string) => `#/verbinden/${encodeURIComponent(id)}`,
  redeem: (code?: string) => (code ? `#/einloesen/${encodeURIComponent(code)}` : '#/einloesen'),
  hof: '#/hof',
  helper: (tool: HelperTool) => `#/helfer/${tool}`,
  pass: '#/pass',
  account: '#/konto',
  passFetch: '#/pass/holen',
  passSend: '#/pass/schicken',
  pairing: (code: string) => `#/koppeln/${encodeURIComponent(code)}`,
  /** Lehrkraft bestätigt die Anmeldung eines Kindes (#735). */
  pairingForChild: (code: string, login: string) => `#/koppeln/${encodeURIComponent(code)}?kind=${login}`,
  classLoginStart: '#/anmelden',
  rescueOpen: (code: string) => `#/rettung/${encodeURIComponent(code)}`,
  classLogin: (code: string) => `#/anmelden/${encodeURIComponent(code)}`,
  schoolLogin: (org: string) => `#/anmelden/schule/${encodeURIComponent(org)}`,
  schoolClass: (org: string, code: string) => `#/org/${encodeURIComponent(org)}/klasse/${encodeURIComponent(code)}`,
  imprint: '#/impressum',
  privacy: '#/datenschutz',
  /** „Was ist neu?“ für Spielerinnen und Spieler. */
  news: '#/neuigkeiten',
  tueftel: '#/tueftel',
  tueftelRaetsel: (id: string) => `#/tueftel/${encodeURIComponent(id)}`,
  /** Schauseite der Konsolen-Bausteine (#636). */
  gallery: '#/bausteine',
  /** Messseite der Fabrik (#2577). */
  fabrikMeasure: '#/fabrik-messung',
  benchmark: '#/benchmark',
  /** Handy-Probe zum Abbauen (#2577). */
  abbauProbe: '#/abbau-probe',
  dig: '#/graben',
  greatBuild: '#/grosswerk',
  workGroups: '#/aufbau-gruppen',
  friendWorlds: '#/freundeswelten',
  friendWorldInvite: (code: string) => `#/freundeswelten?einladung=${code}`,
  friendWorld: (id: string) => `#/welt/mutschelbach?stadtwelt=freunde-${id}`,
  /** `offen` oder der Code der Klasse. */
  /** `plot`: Feld (`plotOf`), auf dem man ankommt. */
  cityWorld: (city: string, plot?: string) => `#/welt/mutschelbach?stadtwelt=${encodeURIComponent(city)}${plot ? `&feld=${encodeURIComponent(plot)}` : ''}`,
  /** „Meine Fabrik“ (#2577): Graben, Baukosten, Träger, Geländeaufträge und Bahn an einem Stand, allein auf diesem Gerät. */
  factory: '#/welt/mutschelbach?aufbau=1&anlieferung=1&auftrag=1&bahn=1',
  /** Fabrik im Gelände (#2577). */
  hillFactory: '#/fabrik-gelaende',
  /** Echazwerk (#2577, A1): Bauansicht und der Weg zu Fuß durch die Stadt, allein und nur mit diesem Link. */
  echazwerk: '#/echazwerk',
  echazwerkStufe: '#/echazwerk?stufe=1',
  echazwerkZuFuss: '#/welt/mutschelbach?allein=1&echazwerk=1',
  /** Schauseite der 3D-Kulissen (#1498). */
  backdrops: '#/kulissen',
  backdropBuild: '#/kulissen/bauen',
  /** Prüfstand der Spielfiguren (#1579). */
  figures: '#/figuren',
  /** Demoseite der Lernwerkzeuge. */
  learnTools: '#/werkzeuge',
  /** Lernweg zu Würfel- und Quadernetzen. */
  faltwerkstatt: '#/faltwerkstatt',
  /** Lernmodule und Lernwege. */
  modules: '#/module',
  demo: '#/demo',
  /** Eingang ins öffentliche Dorf (#1837). */
  dorf: '#/dorf',
  /** Mutschelbach in reiner Kenney-Optik (#2101), Entwurfsansicht. */
  mutschelbachKenney: '#/mutschelbach',
  /** Welt-Editor für Mutschelbach (#2116), nur Desktop. */
  mutschelbachBau: '#/mutschelbach/bauen',
  /** Quest-Buch (#1652). */
  quests: '#/questbuch',
  /** Rätselkette (#1770): eingebaute Kennung oder der Text einer geteilten Kette; Seite „Rätsel“ des Quest-Buchs. */
  stand: '#/questbuch?seite=stand',
  stillarbeit: '#/stillarbeit',
  customQuest: (quest: string) => `#/questbuch?seite=eigene&quest=${encodeURIComponent(quest)}`,
  riddle: (chain: string) => `#/questbuch?seite=raetsel&kette=${encodeURIComponent(chain)}`,
  /** Bewegungslabor (#1759 M0). */
  movementLab: '#/bewegungslabor',
  minigolf: '#/minigolf',
  /** Minigolf zu mehreren in einem privaten Raum (B1b). */
  minigolfRoom: (code: string) => `#/minigolf/${encodeURIComponent(code)}`,
  /** Schneegestöber mit vorgewählter Arena. */
  snowArena: '#/welt/schneegestoeber?spielart=arena',
  /** Brezelbach 3D: alle 3D-Spiele. */
  threeD: '#/3d',
  /** Echtzeit-3D-Spielwiese (#1615, #1616). */
  figurenzauber: '#/figurenzauber',
  figurenzauberMap: (map: string) => `#/figurenzauber?karte=${encodeURIComponent(map)}`,
  figurenzauberRoom: (code: string) => `#/figurenzauber/${encodeURIComponent(code)}`,
  obstacleRace: '#/rumpelpfad',
  obstacleRaceRoom: (code: string, options?: { fallback?: boolean }) =>
    `#/rumpelpfad/${encodeURIComponent(code)}${options?.fallback ? '?fallback=1' : ''}`,
  playground: '#/spielwiese',
  playgroundRoom: (code: string, options?: { fallback?: boolean }) =>
    `#/spielwiese/${encodeURIComponent(code)}${options?.fallback ? '?fallback=1' : ''}`,
  /** Echtzeit-2D/3D-Welten (#1618). */
  world: (worldId: string) => `#/welt/${encodeURIComponent(worldId)}`,
  /** Welt ohne öffentliche Instanz, nur für dich (die Stadt Mutschelbach betritt sonst automatisch eine Instanz, D2 #2161). */
  /** Mutschelbach, Ankunft am Stausee Glems: dort spielt man Turmbau in 3D. */
  stausee: '#/welt/mutschelbach?ziel=stausee',
  /** Graben in der Stadt (#2577), allein. */
  worldDig: `#/welt/mutschelbach?graben=1`,
  /** Gemeinsamer Abbauberg, mit dem eigenen Beutel. */
  sharedMine: (mine: string) => `#/welt/mutschelbach?abbauberg=${mine}`,
  worldAlone: (worldId: string) => `#/welt/${encodeURIComponent(worldId)}?allein=1`,
  worldRoom: (worldId: string, code: string, options?: { fallback?: boolean; mode?: string; karte?: string }) => {
    const query = [options?.mode ? `spielart=${encodeURIComponent(options.mode)}` : '', options?.karte ? `karte=${encodeURIComponent(options.karte)}` : '', options?.fallback ? 'fallback=1' : ''].filter(Boolean).join('&');
    return `#/welt/${encodeURIComponent(worldId)}/${encodeURIComponent(code)}${query ? `?${query}` : ''}`;
  },
};

/** Volle Adresse einer Seite der laufenden App (Ursprung + Pfad + Hash); für Anzeigen wie die Tafel (#578). */
export function pageAddress(loc: { origin: string; pathname: string }, hash: string): string {
  return `${loc.origin}${loc.pathname}${hash}`;
}

export function navigate(path: string): void {
  if (window.location.hash !== path) window.location.hash = path;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseRoute(hash);
}
