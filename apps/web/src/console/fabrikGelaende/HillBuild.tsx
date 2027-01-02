/*
 * Bauen an der Fabrik im Gelände (#2577, D4): Werkzeuge, Häuserliste, Lager und Linien samt Zeiger-, Tasten- und Controller-Logik.
 * Gemeinsam für die Probe `#/fabrik-gelaende` und den Baumodus in der offenen Welt; die Bühne zeichnet jeweils der Aufrufer.
 * Liest die Fabrik nur: Jede Änderung geht über den `Runner`, in der Gruppe erst als Zug auf die Reise. Löst ein neuer Runner den
 * alten ab (die Gruppe lädt neu), bleiben Werkzeug, Bauplatz und Zeiger; weg ist nur, was auf Dinge im alten Stand zeigt.
 */
import { BUILDING, BUILDINGS, RECIPES, WARE, WARES, defaultRecipe, isHandover } from '@brett-und-blatt/fabrik';
import { KnsChoiceRow, askAlert, askConfirm, useInputSource, type PromptItem } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { sound } from '../../lib/sound';
import { num } from '../abbauProbe/measure';
import { Bauer, type Werkzeug } from '../echazwerk/bauer';
import type { Handlung } from '../echazwerk/bedienung';
import { GRUENDE, STROKES, type Zug } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import { HeapCard, QuarryCard, SoilRow } from './Soil';
import { AnimalsDialog } from './Animals';
import { InventoryDialog, OpenStoreButton } from './Inventory';
import { YARD } from './inventory';
import { BuildSiteCard } from './BuildSite';
import { RecipeRow, recipeChoices } from './RecipeRow';
import { FAR_SOURCES, HEAP_KEEP, HEAP_SIZES, INTAKE_KEEP, quarryRecipe, type Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { FoundDialog, PlacesDialog, plotAt, unplotWarning, type Tile } from './Found';
import { useSteuerung, useTasten } from '../echazwerk/steuerung';
import { useBuildKeys } from './buildKeys';
import { HOUSE_GROUPS, HousePicker, PriceLine, ToolRow, houseName, type ToolButton } from './BuildBar';
import { InfoButton } from './BuildingInfo';
import { TOOL_HELP } from './buildingInfo';
import { TROUBLE_TEXT } from './persist';
import { ghostHeight, type HillGrip, type StageProps } from './HillStage';
import type { BuildHand } from './FigurBau';
import { LineEditor, LinesDialog, NO_PAIR, SortRow, StoreCard, newDraft } from './Transport';
import type { Runner } from './runner';
import { SettlementDialog, settlementLine, useSettlementNews } from './Settlement';
import { restartWarning } from './soloFactory';
import { ProjectDialog, projectLine, useProjectNews } from './GreatProject';
import { middleOf, onProject, projectsOn } from './projectSite';
import { onVillage } from './village';
import { around, goodsText, lacking, priceOf, unloadable } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { ArtName } from './sticker';
import { SupplyPanel, TopSigns } from './Supply';
import { CELL_M, TILE_CELLS } from '@brett-und-blatt/gelaende';
import { taken } from '@brett-und-blatt/fabrik-gelaende/plots';
import { AREA_SIDE } from '@brett-und-blatt/fabrik-gelaende/area';
import { NEW_EDGE_BANDS } from '@brett-und-blatt/fabrik-gelaende/edgeBands';
import { GAP, beyond, cellAt, crossingTo, handoverText, planCrossing, tileAt, type Crossing } from '@brett-und-blatt/fabrik-gelaende/uebergabe';
import { foundingBuild, previewPlot, type NewHouse, type PlotPreview } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { foreseeHere, plotClosed } from './citySperre';
import { COMMON_WARES, HOUSES, type Draft, type StoreRef } from '@brett-und-blatt/fabrik-gelaende/works';

type Tool = 'schauen' | 'haus' | 'bahn' | 'ebnen' | 'abreissen' | 'halde' | 'graben';
type Dialog = { art: 'linien' } | { art: 'siedlung' } | { art: 'lasttiere' } | { art: 'lager'; id: number } | { art: 'projekt' } | { art: 'plaetze' } | { art: 'neu'; tile: Tile } | { art: 'linie'; draft: Draft; old?: { area: number; id: number } };
const TOOLS: readonly { id: Tool; label: string; art: ArtName }[] = [
  { id: 'schauen', label: 'Ansehen', art: 'ansehen' },
  { id: 'haus', label: 'Haus', art: 'bauen' },
  { id: 'bahn', label: 'Bahn', art: 'bahn' },
  { id: 'ebnen', label: 'Ebnen', art: 'ebnen' },
  { id: 'abreissen', label: 'Abreißen', art: 'abreissen' },
  // Ohne Zifferntaste: 6 bleibt bei den Linien.
  { id: 'graben', label: 'Graben', art: 'graben' },
  { id: 'halde', label: 'Halde', art: 'halde' },
];
/** Selten gebraucht, darum erst hinter „Mehr“. */
const RARE: ReadonlySet<Tool> = new Set<Tool>(['ebnen', 'graben', 'halde']);
const NUMBERED_TOOLS = 5;

/** Tastenleiste, solange ein Controller benutzt wird. Belegung wie im Echazwerk, ohne Drehen. */
export const PROMPTS: readonly PromptItem[] = [
  { key: 'A', label: 'Benutzen' },
  { key: 'B', label: 'Werkzeuge' },
  { key: 'X', label: 'Abreißen' },
  { key: 'LB/RB', label: 'Zurück/Vor' },
  { key: 'LT/RT', label: 'Zoom' },
];
const HEAP_HINT = {
  pointer: 'Tippe auf eine freie, flache Stelle: Dort entsteht die Halde.', gamepad: 'A markiert hier die Halde.', keyboard: 'Enter markiert hier die Halde.',
} as const;
const DITCH_HINT = {
  pointer: 'Tippe auf die Stelle, bis zu der Wasser von der Quelle unterhalb der Grube fließen soll.',
  gamepad: 'A gräbt bis hierher Wasser von der Quelle unterhalb der Grube.',
  keyboard: 'Enter gräbt bis hierher Wasser von der Quelle unterhalb der Grube.',
} as const;
const PLOT_DITCH_HINT = {
  pointer: 'Tippe auf die Stelle, bis zu der Wasser vom Ufer fließen soll.', gamepad: 'A gräbt bis hierher Wasser vom Ufer.', keyboard: 'Enter gräbt bis hierher Wasser vom Ufer.',
} as const;
const NEW_HINT = 'Tippe auf eine freie Stelle, oder schieb die Ansicht dorthin und wähle noch einmal „Neuer Platz“.';
/** Solange das Band über den Rand als Geisterbild zu sehen ist. */
const CROSS_HINT = { pointer: 'Das Band geht hinüber. Tippe noch einmal dorthin, dann wird gebaut.', gamepad: 'A zieht das Band hinüber.', keyboard: 'Enter zieht das Band hinüber.' } as const;
const CROSS_NEW = 'Drüben entsteht dabei ein neuer Bauplatz. ';
const CROSS_NO_PLOT = 'Drüben ist noch kein Bauplatz. Leg ihn zuerst an.';
const CROSS_DONE = 'Das Band geht über den Rand. Es dauert knapp eine Minute, bis drüben das Erste ankommt.';
const CROSS_CORNER = 'An der Ecke geht es nicht hinüber. Geh ein Feld von ihr weg.';
const STAYS = 'Über den Rand gehen nur Bahnen. Wellen, Zäune und Äcker enden hier, auch Wasserkraft und Träger bleiben auf ihrem Platz.';
const STRIP = 'Auf dem schmalen Streifen neben einem Ort wird nicht gebaut. Geh ein Stück weiter.';
const LEVEL_HINT = { pointer: 'Tippe auf den Hang: Dort entsteht ein ebener Platz.', gamepad: 'A ebnet hier einen Platz.', keyboard: 'Enter ebnet hier einen Platz.' } as const;

/** Neue Bauplätze gibt es nur in der offenen Welt; die Probe zeichnet nur Hang und Talplatz. */
export interface Founding {
  /** Bauen hier alle aus einer Gruppe? */
  group: boolean;
  /** Der Platz, an dem es losgeht. */
  start: number;
  /** Der Baumodus wechselt auf diesen Platz. */
  go: (area: number) => void;
  /** Wo die eigene Figur steht: Umräumen geht nur beim Lager. */
  feet?: () => { x: number; z: number } | null;
  /** Nur allein: entfernt den selbst angelegten Platz mit diesem Werkort. */
  remove?: ((siteId: number) => Promise<boolean>) | undefined;
  /** Nur bei der eigenen Fabrik des Passes: löscht sie und beginnt neu. */
  restart?: (() => Promise<boolean>) | undefined;
}

/** Was die Bühne zum Bauen braucht; `welt` und Messwerte gibt der Aufrufer dazu. */
export type BuildStage = Omit<StageProps, 'welt' | 'onMeasure'>;

/**
 * Alles rund ums Bauen, solange der Aufrufer angezeigt wird (Tasten und Controller hängen daran). `note` steht da, solange nichts
 * anderes anliegt. `signs` gehört in die obere, `tools` (samt Fenstern) an das Ende der `.ezw`-Fläche.
 */
export function useHillBuild(
  runner: Runner, note: string, griff: RefObject<HillGrip | null>, founding?: Founding, restart?: () => Promise<boolean>,
  /** Die Figur baut selbst: eigene Belegung (`FigurBau.tsx`), und kein Knopf bekommt den Fokus. */
  figur = false,
): { stage: BuildStage; signs: ReactNode; tools: ReactNode; hand: BuildHand; window: boolean } {
  const { works } = runner;
  const [tool, setTool] = useState<Tool>('schauen');
  const [house, setHouse] = useState<number>(HOUSES[0]!);
  /** Ware, die neu gebaute Lager annehmen, -1 = alles. */
  const [sorted, setSorted] = useState(-1);
  const [active, setActive] = useState(founding && works.hills[founding.start] ? founding.start : 0);
  const [selected, setSelected] = useState<StoreRef | null>(null);
  /** Neue Steinbrüche fördern auch Abraum. Vorgabe ist ohne. */
  const [soil, setSoil] = useState(false);
  const soilRef = useRef(soil);
  soilRef.current = soil;
  /** Gewähltes Rezept je Haus mit mehreren Rezepten. */
  const [picks, setPicks] = useState<Readonly<Record<number, number>>>({});
  const picksRef = useRef(picks);
  picksRef.current = picks;
  /** Ware, die bei neuen Sortierweichen geradeaus fährt. */
  const [straight, setStraight] = useState<number>(WARE.soil);
  /** Kantenlänge neuer Halden in Geländeschritten. */
  const [heapSize, setHeapSize] = useState<number>(HEAP_SIZES[0].points);
  /** Angetippter Steinbruch, Halde oder Baustelle. */
  const [picked, setPicked] = useState<{ art: 'quarry' | 'heap' | 'baustelle'; area: number; id: number } | null>(null);
  /** Beim Ansehen angetipptes Haus; die Meldungszeile erklärt es und hat den Knopf „Info“. */
  const [tapped, setTapped] = useState<{ area: number; id: number; cell: number } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  /** Steigt mit jedem Druck auf „Haus“ und öffnet damit den Katalog wieder. */
  const [asked, setAsked] = useState(0);
  const closeDialog = useCallback(() => setDialog(null), []);
  const count = works.hills.length;
  /** Das gewählte Rezept, falls es nicht die Vorgabe ist. */
  const chosen = (type: number): { recipe?: number } => {
    const recipe = type === BUILDING.quarry && soilRef.current ? quarryRecipe(true) : picksRef.current[type];
    return recipe === undefined ? {} : { recipe };
  };
  /** Maus oder letzter Tipp neben den Plätzen, in Metern der Welt. */
  const [hover, setHover] = useState<{ x: number; z: number } | null>(null);
  const aimAt = useCallback((at: { x: number; z: number } | null) => {
    // Nur bei einem neuen Feld neu zeichnen.
    const next = at && { x: Math.floor(at.x), z: Math.floor(at.z) };
    setHover((old) => (old?.x === next?.x && old?.z === next?.z ? old : next));
  }, []);
  /** Wohin eine angefangene Bahn jenseits des Rands soll, in Metern der Welt. */
  const [across, setAcross] = useState<{ x: number; z: number } | null>(null);
  /** Eben ging ein Band hinüber; die Zeile sagt, wie es weitergeht. */
  const [crossed, setCrossed] = useState(false);
  const bauers = useMemo(() => runner.works.hills.map((_, area) => {
    const hand: Bauer = new Bauer((made) => {
      const zug: Zug = made.art === 'haus' ? { ...made, ...chosen(made.type) } : made;
      runner.build(area, zug, () => {
        if (zug.art === 'haus') hand.steht(zug.feld);
        else if (zug.art === 'wellen') hand.steht(zug.felder.at(-1)!);
        if (zug.art === 'bahn') sound.play('aufbau-band');
        else if (zug.art === 'haus') sound.play(zug.type === BUILDING.quarry ? 'aufbau-steinbruch' : 'block-setzen');
      });
    });
    if (NEW_EDGE_BANDS) hand.hinaus = (feld) => {
      const spot = feld === null ? null : beyond(runner.works.hills[area]!.area, feld);
      if (feld !== null && !spot) hand.melde(CROSS_CORNER);
      setAcross(spot && { x: spot.x + 0.5, z: spot.z + 0.5 });
    };
    return hand;
  }), [runner, count]);
  // Gewähltes und offene Fenster noch vor dem Zeichnen schließen: Was sie nennen, gibt es im neuen Stand vielleicht nicht.
  const [shown, setShown] = useState(runner);
  if (shown !== runner) {
    setShown(runner);
    setSelected(null);
    setPicked(null);
    setTapped(null);
    setDialog(null);
    setHover(null);
    setAcross(null);
  }
  const bauer = bauers[active]!;
  const choices = recipeChoices(house, works.samples);
  const hill = works.hills[active]!;
  const listen = useCallback((tell: () => void) => {
    const stop = bauers.map((b) => b.abonniere(tell));
    return () => stop.forEach((end) => end());
  }, [bauers]);
  useSyncExternalStore(listen, () => bauers.reduce((sum, b) => sum + b.stand, 0));
  useSyncExternalStore(runner.subscribe, () => runner.version);

  // Häuser prüft die Hand wie auf ebenem Grund, denn beim Setzen wird geebnet; Bahnen folgen dem Hang.
  const hang = works.hills[0]!;
  const set = useRef<{ bauer: Bauer; key: string }[]>([]);
  useEffect(() => {
    works.hills.forEach((h, area) => {
      const b = bauers[area];
      // Baustellen sperren Felder, ohne dass sich am Bau etwas ändert.
      const key = `${tool === 'haus'}:${h.bau.fassung}:${h.groundVersion}:${h.baustellen.map((s) => s.id).join()}`;
      const old = set.current[area];
      if (!b || (old?.bauer === b && old.key === key)) return;
      set.current[area] = { bauer: b, key };
      b.setzePlot(h.plot(tool === 'haus'));
    });
  });
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (runner.message) bauers[activeRef.current]!.melde(runner.message.text);
  }, [bauers, runner.message]);

  useSettlementNews(hill, (text) => bauers[activeRef.current]!.melde(text));
  const settled = settlementLine(hill);
  useProjectNews(hill, (text) => bauers[activeRef.current]!.melde(text));
  const great = projectsOn();
  /** Schiebt die Baustelle ins Bild. */
  const showProject = (): void => {
    const { project } = runner.works.hills[active]!;
    setDialog(null);
    if (project?.place) griff.current?.folge(...middleOf(project.kind, project.place));
  };

  const { inputSource } = useInputSource();

  const wareFor = useCallback((type: number, store: number, sorter: number): number => (
    BUILDINGS[type]!.kind === 'store' ? store : BUILDINGS[type]!.kind === 'sorter' ? sorter : -1
  ), []);
  const handFor = useCallback((next: Tool, type: number, ware: number, sorter: number): Werkzeug => (
    next === 'haus' ? { art: 'haus', type, ware: wareFor(type, ware, sorter) } : next === 'ebnen' || next === 'halde' || next === 'graben' ? { art: 'schauen' } : { art: next }
  ), [wareFor]);
  // Neue Hände bekommen Werkzeug und Zeiger der alten.
  const before = useRef(bauers);
  useEffect(() => {
    const old = before.current;
    if (old === bauers) return;
    before.current = bauers;
    bauers.forEach((b, area) => {
      b.nimm(handFor(tool, house, sorted, straight));
      b.setzeZeiger(old[area]?.zeiger ?? null);
    });
  }, [bauers, handFor, tool, house, sorted, straight]);
  const choose = useCallback((next: Tool, type = house, ware = sorted, sorter = straight) => {
    if (runner.locked && next !== 'schauen') {
      bauers[activeRef.current]!.melde(runner.locked);
      return;
    }
    // Nach der Wahl geht es auf dem Feld weiter; wer mit Tasten oder Controller „Haus“ wählt, kommt erst in die Häuserliste.
    (document.activeElement as HTMLElement | null)?.blur();
    if (next === 'haus' && tool !== 'haus' && inputSource !== 'pointer' && !figur) setTimeout(() => document.querySelector<HTMLElement>('.hfa-liste [aria-pressed="true"]')?.focus());
    setTool(next);
    setCrossed(false);
    setSelected(null);
    setPicked(null);
    setHover(null);
    if (next === 'haus') {
      setHouse(type);
      setSorted(ware);
      setStraight(sorter);
    }
    for (const b of bauers) b.nimm(handFor(next, type, ware, sorter));
  }, [runner, bauers, house, sorted, straight, tool, inputSource, handFor, figur]);
  /** Zum anderen Bauplatz wechseln; Angefangenes bleibt nicht liegen. */
  const enter = useCallback((area: number) => {
    const before = bauers[activeRef.current]!;
    before.verwirf();
    before.setzeZeiger(null);
    activeRef.current = area;
    setActive(area);
  }, [bauers]);
  const travelRef = useRef<(area: number) => void>(() => undefined);
  const travel = (area: number): void => {
    (document.activeElement as HTMLElement | null)?.blur();
    enter(area);
    setSelected(null);
    setPicked(null);
    founding?.go(area);
    // Ein eben angelegter Platz ist der Kamera erst nach dem nächsten Bild bekannt.
    requestAnimationFrame(() => griff.current?.gehe(area));
  };
  travelRef.current = travel;
  // Was es auf dem neuen Platz nicht gibt, kommt aus der Hand.
  const offered = hill.offers(house);
  useEffect(() => {
    if (tool === 'haus' && !offered) choose('haus', HOUSES.find((type) => hill.offers(type)));
  }, [tool, offered, hill, choose]);
  /** Fragt, ob auf der Kachel an dieser Stelle ein Bauplatz entstehen soll. */
  const askNew = useCallback((x: number, z: number): boolean => {
    const [tx, tz] = [Math.floor(x / (CELL_M * TILE_CELLS)), Math.floor(z / (CELL_M * TILE_CELLS))];
    if (runner.locked || taken(runner.works.hills.map((h) => h.area), tx, tz)) return false;
    setDialog({ art: 'neu', tile: { tx, tz } });
    return true;
  }, [runner]);
  // Plätze, wie sie auf freien Kacheln entstünden; je Kachel nur einmal gerechnet.
  const previews = useMemo(() => new Map<string, PlotPreview | string>(), [runner, count]);
  /** Was das Haus in der Hand auf der freien Kachel an dieser Stelle täte. */
  const outsideAt = (x: number, z: number) => {
    const [tx, tz] = [Math.floor(x / (CELL_M * TILE_CELLS)), Math.floor(z / (CELL_M * TILE_CELLS))];
    const corner = { x: (tx * TILE_CELLS + 2) * CELL_M, z: (tz * TILE_CELLS + 2) * CELL_M };
    const [a, b] = [Math.floor(x - corner.x), Math.floor(z - corner.z)];
    const spot = { x: Math.floor(x), z: Math.floor(z) };
    if (taken(works.hills.map((h) => h.area), tx, tz) || a < 0 || b < 0 || a >= AREA_SIDE || b >= AREA_SIDE) return { spot, corner, result: STRIP };
    let preview = previews.get(`${tx},${tz}`);
    if (preview === undefined) previews.set(`${tx},${tz}`, (preview = previewPlot(works, tx, tz)));
    const wanted: NewHouse = { type: house, feld: b * AREA_SIDE + a, ware: wareFor(house, sorted, straight), ...chosen(house) };
    return { spot, corner, result: plotClosed(tx, tz) ?? foundingBuild(works, preview, wanted, runner.purse) };
  };
  /** Ein Tipp neben die Plätze: erst den Platz anlegen, dann das Haus hineinbauen, ohne Fenster. */
  const buildOutside = (x: number, z: number): void => {
    if (runner.locked) return bauer.melde(runner.locked);
    const { result } = outsideAt(x, z);
    // Der Grund und das rote Geisterbild folgen aus dem gemerkten Ziel.
    bauer.melde(null);
    aimAt({ x, z });
    if (typeof result === 'string') return;
    const { found, zug } = result;
    runner.found(found, () => {
      const area = plotAt(runner.works, found);
      setHover(null);
      enter(area);
      founding?.go(area);
      runner.build(area, zug, () => sound.play(house === BUILDING.quarry ? 'aufbau-steinbruch' : 'block-setzen'));
    });
  };
  /** Der Platz an dieser Stelle, zu dem ein Band hinüberkönnte: ein anderer oder einer, der dafür erst entsteht. */
  const placeAcross = (x: number, z: number): { hill: Hill; found: PlotPreview | null } | string | null => {
    const there = works.hills.findIndex(({ area }) => cellAt(area, { x, z }) >= 0);
    if (there >= 0) return there === activeRef.current ? null : { hill: works.hills[there]!, found: null };
    const { tx, tz, inside } = tileAt(x, z);
    if (!founding || !inside || taken(works.hills.map((h) => h.area), tx, tz)) return null;
    if (founding.group) return CROSS_NO_PLOT;
    let preview = previews.get(`${tx},${tz}`);
    if (preview === undefined) previews.set(`${tx},${tz}`, (preview = previewPlot(works, tx, tz)));
    return plotClosed(tx, tz) ?? (typeof preview === 'string' ? preview : { hill: preview.hill, found: preview });
  };
  const aimAcross = (at: { x: number; z: number } | null): boolean => {
    const hand = bauers[activeRef.current]!;
    const off = at !== null && runner.locked === null && placeAcross(at.x, at.z) !== null;
    if (off && tool === 'haus' && STROKES.includes(house)) hand.melde(STAYS);
    const over = off && hand.weg !== null;
    // Nur bei einem neuen Feld neu zeichnen.
    const next = over ? { x: Math.floor(at.x) + 0.5, z: Math.floor(at.z) + 0.5 } : null;
    setAcross((old) => (old?.x === next?.x && old?.z === next?.z ? old : next));
    return over;
  };
  const draft = bauer.weg;
  /** Was das Band über den Rand täte: sein Weg auf beiden Plätzen oder der Grund, warum es nicht geht. */
  const passage = useMemo((): { crossing: Crossing; found: PlotPreview | null; spots: { x: number; y: number; z: number }[] } | string | null => {
    if (!across || !draft) return null;
    const there = placeAcross(across.x, across.z);
    if (!there || typeof there === 'string') return there;
    const crossing = crossingTo(hill, there.hill, draft, cellAt(there.hill.area, across));
    const plan = typeof crossing === 'string' ? crossing : planCrossing(hill, there.hill, crossing);
    if (typeof crossing === 'string' || typeof plan === 'string') return plan as string;
    const middle = ({ area }: Hill, cell: number) => ({ x: area.corner.x + (cell % area.side) + 0.5, z: area.corner.z + Math.floor(cell / area.side) + 0.5 });
    const [edge, entry] = [middle(hill, plan.cells.out.at(-1)!), middle(there.hill, plan.cells.in[0]!)];
    const strip = Array.from({ length: GAP }, (_, n) => ({ x: edge.x + ((entry.x - edge.x) * (n + 1)) / (GAP + 1), z: edge.z + ((entry.z - edge.z) * (n + 1)) / (GAP + 1) }));
    const spots = [...plan.cells.out.map((cell) => middle(hill, cell)), ...strip, ...plan.cells.in.map((cell) => middle(there.hill, cell))];
    return { crossing, found: there.found, spots: spots.map((s) => ({ ...s, y: works.heightAt(s.x, s.z) })) };
  }, [across, draft, hill, hill.bau, previews, works, bauer.stand]);
  const cross = (): boolean => {
    const [goal, way] = [across, passage];
    bauer.verwirf();
    setCrossed(false);
    if (!goal || !way) return false;
    if (typeof way === 'string') {
      bauer.melde(way);
      if (way === CROSS_NO_PLOT) askNew(goal.x, goal.z);
      return false;
    }
    const lay = (): boolean => runner.cross(active, way.crossing, () => {
      sound.play('aufbau-band');
      // Nicht als Meldung der Hand: Entsteht drüben ein Platz, löst eine neue Hand sie gleich ab.
      setCrossed(true);
    });
    return way.found ? runner.found(way.found.move, lay) : lay();
  };
  const newPlace = (): void => {
    const [x, y] = griff.current?.mitte() ?? [0, 0];
    const { corner } = hill.area;
    if (runner.locked) bauer.melde(runner.locked);
    else if (!askNew(corner.x + x, corner.z + y)) {
      setDialog(null);
      choose('schauen');
      bauer.melde(NEW_HINT);
    }
  };
  const unplot = async (area: number): Promise<void> => {
    const at = works.hills[area]!;
    const remove = founding?.remove;
    if (!remove) return;
    setDialog(null);
    const ok = await askConfirm({
      title: `Bauplatz „${at.area.name}“ entfernen?`,
      text: unplotWarning(at.site.buildings.size, works.lines().filter((l) => l.draft.from.area === area || l.draft.to.area === area).length) + (great && at.project ? ' Auch das Großprojekt dort verschwindet.' : ''),
      action: 'Entfernen', danger: true,
    });
    if (ok && !(await remove(at.site.id))) void askAlert({ title: 'Der Bauplatz bleibt', text: 'Das Speichern hat nicht geklappt. Es hat sich nichts geändert.' });
  };
  const again = async (): Promise<void> => {
    if (!restart) return;
    const ok = await askConfirm({
      title: 'Fabrik neu anfangen?',
      text: restartWarning(works.hills.reduce((n, h) => n + h.site.buildings.size, 0), works.lines().length, works.hills.length - 2),
      action: 'Alles löschen', danger: true,
    });
    if (ok && !(await restart())) void askAlert({ title: 'Die Fabrik bleibt', text: 'Das Löschen hat nicht geklappt. Es hat sich nichts geändert.' });
  };
  const level = useCallback((area: number, cell: number) => runner.level(area, cell, () => sound.play('aufbau-graben')), [runner]);
  /** Gräbt Wasser bis zum Feld; was dort schon ist, wird genannt. */
  const ditch = useCallback((area: number, cell: number): boolean => {
    const at = runner.works.hills[area]!;
    const b = at.site.buildings.get(at.site.owner[cell]!);
    if (cell === at.intake || b?.type.kind === 'channel') {
      bauers[area]!.melde(at.explain(cell));
      return true;
    }
    return runner.dig(area, cell, () => {
      sound.play('aufbau-graben');
      bauers[area]!.melde('Das Wasser fließt. Setz ein Wasserrad direkt neben den Graben, eine Werkstatt daneben läuft dann schneller.');
    });
  }, [runner, bauers]);
  /** Markiert eine Halde; eine vorhandene wird angezeigt. */
  const mark = useCallback((area: number, cell: number, points: number): boolean => {
    const at = runner.works.hills[area]!;
    const found = at.heapAt(cell);
    if (found) {
      bauers[area]!.melde(null);
      setPicked({ art: 'heap', area, id: found.id });
      return true;
    }
    setPicked(null);
    return runner.markHeap(area, cell, points, () => {
      sound.play('aufbau-graben');
      bauers[area]!.melde(`Halde markiert: Platz für ${at.heaps.at(-1)!.limit} Erde. Stell eine Kippe an ihren Rand und führ die Erde mit einer Bahn dorthin.`);
    });
  }, [runner, bauers]);
  /** Ein Lager, ein Steinbruch, eine Halde oder eine Baustelle wird angetippt gewählt, alles andere sagt, was dort ist. */
  const inspect = useCallback((area: number, cell: number): boolean => {
    const at = runner.works.hills[area]!;
    const b = at.site.buildings.get(at.site.owner[cell]!);
    const hand = bauers[area]!;
    const heap = b ? null : at.heapAt(cell);
    const site = b ? null : at.baustelleAt(cell);
    setTapped(b ? { area, id: b.id, cell } : null);
    setPicked(b?.type.id === BUILDING.quarry ? { art: 'quarry', area, id: b.id } : site ? { art: 'baustelle', area, id: site.id } : heap ? { art: 'heap', area, id: heap.id } : null);
    if (b?.type.kind === 'store' && !isHandover(b.type)) {
      hand.melde(null);
      setSelected({ area, id: b.id });
      return true;
    }
    setSelected(null);
    if (site) {
      hand.melde(null);
      return true;
    }
    if (!b && !heap && onProject(at, cell)) {
      setDialog({ art: 'projekt' });
      return true;
    }
    if (!b && !heap && onVillage(at, cell)) {
      setDialog({ art: 'siedlung' });
      return true;
    }
    const found = handoverText(runner.works.hills, area, cell) ?? at.explain(cell);
    hand.melde(found);
    return found !== null;
  }, [runner, bauers]);

  /** A bzw. Enter auf dem Feld; `false`, wenn nichts daraus wurde. */
  const use = (cell: number): boolean => {
    if (across) return cross();
    if (tool === 'ebnen') return level(active, cell);
    if (tool === 'graben') return ditch(active, cell);
    if (tool === 'halde') {
      const open = hill.heapAt(cell) !== null;
      const done = mark(active, cell, heapSize);
      if (done && open && !figur) setTimeout(() => document.querySelector<HTMLElement>('.hfa-karte [data-bauen]')?.focus());
      return done;
    }
    if (tool === 'schauen') {
      const done = inspect(active, cell);
      // Mit Tasten oder Controller geht es auf der Karte des Lagers weiter.
      const b = hill.site.buildings.get(hill.site.owner[cell]!);
      if (done && !figur && ((b?.type.kind === 'store' && !isHandover(b.type)) || b?.type.id === BUILDING.quarry || (!b && (hill.heapAt(cell) || hill.baustelleAt(cell))))) setTimeout(() => document.querySelector<HTMLElement>('.hfa-karte [data-bauen]')?.focus());
      return done;
    }
    // Was nur das Gelände verbietet (Steinbruch ohne Kalk, zu steil), weiß die Hand nicht.
    const reason = tool === 'haus' ? foreseeHere(hill, house, cell, wareFor(house, sorted, straight)) : null;
    if (typeof reason === 'string') {
      bauer.melde(reason);
      return false;
    }
    return bauer.tippe(cell);
  };

  const undo = (): void => {
    bauer.verwirf();
    runner.undo();
  };
  const newLine = (from?: StoreRef): void => {
    const draft = newDraft(works, from);
    if (draft) setDialog({ art: 'linie', draft });
    else bauer.melde(NO_PAIR);
  };
  const act = useCallback((action: Handlung) => {
    switch (action.art) {
      case 'abbrechen':
        if (selected) setSelected(null);
        else if (picked) setPicked(null);
        else if (!bauer.verwirf()) choose('schauen');
        return;
      case 'abreissen': {
        const at = bauer.zeiger;
        if (at === null) return;
        const before = bauer.werkzeug;
        bauer.nimm({ art: 'abreissen' });
        const reason = bauer.tippe(at) ? null : bauer.text;
        bauer.nimm(before);
        if (reason) bauer.melde(reason);
        return;
      }
      case 'zurueck':
        bauer.verwirf();
        runner.undo();
        return;
      case 'vor':
        bauer.verwirf();
        runner.redo();
        return;
      case 'zoom':
        griff.current?.zoome(action.faktor);
        return;
    }
  }, [bauer, runner, choose, selected, picked]);
  useTasten(act);
  useBuildKeys('.ezw');
  useSteuerung(bauer, act, griff, { breite: hill.area.side, tippe: use, schaut: () => tool === 'schauen', aus: figur });

  // Bei mehreren Plätzen zählt, was auf diesem staut.
  const stuck = (hill.area.plot ? [runner.pulses[active]] : runner.pulses.slice(0, 2)).reduce((sum, p) => sum + (p?.straenge.reduce((n, v) => n + (v & 128 ? 1 : 0), 0) ?? 0), 0);
  const place = tool === 'haus' && bauer.zeiger !== null && !bauer.ebenGebaut ? foreseeHere(hill, house, bauer.zeiger, wareFor(house, sorted, straight)) : null;
  const heapTrouble = tool === 'halde' && bauer.zeiger !== null && !hill.heapAt(bauer.zeiger) ? hill.foreseeHeap(bauer.zeiger, heapSize) : null;
  // Die Sperre einer Halde meldet der Kern als Ende der Baufläche.
  // Was „Graben“ am Zeiger täte; nur neu gerechnet, wenn sich Zeiger oder Bau ändern.
  const at = tool === 'graben' ? bauer.zeiger : null;
  const plan = useMemo(() => (at === null || at === hill.intake || hill.site.buildings.get(hill.site.owner[at]!)?.type.kind === 'channel' ? null : hill.ditch(at)), [hill, at, hill.bau, hill.groundVersion]);
  // Wo ein Wasserrad stünde, ohne Wasser zu bekommen, sagt es die Zeile schon vor dem Setzen.
  const dry = tool === 'haus' && typeof place === 'object' && place && house === BUILDING['undershot-wheel'] ? hill.dryReason(place.at, house) : null;
  const dryWheels = works.hills.reduce((n, h) => n + h.dryWheels, 0);
  const spring = bauer.zeiger !== null && bauer.zeiger === hill.intake && (tool === 'haus' || tool === 'bahn') ? INTAKE_KEEP : null;
  const said = (bauer.text === GRUENDE.ground || bauer.text === 'Hier kann nichts gebaut werden.') && hill.heaps.length > 0 ? HEAP_KEEP : bauer.text;
  const heaps = hill.heaps;
  const full = heaps.filter((h) => h.amount >= h.limit).length;
  const lines = works.lines().length;
  const other = works.hills[active === 0 ? 1 : 0]!.area;
  const places = founding ? count : 2;
  // In der gemeinsamen Stadt entsteht ein Platz weiter nur über die Rückfrage.
  // Mit Tasten und Controller gilt nur der Zeiger auf dem Platz.
  // In der Figurensicht zeigt das Fadenkreuz wie eine Maus.
  const mouse = figur || inputSource === 'pointer' ? hover : null;
  const free = founding && !founding.group && tool === 'haus' && mouse && runner.locked === null ? outsideAt(mouse.x, mouse.z) : null;
  const ghost = (() => {
    if (!free) return undefined;
    const { spot, corner, result } = free;
    const { width, height } = BUILDINGS[house]!;
    const tall = ghostHeight(house);
    if (typeof result === 'string' || result.zug.art !== 'haus') return { ...spot, width, depth: height, tall, bottom: works.heightAt(spot.x, spot.z), good: false };
    const at = result.zug.feld;
    return { x: corner.x + (at % AREA_SIDE), z: corner.z + Math.floor(at / AREA_SIDE), width, depth: height, tall, bottom: result.level / 100, good: true };
  })();
  const pointed = bauer.zeiger === null ? null : { x: hill.area.corner.x + (bauer.zeiger % hill.area.side) + 0.5, z: hill.area.corner.z + Math.floor(bauer.zeiger / hill.area.side) + 0.5 };
  const aim = tool === 'haus' ? mouse ?? pointed ?? undefined : undefined;
  // Preis des gewählten Hauses und was dafür auf diesem Platz noch fehlt.
  const { purse } = runner;
  const near = useMemo(() => around(works, hill.area), [works, hill, count]);
  const price = tool === 'haus' && purse ? priceOf(house) : [];
  const short = purse && tool === 'haus' ? lacking(hill.site, purse, { houses: [[house, 1]], belts: 0 }, near) : null;
  const carried = purse ? unloadable(purse) : [];
  const over = typeof passage === 'string' ? passage : passage && `${passage.found ? CROSS_NEW : ''}${bauer.zieht ? 'Loslassen zieht das Band hinüber.' : CROSS_HINT[inputSource]}`;
  const text = over ?? (typeof free?.result === 'string' ? free.result : null) ?? (typeof place === 'string' ? place : null) ?? spring ?? (typeof plan === 'string' ? plan : null) ?? said ?? heapTrouble ?? dry
    ?? (tool === 'ebnen' ? LEVEL_HINT[inputSource] : tool === 'halde' ? HEAP_HINT[inputSource] : tool === 'graben' ? (hill.area.plot ? PLOT_DITCH_HINT : DITCH_HINT)[inputSource] : null)
    ?? (tool === 'bahn' && crossed ? CROSS_DONE : null)
    // „Ansehen“ ist der Ruhezustand. Sperre und Speicherstörung gehen der Werkzeughilfe vor.
    ?? (tool !== 'schauen' && runner.locked === null && !Object.values(TROUBLE_TEXT).includes(note) ? TOOL_HELP[tool] : null);

  // Ein Werkzeug in der Hand oder ein weitergeschobener Zeiger (Tasten, Controller) beendet das Ansehen des Hauses. Die Maus
  // darf zum Knopf wandern, obwohl dabei die Meldung der Hand verfällt.
  if (tapped && (tool !== 'schauen' || tapped.area !== active || (inputSource !== 'pointer' && bauer.zeiger !== null && bauer.zeiger !== tapped.cell))) setTapped(null);
  // Fertig oder abgebrochen: Die Karte ist weg, und B soll nicht ins Leere gehen.
  if (picked?.art === 'baustelle' && !works.hills[picked.area]?.baustellen.some((s) => s.id === picked.id)) setPicked(null);
  const standing = tapped && tool === 'schauen' && tapped.area === active ? hill.site.buildings.get(tapped.id) : undefined;
  // Nur Häuser aus der Bauleiste haben eine Karte.
  const described = standing && HOUSE_GROUPS.some((g) => (g.houses as readonly string[]).includes(standing.type.key)) ? standing : undefined;
  // Lager erklärt ihre eigene Karte unten, hier steht nur der Name.
  const about = described ? (described.type.kind === 'store' ? houseName(described.type.id) : hill.explain(tapped!.cell)) : null;

  const toolButton = ({ id, label, art }: (typeof TOOLS)[number]): ToolButton => ({
    id, label, art, pressed: tool === id, focus: tool === id, disabled: runner.locked !== null && id !== 'schauen',
    onPress: () => {
      if (id === 'haus') setAsked(asked + 1);
      choose(id);
    },
  });

  const hand: BuildHand = {
    // Beim Ansehen gibt es nichts zu setzen und, ohne Auswahl, auch nichts abzubrechen.
    looking: tool === 'schauen' && !across,
    idle: tool === 'schauen' && !across && !selected && !picked,
    use: (outside) => {
      if (across) {
        cross();
        return;
      }
      const cell = bauer.zeiger;
      if (cell !== null) use(cell);
      else if (outside && founding) {
        if (tool === 'schauen') askNew(outside.x, outside.z);
        else if (tool === 'haus' && !founding.group) buildOutside(outside.x, outside.z);
      }
    },
    cancel: () => {
      if (selected) setSelected(null);
      else if (picked) setPicked(null);
      else if (!bauer.verwirf()) {
        if (tool === 'schauen') return false;
        choose('schauen');
      }
      return true;
    },
    demolish: () => act({ art: 'abreissen' }),
    cycle: (step) => {
      const at = Math.max(0, TOOLS.findIndex((t) => t.id === tool));
      choose(TOOLS[(at + step + NUMBERED_TOOLS) % NUMBERED_TOOLS]!.id);
    },
  };

  return {
    hand,
    window: dialog !== null,
    stage: { runner, bauers, active, onArea: enter, onAcross: NEW_EDGE_BANDS ? aimAcross : undefined, onCross: cross, crossing: !passage || !across ? undefined : typeof passage === 'string' ? { spots: [{ ...across, y: works.heightAt(across.x, across.z) }], good: false } : { spots: passage.spots, good: true }, levelling: tool === 'ebnen' || tool === 'halde' || tool === 'graben', heap: tool === 'halde' ? heapSize : undefined, ditch: typeof plan === 'object' ? plan?.cells : undefined, onLevel: tool === 'halde' ? (area, cell) => void mark(area, cell, heapSize) : tool === 'graben' ? (area, cell) => void ditch(area, cell) : level, onTap: inspect, onOutside: !founding ? undefined : tool === 'schauen' ? askNew : tool === 'haus' && !founding.group ? buildOutside : undefined, onHover: founding && tool === 'haus' ? aimAt : undefined, aim, outside: ghost, selected, griff, marker: !figur && inputSource !== 'pointer' },
    signs: (
      <>
        <TopSigns
          message={text ?? about ?? runner.locked ?? note} hill={hill} area={active}
          info={described && (
            <>
              <InfoButton key={`${active}-${described.id}`} type={described.type.id} recipe={described.recipe ? RECIPES.indexOf(described.recipe) : undefined} />
              {described.type.kind === 'store' && <OpenStoreButton name={houseName(described.type.id)} onOpen={() => setDialog({ art: 'lager', id: described.id })} />}
            </>
          )}
          stand={[
            `${hill.area.name} · ${stuck > 0 ? `Stau auf ${stuck} ${stuck === 1 ? 'Bahn' : 'Bahnen'}` : 'Alles fließt'}`,
            heaps.length > 0 && `Erde auf der Halde: ${num(heaps.reduce((n, h) => n + h.amount, 0))} von ${num(heaps.reduce((n, h) => n + h.limit, 0))}`,
            full > 0 && 'Halde voll: Die Kippe nimmt nichts mehr an',
            dryWheels > 0 && `${dryWheels === 1 ? 'Ein Wasserrad bekommt' : `${dryWheels} Wasserräder bekommen`} kein Wasser`,
          ].filter(Boolean).join(' · ')}
          trouble={stuck > 0 ? 'bahn' : full > 0 ? 'halde' : dryWheels > 0 ? 'undershot-wheel' : null}
          settlement={settled ?? 'Siedlung: noch keine'} project={great ? projectLine(hill) : null}
          onSettlement={() => setDialog({ art: 'siedlung' })} onProject={() => setDialog({ art: 'projekt' })}
        />
        <SupplyPanel key={active} hill={hill} purse={purse} near={near} />
      </>
    ),
    tools: (
      <>
        <div className="ezw-unten">
          {selected && (
            <StoreCard works={works} store={selected} onClose={() => { setSelected(null); setTapped(null); }} onLine={() => newLine(selected)} onSort={(ware) => runner.sort(selected, ware)} />
          )}
          {picked?.art === 'quarry' && (
            <QuarryCard works={works} area={picked.area} id={picked.id} onClose={() => setPicked(null)} onSoil={(on) => runner.setSoil({ area: picked.area, id: picked.id }, on)} />
          )}
          {picked?.art === 'baustelle' && (
            <BuildSiteCard
              works={works} area={picked.area} id={picked.id} onClose={() => setPicked(null)}
              foreign={(owner) => runner.foreignSite(owner)}
              onRush={() => runner.rush(picked.area, picked.id)}
              onCancel={() => {
                if (runner.cancel(picked.area, picked.id)) setPicked(null);
              }}
            />
          )}
          {picked?.art === 'heap' && (
            <HeapCard
              works={works} area={picked.area} id={picked.id} onClose={() => setPicked(null)}
              onRemove={() => {
                if (runner.removeHeap(picked.area, picked.id)) setPicked(null);
              }}
            />
          )}
          {tool === 'halde' && (
            <div className="hfa-sorte">
              <KnsChoiceRow
                label="Größe" mode="dialog" className="hfa-zeile" value={String(heapSize)} onChange={(v) => setHeapSize(Number(v))}
                choices={HEAP_SIZES.map((s) => ({ value: String(s.points), label: s.name }))}
              />
            </div>
          )}
          {tool === 'haus' && (
            <HousePicker
              key={asked}
              selected={house}
              recipe={choices.length > 1 ? picks[house] ?? choices[0] : undefined}
              onPick={(type) => choose('haus', type)}
              info={<InfoButton type={house} recipe={choices.length > 1 ? picks[house] ?? choices[0] : chosen(house).recipe} />}
              offers={(type) => hill.offers(type)}
              lacks={(type) => purse !== null && lacking(hill.site, purse, { houses: [[type, 1]], belts: 0 }, near) !== null}
              price={purse && (
                <PriceLine
                  price={price} short={short} canUnload={carried.length > 0}
                  onUnload={() => runner.unload(active, () => bauer.melde(`Im Baulager abgelegt: ${goodsText(carried)}.`))}
                />
              )}
              rare={house === BUILDING.quarry && <div className="hfa-sorte"><SoilRow value={soil} onChange={setSoil} /></div>}
              setting={(
                <>
                  {choices.length > 1 && (
                    <div className="hfa-sorte"><RecipeRow choices={choices} value={picks[house] ?? choices[0]!} onChange={(recipe) => setPicks({ ...picks, [house]: recipe })} /></div>
                  )}
                  {BUILDINGS[house]!.kind === 'sorter' && (
                    <div className="hfa-sorte">
                      <KnsChoiceRow
                        label="Geradeaus fährt" mode="inline" className="hfa-zeile" value={String(straight)} onChange={(v) => choose('haus', house, sorted, Number(v))}
                        choices={[{ value: String(WARE.soil), label: 'Erde' }, { value: String(WARE.limestone), label: 'Kalkstein' }]}
                      />
                    </div>
                  )}
                  {BUILDINGS[house]!.kind === 'store' && (
                    <div className="hfa-sorte"><SortRow wares={[...new Set([...FAR_SOURCES.filter((type) => hill.offers(type)).map((type) => hill.needs(type) ?? sourceWare(type)), ...COMMON_WARES])]} value={sorted} onChange={(ware) => choose('haus', house, ware)} /></div>
                  )}
                </>
              )}
            />
          )}
          <ToolRow
            tools={[
              ...TOOLS.filter((t) => !RARE.has(t.id)).map(toolButton),
              { id: 'linien', label: lines > 0 ? `Linien (${lines})` : 'Linien', art: 'linien', onPress: () => setDialog({ art: 'linien' }) },
              places > 2
                ? { id: 'platz', label: 'Meine Orte', art: 'runter', onPress: () => setDialog({ art: 'plaetze' }) }
                : { id: 'platz', label: other.name, art: active === 0 ? 'runter' : 'rauf', onPress: () => travel(1 - active) },
              { id: 'zurueck', label: 'Zurück', art: 'zurueck', disabled: !runner.canUndo, onPress: undo },
            ]}
            more={[{ id: 'siedlung', label: 'Siedlung', art: 'siedlung', onPress: () => setDialog({ art: 'siedlung' }) }, ...(purse ? [{ id: 'baulager', label: 'Baulager', art: 'stack-yard' as const, onPress: () => setDialog({ art: 'lager', id: YARD }) }] : []), ...(works.fuhrwerk ? [{ id: 'lasttiere', label: 'Lasttiere', art: 'lasttiere' as const, onPress: () => setDialog({ art: 'lasttiere' }) }] : []), ...(great ? [{ id: 'projekt', label: 'Großprojekt', art: 'aufzug' as const, onPress: () => setDialog({ art: 'projekt' }) }] : []), ...TOOLS.filter((t) => RARE.has(t.id)).map(toolButton), ...(founding ? [{ id: 'neu', label: 'Neuer Platz', art: 'bauen' as const, disabled: runner.locked !== null, onPress: newPlace }] : []), ...(restart ? [{ id: 'neu-anfangen', label: 'Neu anfangen', art: 'neu' as const, disabled: runner.locked !== null, onPress: () => void again() }] : [])]}
          />
        </div>
        {dialog?.art === 'plaetze' && (
          <PlacesDialog
            works={works} active={active} onClose={() => setDialog(null)} onNew={newPlace}
            onRemove={founding?.remove && runner.locked === null ? (area) => void unplot(area) : undefined}
            onGo={(area) => {
              setDialog(null);
              travel(area);
            }}
          />
        )}
        {dialog?.art === 'neu' && founding && (
          <FoundDialog
            works={works} tile={dialog.tile} group={founding.group} onClose={() => setDialog(null)}
            onFound={(move) => {
              setDialog(null);
              runner.found(move, () => {
                sound.play('aufbau-graben');
                travelRef.current(plotAt(runner.works, move));
              });
            }}
          />
        )}
        {dialog?.art === 'siedlung' && <SettlementDialog runner={runner} area={active} onClose={() => setDialog(null)} />}
        {dialog?.art === 'lasttiere' && <AnimalsDialog runner={runner} area={active} near={near} onClose={() => setDialog(null)} />}
        {dialog?.art === 'lager' && <InventoryDialog runner={runner} area={active} id={dialog.id} feet={founding?.feet ?? noFeet} onClose={closeDialog} />}
        {dialog?.art === 'projekt' && <ProjectDialog runner={runner} area={active} onClose={() => setDialog(null)} onShow={showProject} />}
        {dialog?.art === 'linien' && (
          <LinesDialog
            works={works} onClose={() => setDialog(null)} onNew={() => newLine()}
            onEdit={(line) => setDialog({ art: 'linie', draft: line.draft, old: { area: line.area, id: line.id } })}
            onRemove={(line) => runner.removeLine(line)}
          />
        )}
        {dialog?.art === 'linie' && (
          <LineEditor
            works={works} start={dialog.draft} old={dialog.old} onClose={() => setDialog({ art: 'linien' })}
            onSave={(draft) => {
              runner.saveLine(draft, dialog.old, () => sound.play('block-setzen'));
              setDialog({ art: 'linien' });
            }}
          />
        )}
      </>
    ),
  };
}

const noFeet = (): null => null;
const sourceWare = (type: number): number => RECIPES[defaultRecipe(type)]!.outputs[0]![0];
