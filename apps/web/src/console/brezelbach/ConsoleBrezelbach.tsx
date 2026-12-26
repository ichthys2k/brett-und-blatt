import {
  MAX_RANK,
  sealCount,
  sealFactor,
  sealPotential,
  stageNow,
  upgradeCost,
  claimGolden,
  SLOT_MAX,
  slotCount,
  slotEligible,
  slottedUpgrades,
  toggleSlot,
  glazeFactor,
  stampOverview,
  bakeBook,
  resolveAmount,
  BUILDINGS,
  SOURDOUGH_UNLOCK,
  jarCount,
  nextRipeIn,
  sourdoughActive,
  totalEarned,
  CITY_RANKS,
  GUILDS,
  staffInfo,
  staffLevel,
  ACHIEVEMENTS,
  CRIB_FIGURES,
  RESIDENTS,
  TREATS,
  earnedAchievements,
  arrivedResidents,
  UPGRADES,
  buildingRate,
  buyUpgrade,
  canRise,
  hasImported,
  importStart,
  paradesFor,
  canFindSpitze,
  findSpitze,
  maibaumDone,
  maibaumWreath,
  FEST_IDS,
  processResearch,
  milestoneById,
  reachedMilestones,
  festCount,
  FESTIVALS,
  FEST_GUILDS,
  findHuntEgg,
  hasFestItem,
  todaysEggSpots,
  knowledgeEarned,
  residentEffectText,
  HINZE_ARRIVES,
  HINZE_STEPS,
  bookStampCount,
  stampBookFactor,
  BAKERY_NAME_MAX,
  bakeryJoke,
  bakeryNameOf,
  cleanBakeryName,
  renameBakery,
  levelOf,
  GOLDEN_EFFECTS,
  GOLDEN_EFFECT_INFO,
  BOOST_FACTOR,
  BOOST_MS,
  runningBoosts,
  type GoldenEffect,
  parseEmojiClickerSave,
  dayKey,
  eraEarned,
  heraldDone,
  orderOfDay,
  winterSaying,
  orderProgress,
  rankOf,
  rise,
  canBuyUpgrade,
  clickValue,
  guildDayUntil,
  hasUpgrade,
  upgradeAvailable,
  balance,
  buy,
  buyProgress,
  canBuy,
  click,
  activeFests,
  bornOf,
  formatDuration,
  formatPretzels,
  formatRate,
  owned,
  priceOf,
  production,
  tick,
  totalClicks,
  type Building,
  revealedBuildings,
  unlockedFeatures,
  type BrezelbachFeature,
  activePastry,
  pastryText,
} from '@brett-und-blatt/brezelbach';
import { askAlert, askConfirm, askText, CardInspectProvider, useInspect, KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsToggleRow, useInputIntent } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type MouseEvent } from 'react';
import { foundTreasures } from '../../lib/stammtischAlbum';
import { deviceCounterId } from '../../lib/deviceCounter';
import { currentPassInfo, passSyncSoon } from '../../lib/playerPass';
import { watchReturn } from '../../lib/syncOnReturn';
import { strokesOf, withStrokes } from '../../lib/brezelbachStampBook';
import { sound } from '../../lib/sound';
import type { BulkChoice } from '../../lib/brezelbachStore';
import { goldenSoundEnabled, loadBrezelbach, loadBulk, loadSeenAchievements, loadSeenMilestones, resetBrezelbachStore, saveBulk, saveSeenAchievements, saveSeenMilestones, setGoldenSoundEnabled, updateBrezelbach, useBrezelbach } from '../../lib/brezelbachStore';
import { guildForGame } from '../../lib/brezelbachGuilds';
import { takeBrezelbachJump } from '../../lib/brezelbachJump';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { LiveStockText } from '../LiveStock';
import { useSeasonMusic } from '../../lib/music';
import { announceReward } from '../../lib/rewardFx';
import { useInitialFocus } from '../useInitialFocus';
import { BrezelbachArt, buildingArt, jarArt, residentArt } from './art';
import { HeraldNewsList, useHeraldNews } from '../HeraldNews';
import { BonusBar } from './BonusBar';
import { BulkPicker } from './BulkPicker';
import { GoldenPretzel, useGoldenPretzel } from './GoldenPretzel';
import { VillageScene } from './VillageScene';
import { MissionRewardBanner, MissionRewardList } from './MissionRewards';
import { DiscoveryTree } from './DiscoveryTree';
import { FestSection } from './FestSection';
import { festAlbumFinds } from '../../lib/brezelbachAlbum';
import { festEnabled, onFestSettings, setFestEnabled } from '../../lib/festSettings';
import { SourdoughSection } from './SourdoughSection';
import { BrezelbachSettingsToggles } from './SettingsToggles';
import { MutschelStern } from './MutschelStern';
import { BREZELBACH_SETTINGS_EVENT } from './settingsEvent';
import { ExtensionSection } from './ExtensionSection';
import { PlasmaSection } from './PlasmaSection';
import { AdventCalendar } from './AdventCalendar';
import { TreatShelf } from './TreatShelf';
import { PastrySection } from './PastrySection';
import { SantaShelf } from './SantaShelf';
import { StoryShelf } from './StoryShelf';
import { onSeasonSetting, setSeasonEventsEnabled, seasonEventsEnabled, setStoryEnabled, storyEnabled, setSnowEnabled, snowEnabled, seasonMusicEnabled, setSeasonMusicEnabled } from '../../lib/seasonEvent';
import { useSeasonEvent } from '../../lib/useSeasonEvent';
import { useBrezelbachAllowed } from '../../lib/useBrezelbachAllowed';
import { useClassGoals } from '../../lib/useClassGoals';
import { ALBUM_KEY, sanitizeAlbum } from '../../lib/album';
import { saveFinds } from '../../lib/passRecorder';
import { BREZELBACH_ALBUM_TOTAL } from '../../lib/brezelbachAlbum';
import './brezelbach.css';

/** Ab dieser Pause zeigt die Seite „Während du weg warst“. */
const AWAY_NOTICE_SECONDS = 60;

interface AwayNotice {
  gained: number;
  seconds: number;
  capped: boolean;
}

/** So viele offene Stempel je Gruppe stehen neben den errungenen (#1029); der Rest ist nur eine Zahl. */
const STAMPS_AHEAD = 3;

/** Reiter der Seite (#1029). Ein Reiter erscheint erst, wenn er etwas zeigt; mit nur einem fällt die Leiste weg. */
type VillageTab = 'backstube' | 'dorf' | 'feste' | 'backbuch';
const TAB_INFO: Record<VillageTab, { name: string; icon: string }> = {
  backstube: { name: 'Backen', icon: '✴' },
  dorf: { name: 'Dorf', icon: '🏘️' },
  feste: { name: 'Feste', icon: '🎉' },
  backbuch: { name: 'Buch', icon: '📖' },
};
const TAB_KEY = 'bub.brezelbach.tab';
const TABS_SEEN_KEY = 'bub.brezelbach.tabsSeen';
const FEATURES_SEEN_KEY = 'bub.brezelbach.features';

/** Was die Ansage „Neu in Brezelbach“ nennt (#1029) und in welchem Reiter es steht. */
const FEATURE_INFO: Record<BrezelbachFeature, { name: string; text: string; tab: VillageTab; focus: string }> = {
  herald: { name: 'der Ausrufer', text: 'Er hat jeden Tag einen Auftrag für dich – wer ihn schafft, bekommt Festmutscheln.', tab: 'backstube', focus: 'herald' },
  earn: { name: 'Backzeit', text: 'Jede Partie in Brett & Blatt lässt deine Backstube ein paar Minuten extra backen.', tab: 'backstube', focus: 'to-earn' },
  book: { name: 'das Backbuch', text: 'Dort steht, wie viel Backzeit du heute verdient hast und was dein Dorf geschafft hat.', tab: 'backbuch', focus: 'book' },
  residents: { name: 'die Bewohner', text: 'Mit jedem Gebäude ziehen neue Leute nach Mutschelland.', tab: 'dorf', focus: 'residents' },
  stamps: { name: 'die Stempel', text: 'Jeder Stempel lässt alle Gebäude ein wenig mehr backen.', tab: 'backbuch', focus: 'stamps' },
  golden: { name: 'die goldene Mutschel', text: 'Ab und zu liegt eine in der Backstube. Was sie bewirken kann, steht im Backbuch.', tab: 'backbuch', focus: 'golden' },
  hof: { name: 'der Hof', text: 'Jede Partie gießt die Beete auf deinem Hof, die Ernte stärkt Mutschelland.', tab: 'dorf', focus: 'to-hof' },
  fests: { name: 'die Feste', text: 'Übers Jahr feiert Mutschelland Feste. Was du dabei findest, bleibt für immer.', tab: 'feste', focus: 'fests' },
  advent: { name: 'die Weihnachtsbäckerei', text: 'Adventskalender und Weihnachtsgeschichte warten bei den Festen.', tab: 'feste', focus: 'advent' },
  treats: { name: 'Weihnachtsgebäck', text: 'Backe acht Sorten und hilf dem Nikolaus – bei den Festen.', tab: 'feste', focus: 'treats' },
  importHint: { name: 'Startguthaben', text: '', tab: 'backstube', focus: 'import-old' },
};

function readList(key: string): string[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function writeList(key: string, list: readonly string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ohne Speicher wird nur nichts gemerkt
  }
}
function readTab(): VillageTab {
  try {
    const t = window.localStorage.getItem(TAB_KEY);
    return t === 'dorf' || t === 'feste' || t === 'backbuch' ? t : 'backstube';
  } catch {
    return 'backstube';
  }
}

/**
 * Brezelbach blüht (#823): Brezeln schlingen, Gebäude kaufen, die Backstube backt von selbst. Der Stand liegt im
 * Browser (`lib/brezelbachStore.ts`), die Logik in `packages/brezelbach`.
 */
/**
 * Das Dorf. `embedded`: im Fenster über der Partie (#850) – ohne Rahmen der Konsole und ohne Knopf, der aus der Partie führt.
 */
/** Schwebende „+n“-Zahlen (#879): seitlicher Versatz in Pixeln aus fester Folge, höchstens so viele gleichzeitig. */
const FLOAT_DX = [-12, 8, -4, 14, -10, 4];
const FLOATS_MAX = 6;
/** Abstand der schwebenden Zahl über der Klickstelle, etwa eine Fingerkuppe (#2209). */
const FLOAT_ABOVE_PX = 56;

/** So viele Verbesserungen zeigt die Symbolreihe höchstens, der Rest steht als Zahl dahinter. */
const UPGRADES_SHOWN = 6;

type SheetId = 'upgrades' | 'herald' | 'dough' | 'earn';
const SHEET_TITLES: Record<SheetId, string> = { upgrades: 'Verbesserungen', herald: 'Der Ausrufer', dough: 'Sauerteig', earn: 'Backzeit verdienen' };

interface Note {
  key: string;
  title: string;
  body: string;
  close?: () => void;
  action?: { id: string; label: string; run: () => void };
}

function upgradeArt(building: Building | undefined, kind: string) {
  return building ? buildingArt(building) : kind === 'village' ? '🏛️' : <BrezelbachArt kind="pretzel" />;
}

/**
 * Eine Verbesserung in der Symbolreihe: Ein Klick kauft. Die Infos kommen über die Großansicht (Mauszeiger,
 * Tastaturfokus, lange drücken, Taste „i“); langes Drücken kauft nie. Reicht der Vorrat nicht, öffnet der Klick die Infos.
 */
function UpgradeButton({ id, art, name, text, price, affordable, onBuy }: { id: string; art: ReactNode; name: string; text: string; price: string; affordable: boolean; onBuy: () => void }) {
  const inspect = useInspect();
  const content = { title: name, lines: [text, affordable ? 'Ein Klick kauft sie.' : 'Dafür reicht dein Vorrat noch nicht.'], stats: [{ label: 'Preis', value: `${price} ✴`, tone: 'cost' as const }] };
  return (
    <button
      type="button"
      {...inspect.props(content, {
        className: `bzb-up${affordable ? ' bzb-up-ready' : ''}`,
        'data-kns-id': `upgrade:${id}`,
        'aria-label': affordable ? `Verbesserung ${name} kaufen für ${price} ✴: ${text}` : `Verbesserung ${name}, ${price} ✴, noch zu wenig im Vorrat: ${text}`,
        onClick: (event) => (affordable ? onBuy() : inspect.open(content, event.currentTarget)),
      })}
    >
      {art}
    </button>
  );
}

/** Nach dem Kauf rückt die nächste Verbesserung nach: Der Fokus bleibt an derselben Stelle der Reihe. */
function focusUpgradeAt(index: number) {
  const active = document.activeElement;
  const strip = active instanceof HTMLElement ? active.closest('.bzb-up-strip') : null;
  if (!strip) return;
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body && document.activeElement?.isConnected) return;
    const buttons = strip.querySelectorAll<HTMLElement>('button');
    buttons[Math.min(index, buttons.length - 1)]?.focus({ preventScroll: true });
  });
}

function formatShare(share: number): string {
  return share > 0 && share < 0.01 ? '< 1 %' : `${Math.round(share * 100)} %`;
}

export function BrezelbachVillage({ embedded = false }: { embedded?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const device = useRef(deviceCounterId()).current;
  // Lieblingsstücke vom Märchenstammtisch (#1069, F6) stehen im Dorf.
  const keepsakes = useMemo(() => foundTreasures(), []);
  const state = useBrezelbach();
  const heraldNews = useHeraldNews(!embedded);
  // Gewähltes Klickgebäck (#2215): `say` passt die für die Mutschel geschriebenen Sätze an.
  const pastry = activePastry(state);
  const say = (text: string) => pastryText(text, pastry);
  const [away, setAway] = useState<AwayNotice | null>(null);
  const [pulse, setPulse] = useState(0);
  const [floats, setFloats] = useState<{ id: number; text: string; dx: number; at?: { x: number; y: number } }[]>([]);
  const floatId = useRef(0);
  const [bulk, setBulk] = useState<BulkChoice>(loadBulk);
  const [newcomers, setNewcomers] = useState<string[]>([]);
  const [newStamps, setNewStamps] = useState<string[]>([]);
  const [fest, setFest] = useState<{ stage: number; up: boolean; seals: number } | null>(null);
  const classGoals = useClassGoals();
  const seasonEvent = useSeasonEvent();
  // Die Schalter der Jahreszeiten-Einstellungen wirken sofort: bei jeder Änderung neu zeichnen.
  const [, bumpSettings] = useState(0);
  useEffect(() => onSeasonSetting(() => bumpSettings((n) => n + 1)), []);
  // Weihnachtsmusik (Playlist „Weihnachtsbäckerei“): nur in der Saison und nur auf dieser Seite, nicht im Fenster über der Partie.
  useSeasonMusic('weihnachtsbaeckerei', seasonEvent === 'weihnacht' && !embedded && seasonMusicEnabled());
  const [imported, setImported] = useState<number | null>(null);
  useInitialFocus(ref, 'brezelbach', true, true);
  // Klänge (#838): vorhandene aus dem Katalog. Keine Musik: Brezelbach spielt standardmäßig keinen Soundtrack.
  const lastPop = useRef(0);
  const golden = useGoldenPretzel(state, !embedded);
  const [goldenGot, setGoldenGot] = useState<{ effect: GoldenEffect; pretzels: number; guild?: string } | null>(null);
  const [goldenSound, setGoldenSound] = useState(goldenSoundEnabled);
  const [namedNote, setNamedNote] = useState<string | null>(null);
  const [festNote, setFestNote] = useState<string | null>(null);
  const [calls, setCalls] = useState<string[]>([]);

  // Schalter je Fest (#955): die Seite zeichnet neu, wenn einer umgelegt wird.
  const [, setFestTick] = useState(0);
  useEffect(() => onFestSettings(() => setFestTick((n) => n + 1)), []);

  // Album (#955): gefundene Fundstücke der Feste ins Kapitel „Brezelbach“ eintragen.
  const festFinds = festAlbumFinds(state);
  const festFindsKey = festFinds.join(',');
  useEffect(() => {
    if (festFinds.length > 0) saveFinds('brezelbach', BREZELBACH_ALBUM_TOTAL, festFinds);
  }, [festFindsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stempelbuch (#939): Striche (Stempel des Passes) eintragen, beim Öffnen und wenn sich die Stempel ändern.
  const strokes = strokesOf(state);
  useEffect(() => {
    updateBrezelbach((s) => withStrokes(s, device));
  }, [strokes, device]);

  // Beim Öffnen den Ertrag seit dem letzten Besuch gutschreiben, danach jede Sekunde.
  useEffect(() => {
    let first = true;
    const step = () => {
      let result: ReturnType<typeof tick> | null = null;
      updateBrezelbach((s) => {
        result = tick(s, device, Date.now());
        // Warteschlange des Entdeckungsbaums (#954): macht, was jetzt geht.
        return processResearch(result.state, device, Date.now());
      });
      const r = result as ReturnType<typeof tick> | null;
      if (first && r && r.gained > 0 && r.seconds >= AWAY_NOTICE_SECONDS) setAway({ gained: r.gained, seconds: r.seconds, capped: r.capped });
      first = false;
    };
    step();
    const id = window.setInterval(step, 1000);
    // Beim Verlassen der Seite einmal festhalten, damit die Abwesenheit danach richtig zählt.
    return () => {
      window.clearInterval(id);
      updateBrezelbach((s) => tick(s, device, Date.now()).state);
      passSyncSoon();
    };
  }, [device]);

  // Vor dem Einkaufen den Stand der anderen Geräte holen, beim Öffnen und bei jeder Rückkehr zur Seite.
  useEffect(() => watchReturn(() => passSyncSoon(500)), []);

  // Bewohner (#836): Wer neu eingezogen ist, kommt ins Album (Kapitel „brezelbach“) und wird einmal gemeldet.
  const arrived = arrivedResidents(state);
  const arrivedKey = arrived.join(',');
  const saved = useRef<string | null>(null);
  useEffect(() => {
    if (saved.current === arrivedKey || arrived.length === 0) return;
    const first = saved.current === null;
    saved.current = arrivedKey;
    let known: string[] = [];
    try {
      known = Object.keys(sanitizeAlbum(JSON.parse(window.localStorage.getItem(ALBUM_KEY) ?? 'null')).brezelbach?.found ?? {});
    } catch {
      known = [];
    }
    const fresh = arrived.filter((id) => !known.includes(id));
    if (fresh.length === 0) return;
    saveFinds('brezelbach', BREZELBACH_ALBUM_TOTAL, fresh);
    // Beim Öffnen der Seite nur melden, wer seit dem letzten Besuch dazukam; danach jeden Einzug.
    setNewcomers((list) => [...(first ? [] : list), ...fresh]);
    sound.play('nh-herold');
  }, [arrivedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ausrufe des Ausrufers (#953): wichtige Schritte genau einmal verkünden.
  const reachedKey = reachedMilestones(state).join(',');
  useEffect(() => {
    const seen = loadSeenMilestones();
    const fresh = reachedKey.split(',').filter((id) => id && !seen.includes(id));
    if (fresh.length === 0) return;
    saveSeenMilestones([...seen, ...fresh]);
    setCalls((list) => [...list, ...fresh]);
    sound.play('nh-herold');
  }, [reachedKey]);

  // Erfolge (#837): neue einmal melden.
  const earned = earnedAchievements(state);
  const earnedKey = earned.join(',');
  const overview = stampOverview(state);
  useEffect(() => {
    const seen = loadSeenAchievements();
    const fresh = earned.filter((id) => !seen.includes(id));
    if (fresh.length === 0) return;
    saveSeenAchievements([...seen, ...fresh]);
    setNewStamps((list) => [...list, ...fresh]);
    sound.play('nh-hoftag');
  }, [earnedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = Date.now();
  const stock = balance(state);
  const rate = production(state, now);
  const clicks = totalClicks(state);
  const perClick = clickValue(state, now);
  const book = bakeBook(state, now);
  const passName = currentPassInfo().name.trim();
  const customName = bakeryNameOf(state);
  const bakeryName = customName || (passName ? `Backstube von ${passName}` : 'Deine Backstube');
  const hinzeCats = bookStampCount(state) >= HINZE_ARRIVES ? 1 + HINZE_STEPS.filter((h) => hasUpgrade(state, h.id)).length : 0;
  const hinzeBonus = Math.round((stampBookFactor(bookStampCount(state), HINZE_STEPS.filter((h) => hasUpgrade(state, h.id)).map((h) => h.id)) - 1) * 1000) / 10;
  const staff = staffInfo(staffLevel(state));
  const ovenText = `Ohne dich glühen die Öfen ${formatDuration(staff.fullMs / 1000)} voll, dann kühlen sie ab${staff.level > 0 ? ` (${staff.name})` : ''}.`;
  const shareOf = new Map(book.perBuilding.map((r) => [r.id, r.share]));

  const knead = (event: MouseEvent<HTMLButtonElement>) => {
    const value = clickValue(loadBrezelbach(), Date.now());
    updateBrezelbach((s) => click(s, device, Date.now()));
    setPulse((n) => n + 1);
    // Schwebende Zahl (#879): höchstens FLOATS_MAX gleichzeitig, jede verschwindet nach spätestens einer Sekunde.
    const id = (floatId.current += 1);
    // Die Zahl steigt an der Klickstelle auf, ein Stück darüber, damit der Finger sie nicht verdeckt (#2209).
    // Tastatur und Controller lösen den Klick ohne Stelle aus (`detail` 0): dann steht sie wie bisher in der Mitte.
    const box = event.currentTarget.getBoundingClientRect();
    const at = event.detail > 0 ? { x: event.clientX - box.left, y: event.clientY - box.top - FLOAT_ABOVE_PX } : undefined;
    setFloats((list) => [...list, { id, text: `+${formatPretzels(value, true)}`, dx: FLOAT_DX[id % FLOAT_DX.length]!, ...(at ? { at } : {}) }].slice(-FLOATS_MAX));
    window.setTimeout(() => setFloats((list) => list.filter((f) => f.id !== id)), 1000);
    // Bei schnellem Tippen nicht jeden Klick vertonen.
    const t = performance.now();
    if (t - lastPop.current > 120) {
      lastPop.current = t;
      sound.play('skat-druecken');
    }
  };

  const nameBakery = async () => {
    const answer = await askText({ title: 'Backstube benennen', text: `Wie soll deine Backstube heißen? Höchstens ${BAKERY_NAME_MAX} Zeichen, Emojis sind erlaubt.`, action: 'Übernehmen' }, customName);
    if (answer === null) return;
    const clean = cleanBakeryName(answer);
    if (clean === null) {
      await askAlert({ title: 'Dieser Name geht nicht', text: 'Links gehören nicht in den Namen der Backstube.' });
      return;
    }
    updateBrezelbach((s) => renameBakery(s, device, clean, Date.now()));
    passSyncSoon(2000);
    if (clean !== '') {
      sound.play('nh-hoftag');
      setNamedNote(bakeryJoke(clean) ?? `Willkommen in „${clean}“! Der Name steht jetzt auf dem Dorfschild.`);
    }
  };
  const startOver = async () => {
    const first = await askConfirm({
      title: 'Mutschelland von vorn beginnen?',
      text: 'Alles in Mutschelland wird gelöscht: ' + pastry.many + ', Gebäude, Siegel, Entdeckungen, Sauerteig, Bewohner und Stempel. Das gilt auch für deine anderen Geräte, sobald sie sich abgleichen. Das lässt sich nicht rückgängig machen. Quests, Lernstände und der Rest deines Passes bleiben.',
      action: 'Weiter',
    });
    if (!first) return;
    const sure = await askConfirm({ title: 'Wirklich alles löschen?', text: 'Mutschelland beginnt danach ganz von vorn.', action: 'Ja, alles löschen' });
    if (!sure) return;
    resetBrezelbachStore();
    setFest(null);
    passSyncSoon(500);
  };
  const resetBakeryName = () => {
    updateBrezelbach((s) => renameBakery(s, device, '', Date.now()));
    passSyncSoon(2000);
    setNamedNote(null);
  };

  const findEgg = (spot: number) => {
    let fresh = false;
    updateBrezelbach((s) => {
      const r = findHuntEgg(s, device, spot, Date.now());
      fresh = r.fresh;
      return r.state;
    });
    if (fresh) {
      sound.play('nh-hoftag');
      setFestNote(`Gefunden: ${FESTIVALS.ostern.items[FEST_GUILDS.length + spot]?.name ?? 'ein Osterei'}! Es lässt alle Gebäude dauerhaft ein wenig mehr backen.`);
      passSyncSoon(3000);
    }
  };

  const findMaySpitze = () => {
    let got = 0;
    updateBrezelbach((s) => {
      const r = findSpitze(s, device, Date.now());
      got = r.pretzels;
      if (got > 0) announceReward({ kind: 'bake', icon: 'gold', pretzels: got, title: 'Maibaumspitze gefunden!', detail: 'Festmutscheln vom Hofnarren' });
      return r.state;
    });
    if (got > 0) {
      sound.play('nh-hoftag');
      setFestNote('Die Spitze des Maibaums ist gefunden – der Hofnarr hat sie gut versteckt. Dafür gibt es Festmutscheln.');
      passSyncSoon(3000);
    }
  };

  const chooseBulk = (value: BulkChoice) => {
    setBulk(value);
    saveBulk(value);
  };

  const takeGolden = () => {
    // Vorher die laufende Sekunde gutschreiben, damit der Wert zum aktuellen Ertrag passt.
    updateBrezelbach((s) => tick(s, device, Date.now()).state);
    let got: ReturnType<typeof claimGolden> | null = null;
    updateBrezelbach((s) => {
      got = claimGolden(s, device, Date.now());
      // Belohnungs-Effekt: vor dem Speichern anmelden (der Vorrat zeigt die Brezeln erst beim Eintreffen).
      if (got.effect === 'gift') announceReward({ kind: 'bake', icon: 'gold', pretzels: got.pretzels, title: 'Goldsegen!', detail: '5 Minuten Produktion auf einen Schlag' });
      if (got.effect === 'rain') announceReward({ kind: 'bake', icon: 'gold', pretzels: got.pretzels, title: 'Mutschelregen!', detail: '10 Minuten Produktion auf einen Schlag' });
      return got.state;
    });
    golden.take();
    const r = got as ReturnType<typeof claimGolden> | null;
    if (r?.effect) {
      // Der Goldsegen zeigt die Karte in der Mitte; Ofenglut, Flinke Hände und Zunftsegen ein Band auf der Seite.
      if (r.effect !== 'gift' && r.effect !== 'rain') setGoldenGot({ effect: r.effect, pretzels: r.pretzels, ...(r.guild ? { guild: GUILDS.find((g) => g.id === r.guild)?.name ?? '' } : {}) });
      sound.play('poker-call');
      passSyncSoon(5000);
    }
  };

  const purchase = (building: Building, amount: number) => {
    // Vor dem Kauf die laufende Sekunde gutschreiben, damit der Preis mit dem aktuellen Vorrat verglichen wird.
    const before = updateBrezelbach((s) => tick(s, device, Date.now()).state);
    if (updateBrezelbach((s) => buy(s, device, building.id, amount)) !== before) sound.play('poker-call');
    // Käufe bald mit den anderen Geräten abgleichen (Klicks und Produktion beim Verlassen der Seite).
    passSyncSoon(5000);
  };

  const purchaseUpgrade = (id: string) => {
    const before = updateBrezelbach((s) => tick(s, device, Date.now()).state);
    if (updateBrezelbach((s) => buyUpgrade(s, device, id)) !== before) sound.play('poker-call');
    passSyncSoon(5000);
  };

  // Stadtrecht (#843): freiwilliger Aufstieg, das Backen beginnt neu, der Bonus bleibt.
  const rank = rankOf(state);
  const seals = sealCount(state);
  const sealGain = sealPotential(state) - seals;
  const stage = stageNow(state);
  const city = CITY_RANKS[stage]!;
  const nextCity = stage < MAX_RANK ? CITY_RANKS[stage + 1] : undefined;
  const mayRise = canRise(state);
  const ascend = async () => {
    const ok = await askConfirm({
      title: 'Mutschelland aufsteigen lassen?',
      text: `Das Backen beginnt neu: Vorrat, Gebäude und Verbesserungen fangen wieder an. Dafür bekommst du ${sealGain} ${sealGain === 1 ? 'Siegel' : 'Siegel'} dazu (dann ${seals + sealGain}), und jedes Siegel lässt jedes Gebäude dauerhaft 1 % mehr backen. Bewohner, Stempel und Entdeckungen bleiben, und alle Zünfte feiern ein Mutschelfest. Es lohnt sich vor allem, wenn sich deine Siegel dadurch verdoppeln.`,
      action: 'Aufsteigen',
    });
    if (!ok) return;
    const before = updateBrezelbach((s) => tick(s, device, Date.now()).state);
    const after = updateBrezelbach((s) => rise(s, device, Date.now()));
    if (after !== before) {
      setFest({ stage: stageNow(after), up: stageNow(after) > stageNow(before), seals: sealCount(after) });
      sound.play('nh-herold');
      passSyncSoon(2000);
    }
  };

  // Ausrufer (#844): der Auftrag des Tages, allein aus dem Datum.
  const today = dayKey(now);
  const order = orderOfDay(today, seasonEvent);
  const orderState = orderProgress(state, order, today, guildForGame);
  const orderPaid = heraldDone(state, today);
  const openNews = heraldNews.items.some((item) => !item.done);

  // Spielstand aus dem alten Emoji Clicker übernehmen (#847): Export-Code einfügen, prüfen, einmaliges Startguthaben.
  const importOld = async () => {
    const code = await askText({ title: 'Spielstand aus dem alten Emoji Clicker übernehmen', text: 'Füge den Export-Code deines Spielstands ein. Er wird nur in diesem Browser gelesen und nirgends hingeschickt.', action: 'Prüfen' });
    if (code === null) return;
    const parsed = parseEmojiClickerSave(code);
    if ('error' in parsed) {
      await askAlert({ title: 'Das hat nicht geklappt', text: parsed.error });
      return;
    }
    if (hasImported(loadBrezelbach(), parsed.id)) {
      await askAlert({ title: 'Schon übernommen', text: 'Diesen Spielstand hast du in diesem Pass schon übernommen. Er zählt nur einmal.' });
      return;
    }
    const ok = await askConfirm({
      title: say(`${formatPretzels(parsed.amount)} Mutscheln übernehmen?`),
      text: `Aus deiner Lebensleistung (${formatPretzels(parsed.lifetime)} Emojis) wird ein einmaliges Startguthaben. Gebäude und Verbesserungen des alten Spiels werden nicht übernommen. Das geht nur einmal je Spielstand.`,
      action: 'Übernehmen',
    });
    if (!ok) return;
    const before = updateBrezelbach((s) => tick(s, device, Date.now()).state);
    const after = updateBrezelbach((s) => importStart(s, device, parsed.id, parsed.amount));
    if (after !== before) {
      setImported(parsed.amount);
      sound.play('poker-call');
      passSyncSoon(2000);
    }
  };

  // Zunfttage (#834): laufende, mit Restzeit und den Gebäuden der Zunft.
  const guildDays = GUILDS.map((guild) => ({ guild, left: guildDayUntil(state, guild.id) - now, buildings: BUILDINGS.filter((b) => b.guild === guild.id) })).filter((g) => g.left > 0);
  // Schübe der goldenen Brezel (#925): Ofenglut und Flinke Hände mit Restzeit.
  const boosts = runningBoosts(state, now).map(({ kind, until }) => ({
    id: kind,
    name: say(GOLDEN_EFFECT_INFO[kind].name),
    factor: BOOST_FACTOR[kind],
    left: until - now,
    total: BOOST_MS[kind],
    text: say(`${GOLDEN_EFFECT_INFO[kind].name}: ${kind === 'glow' ? 'alle Gebäude backen' : 'jede Mutschel zählt'} ${BOOST_FACTOR[kind]}-fach, noch ${formatDuration((until - now) / 1000)}`),
  }));
  // Verbesserungen (#835): freigeschaltete, noch nicht gekaufte, die günstigsten zuerst.
  const upgrades = UPGRADES.filter((u) => upgradeAvailable(state, u)).sort((a, b) => upgradeCost(state, a) - upgradeCost(state, b));
  const boughtUpgrades = UPGRADES.filter((u) => hasUpgrade(state, u.id));
  // Ehrenplätze (#984): gelegte Verbesserungen zuerst, dann die teuersten, die sich legen lassen.
  const slotsOpen = slotCount(state);
  const slotted = slottedUpgrades(state);
  const slotCandidates = UPGRADES.filter((u) => slotEligible(state, u.id))
    .sort((a, b) => Number(slotted.includes(b.id)) - Number(slotted.includes(a.id)) || b.cost - a.cost)
    .slice(0, 14);
  const guildKey = guildDays.map(({ guild }) => `${guild.id}:${guildDayUntil(state, guild.id)}`).join(',');
  useEffect(() => {
    if (!guildKey) return;
    try {
      const rung = window.sessionStorage.getItem('bub.brezelbach.glocke') ?? '';
      const fresh = guildKey.split(',').some((entry) => !rung.split(',').includes(entry));
      window.sessionStorage.setItem('bub.brezelbach.glocke', guildKey);
      if (fresh) sound.play('ansage-glocke');
    } catch {
      // ohne Speicher klingt die Glocke nicht
    }
  }, [guildKey]);

  // Einstieg ohne Überforderung (#1029): was frei ist, entscheidet `unlockedFeatures`.
  const unlocked = unlockedFeatures(state);
  const has = (f: BrezelbachFeature) => unlocked.has(f);
  const { shown: list, teaser } = revealedBuildings(state);
  const hidden = BUILDINGS.length - list.length - (teaser ? 1 : 0);
  const importedAny = Object.values(state.devices).some((l) => (l.imports?.length ?? 0) > 0);
  const showCity = rank > 0 || mayRise || eraEarned(state) >= 1e8;
  const stampGroups = overview.groups.filter((g) => g.earned.length > 0);
  const stampsWaiting = overview.hiddenCount + overview.groups.reduce((sum, g) => sum + (g.earned.length > 0 ? Math.max(0, g.open.length - STAMPS_AHEAD) : g.open.length), 0);
  const tabs: VillageTab[] = [
    'backstube',
    ...(BUILDINGS.some((b) => owned(state, b.id) > 0) || has('residents') || showCity || rank > 0 || knowledgeEarned(state) >= 10 || has('hof') || classGoals.length > 0 ? (['dorf'] as const) : []),
    ...(has('advent') || has('fests') || has('treats') ? (['feste'] as const) : []),
    ...(has('book') || has('stamps') || has('golden') ? (['backbuch'] as const) : []),
  ];
  const [chosenTab, setChosenTab] = useState<VillageTab>(readTab);
  const tab: VillageTab = tabs.includes(chosenTab) ? chosenTab : 'backstube';
  const [tabsSeen, setTabsSeen] = useState<string[]>(() => readList(TABS_SEEN_KEY) ?? ['backstube']);
  const newTabs = tabs.filter((t) => !tabsSeen.includes(t) && t !== tab);
  const chooseTab = (next: VillageTab) => {
    setChosenTab(next);
    try {
      window.localStorage.setItem(TAB_KEY, next);
    } catch {
      // ohne Speicher beginnt die Seite wieder in der Backstube
    }
  };
  // Ein Reiter gilt als gesehen, sobald er offen war.
  // Immer mit dem Gespeicherten vereinigen, damit kein Schreiben ein früheres überschreibt.
  useEffect(() => {
    const stored = readList(TABS_SEEN_KEY) ?? [];
    if (stored.includes(tab) && tabsSeen.includes(tab)) return;
    const next = [...new Set([...stored, ...tabsSeen, tab])];
    writeList(TABS_SEEN_KEY, next);
    setTabsSeen(next);
  }, [tab, tabsSeen]);
  // Beim allerersten Öffnen gilt alles, was schon da ist, als bekannt; wer lange spielt, bekommt keine Flut von Ansagen.
  const unlockedKey = [...unlocked].filter((f) => f !== 'importHint').join(',');
  const [news, setNews] = useState<BrezelbachFeature[]>([]);
  useEffect(() => {
    const current = unlockedKey ? (unlockedKey.split(',') as BrezelbachFeature[]) : [];
    const seen = readList(FEATURES_SEEN_KEY);
    if (seen === null) {
      writeList(FEATURES_SEEN_KEY, current);
      // Reiter, die es schon gibt, tragen dann auch keinen Punkt „Neu“.
      const known = [...new Set([...(readList(TABS_SEEN_KEY) ?? []), 'backstube', ...tabs])];
      writeList(TABS_SEEN_KEY, known);
      setTabsSeen(known);
      return;
    }
    const fresh = current.filter((f) => !seen.includes(f));
    if (fresh.length === 0) return;
    writeList(FEATURES_SEEN_KEY, [...seen, ...fresh]);
    setNews((list) => [...list, ...fresh.filter((f) => !list.includes(f))]);
    sound.play('nh-hoftag');
  }, [unlockedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Die Einstellungen öffnet das Hamburgermenü (SystemMenu), nicht ein Knopf neben der Überschrift.
  useEffect(() => {
    const open = () => setSettingsOpen(true);
    window.addEventListener(BREZELBACH_SETTINGS_EVENT, open);
    return () => window.removeEventListener(BREZELBACH_SETTINGS_EVENT, open);
  }, []);
  const [importHintClosed, setImportHintClosed] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetId | null>(null);
  useInputIntent((intent) => {
    if (embedded || tabs.length < 2 || (intent !== 'zonePrev' && intent !== 'zoneNext')) return false;
    if (document.querySelector('[aria-modal="true"]')) return false;
    const step = intent === 'zonePrev' ? -1 : 1;
    chooseTab(tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length]!);
    return true;
  }, 6);
  const showFeature = (f: BrezelbachFeature) => {
    const info = FEATURE_INFO[f];
    chooseTab(info.tab);
    setNews([]);
    // Nach dem Umschalten zum Abschnitt springen und ihn in den Fokus nehmen.
    window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(`[data-bzb-anchor="${info.focus}"], [data-kns-id="${info.focus}"]`);
      target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      const focusable = target?.matches('button, a, [tabindex]') ? target : target?.querySelector<HTMLElement>('button, a, [tabindex]');
      focusable?.focus({ preventScroll: true });
    }, 50);
  };

  // Sprung von außen (#1430), z. B. von der Ausrufer-Karte auf dem Startbildschirm.
  useEffect(() => {
    const jump = takeBrezelbachJump();
    if (jump && jump in FEATURE_INFO && unlocked.has(jump as BrezelbachFeature)) showFeature(jump as BrezelbachFeature);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const hasBuildings = BUILDINGS.some((b) => owned(state, b.id) > 0);
  const scene = (
              <VillageScene
                state={state}
                name={bakeryName}
                cats={hinzeCats}
                maibaum={{ signs: festCount(state, 'mai'), gold: FEST_GUILDS.filter((_, i) => hasFestItem(state, 'mai', FEST_GUILDS.length + i)).length, done: maibaumDone(state), wreath: maibaumWreath(state) }}
                parades={paradesFor(state, now)}
                fest={activeFests(new Date(now), bornOf(state)).find((id) => FEST_BACKDROPS.includes(id) && festEnabled(id))}
                spitze={canFindSpitze(state, now)}
                onSpitze={findMaySpitze}
                lanterns={festCount(state, 'martin')}
                kite={festCount(state, 'herbst')}
                keepsakes={keepsakes}
                eggs={todaysEggSpots(now).filter((spot) => !hasFestItem(state, 'ostern', FEST_GUILDS.length + spot))}
                onEgg={findEgg}
              />
  );

  const body =
    tab === 'dorf' ? (
      <>
        {BUILDINGS.some((b) => owned(state, b.id) > 0) && (
            <KnsSection title="Dein Dorf" hint="Jedes Gebäude, das du baust, steht hier.">
              {scene}
            </KnsSection>
        )}

        {has('residents') && (
          <KnsSection data-bzb-anchor="residents" title="Bewohner" hint={`${arrived.length} von ${RESIDENTS.length} sind eingezogen.`}>
            {arrived.length > 0 && (
              <ul className="bzb-residents">
                {RESIDENTS.filter((r) => arrived.includes(r.id)).map((r) => (
                  <li key={r.id} className="bzb-resident">
                    <span className="bzb-resident-art" aria-hidden="true">
                      {residentArt(r.id, r.emoji)}
                    </span>
                    <span className="bzb-resident-text">
                      <strong>{r.name}</strong>
                      <span>{seasonEvent ? winterSaying(r) : r.text}</span>
                      {residentEffectText(r.id) && <span className="bzb-resident-effect">Wirkung: {residentEffectText(r.id)}</span>}
                      {r.id === 'hinze' && <span className="bzb-resident-effect">Wirkung: je Strich im Stempelbuch ein wenig Ertrag (mit Hinzes Verbesserungen mehr)</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(() => {
              const next = RESIDENTS.find((r) => !arrived.includes(r.id));
              return next ? <p className="bzb-hidden">Wer zieht als Nächstes ein? {next.hint}</p> : <p className="bzb-hidden">Alle sind da – Mutschelland ist voller Leben.</p>;
            })()}
          </KnsSection>
        )}

        {showCity && (
            <KnsSection title="Stadtrecht" hint={`${city.emoji} ${city.name} · ${seals} ${seals === 1 ? 'Siegel' : 'Siegel'}${seals > 0 ? ` – alle Gebäude backen ${Math.round((sealFactor(seals) - 1) * 100)} % mehr` : ''}`}>
              <div className="bzb-earn">
                <p>
                  {mayRise
                    ? `Mutschelland darf aufsteigen: ${sealGain} ${sealGain === 1 ? 'neues Siegel' : 'neue Siegel'} (dann ${seals + sealGain}). Das Backen beginnt neu, jedes Siegel macht alle Gebäude dauerhaft 1 % stärker.`
                    : `Wächst Mutschelland in diesem Abschnitt weiter, bringt der nächste Aufstieg bald ein neues Siegel – bisher ${say(`${formatPretzels(eraEarned(state))} Mutscheln gebacken`)}. Es eilt nicht.`}
                  {nextCity ? ` Nächste Stufe: ${nextCity.name} bei ${nextCity.seals.toLocaleString('de-DE')} Siegeln.` : ''}
                </p>
                <KnsButton variant="primary" data-kns-id="rise" disabled={!mayRise} onClick={() => void ascend()}>
                  Aufsteigen
                </KnsButton>
              </div>
            </KnsSection>
        )}

        {(rank > 0 || knowledgeEarned(state) >= 10) && <DiscoveryTree state={state} device={device} />}

        {has('hof') && (
          <KnsSection title="Der Hof" hint="Jede gespielte Partie gießt die Beete auf deinem Hof. Nichts verwelkt.">
            <KnsButton data-kns-id="to-hof" onClick={() => (window.location.hash = '#/hof')}>
              🌾 Zum Hof
            </KnsButton>
          </KnsSection>
        )}

        {classGoals.length > 0 && (
            <KnsSection title="Klassenziel" hint="Jede Partie und Lernrunde aus deiner Klasse bringt alle gemeinsam voran.">
              <ul className="bzb-goals">
                {classGoals.map(({ code, className, goal, def }) => (
                  <li key={code} className="bzb-goal">
                    <p className="bzb-goal-title">
                      <span aria-hidden="true">{def.emoji}</span> <strong>{def.name}</strong> · {className}
                    </p>
                    <p className="bzb-goal-text">{goal.reachedAt ? `Geschafft! ${def.name} steht – die ganze Klasse hat es gemeinsam erreicht. 🎉` : def.text}</p>
                    <progress className="bzb-goal-bar" max={goal.target} value={Math.min(goal.sum, goal.target)} aria-label={`${def.name}: ${formatDuration(goal.sum)} von ${formatDuration(goal.target)}`} />
                    <p className="bzb-goal-numbers">
                      {formatDuration(Math.min(goal.sum, goal.target))} von {formatDuration(goal.target)}
                      {goal.mine > 0 ? ` · dein Beitrag: ${formatDuration(goal.mine)}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            </KnsSection>
        )}
      </>
    ) : tab === 'feste' ? (
      <>
        {seasonEvent && has('advent') && (
          <div data-bzb-anchor="advent">
            <AdventCalendar state={state} now={now} device={device} />
          </div>
        )}

        {has('advent') && <StoryShelf state={state} />}

        {has('treats') && (
          <div data-bzb-anchor="treats">
            <SantaShelf state={state} now={now} device={device} />
          </div>
        )}

        {has('treats') && <TreatShelf state={state} now={now} device={device} />}

        {has('fests') && (
          <div data-bzb-anchor="fests">
            <FestSection state={state} device={device} now={now} />
          </div>
        )}
      </>
    ) : tab === 'backbuch' ? (
      <>
        {has('book') && (
          <KnsSection data-bzb-anchor="book" title="Backbuch" hint="Wie viel Backzeit du heute schon verdient hast – und was dein Dorf bisher geschafft hat.">
            <div className="bzb-book">
              <progress
                className="bzb-goal-bar"
                max={book.capSeconds}
                value={Math.min(book.todaySeconds, book.capSeconds)}
                aria-label={`Backzeit heute: ${formatDuration(book.todaySeconds)} von ${formatDuration(book.capSeconds)}`}
              />
              <p>{book.full ? 'Die Öfen sind für heute voll – morgen geht’s weiter.' : `${formatDuration(book.todaySeconds)} von ${formatDuration(book.capSeconds)} Backzeit heute`}</p>
              <p className="bzb-hidden">
                Heute: {book.gamesToday} {book.gamesToday === 1 ? 'Partie' : 'Partien'}, {book.distinctToday} verschiedene{book.distinctToday === 1 ? 's Spiel' : ' Spiele'}, {book.lessonsToday}{' '}
                {book.lessonsToday === 1 ? 'Lernrunde' : 'Lernrunden'}.
              </p>
            </div>
            <KnsList className="bzb-bookstats">
              <KnsListItem title="Insgesamt gebacken" trailing={`${formatPretzels(book.totalEarned)} ✴`} label={say(`Insgesamt gebacken: ${formatPretzels(book.totalEarned)} Mutscheln`)} />
              {rank > 0 && <KnsListItem title="In diesem Abschnitt" trailing={`${formatPretzels(book.eraEarned)} ✴`} label={say(`In diesem Abschnitt gebacken: ${formatPretzels(book.eraEarned)} Mutscheln`)} />}
              <KnsListItem title={say('Von Hand geschlungen')} trailing={formatPretzels(book.clicks)} label={say(`Von Hand geschlungen: ${formatPretzels(book.clicks)} Mutscheln`)} />
              <KnsListItem title="Gebäude" trailing={formatPretzels(book.buildings)} label={`${book.buildings} Gebäude`} />
              <KnsListItem title="Ertrag" trailing={formatRate(book.rate)} label={`Ertrag: ${formatRate(book.rate)}`} />
              <KnsListItem
                title="Öfen ohne dich"
                trailing={`${formatDuration(book.ovenFullMs / 1000)} voll`}
                meta={book.nextStaff ? `Nächste Stufe: ${book.nextStaff.name} (${formatDuration(book.nextStaff.fullMs / 1000)})` : 'Höchste Stufe erreicht'}
                label={`Die Öfen glühen ohne dich ${formatDuration(book.ovenFullMs / 1000)} voll, dann kühlen sie ab. ${book.nextStaff ? `Nächste Stufe: ${book.nextStaff.name}, ${formatDuration(book.nextStaff.fullMs / 1000)}.` : 'Höchste Stufe erreicht.'}`}
              />
              <KnsListItem title="Wissen" trailing={`${formatPretzels(Math.floor(book.knowledgeBalance))} 📜`} meta={`Insgesamt erspielt: ${formatPretzels(Math.floor(book.knowledgeEarned))}`} label={`Wissen: ${Math.floor(book.knowledgeBalance)} zum Ausgeben, insgesamt ${Math.floor(book.knowledgeEarned)} erspielt`} />
              <KnsListItem title="Entdeckungen" trailing={`${book.discoveries}`} meta={`${book.discoveriesTotal} verschiedene im Baum`} label={`${book.discoveries} Entdeckungen gemacht`} />
              {book.sourdough && <KnsListItem title="Sauerteig" trailing={`${book.harvested} Ansätze`} meta={`${book.levels} Gebäudestufen gehoben`} label={`${book.harvested} Ansätze geerntet, ${book.levels} Stufen gehoben`} />}
              <KnsListItem title="Stempelbuch" trailing={`${book.strokes} Striche`} label={`${book.strokes} Striche im Stempelbuch`} />
              <KnsListItem title="Fundstücke der Feste" trailing={`${book.festFinds}`} label={`${book.festFinds} Fundstücke aus den Festen`} />
            </KnsList>
          </KnsSection>
        )}

        {has('book') && (rank > 0 || mayRise) && <MutschelStern rank={rank} />}

        {has('stamps') && (
          <KnsSection data-bzb-anchor="stamps" title="Erfolge" hint={`${earned.length} von ${ACHIEVEMENTS.length} Stempeln – sie stehen auch in deinem Pass.`}>
            <p className="bzb-hidden">Salzglanz: Jeder Stempel lässt alle Gebäude 1 % mehr backen – zurzeit +{Math.round((glazeFactor(state) - 1) * 100)} %.</p>
            {stampGroups.map((g) => (
              <div key={g.group} className="bzb-stamp-group">
                <h3 className="bzb-stamp-heading">{g.name}</h3>
                <ul className="bzb-stamps">
                  {g.earned.map((a) => (
                    <li key={a.id} className="bzb-stamp bzb-stamp-got" title={say(`${a.name}: ${a.text}`)}>
                      <span aria-hidden="true">{a.icon}</span>
                      <span className="bzb-stamp-name">{say(a.name)}</span>
                    </li>
                  ))}
                  {g.open.slice(0, STAMPS_AHEAD).map((a) => (
                    <li key={a.id} className="bzb-stamp" title={say(`${a.name}: ${a.text}`)}>
                      <span aria-hidden="true">?</span>
                      <span className="bzb-stamp-name">Noch offen</span>
                      <span className="bzb-sr">{say(`${a.name}: ${a.text}`)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {stampsWaiting > 0 && <p className="bzb-hidden">Noch {stampsWaiting} weitere Stempel warten.</p>}
          </KnsSection>
        )}

        {has('golden') && (
          <KnsSection data-bzb-anchor="golden" title={say('Goldene Mutschel')} hint={say('Ab und zu liegt eine goldene Mutschel in der Backstube – höchstens sechs am Tag. Welche Wirkung sie hat, ist eine Überraschung. Wer eine verpasst, verliert nichts.')}>
            <KnsList>
              {GOLDEN_EFFECTS.map((effect) => (
                <KnsListItem key={effect} title={say(GOLDEN_EFFECT_INFO[effect].name)} meta={say(GOLDEN_EFFECT_INFO[effect].text)} />
              ))}
            </KnsList>
          </KnsSection>
        )}
      </>
    ) : (
      <>
        {(upgrades.length > 0 || boughtUpgrades.length > 0 || slotsOpen > 0) && (
          <div className="bzb-ups">
            <div className="bzb-up-strip" role="group" aria-label="Verbesserungen">
              {upgrades.slice(0, UPGRADES_SHOWN).map((u, index) => (
                <UpgradeButton
                  key={u.id}
                  art={upgradeArt(BUILDINGS.find((b) => b.id === u.building), u.kind)}
                  id={u.id}
                  name={say(u.name)}
                  text={say(u.text)}
                  price={formatPretzels(upgradeCost(state, u))}
                  affordable={canBuyUpgrade(state, u.id)}
                  onBuy={() => {
                    purchaseUpgrade(u.id);
                    focusUpgradeAt(index);
                  }}
                />
              ))}
              {upgrades.length > UPGRADES_SHOWN && (
                <button type="button" className="bzb-up bzb-up-more" data-kns-id="upgrades-all" aria-haspopup="dialog" aria-label={`Alle Verbesserungen ansehen, noch ${upgrades.length - UPGRADES_SHOWN} weitere`} onClick={() => setSheet('upgrades')}>
                  +{upgrades.length - UPGRADES_SHOWN}
                </button>
              )}
              {(slotsOpen > 0 || boughtUpgrades.length > 0) && (
                <button type="button" className="bzb-up bzb-up-more" data-kns-id="upgrades-mine" aria-haspopup="dialog" aria-label={slotsOpen > 0 ? 'Gekaufte Verbesserungen und Ehrenplätze' : 'Gekaufte Verbesserungen'} onClick={() => setSheet('upgrades')}>
                  <span aria-hidden="true">{slotsOpen > 0 ? '📌' : '✅'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <KnsSection title="Gebäude" className="bzb-shop">
          <BulkPicker value={bulk} onChange={chooseBulk} />
          <KnsList className="bzb-buildings">
            {list.map((building) => {
              const count = owned(state, building.id);
              const resolved = resolveAmount(state, building.id, bulk);
              const n = Math.max(1, resolved);
              const price = priceOf(state, building.id, n);
              const affordable = resolved >= 1 && canBuy(state, building.id, n);
              // Fortschritt zum Kauf: die Zeile füllt sich von links, solange der Vorrat noch nicht reicht. Der Balken zeigt den Stand in einer Sekunde und gleitet in dieser Zeit dorthin (CSS, ohne eigenes Neuzeichnen).
              const progress = affordable ? null : buyProgress(balance(state), price, rate);
              return (
                <KnsListItem
                  key={building.id}
                  focusId={`building:${building.id}`}
                  className={progress ? 'bzb-building-saving' : undefined}
                  style={progress ? ({ '--bzb-progress': Math.min(1, (balance(state) + rate) / price).toFixed(4) } as CSSProperties) : undefined}
                  leading={buildingArt(building)}
                  title={`${count > 0 ? `${building.name} · ${count}` : building.name}${levelOf(state, building.id) > 0 ? ` · Stufe ${levelOf(state, building.id)}` : ''}`}
                  meta={count > 0 ? `backt ${formatRate(buildingRate(state, building.id) * count)} · ${formatShare(shareOf.get(building.id) ?? 0)}` : `${formatRate(buildingRate(state, building.id))} je Stück`}
                  trailing={
                    <span className={affordable ? 'bzb-price' : 'bzb-price bzb-price-short'}>
                      {n > 1 ? `×${n} · ` : ''}
                      {formatPretzels(price)} ✴
                      {progress && progress.secondsLeft !== null && <span className="bzb-price-eta">{`in ca. ${formatDuration(progress.secondsLeft)}`}</span>}
                    </span>
                  }
                  onActivate={() => purchase(building, n)}
                  disabled={!affordable}
                  label={`${n > 1 ? `${n} × ` : ''}${building.name} kaufen für ${say(`${formatPretzels(price)} Mutscheln`)}${count > 0 ? `, du hast ${count}` : ''}${affordable ? '' : ` – noch zu wenig im Vorrat: ${Math.floor((progress?.fraction ?? 0) * 100)} Prozent vorhanden${progress?.secondsLeft != null ? `, in etwa ${formatDuration(progress.secondsLeft)} soweit` : ''}`}`}
                />
              );
            })}
            {teaser && (
              <KnsListItem
                key={teaser.id}
                focusId="building:teaser"
                className="bzb-building-teaser"
                leading={<span className="bzb-teaser-art" aria-hidden="true">❔</span>}
                title="???"
                meta="Back weiter, dann zeigt sich das nächste Gebäude."
                disabled
                label="Ein noch unbekanntes Gebäude. Back weiter, dann zeigt es sich."
              />
            )}
          </KnsList>
          {hidden > 0 && <p className="bzb-hidden">Noch {hidden} weitere Gebäude warten darauf, entdeckt zu werden.</p>}
        </KnsSection>
      </>
    );

  const sheetDialog =
    sheet === null ? null : (
      <KnsDialog title={SHEET_TITLES[sheet]} onClose={() => setSheet(null)} size="l" className="bzb-sheet">
        {sheet === 'upgrades' && (
          <>
        {(upgrades.length > 0 || boughtUpgrades.length > 0) && (
            <KnsSection title="Verbesserungen" hint="Jede Verbesserung lässt eine Gebäudeart oder deine Hände mehr backen.">
              {upgrades.length > 0 && (
                <KnsList className="bzb-upgrades">
                  {upgrades.map((u) => {
                    const affordable = canBuyUpgrade(state, u.id);
                    const building = BUILDINGS.find((b) => b.id === u.building);
                    return (
                      <KnsListItem
                        key={u.id}
                        focusId={`all-upgrade:${u.id}`}
                        leading={building ? buildingArt(building) : u.kind === 'village' ? '🏛️' : <BrezelbachArt kind="pretzel" />}
                        title={say(u.name)}
                        meta={say(u.text)}
                        trailing={<span className={affordable ? 'bzb-price' : 'bzb-price bzb-price-short'}>{formatPretzels(upgradeCost(state, u))} ✴</span>}
                        onActivate={() => purchaseUpgrade(u.id)}
                        disabled={!affordable}
                        label={`${say(u.name)} kaufen für ${say(`${formatPretzels(upgradeCost(state, u))} Mutscheln`)}: ${say(u.text)}${affordable ? '' : ' – noch zu wenig im Vorrat'}`}
                      />
                    );
                  })}
                </KnsList>
              )}
              {boughtUpgrades.length > 0 && (
                <p className="bzb-hidden">{boughtUpgrades.length > 10 ? `Gekauft: ${boughtUpgrades.length} Verbesserungen.` : `Gekauft: ${boughtUpgrades.map((u) => say(u.name)).join(', ')}.`}</p>
              )}
            </KnsSection>
        )}

        {slotsOpen > 0 && (
            <KnsSection
              title="Ehrenplätze"
              hint={`Eine Verbesserung auf einem Ehrenplatz bleibt dauerhaft, auch nach dem Aufstieg. ${slotted.length} von ${slotsOpen} Plätzen belegt (höchstens ${SLOT_MAX}). Umlegen geht jederzeit, ohne Kosten.`}
            >
              {slotCandidates.length === 0 ? (
                <p className="bzb-hidden">Kauf eine Klick- oder Gebäude-Verbesserung, dann kannst du sie hier auf einen Ehrenplatz legen.</p>
              ) : (
                <KnsList className="bzb-upgrades">
                  {slotCandidates.map((u) => {
                    const on = slotted.includes(u.id);
                    const full = !on && slotted.length >= slotsOpen;
                    const building = BUILDINGS.find((b) => b.id === u.building);
                    return (
                      <KnsListItem
                        key={u.id}
                        focusId={`slot:${u.id}`}
                        leading={building ? buildingArt(building) : <BrezelbachArt kind="pretzel" />}
                        title={say(u.name)}
                        meta={say(u.text)}
                        trailing={<span className={on ? 'bzb-price' : 'bzb-price bzb-price-short'}>{on ? '📌 liegt hier' : full ? 'Plätze voll' : 'auf einen Platz legen'}</span>}
                        onActivate={() => {
                          updateBrezelbach((s) => toggleSlot(s, device, u.id, Date.now()));
                          passSyncSoon(3000);
                        }}
                        disabled={full}
                        label={on ? say(`${u.name} vom Ehrenplatz nehmen: ${u.text}`) : full ? `${say(u.name)}: alle Ehrenplätze sind belegt` : say(`${u.name} auf einen Ehrenplatz legen, damit sie jeden Aufstieg überdauert: ${u.text}`)}
                      />
                    );
                  })}
                </KnsList>
              )}
            </KnsSection>
        )}
          </>
        )}
        {sheet === 'herald' && (
          <>
        {has('herald') && (
          <KnsSection title="Auftrag des Tages" hint="Jeden Tag ein neuer Auftrag – wer ihn nicht schafft, verpasst nichts.">
            <div className="bzb-herald">
              <span className="bzb-herald-art" aria-hidden="true">
                {residentArt('herald', '📯')}
              </span>
              <div className="bzb-herald-text">
                <p>„{order.text}“</p>
                <p className="bzb-herald-task">
                  {order.task}{' '}
                  <strong>{orderPaid ? say('Erledigt – die Festmutscheln liegen im Vorrat. ✅') : `${orderState.done} von ${orderState.need}`}</strong>
                </p>
              </div>
            </div>
            <HeraldNewsList news={heraldNews} id="bzb-herald-news" />
          </KnsSection>
        )}
          </>
        )}
        {sheet === 'dough' && <SourdoughSection state={state} device={device} now={now} />}
        {sheet === 'earn' && (
          <>
        {has('earn') && (
          <KnsSection title="Backzeit verdienen">
            <div className="bzb-earn">
              <p>Spiele eine Partie, um Backzeit zu verdienen: Nach jeder Partie backt deine Backstube ein paar Minuten extra – auch wenn du verlierst. Dazu feiert die Zunft der Rubrik einen Zunfttag: Strategie & Brett die Müller, Mathe die Krämer, Karten und Familienspiele die Wirtsleute, das Bibel-Quiz das Kloster, Narrenhof und Drachenspiel der Hof.</p>
              {!embedded && (
                <KnsButton variant="primary" data-kns-id="to-games" onClick={() => navigate(paths.home)}>
                  Zu den Spielen
                </KnsButton>
              )}
            </div>
          </KnsSection>
        )}
          </>
        )}
      </KnsDialog>
    );

  const settingsDialog = settingsOpen ? (
    <KnsDialog title="Einstellungen" onClose={() => setSettingsOpen(false)} size="l" className="bzb-settings">
      <KnsSection title="Deine Backstube" hint="Gib ihr einen Namen. Er steht auf der Seite und auf dem Dorfschild und bleibt in deinem Pass – nicht auf dem Server und nicht auf der Klassenkarte.">
        <KnsInfoRow label="Name" value={bakeryName} />
        <KnsInfoRow
          label="Stempelbuch"
          value={`${bookStampCount(state)} Striche`}
          hint={
            bookStampCount(state) >= HINZE_ARRIVES
              ? `Jeder Stempel deines Passes ist ein Strich. Hinze und seine Kätzchen machen daraus ${hinzeBonus > 0 ? `+${String(hinzeBonus).replace('.', ',')} %` : 'noch keinen'} Ertrag.`
              : `Jeder Stempel deines Passes ist ein Strich. Ab ${HINZE_ARRIVES} Strichen zieht Hinze der Kater ein.`
          }
        />
        <KnsActionRow label="Backstube benennen" hint={`Höchstens ${BAKERY_NAME_MAX} Zeichen, Emojis sind erlaubt.`} action="Benennen" onAction={nameBakery} />
        {customName !== '' && <KnsActionRow label="Namen zurücksetzen" hint={passName ? `Dann heißt sie wieder „Backstube von ${passName}“.` : 'Dann heißt sie wieder „Deine Backstube“.'} action="Zurücksetzen" onAction={resetBakeryName} />}
        <KnsActionRow label="Von vorn beginnen" hint="Löscht den ganzen Mutschelland-Stand, auch auf deinen anderen Geräten. Du wirst zweimal gefragt." action="Löschen" onAction={() => void startOver()} />
      </KnsSection>

      <PastrySection state={state} device={device} />

      <BrezelbachSettingsToggles />

      {!embedded && <ExtensionSection />}
      {!embedded && <PlasmaSection />}

      <KnsSection title="Alter Emoji Clicker" hint="Du hast schon im eigenständigen Emoji Clicker gespielt?">
        <div className="bzb-earn">
          <p>Übernimm deinen Spielstand als einmaliges Startguthaben. Dafür brauchst du den Export-Code aus dem alten Spiel.</p>
          <KnsButton data-kns-id="import-old" onClick={() => void importOld()}>
            Spielstand übernehmen
          </KnsButton>
        </div>
      </KnsSection>
    </KnsDialog>
  ) : null;

  // Meldungen stapeln sich nicht mehr über der Backstube: eine Zeile, alle zusammen in einem Fenster.
  const notes: Note[] = [];
  if (away) {
    notes.push({
      key: 'away',
      title: `Während du weg warst: +${formatPretzels(away.gained)} ✴`,
      body: away.capped ? `Deine Öfen haben ${formatDuration(away.seconds)} lang gebacken, dann sind sie erkaltet. Jetzt glühen sie wieder.` : `Deine Öfen haben ${formatDuration(away.seconds)} lang gebacken.`,
      close: () => setAway(null),
    });
  }
  for (const id of calls) {
    const call = milestoneById(id);
    if (call) notes.push({ key: id, title: call.title, body: call.text, close: () => setCalls((all) => all.filter((c) => c !== id)) });
  }
  if (festNote !== null) notes.push({ key: 'fest-note', title: 'Fest', body: festNote, close: () => setFestNote(null) });
  if (namedNote !== null) notes.push({ key: 'named', title: 'Neuer Name', body: namedNote, close: () => setNamedNote(null) });
  // Bewohner und Stempel werden erst gemeldet, wenn ihr Abschnitt zu sehen ist (#1029); bis dahin sammeln sie sich.
  if (has('residents') && newcomers.length > 0) {
    notes.push({
      key: 'newcomers',
      title: `Hört, hört! ${newcomers.map((id) => RESIDENTS.find((r) => r.id === id)?.name).join(', ')} ${newcomers.length === 1 ? 'ist' : 'sind'} in Mutschelland eingezogen.`,
      body: 'Im Sammelalbum deines Passes steht jetzt ein neuer Platz.',
      close: () => setNewcomers([]),
    });
  }
  if (has('stamps') && newStamps.length > 0) {
    notes.push({
      key: 'stamps',
      title: newStamps.length >= 4 ? `${newStamps.length} neue Stempel` : `Neuer Stempel: ${newStamps.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name).join(', ')}`,
      body: `${newStamps.length === 1 ? 'Er steht' : 'Sie stehen'} jetzt in deinem Pass bei den Stempeln.`,
      close: () => setNewStamps([]),
    });
  }
  if (fest !== null) {
    notes.push({
      key: 'rise',
      title: fest.up ? `Mutschelfest! Mutschelland ist jetzt ein ${CITY_RANKS[fest.stage]?.name ?? ''}.` : `Mutschelfest! Mutschelland hat jetzt ${fest.seals} Siegel.`,
      body: `${fest.up ? CITY_RANKS[fest.stage]?.text : 'Die Glocken läuten.'} Alle Zünfte feiern einen Zunfttag, und jedes Gebäude backt dauerhaft mehr.`,
      close: () => setFest(null),
    });
  }
  if (imported !== null) notes.push({ key: 'imported', title: `+${formatPretzels(imported)} ✴ aus dem alten Emoji Clicker`, body: 'Dein Startguthaben liegt in der Backstube. Viel Freude beim Weiterbacken!', close: () => setImported(null) });
  if (news.length > 0) {
    notes.push({
      key: 'news',
      title: `Neu in Mutschelland: ${news.map((f) => say(FEATURE_INFO[f].name)).join(', ')}`,
      body: say(FEATURE_INFO[news[0]!].text),
      close: () => setNews([]),
      action: { id: 'news-show', label: 'Ansehen', run: () => showFeature(news[0]!) },
    });
  }
  if (has('importHint') && !importedAny && !importHintClosed && !embedded) {
    notes.push({
      key: 'import-hint',
      title: 'Du kommst aus dem alten Emoji Clicker?',
      body: 'Dann bekommst du ein Startguthaben. Später findest du das im Menü ☰ unter „Einstellungen von Mutschelland“.',
      close: () => setImportHintClosed(true),
      action: { id: 'import-hint', label: 'Spielstand übernehmen', run: () => void importOld() },
    });
  }
  if (stock < 0) {
    notes.push({
      key: 'debt',
      title: 'Dein Vorrat ist im Minus',
      body: say(`Nach dem Abgleich deiner Geräte ist der Vorrat im Minus, weil derselbe Vorrat zweimal ausgegeben wurde. Alle Gebäude bleiben dir${rate > 0 ? `, die Öfen backen das Minus in etwa ${formatDuration(-stock / rate)} ab` : ''}.`),
    });
  }

  const doughShown = sourdoughActive(state) || totalEarned(state) >= SOURDOUGH_UNLOCK / 10;
  const jar = sourdoughActive(state) ? jarCount(state, now) : 0;
  const ripeIn = sourdoughActive(state) ? nextRipeIn(state, now) : null;

  const noteLine = notes.length > 0 && (
    <button type="button" className="bzb-note" data-kns-id="notes" aria-haspopup="dialog" onClick={() => setNotesOpen(true)}>
      {notes.length > 1 && <span className="bzb-note-count">{notes.length} Neuigkeiten</span>}
      <span className="bzb-note-title">{notes[0]!.title}</span>
      <span aria-hidden="true">›</span>
    </button>
  );
  const notesDialog =
    notesOpen && notes.length > 0 ? (
      <KnsDialog title="Neuigkeiten" onClose={() => setNotesOpen(false)} size="m" className="bzb-sheet">
        {notes.map((n) => (
          <KnsBanner
            key={n.key}
            className={n.key === 'news' ? 'bzb-away bzb-news' : 'bzb-away'}
            tone="success"
            title={n.title}
            {...(n.close ? { onClose: n.close } : {})}
            {...(n.action
              ? {
                  action: (
                    <KnsButton
                      data-kns-id={n.action.id}
                      onClick={() => {
                        setNotesOpen(false);
                        n.action!.run();
                      }}
                    >
                      {n.action.label}
                    </KnsButton>
                  ),
                }
              : {})}
          >
            {n.body}
          </KnsBanner>
        ))}
      </KnsDialog>
    ) : null;

  const tabNav = tabs.length > 1 && (
    <nav className="bzb-nav" aria-label="Bereiche von Mutschelland">
      {tabs.map((t) => (
        <button key={t} type="button" className="bzb-nav-tab" aria-current={t === tab ? 'true' : undefined} data-kns-id={`cat:${t}`} onClick={() => chooseTab(t)}>
          <span aria-hidden="true">{TAB_INFO[t].icon}</span>
          <span>{TAB_INFO[t].name}</span>
          {newTabs.includes(t) && <span className="bzb-tab-new">Neu</span>}
        </button>
      ))}
    </nav>
  );

  const stockLabel = say(`${formatPretzels(stock)} Mutscheln`);
  const stockView = (
    <div className="bzb-stock">
      <p className="bzb-stock-value" aria-label={stockLabel}>
        <LiveStockText state={state} device={device} /> <span aria-hidden="true">✴</span>
      </p>
      <p className="bzb-stock-rate">{rate > 0 ? formatRate(rate) : say('Schling deine Mutscheln')}</p>
    </div>
  );

  const page = (
    <div ref={ref} className={`bzb-page bzb-game${embedded ? ' bzb-embedded' : ''}`} data-season={seasonEvent ?? undefined} data-tab={tab} data-village={hasBuildings ? '' : undefined}>
      <section className="bzb-bakery" aria-label="Backstube">
        <BrezelbachArt kind="backdrop" event={seasonEvent} />
        {embedded && stockView}
        <h2 className="bzb-bakery-name">{bakeryName}</h2>
        <button
          type="button"
          className="bzb-knead"
          data-kns-autofocus
          data-kns-id="knead"
          aria-label={say(perClick > 1 ? `Mutschel schlingen: +${formatPretzels(perClick, true)} Mutscheln` : 'Mutschel schlingen: eine Mutschel mehr')}
          onClick={knead}
        >
          <span key={pulse} className={`bzb-knead-art${pulse > 0 ? ' bzb-knead-pop' : ''}`} aria-hidden="true">
            <BrezelbachArt kind="pretzel" event={seasonEvent} />
          </span>
          {floats.map((f) => (
            <span key={f.id} className="bzb-float" aria-hidden="true" style={{ '--bzb-dx': `${f.dx}px`, ...(f.at ? { left: f.at.x, top: f.at.y } : {}) } as CSSProperties}>
              {f.text}
            </span>
          ))}
          {/* Der Klickwert steht immer da, auch bei 1 und bei „Bewegung reduzieren“ (#2209). */}
          <span className="bzb-knead-value" aria-hidden="true">
            +{formatPretzels(perClick, true)} je Klick
          </span>
        </button>
        <GoldenPretzel slot={golden.slot} onTake={takeGolden} label="Goldene Mutschel – nimm sie mit, es wartet eine Überraschung" />
        {/* Runde Knöpfe am Rand der Bühne; ein Punkt heißt: hier gibt es etwas zu tun. */}
        <div className="bzb-side bzb-side-left">
          {has('herald') && (
            <button type="button" className="bzb-round" data-kns-id="herald" aria-haspopup="dialog" aria-label={`Auftrag des Tages${orderPaid ? ', erledigt' : ', noch offen'}${openNews ? ', dazu Neuigkeiten' : ''}`} onClick={() => setSheet('herald')}>
              <span className="bzb-round-art" aria-hidden="true">{residentArt('herald', '📯')}</span>
              <span className="bzb-round-label" aria-hidden="true">Auftrag</span>
              {(!orderPaid || openNews) && <span className="bzb-dot" aria-hidden="true" />}
            </button>
          )}
          {doughShown && (
            <button type="button" className="bzb-round" data-kns-id="dough" aria-haspopup="dialog" aria-label={jar > 0 ? `Sauerteig: ${jar} reif` : 'Sauerteig'} onClick={() => setSheet('dough')}>
              <span className="bzb-round-art" aria-hidden="true">{jarArt()}</span>
              <span className="bzb-round-label" aria-hidden="true">{jar > 0 ? `${jar} reif` : ripeIn !== null ? formatDuration(Math.max(1, Math.round(ripeIn / 3_600_000)) * 3600) : 'Sauerteig'}</span>
              {jar > 0 && <span className="bzb-dot" aria-hidden="true" />}
            </button>
          )}
        </div>
        {has('earn') && (
          <div className="bzb-side bzb-side-right">
            <button type="button" className="bzb-round" data-kns-id="to-earn" aria-haspopup="dialog" aria-label="Backzeit verdienen" onClick={() => setSheet('earn')}>
              <span className="bzb-round-art" aria-hidden="true">🎲</span>
              <span className="bzb-round-label" aria-hidden="true">Backzeit</span>
            </button>
          </div>
        )}
        <div className="bzb-stage-foot">
          <BonusBar days={guildDays} boosts={boosts} />
          {goldenGot !== null && (
            <KnsBanner
              className="bzb-away"
              tone="success"
              title={goldenGot.effect === 'gift' ? `Goldsegen! +${formatPretzels(goldenGot.pretzels)} ✴` : say(`Goldene Mutschel: ${GOLDEN_EFFECT_INFO[goldenGot.effect].name}!`)}
              onClose={() => setGoldenGot(null)}
            >
              {goldenGot.effect === 'guild' ? `Die ${goldenGot.guild} feiern einen Zunfttag: Ihre Gebäude backen doppelt.` : say(GOLDEN_EFFECT_INFO[goldenGot.effect].text)}
            </KnsBanner>
          )}
        </div>
      </section>

      {hasBuildings && tab === 'backstube' && !embedded && <div className="bzb-middle">{scene}</div>}

      <div className="bzb-panel" data-scroll-container>
        {noteLine}
        {/* Backzeit für Missionen von zu Hause: groß, bis das Kind sie einsammelt (Plan hausauftraege-backzeit.md, Abschnitt 9). */}
        <MissionRewardBanner state={state} device={device} />
        {body}
        <MissionRewardList />
      </div>

      {tabNav}
      {sheetDialog}
      {notesDialog}
      {settingsDialog}
    </div>
  );
  const inspectable = <CardInspectProvider>{page}</CardInspectProvider>;
  if (embedded) return inspectable;
  return (
    <ConsoleFrame tab="start" game={{ back: paths.menu, center: stockView }}>
      {inspectable}
    </ConsoleFrame>
  );
}

/**
 * Die Seite „Brezelbach blüht“. Hat die Leitung einer Klasse des Passes Brezelbach abgeschaltet (#856), steht hier nur
 * ein freundlicher Hinweis: Das Dorf bleibt unverändert, es wird nichts gebacken und nichts gutgeschrieben.
 */
/** Feste mit eigener Dorfkulisse (#959, `kulisse-<fest>` in `art.tsx`). */
const FEST_BACKDROPS: readonly string[] = ['fasching', 'ostern', 'mai', 'sommer', 'herbst', 'martin'];

export function ConsoleBrezelbach() {
  const allowed = useBrezelbachAllowed();
  if (allowed) return <BrezelbachVillage />;
  return (
    <ConsoleFrame tab="start">
      <KnsPage className="bzb-page" title="Mutschelland blüht" subtitle="Gerade geschlossen">
        <KnsEmpty
          icon="✴"
          title="Deine Klasse hat Mutschelland ausgeschaltet."
          text="Dein Dorf bleibt, wie es ist, und wartet auf dich. Sprich mit deiner Lehrkraft, wenn du es wieder spielen möchtest."
          action={
            <KnsButton variant="primary" data-kns-id="to-games" onClick={() => navigate(paths.home)}>
              Zu den Spielen
            </KnsButton>
          }
        />
      </KnsPage>
    </ConsoleFrame>
  );
}
