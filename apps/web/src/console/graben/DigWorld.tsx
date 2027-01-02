/*
 * Graben in der offenen Welt am festen Stand dieses Passes, allein (`#/welt/mutschelbach?graben=1`, #2577, D1); der frühere
 * Teststand liegt unter `?graben=probe`.
 *
 * `?abbauberg=<Kennung>` beginnt mit demselben Stand an einem gemeinsamen Berg (Schalter `abbauberge`): An allen vier Bergen
 * graben alle, die gerade da sind. Dazu geht es in einen öffentlichen Raum der Stadt, dort sieht man sich.
 */
import { askAlert, askConfirm } from '@brett-und-blatt/ui';
import { DEPOSITS, DIG_VERSIONS, MINE_STARTS, SHARED_MINE_REGIONS, SLOPE, auftragsPlaetze, digPlace, digSiteAt, freshDigSite, holeSpielWelt, ohneNeueStadt, withArea, type DigBinding } from '@brett-und-blatt/world-mutschelbach';
import { CELL_M, type LiveField } from '@brett-und-blatt/gelaende';
import type { Worksite } from '@brett-und-blatt/werkort';
import { RIDDLES } from '@brett-und-blatt/tueftelraetsel';
import { weltAdresse } from '../../lib/grabenWeg';
import { merkeHerkunft, readSolved } from '../tueftel/logic';
import { GUIDE_SPEAKER, type Deed, type DigWork, type OrderGround, type WorkPlace } from '@brett-und-blatt/graben';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { geberBild, geberVon } from '@brett-und-blatt/figur3d';
import { QUEST_FIGURES } from '../../lib/questFigures';
import { useQuestVoice } from '../../lib/questVoice';
import { useFeature } from '../../lib/features';
import { navigate, paths } from '../../lib/router';
import { mineOwnerHere } from '../../lib/worksiteStore';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { composeGround } from '../fabrikGelaende/ground';
import { ConsoleLoadingPage } from '../ConsoleState';
import { ConsoleWorld, type ConsoleWorldProps } from '../welten/ConsoleWorld';
import { homeDig, homeId } from './homeSite';
import { hasWorksite, type DigSource } from './digSaver';
import { useDigging, type Digging } from './useDigging';
import { useCityRoom, type CityRoom } from './useCityRoom';
import { forgetMineAccounts, useMines } from './useMines';
import { useDigQuests } from './useDigQuests';

/** Eigene Kennungen in der Ablage: Die Probe berührt nie den Werkort eines Passes. `slope`: der Stand der ersten Probe am Hang. */
const PROBE_IDS = { deposits: 'graben-probe-lager', slope: 'graben-probe-welt' } as const;
/** `home`: der feste Stand dieses Passes, den Graben und Fabrik teilen. */
type Place = keyof typeof PROBE_IDS | 'home';

/** Offenes Land für Geländeaufträge: überall außer an den gemeinsamen Bergen. */
const openGround: NonNullable<WorkPlace['land']> = {
  world: DIG_VERSIONS,
  closed: (tx, tz) => SHARED_MINE_REGIONS.some((r) => tx >= r.tx && tx < r.tx + r.tw && tz >= r.tz && tz < r.tz + r.th),
};

/** Welche Aufträge dieses Gerät für welchen Werkort schon an den Ersatzplatz gelegt hat (`stadt=neu`). */
const MOVED_KEY = 'brett-und-blatt:anliegen-ersatz';

function movedJobs(worksite: Worksite, place: WorkPlace): WorkPlace {
  let all: Record<string, string[]> = {};
  try {
    all = JSON.parse(localStorage.getItem(MOVED_KEY) ?? '{}') as Record<string, string[]>;
  } catch {
    // Ohne Speicher entscheidet nur der Stand selbst.
  }
  const before = all[worksite.id] ?? [];
  const { place: moved, gemerkt } = auftragsPlaetze(worksite, place, before);
  if (gemerkt.join() !== before.join()) {
    try {
      localStorage.setItem(MOVED_KEY, JSON.stringify({ ...all, [worksite.id]: gemerkt }));
    } catch {
      // wie oben
    }
  }
  return moved;
}

/** `closed`: weitere Kacheln, die zu bleiben. */
function openSource(at: Place, planning: boolean, closed: (tx: number, tz: number) => boolean): DigSource {
  const welt = holeSpielWelt();
  const id = at === 'home' ? homeId() : PROBE_IDS[at];
  const area = at === 'slope' ? SLOPE : DEPOSITS;
  const fresh = () => freshDigSite(welt, id, area);
  const source: DigSource = { id, world: DIG_VERSIONS, place: ohneNeueStadt({ ...digPlace(welt, area), ...(planning ? { land: { ...openGround, closed: (tx: number, tz: number) => openGround.closed!(tx, tz) || closed(tx, tz) } } : {}) }, CELL_M), fresh, upgrade: (saved) => withArea(welt, saved, area), ...(at === 'home' ? { open: homeDig } : {}) };
  return { ...source, placeFor: (worksite) => movedJobs(worksite, source.place) };
}

/** Was neben dem Graben noch in der Stadt steht und den Boden formt: die Fabrik (`?aufbau=1`). */
export interface DigGuest extends Pick<NonNullable<ConsoleWorldProps['werk']>, 'solids' | 'frei' | 'reise' | 'tasten' | 'benutzen' | 'werkzeuge' | 'baut'> {
  /** Das Fabrikspiel mit eigener Leiste merkt sich hier die Grabstelle; dann braucht die Welt keinen Knopf für den Weg. */
  dig?: { current: { x: number; z: number; yaw: number } | null };
  /** `digging`: Die Grube ist da und stellt das gemeinsame Höhenfeld. */
  inhalt: (digging: boolean) => ReactNode;
  field: LiveField | null;
  /** Das ganze Höhenfeld, wenn noch etwas über dem Boden liegt (Erdprofile gebauter Gleise); sonst Grube und Fabrik. */
  shown?: LiveField | undefined;
  /** Die Lager der Fabrik, zum Abgeben für Aufträge. */
  depot?: DigBinding['depot'];
  /** Die Arbeiter der Fabrik für Geländeaufträge. */
  helpers?: DigBinding['helpers'];
  /** Für „Gelände“ in der Leiste der Fabrik. */
  planOpener?: DigBinding['planOpener'];
  /** Die Bauplätze, in die Geländeaufträge hineinreichen dürfen. */
  grounds?: (() => readonly OrderGround[]) | undefined;
  /** Liegt auf dieser Kachel ein Bauplatz? Fehlt, solange die Fabrik lädt; dann öffnet sich nirgends Land. */
  plotAt?: ((tx: number, tz: number) => boolean) | undefined;
  covered: boolean;
  /** Wo man an der Fabrik ankommt, ob man schon dort ist, und ob sie gerade LT für sich braucht. */
  spot: { x: number; z: number; yaw: number };
  near: boolean;
  context: () => boolean;
  /** Weitere Reiseziele: selbst angelegte Bauplätze. */
  travel?: NonNullable<ConsoleWorldProps['werk']>['travel'];
  /** Der eigene Beutel, aus dem die Fabrik bezahlt wird; `null`, wenn er weg ist. */
  onWork?: (work: DigWork | null) => void;
}

/** `home`: am festen Stand dieses Passes statt an einer Probe. `mine`: Kennung des Bergs, an dem es damit losgeht, zusammen mit anderen. */
export function DigWorld({ mine, home = false, guest, planning = false }: { mine?: string | undefined; home?: boolean; guest?: DigGuest | undefined; planning?: boolean | undefined }) {
  const start = home && mine !== undefined && MINE_STARTS[mine] !== undefined ? mine : undefined;
  const [at, setAt] = useState<Place | null>(null);
  /** Gibt es einen Stand der ersten Probe? */
  const [earlier, setEarlier] = useState(false);
  useEffect(() => {
    let gone = false;
    void (async () => {
      if (home) {
        const [begun, ...trials] = await Promise.all([homeId(), PROBE_IDS.deposits, PROBE_IDS.slope].map((id) => hasWorksite(id, DIG_VERSIONS).catch(() => false)));
        if (gone) return;
        if (!begun && trials.some(Boolean)) await askAlert({ title: 'Neuer Spielstand', text: 'Deine Welt hat jetzt einen festen Spielstand. Du fängst dafür noch einmal neu an.' });
        if (!gone) setAt('home');
        return;
      }
      const [slope, deposits] = await Promise.all([hasWorksite(PROBE_IDS.slope, DIG_VERSIONS), hasWorksite(PROBE_IDS.deposits, DIG_VERSIONS)]);
      if (gone) return;
      setEarlier(slope);
      const stay = slope && !deposits && (await askConfirm({
        title: 'Alten Stand weiterspielen?',
        text: 'Im neuen Gebiet fängst du von vorne an. Wechseln geht jederzeit im Menü.',
        action: 'Alten Stand weiterspielen',
        cancel: 'Neues Gebiet',
      }));
      if (!gone) setAt(stay ? 'slope' : 'deposits');
    })();
    return () => {
      gone = true;
    };
  }, [home]);
  const room = useCityRoom(start !== undefined);
  if (!at) return null;
  if (room === 'wait') return <ConsoleLoadingPage />;
  const other = at === 'slope'
    ? { label: 'Zum neuen Gebiet', hint: 'Kalk, Lehm und Bohnerz am Rand der Stadt; dein Stand hier bleibt', onSelect: () => setAt('deposits') }
    : at === 'deposits' && earlier ? { label: 'Zum alten Stand am Hang', hint: 'Dort weiterspielen, wo du früher gegraben hast; dein Stand hier bleibt', onSelect: () => setAt('slope') } : undefined;
  return <DigPlay key={at} at={at} mine={start} room={room} other={other} guest={guest} planning={planning && start === undefined} />;
}

function DigPlay({ at, mine, room, other, guest, planning }: { at: Place; mine: string | undefined; room: CityRoom | null; other: DigBinding['other']; guest: DigGuest | undefined; planning: boolean }) {
  const together = mine !== undefined;
  const [source, setSource] = useState<DigSource | null>(null);
  const guestRef = useRef(guest);
  guestRef.current = guest;
  // Erst nach dem ersten Bild, sonst bliebe der Ladebildschirm aus, solange die Welt entsteht.
  useEffect(() => {
    const timer = window.setTimeout(() => setSource(openSource(at, planning, (tx, tz) => guestRef.current !== undefined && guestRef.current.plotAt?.(tx, tz) !== false)));
    return () => window.clearTimeout(timer);
  }, [at, planning]);
  const digging = useDigging(source);
  const { work, warning, saves, refresh, restart } = digging;
  const { near: nearMine, note, here } = useMines(together, work, source?.place ?? null, saves, refresh);
  const near = useCallback((x: number, z: number) => nearMine(x, z) || digSiteAt(DEPOSITS, x, z) !== null, [nearMine]);
  const home = at === 'home';
  const again = useCallback(() => {
    if (home) forgetMineAccounts();
    restart();
  }, [home, restart]);
  const open = useFeature('abbauberge');
  const target = here ?? 'kalkberg';
  const way = useMemo<DigBinding['other']>(() => {
    if (!home) return undefined;
    if (together) return { label: 'Zu deinem Grabplatz', hint: 'Allein weitergraben, mit demselben Beutel', onSelect: () => navigate(paths.worldDig) };
    return open ? { label: 'Zum gemeinsamen Berg', hint: 'Dort graben alle zusammen; dein Beutel kommt mit', onSelect: () => navigate(paths.sharedMine(target)) } : undefined;
  }, [home, together, open, target]);
  // Im Raum der Reihe nach, damit niemand auf jemand anderem steht; allein zufällig.
  const [start] = useState(() => {
    if (mine === undefined) return at === 'slope' ? SLOPE.start : DEPOSITS.start;
    const spots = MINE_STARTS[mine]!;
    return spots[(room?.count ?? Math.floor(Math.random() * spots.length)) % spots.length]!;
  });
  const onWork = guest?.onWork;
  useEffect(() => {
    onWork?.(work);
    return () => onWork?.(null);
  }, [onWork, work]);
  const factory = guest?.field != null;
  const onRestart = useCallback(() => void askRestart(again, at, factory), [again, at, factory]);
  if (guest?.dig) guest.dig.current = start;
  return <DigView digging={digging} warning={warning ?? note} start={start} code={room?.code} near={home ? near : undefined} alone={!together} other={way ?? other} onRestart={onRestart} guest={guest} planning={planning} toFactory={home && !guest} />;
}

/** Die Stadt mit einem Werkort zum Graben, gleich woher er kommt: dieses Gerät oder eine Gruppe. */
export function DigView({ digging: { work, bag, gear, make, chosen, dug, choose, step }, warning, start, code, near, alone = true, other, onReport, onRestart, guest, planning, toFactory }: {
  digging: Omit<Digging, 'warning' | 'saves' | 'restart'>;
  warning?: string | undefined;
  start: { x: number; z: number; yaw: number };
  /** Raum der Stadt, in dem man die anderen sieht. */
  code?: string | undefined;
  /** Wo gegraben wird, wenn nicht nur an den eigenen Gebieten. */
  near?: DigBinding['near'];
  /** An den gemeinsamen Bergen gibt es keinen Einstieg. */
  alone?: boolean;
  other?: DigBinding['other'];
  /** Gleichbleibend. */
  onReport?: DigBinding['onReport'];
  onRestart?: (() => void) | undefined;
  guest?: DigGuest | undefined;
  /** Nur gegraben, ohne Fabrik: Das Weltmenü führt zu „Meine Fabrik“. */
  toFactory?: boolean;
  /** Geländeaufträge planen. */
  planning?: boolean;
}) {
  const countDeeds = useDigQuests(LOBBY_WORLD_ID);
  const onDeeds = useCallback((deeds: readonly Deed[]) => {
    dug(deeds);
    countDeeds(deeds);
  }, [dug, countDeeds]);
  const onMake = useCallback((how: (work: DigWork) => Deed | null) => {
    const deed = make(how);
    if (deed) countDeeds([deed]);
    return deed;
  }, [make, countDeeds]);
  const [line, setLine] = useState<string | null>(null);
  // Was im Fenster eines Auftrags steht; fehlt eine Aufnahme, liest der Vorleser.
  const [errand, setErrand] = useState<readonly { speaker: string; text: string }[]>([]);
  const items = useMemo(() => [...(line ? [{ speaker: GUIDE_SPEAKER, text: line }] : []), ...errand.map((l) => ({ ...l, fallback: true }))], [line, errand]);
  const { speaks, say } = useQuestVoice(items);
  const sayRef = useRef(() => undefined as void);
  sayRef.current = () => say(items.slice(0, line ? 1 : 0));
  const errandRef = useRef(() => undefined as void);
  errandRef.current = () => say(items.slice(line ? 1 : 0));
  const showErrand = useCallback((lines: readonly { speaker: string; text: string }[]) => {
    setErrand(lines);
    if (lines.length === 0) stopRef.current();
  }, []);
  const stopRef = useRef(() => undefined as void);
  stopRef.current = () => say([]);
  const voice = useMemo(() => ({ show: showErrand, repeat: speaks ? () => errandRef.current() : undefined }), [showErrand, speaks]);
  const guide = useMemo(() => ({ portrait: portraitOf(GUIDE_SPEAKER)!, onSay: setLine, onRepeat: speaks ? () => sayRef.current() : undefined }), [speaks]);
  const otherRef = useRef(other);
  otherRef.current = other;
  const field = guest?.field;
  // An der Fabrik spricht Mats über die Fabrik (`useFactoryGuide`), am Werkort über das Graben.
  const atFactory = guest?.near;
  const covered = guest?.covered;
  const depot = guest?.depot;
  const helpers = guest?.helpers;
  const planOpener = guest?.planOpener;
  if (work) work.factory = depot !== undefined;
  // Ohne Abhängigkeiten: Neue Plätze kommen dazu, ohne dass sich der Gast ändert; gleiche Listen kosten nichts.
  useEffect(() => {
    // In einer gemeinsamen Stadt setzt `CitySite` die Nachbargebiete selbst.
    if (work && guest?.grounds) work.grounds = guest.grounds();
  });
  const shown = guest?.shown;
  const ground = useMemo(() => shown ?? (work && field ? composeGround(work, field) : undefined), [work, field, shown]);
  // Tüftelrätsel: ihre Tafeln stehen in der Stadt; gelöst wird auf der eigenen Seite.
  const riddles = useMemo<DigBinding['riddles']>(() => {
    const solved = readSolved();
    return {
      list: RIDDLES.map((r) => ({ id: r.id, title: r.title, done: solved.includes(r.id) })),
      open: (id) => {
        merkeHerkunft(id, weltAdresse(window.location.hash));
        navigate(paths.tueftelRaetsel(id));
      },
    };
  }, []);
  const graben = useMemo<DigBinding | undefined>(
    () => (work && bag && gear ? { work, depot, helpers, ground, bag, gear, chosen, onMake, warning, onChoose: choose, onStep: step, onDeeds, onRestart, onReport, portrait: portraitOf, voice, near, riddles, planning, ...(planOpener ? { planOpener } : {}), ...(alone && !atFactory && !covered ? { guide } : {}), other: otherRef.current && { ...otherRef.current, onSelect: () => otherRef.current?.onSelect() } } : undefined),
    [work, depot, helpers, planOpener, voice, riddles, ground, bag, gear, onMake, chosen, warning, choose, step, onDeeds, guide, onRestart, onReport, near, alone, planning, other?.label, atFactory, covered],
  );
  const ready = graben !== undefined;
  const inhalt = guest?.inhalt;
  const solids = guest?.solids;
  const frei = guest?.frei;
  const spot = guest?.spot;
  const context = guest?.context;
  const plots = guest?.travel;
  const reise = guest?.reise;
  const tasten = guest?.tasten;
  const benutzen = guest?.benutzen;
  const werkzeuge = guest?.werkzeuge;
  const baut = guest?.baut;
  // Der erste Weg steht auch als Knopf in der Welt: der dorthin, wo man gerade nicht ist.
  const travel = useMemo(() => {
    if (!spot) return undefined;
    const ways = [{ id: 'fabrik', label: 'Zur Fabrik', ...spot }, { id: 'grabstelle', label: 'Zur Grabstelle', ...start }];
    return [...(atFactory ? ways.reverse() : ways), ...(plots ?? [])];
  }, [spot, start, atFactory, plots]);
  const werk = useMemo(
    () => ({ start, ...(guest?.dig ? { wegKnopf: false } : {}), inhalt: inhalt?.(ready) ?? null, ...(solids ? { solids } : {}), ...(frei ? { frei } : {}), ...(travel ? { travel } : {}), ...(context ? { context } : {}), ...(reise ? { reise } : {}), tasten, benutzen, werkzeuge, ...(baut ? { baut } : {}) }),
    [start, guest?.dig, ready, inhalt, solids, frei, travel, context, reise, tasten, benutzen, werkzeuge, baut],
  );
  return <ConsoleWorld worldId={LOBBY_WORLD_ID} {...(code ? { code } : {})} werk={werk} graben={graben} covered={guest?.covered} {...(toFactory ? { toFactory } : {})} />;
}

/** Brustbild im Figuren-Look; ohne WebGL das gemalte. */
function portraitOf(name: string): string | undefined {
  const geber = geberVon(name);
  return (geber && geberBild(geber, true)) || QUEST_FIGURES[name]?.portrait;
}

async function askRestart(restart: () => void, at: Place, factory: boolean): Promise<void> {
  if (await askConfirm({ title: 'Neu anfangen?', text: `Gelände, Wald, Beutel, Werkzeug und Werkstatt ${at === 'home' ? 'deines Spielstands' : 'dieser Probe'} stehen dann wieder am Anfang.${at === 'home' && factory ? ' Deine Fabrik bleibt stehen.' : ''}${at === 'home' && mineOwnerHere() ? ' Auch dein Eintrag an den gemeinsamen Bergen wird gelöscht; die Berge selbst bleiben, wie sie sind.' : ''}`, action: 'Neu anfangen', danger: true })) restart();
}
