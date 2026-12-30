import { loadFriendWorlds, mergeFriendWorlds, sameFriendWorlds, sanitizeFriendWorlds, saveFriendWorlds, type FriendWorldList } from './friendWorlds';
import { loadSharedList, mergeSharedLists, sameSharedLists, sanitizeSharedList, saveSharedList, type SharedList } from './sharedWorlds';
import { onPassSyncRequest, registerPassBlock } from '@brett-und-blatt/ui/sync';
import { onFavoritesChanged } from './favorites';
import { publishNow, registerFriendsPassBlock } from './friends';
import { registerRankPassBlock, sharesRankWithFriends } from './tafelRank';
import { passSyncSoon } from './playerPass';
import { sameChronik, mergeChronik, sanitizeChronik, type Chronik } from './chronik';
import { CHRONIK_KEY } from './chronikStore';
import { ALBUM_KEY, mergeAlbum, sameAlbum, sanitizeAlbum, type Album } from './album';
import { BOOK_KEY, onGameRecorded, TROPHIES_KEY } from './passRecorder';
import { mergeTrophies, sameTrophies, sanitizeTrophies, type Trophy } from './pokale';
import { emptyBook, mergeBooks, sameBooks, sanitizeBook, type Book } from './partiebuch';
import { mergeStickerStates, sameStickerState, sanitizeStickerState, type StickerState } from './stickerbook/state';
import { loadStickerState, saveStickerState } from './stickerbook/store';
import { CHILD_PASSES_KEY } from './classPasses';
import { LIBRARY_KEY } from './library';
import { LEARN_KEY } from './learnStore';
import { CLASS_PACKS_KEY, LEAD_KEYS_KEY, mergeClassPackLinks, sameClassPackLinks, sanitizeClassPackLinks, type ClassPackLinks } from './classLearning';
import { ARCHIVE_SHARES_KEY, mergeArchiveShares, sameArchiveShares, sanitizeArchiveShares, type Shares as ArchiveShares } from './archiveShare';
import { PACK_SHARES_KEY, mergePackShares, samePackShares, sanitizePackShares, type Shares as PackShares } from './packShare';
import type { LeadKeyPair } from './classCrypto';
import { collectionEntries, collectionFromEntries, collectionFromStored, compactCollection, compactLearnBook, emptyCollection, emptyLearnBook, learnBookEntries, learnBookFromEntries, learnBookToStored, mergeCollections, mergeLearnBooks, sameCollection, sameLearnBook, sanitizeCollection, sanitizeLearnBook, type AnkiCollection, type LearnBook } from '@brett-und-blatt/engine';
import { mergeChildPasses, sameChildPasses, sanitizeChildPasses, type ChildPasses } from './classPassesCore';
import { applyItems, collectItems, mergeItems, sameItems, sanitizeItems, syncedNames, type Items } from './settingsBlock';
import { ORGS_KEY, loadAllOrgEntries } from './orgServer';
import { CLASSES_KEY, loadAllClassEntries, mergeKnownClasses, sameKnownClasses, sanitizeKnownClasses, type KnownClass } from './classes';
import { reloadPieceSets } from '@brett-und-blatt/ui';
import { applyFigureCalm } from './figureCalmStore';
import { compactBrezelbach, mergeBrezelbach, sameBrezelbach, sanitizeBrezelbach, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { loadBrezelbach, saveBrezelbach } from './brezelbachStore';
import { mergeHof, sameHof, sanitizeHof, type HofState } from '@brett-und-blatt/hof';
import { loadHof, saveHof } from './hofStore';
import { loadHomeNotes, mergeHomeNoteLists, sameHomeNoteLists, sanitizeHomeNoteList, saveHomeNotes } from './homeNotes';
import type { HomeNote } from './mailboxCore';
import { mergeStoryFacts, sameStoryFacts, sanitizeStoryFacts, type StoryFacts } from '@brett-und-blatt/quests';
import { loadStory, saveStory } from './questStory';
import { gleicheAkten, mergeAkten, sanitizeAkte, type PferdAkte } from '@brett-und-blatt/world-mutschelbach/pferd-akte';
import { loadPferd, savePferd } from './pferdStore';
import { mergeQuestStatesForSync, sameQuestState, sanitizeQuestState, type QuestState } from '@brett-und-blatt/quests';
import { loadQuests, saveQuests } from './questStore';
import { loadLessons, mergeSyncedLessons, receiveLessons, sameLessons, syncedLessons } from './lessonPlanStore';
import { loadWorksheets, mergeSyncedWorksheets, receiveWorksheets, sameWorksheets, syncedWorksheets } from './worksheetStore';
import { sanitizeLessonPlans, sanitizeWorksheets, type LessonPlan, type Worksheet } from '@brett-und-blatt/engine';
import { mergeInventoryBooks, sameInventoryBook, sanitizeInventoryBook, type InventoryBook } from '@brett-und-blatt/hud/light';
import { loadInventoryBook, onInventoryBookChange, saveInventoryBook, setInventoryWritable } from '@brett-und-blatt/hud/store';
import { passBook } from './passes';
import { loadWorldKeys, mergeWorldKeys, sameWorldKeys, sanitizeWorldKeys, saveWorldKeys, type WorldKeys } from './worldKeys';
import { loadVrBooked, mergeVrBooked, sanitizeVrBooked, saveVrBooked, type VrBooked } from './vrBooked';
import { AI_KEYS_KEY, aiBlockOf, applyAiBlock, loadAiSettings, mergeAiBlocks, onAiSettingsChange, saveAiSettings, sameAiBlocks, sanitizeAiBlock, type AiPassBlock } from './ai/aiKeys';


/*
 * Blöcke des Spielerpasses, die die Web-App selbst beisteuert (Vorhaben #135). Jeder Block meldet sich bei
 * `registerPassBlock` an; der Abgleich läuft über den Passschlüssel (`passSyncSoon`).
 */

/** Stand beim letzten Abgleich (zusammen mit dem Pass, siehe `SCOPED_KEYS` in `passes.ts`). */
const KNOWN_KEY = 'brett-und-blatt:einstellungen-staende';

const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null): void => {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Speicher gesperrt – dann gilt es nur bis zum Neuladen.
  }
};
const allKeys = (): string[] => {
  try {
    return Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)).filter((key): key is string => key !== null);
  } catch {
    return [];
  }
};
const loadKnown = (): Items => {
  try {
    return sanitizeItems({ items: JSON.parse(read(KNOWN_KEY) ?? 'null') });
  } catch {
    return {};
  }
};

function sanitizeLeadKeys(value: unknown): LeadKeyPair | null {
  const v = value as Partial<LeadKeyPair> | null;
  return v && typeof v.pub === 'string' && /^[A-Za-z0-9_-]{86,90}$/.test(v.pub) && v.priv && typeof v.priv === 'object' && typeof v.at === 'number' ? { pub: v.pub, priv: v.priv, at: v.at } : null;
}

let registered = false;

/** Meldet die Blöcke der Web-App an und verbindet Änderungen mit dem Abgleich. Einmal beim Start. */
export function registerWebPassBlocks(): void {
  if (registered) return;
  registered = true;
  // Freunde (#1120): die Freundesliste wandert mit dem Pass.
  registerFriendsPassBlock();
  registerRankPassBlock();
  // Wer seine Tafelrunden-Zahlen mit Freunden teilt, schreibt nach einer Partie den Zettel neu.
  onGameRecorded(() => {
    if (sharesRankWithFriends()) void publishNow();
  });
  registerPassBlock<Items>({
    name: 'einstellungen',
    read: () => collectItems(read, syncedNames(allKeys()), loadKnown(), Date.now()),
    write: (items) => {
      // Neue Figurenwahl aus dem Pass sofort übernehmen (die Wahl wird sonst nur beim Start gelesen).
      if (applyItems(items, read, write)) {
        reloadPieceSets();
        applyFigureCalm();
      }
      write(KNOWN_KEY, JSON.stringify(items));
    },
    // Der Block liegt als Eintragsliste vor; der frühere Stand (nur Lieblingsspiele) hatte die Form { favorites, changed }.
    sanitize: (value) => sanitizeItems(value && typeof value === 'object' && 'favorites' in value ? value : { items: value }),
    merge: mergeItems,
    same: sameItems,
  });
  // Klassenausweise (#152): die Kinder-Pässe der Leitung samt Rettungscode für das Zurücksetzen der PIN („Lehrkraft-Schloss“).
  registerPassBlock<ChildPasses>({
    name: 'klassen',
    read: () => {
      try {
        return sanitizeChildPasses(JSON.parse(read(CHILD_PASSES_KEY) ?? 'null'));
      } catch {
        return [];
      }
    },
    write: (list) => write(CHILD_PASSES_KEY, JSON.stringify(list)),
    sanitize: sanitizeChildPasses,
    merge: mergeChildPasses,
    same: sameChildPasses,
  });
  // Merkliste der Klassen (#150): Klassen, denen dieser Pass beigetreten ist, reisen mit dem Ausweis mit.
  registerPassBlock<KnownClass[]>({
    name: 'klassenliste',
    read: () => loadAllClassEntries(),
    write: (list) => write(CLASSES_KEY, JSON.stringify(list)),
    sanitize: sanitizeKnownClasses,
    merge: mergeKnownClasses,
    same: sameKnownClasses,
  });
  // Merkliste der Gruppen (#816): reist wie die Klassen mit dem Ausweis mit – auch zu einer Person, die die Leitung per Karte eingetragen hat.
  // Gleiche Form wie die Klassenliste (Code, Name, Zeitpunkt, Löschvermerk), daher dieselben Helfer.
  registerPassBlock<KnownClass[]>({
    name: 'gruppenliste',
    read: () => loadAllOrgEntries(),
    write: (list) => write(ORGS_KEY, JSON.stringify(list)),
    sanitize: sanitizeKnownClasses,
    merge: mergeKnownClasses,
    same: sameKnownClasses,
  });
  // Bibliothek (#101, L1): Sammlung im Anki-Modell (Notizen, Stapel, Notiztypen); je Notiz gilt die jüngere Änderung, Löschvermerke verhindern,
  // dass ein Gerät Gelöschtes zurückbringt. Die frühere Liste von Paketen (ältere Geräte) wird beim Einlesen umgestellt.
  registerPassBlock<AnkiCollection>({
    name: 'bibliothek',
    read: () => {
      try {
        return compactCollection(collectionFromStored(JSON.parse(read(LIBRARY_KEY) ?? 'null')));
      } catch {
        return compactCollection(emptyCollection());
      }
    },
    write: (col) => write(LIBRARY_KEY, JSON.stringify(compactCollection(col))),
    sanitize: (value) => compactCollection(collectionFromStored(value)),
    merge: (remote, local) => compactCollection(mergeCollections(sanitizeCollection(remote), sanitizeCollection(local))),
    same: (a, b) => sameCollection(sanitizeCollection(a), sanitizeCollection(b)),
    parts: { toEntries: collectionEntries, fromEntries: collectionFromEntries },
  });
  // Lernbuch (#101, L5): Lernstand der eigenen Sammlung; je Karte gilt die jüngste Antwort, das Protokoll vereint sich (30 Tage). Wird es zu groß
  // für einen Block, verteilt der Abgleich es auf Teile (`parts`).
  registerPassBlock<LearnBook>({
    name: 'lernen',
    read: () => {
      try {
        return sanitizeLearnBook(JSON.parse(read(LEARN_KEY) ?? 'null'));
      } catch {
        return emptyLearnBook();
      }
    },
    write: (book) => write(LEARN_KEY, JSON.stringify(learnBookToStored(book))),
    sanitize: (value) => sanitizeLearnBook(value),
    merge: (remote, local) => compactLearnBook(mergeLearnBooks(sanitizeLearnBook(remote), sanitizeLearnBook(local)), Date.now()),
    same: (a, b) => sameLearnBook(sanitizeLearnBook(a), sanitizeLearnBook(b)),
    parts: { toEntries: learnBookEntries, fromEntries: learnBookFromEntries },
  });
  // Schlüssel der Leitung für den Lernstand der Klasse (#224): das älteste Paar gilt auf allen Geräten, damit jede Leitung ihre Stände öffnen kann.
  registerPassBlock<LeadKeyPair | null>({
    name: 'klassenschluessel',
    read: () => {
      try {
        return sanitizeLeadKeys(JSON.parse(read(LEAD_KEYS_KEY) ?? 'null'));
      } catch {
        return null;
      }
    },
    write: (keys) => (keys ? write(LEAD_KEYS_KEY, JSON.stringify(keys)) : undefined),
    sanitize: sanitizeLeadKeys,
    merge: (remote, local) => {
      const [a, b] = [sanitizeLeadKeys(remote), sanitizeLeadKeys(local)];
      return !a ? b : !b ? a : a.at <= b.at ? a : b;
    },
    same: (a, b) => JSON.stringify(sanitizeLeadKeys(a)) === JSON.stringify(sanitizeLeadKeys(b)),
  });
  // Geteilte Anki-Paketarchive (#224, L7): Schlüssel und Geheimnisse geteilter .apkg-Dateien (R2).
  registerPassBlock<ArchiveShares>({
    name: 'paketarchive',
    read: () => {
      try {
        return sanitizeArchiveShares(JSON.parse(read(ARCHIVE_SHARES_KEY) ?? 'null'));
      } catch {
        return {};
      }
    },
    write: (shares) => write(ARCHIVE_SHARES_KEY, JSON.stringify(shares)),
    sanitize: sanitizeArchiveShares,
    merge: mergeArchiveShares,
    same: sameArchiveShares,
  });
  // Geteilte Text-Pakete (#101): Schlüssel und Geheimnisse geteilter Text-Pakete.
  registerPassBlock<PackShares>({
    name: 'paketteilen',
    read: () => {
      try {
        return sanitizePackShares(JSON.parse(read(PACK_SHARES_KEY) ?? 'null'));
      } catch {
        return {};
      }
    },
    write: (shares) => write(PACK_SHARES_KEY, JSON.stringify(shares)),
    sanitize: sanitizePackShares,
    merge: mergePackShares,
    same: samePackShares,
  });
  // Klassenpakete-Zuordnung (#224, L7): Zuordnung Klassenpaket ↔ lokales Paket reist mit dem Pass.
  registerPassBlock<ClassPackLinks>({
    name: 'klassenpakete',
    read: () => {
      try {
        return sanitizeClassPackLinks(JSON.parse(read(CLASS_PACKS_KEY) ?? 'null'));
      } catch {
        return {};
      }
    },
    write: (links) => write(CLASS_PACKS_KEY, JSON.stringify(links)),
    sanitize: sanitizeClassPackLinks,
    merge: mergeClassPackLinks,
    same: sameClassPackLinks,
  });
  // Partiebuch (#142): Zähler je Gerät (wachsen nur), die letzten Partien als Kopfzeilen.
  registerPassBlock<Book>({
    name: 'partiebuch',
    read: () => {
      try {
        return sanitizeBook(JSON.parse(read(BOOK_KEY) ?? 'null'));
      } catch {
        return emptyBook();
      }
    },
    write: (book) => write(BOOK_KEY, JSON.stringify(book)),
    sanitize: sanitizeBook,
    merge: mergeBooks,
    same: sameBooks,
  });
  // Chronik (#143): angeheftete Partien mit Zugliste; die jüngere Änderung je Partie gewinnt.
  registerPassBlock<Chronik>({
    name: 'chronik',
    read: () => {
      try {
        return sanitizeChronik(JSON.parse(read(CHRONIK_KEY) ?? 'null'));
      } catch {
        return {};
      }
    },
    write: (chronik) => write(CHRONIK_KEY, JSON.stringify(chronik)),
    sanitize: sanitizeChronik,
    merge: mergeChronik,
    same: sameChronik,
  });
  // Pokalschrank (#146): die letzten 60 Siege; die Zahl der Siege je Spiel kommt aus den Zählern des Partiebuchs.
  registerPassBlock<Trophy[]>({
    name: 'pokale',
    read: () => {
      try {
        return sanitizeTrophies(JSON.parse(read(TROPHIES_KEY) ?? 'null'));
      } catch {
        return [];
      }
    },
    write: (list) => write(TROPHIES_KEY, JSON.stringify(list)),
    sanitize: sanitizeTrophies,
    merge: mergeTrophies,
    same: sameTrophies,
  });
  // Stickerbuch: eingeklebte Sticker (Vereinigung) und Ziele (je Ziel die jüngere Änderung). Die Sticker selbst
  // stehen nicht darin, sie ergeben sich aus den übrigen Blöcken.
  registerPassBlock<StickerState>({
    name: 'stickerbuch',
    read: () => loadStickerState(),
    write: (state) => saveStickerState(state, false),
    sanitize: sanitizeStickerState,
    merge: mergeStickerStates,
    same: sameStickerState,
  });
  // Sammelalbum (#148): Funde je Kapitel mit dem Zeitpunkt des ersten Fundes; die früheste Zeit gewinnt.
  registerPassBlock<Album>({
    name: 'album',
    read: () => {
      try {
        return sanitizeAlbum(JSON.parse(read(ALBUM_KEY) ?? 'null'));
      } catch {
        return {};
      }
    },
    write: (album) => write(ALBUM_KEY, JSON.stringify(album)),
    sanitize: sanitizeAlbum,
    merge: mergeAlbum,
    same: sameAlbum,
  });
  // Brezelbach (#824): Kassenbuch je Gerät mit nur wachsenden Zählern; je Gerät gilt der größere Wert, nichts geht verloren.
  registerPassBlock<BrezelbachState>({
    name: 'brezelbach',
    read: () => compactBrezelbach(loadBrezelbach()),
    write: (state) => saveBrezelbach(compactBrezelbach(state)),
    sanitize: sanitizeBrezelbach,
    merge: mergeBrezelbach,
    same: sameBrezelbach,
  });
  // Hof von Brezelbach (#988): Wasser und Ernte je Gerät nur wachsend, Beete nach „jüngste Änderung gewinnt“.
  registerPassBlock<HofState>({
    name: 'hof',
    read: () => loadHof(),
    write: (state) => saveHof(state),
    sanitize: sanitizeHof,
    merge: mergeHof,
    same: sameHof,
  });
  // Lob von zu Hause (#1578): alle Lobe aus dem Familienrat, vereint nach Kennung, die neuesten 200.
  registerPassBlock<HomeNote[]>({
    name: 'lob',
    read: () => loadHomeNotes(),
    write: (list) => saveHomeNotes(list, false),
    sanitize: sanitizeHomeNoteList,
    merge: mergeHomeNoteLists,
    same: sameHomeNoteLists,
  });
  // Quests (#1650): Fortschritt, Abschlüsse und Wahl der Belohnung je Pass; Zähler wachsen nur, je Zähler gilt das Maximum.
  registerPassBlock<QuestState>({
    name: 'quests',
    read: () => loadQuests(),
    write: (state) => saveQuests(state, false),
    sanitize: sanitizeQuestState,
    merge: (remote, local) => mergeQuestStatesForSync(sanitizeQuestState(remote), sanitizeQuestState(local)),
    same: (a, b) => sameQuestState(sanitizeQuestState(a), sanitizeQuestState(b)),
  });
  // Geschichten (#2452): eigener Block statt eines Felds in `quests`, damit ältere Fassungen nichts davon abschneiden. Fakten wachsen nur.
  registerPassBlock<StoryFacts>({
    name: 'geschichten',
    read: () => loadStory(),
    write: (state) => saveStory(state, false),
    sanitize: sanitizeStoryFacts,
    merge: (remote, local) => mergeStoryFacts(sanitizeStoryFacts(remote), sanitizeStoryFacts(local)),
    same: (a, b) => sameStoryFacts(sanitizeStoryFacts(a), sanitizeStoryFacts(b)),
  });
  // Eigenes Pferd (Reitpferde, Etappe 2): Zähler wachsen nur, beim Aussehen gilt die jüngere Wahl.
  registerPassBlock<PferdAkte>({
    name: 'pferd',
    read: () => loadPferd(),
    write: (akte) => savePferd(akte, false),
    sanitize: sanitizeAkte,
    merge: (remote, local) => mergeAkten(sanitizeAkte(remote), sanitizeAkte(local)),
    same: (a, b) => gleicheAkten(a, b),
  });
  // Arbeitsblätter (#2247): je Blatt gilt der jüngere Stand, Löschmarken wandern mit; bei Platzmangel reisen die zuletzt bearbeiteten.
  registerPassBlock<Worksheet[]>({
    name: 'arbeitsblaetter',
    read: () => syncedWorksheets(loadWorksheets()),
    write: receiveWorksheets,
    sanitize: sanitizeWorksheets,
    merge: mergeSyncedWorksheets,
    same: sameWorksheets,
  });
  // Unterrichtsstunden (#2247, Etappe 5): wie die Arbeitsblätter.
  registerPassBlock<LessonPlan[]>({
    name: 'stunden',
    read: () => syncedLessons(loadLessons()),
    write: receiveLessons,
    sanitize: sanitizeLessonPlans,
    merge: mergeSyncedLessons,
    same: sameLessons,
  });
  // Aus der VR-Brille übernommene Partien: verhindert, dass ein zweites Gerät dieselbe noch einmal bucht. Nur wachsend.
  registerPassBlock<VrBooked[]>({
    name: 'vr-partien',
    read: () => loadVrBooked(),
    write: saveVrBooked,
    sanitize: sanitizeVrBooked,
    merge: (remote, local) => mergeVrBooked(sanitizeVrBooked(remote), sanitizeVrBooked(local)),
    same: (a, b) => JSON.stringify(sanitizeVrBooked(a)) === JSON.stringify(sanitizeVrBooked(b)),
  });
  // Schlüssel zu den Welt-Plätzen auf dem Server (#1850): nur wachsend, damit keine gesicherte Welt unerreichbar wird.
  registerPassBlock<WorldKeys>({
    name: 'welten',
    read: () => loadWorldKeys(),
    write: saveWorldKeys,
    sanitize: sanitizeWorldKeys,
    merge: mergeWorldKeys,
    same: sameWorldKeys,
  });
  // Mitgliedschaften in geteilten Welten (#1850): Vermerke „verlassen“ gewinnen.
  registerPassBlock<SharedList>({
    name: 'welten-geteilt',
    read: () => loadSharedList(),
    write: saveSharedList,
    sanitize: sanitizeSharedList,
    merge: mergeSharedLists,
    same: sameSharedLists,
  });
  // Private Welten mit Freunden (#2577): Schlüssel je Welt, damit ein zweites Gerät dieselbe Person ist.
  registerPassBlock<FriendWorldList>({
    name: 'freundeswelten',
    read: () => loadFriendWorlds(),
    write: saveFriendWorlds,
    sanitize: sanitizeFriendWorlds,
    merge: mergeFriendWorlds,
    same: sameFriendWorlds,
  });
  // Inventar der Welten (HUD H0, #1803): je Bereich und Gerät nur wachsende Zähler, je Zähler gilt das Maximum; nichts geht verloren.
  // Bleibt beim Pass (verschlüsselt), geht weder an Lehrkraft noch an Familie.
  registerPassBlock<InventoryBook>({
    name: 'inventar',
    read: () => loadInventoryBook(),
    write: (book) => saveInventoryBook(sanitizeInventoryBook(book)),
    sanitize: sanitizeInventoryBook,
    merge: (remote, local) => mergeInventoryBooks(sanitizeInventoryBook(remote), sanitizeInventoryBook(local)),
    same: (a, b) => sameInventoryBook(sanitizeInventoryBook(a), sanitizeInventoryBook(b)),
  });
  onInventoryBookChange(() => passSyncSoon());
  // Ein Gast zeichnet nichts auf (#558), auch kein Inventar.
  setInventoryWritable(() => !passBook.activeIsGuest());
  // Eigene KI-Schlüssel (#1053): nur mit „Im Spielerpass mitnehmen“; je Anbieter gewinnt die jüngere Änderung, Löschen wandert mit.
  registerPassBlock<AiPassBlock>({
    name: 'ki',
    read: () => aiBlockOf(loadAiSettings()),
    write: (block) => {
      const before = read(AI_KEYS_KEY);
      const next = applyAiBlock(loadAiSettings(), block);
      saveAiSettings(next, false);
      if (read(AI_KEYS_KEY) !== before) window.dispatchEvent(new Event('bub-ki-schluessel'));
    },
    sanitize: sanitizeAiBlock,
    merge: mergeAiBlocks,
    same: sameAiBlocks,
  });
  onAiSettingsChange(() => passSyncSoon());
  onFavoritesChanged(passSyncSoon);
  // Spiele melden sich mit eigenen Blöcken (Narrenhof, Drachenspiel) und bitten um Abgleich.
  onPassSyncRequest(() => passSyncSoon());
  // Änderungen an Musik, Aussehen & Co. werden beim nächsten Abgleich bemerkt: beim Start und wenn die Seite in den Hintergrund geht.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') passSyncSoon(500);
  });
}
