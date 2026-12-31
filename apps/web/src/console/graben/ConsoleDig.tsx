import { CROPS, FARM_TOOLS, HOE_CHOICES, growTimes, hoeLabel, REFUSAL_TEXT, TEND_TEXT, farmSummary, feedText, findFarms, herdSummary, nextStageAt, plotSummary, type CropKind, type Fed, type HoeChoice, type StrokeRefusal, type TendRefusal } from '@brett-und-blatt/farmen';
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import type { MaterialId } from '@brett-und-blatt/gelaende';
import { BAR_MATERIALS, DIG_ITEMS, DIG_MODE, MATERIAL_COLORS, bagBar, deedHint, pourContainer, slotOf, type Deed } from '@brett-und-blatt/graben';
import {
  EventFeed, HudRoot, Hotbar, KeyLegend, StatusBars, WorldMenu, useEventFeed, useHudKeys, useHudPad, useInputDevice, type HudPlacement, type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { legendEntries, resolveHotbar } from '@brett-und-blatt/hud/light';
import { KnsEmpty, KnsPage, askConfirm } from '@brett-und-blatt/ui';
import { useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import { MEADOW, PROBE_ID } from './meadow';
import { HOF_HUDS, PROBE_HOTBAR, PROBE_HUD } from './probeHud';
import { keyOf, useDigging } from './useDigging';
import { FARM_AREA, useFarm } from './useFarm';
import './graben.css';

/*
 * Graben von Hand (#2577, Teilprojekt D1) auf einer Probewiese unter `#/graben`: unverlinkt, bis das Gelände der offenen Welt
 * grabbar ist. Bedienung, Beutel und Meldungen kommen aus `packages/graben` und ziehen dorthin um. Texte deshalb nicht in i18n.ts.
 */

const DigStage = lazy(() => import('./DigStage'));
/** Die Hacke liegt auf dem letzten Platz. */
const HOE_SLOT = BAR_MATERIALS.length + FARM_TOOLS.findIndex((t) => t.piece === 'field');
const SEEDS = HOE_CHOICES;
const nextSeed = (now: HoeChoice, delta: -1 | 1): HoeChoice => SEEDS[(SEEDS.indexOf(now) + delta + SEEDS.length) % SEEDS.length]!;

const colorOf = (material: MaterialId): number => Number.parseInt(MATERIAL_COLORS[keyOf(material)]!.slice(1), 16);

export function ConsoleDig() {
  const figure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const { work, bag, chosen, warning, restart, dug, choose: chooseMaterial } = useDigging(MEADOW);
  /** Gewähltes Hofwerkzeug in der Leiste, `null` = ein Stoff ist gewählt. */
  const [tool, setTool] = useState<number | null>(null);
  const farm = useFarm();
  const [seed, setSeed] = useState<HoeChoice>('grain');
  const held = tool === null ? null : FARM_TOOLS[tool]!.piece;
  // Die Hacke stellt auch Brunnen und Bienenkörbe auf.
  const piece = held === 'field' && (seed === 'well' || seed === 'hive') ? seed : held;
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const hud = piece ? HOF_HUDS[seed] : PROBE_HUD;
  const mode = DIG_MODE.id;
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const paused = menuOpen || asking;
  const { lines, push, pin } = useEventFeed();
  const shell = useRef<HTMLDivElement>(null);
  const vm = useVollbildMaus(shell);
  const device = useInputDevice();
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const touch = coarse || device === 'touch';

  useEffect(() => pin('ablage', warning ? { text: warning, tone: 'warning' } : null), [warning, pin]);

  const onDeeds = useCallback((deeds: Deed[]) => {
    dug(deeds);
    for (const deed of deeds) {
      const hint = deedHint(deed);
      if (hint) push(hint, 'warning');
    }
  }, [dug, push]);

  const slot = tool === null ? slotOf(chosen) : BAR_MATERIALS.length + tool;
  const slotRef = useRef(slot);
  slotRef.current = slot;
  const select = useCallback((index: number) => {
    if (index < BAR_MATERIALS.length) chooseMaterial(index);
    setTool(index < BAR_MATERIALS.length ? null : index - BAR_MATERIALS.length);
  }, [chooseMaterial]);
  /** Ziffer oder Antippen: Die schon gewählte Hacke wechselt die Saat. */
  const choose = useCallback((index: number) => {
    if (index >= BAR_MATERIALS.length + FARM_TOOLS.length) return;
    if (index === HOE_SLOT && slotRef.current === HOE_SLOT) setSeed(nextSeed(seedRef.current, 1));
    else select(index);
  }, [select]);
  /** LB/RB läuft durch alle Plätze und bei der Hacke durch jede Saat. */
  const step = useCallback((delta: -1 | 1) => {
    const count = BAR_MATERIALS.length + FARM_TOOLS.length;
    const slot = slotRef.current;
    const end = delta > 0 ? SEEDS.length - 1 : 0;
    if (slot === HOE_SLOT && SEEDS.indexOf(seedRef.current) !== end) return setSeed(nextSeed(seedRef.current, delta));
    const next = (slot + delta + count) % count;
    if (next === HOE_SLOT) setSeed(SEEDS[delta > 0 ? 0 : SEEDS.length - 1]!);
    select(next);
  }, [select]);
  const onRefusal = useCallback((refusal: StrokeRefusal | TendRefusal | 'far') => push(
    refusal === 'far' ? 'Das ist zu weit weg. Geh näher heran.' : refusal === 'unusable' || refusal === 'flowers' ? TEND_TEXT[refusal] : REFUSAL_TEXT[refusal], 'warning'), [push]);
  const dry = useMemo(() => (work ? { field: work, waterCm: -5000 } : null), [work]);
  const summary = useMemo(() => (dry ? farmSummary(findFarms(farm.cells, FARM_AREA, dry)) : null), [farm.cells, dry]);
  useEffect(() => pin('hof', summary ? { text: summary, tone: 'info' } : null), [summary, pin]);
  const grow = useMemo(() => (dry ? growTimes(farm.cells, dry) : undefined), [farm.cells, dry]);
  /** Steht weiter, sobald etwas gewachsen ist. */
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const at = nextStageAt(farm.plot, Date.now(), grow);
    if (at === null) return undefined;
    const timer = window.setTimeout(() => setClock(Date.now()), at - Date.now());
    return () => window.clearTimeout(timer);
  }, [farm.plot, clock, grow]);
  const harvest = plotSummary(farm.plot, Math.max(clock, Date.now()), grow);
  useEffect(() => pin('ernte', harvest ? { text: harvest, tone: 'info' } : null), [harvest, pin]);
  const animals = herdSummary(farm.herd);
  useEffect(() => pin('tiere', animals ? { text: animals, tone: 'info' } : null), [animals, pin]);
  const onFed = useCallback((fed: Exclude<Fed, { done: 'nothing' }>) => push(feedText(fed), fed.done === 'refused' ? 'warning' : 'info'), [push]);
  const tip = held !== 'field' ? null : seed === 'well' ? 'Ein Brunnen lässt Felder ringsum schneller wachsen.'
    : seed === 'hive' ? 'Ein Bienenkorb gibt Honig, wenn Flachs oder Krapp in der Nähe wachsen.' : `Hacke sät ${CROPS[seed]}.`;
  useEffect(() => pin('saat', tip ? { text: `${tip} Noch einmal wählen: ${hoeLabel(nextSeed(seed, 1)).replace('Hacke: ', '')}.`, tone: 'info' } : null), [tip, seed, pin]);
  const noAction = () => undefined;
  useHudKeys({ spec: hud, mode, onSlot: choose, onAction: noAction, enabled: !paused });
  useHudPad({ spec: hud, mode, onAction: noAction, enabled: !paused });
  const slots = useMemo(() => resolveHotbar(PROBE_HOTBAR, bag ? { beutel: pourContainer(bag, PROBE_ID) } : {}, DIG_ITEMS, HOF_HUDS[seed].actions), [bag, seed]);
  const graphics = useGrafikMenue();

  const askRestart = async () => {
    setAsking(true);
    const yes = await askConfirm({ title: 'Neu anfangen?', text: 'Grube, Beutel, Zäune, Äcker, Tiere und Hofstapel dieser Probe werden geleert.', action: 'Neu anfangen', danger: true });
    setAsking(false);
    if (!yes) return;
    farm.restart();
    restart();
  };
  const screen = immersionMenuItems(vm, 'Umsehen mit der Maus, Mausrad zoomt');
  const sections: WorldMenuSection[] = [
    ...(screen.length > 0 ? [{ id: 'bildschirm', items: screen }] : []),
    { id: 'world', title: 'Grafik', items: graphics },
    { id: 'restart', items: [{ id: 'neu', label: 'Neu anfangen', hint: 'Leert Grube, Beutel, Zäune, Äcker, Tiere und Hofstapel', danger: true, onSelect: () => void askRestart() }] },
  ];

  if (!webgl) {
    return (
      <ConsoleFrame tab={null}>
        <KnsPage title="Graben">
          <KnsEmpty title="Keine 3D-Grafik" text="Dieser Browser kann die Wiese nicht zeichnen." />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  return (
    <ConsoleFrame tab={null}>
      <div ref={shell} className="grb-shell">
        <Suspense fallback={<p className="grb-loading">Die Wiese wird geladen …</p>}>
          {work && (
            <DigStage
              work={work}
              figure={figure}
              chosen={chosen}
              piece={piece}
              seed={seed}
              farm={farm.current}
              onFarm={farm.change}
              plot={farm.currentPlot}
              onPlot={farm.changePlot}
              herd={farm.currentHerd}
              onHerd={farm.changeHerd}
              onFed={onFed}
              onRefusal={onRefusal}
              paused={paused}
              touch={touch}
              placement={placement}
              onSlotStep={step}
              onDeeds={onDeeds}
              colorOf={colorOf}
            />
          )}
        </Suspense>
        <HudRoot
          spec={hud}
          mode={mode}
          touch={touch}
          onPlaced={setPlacement}
          widgets={{
            menuButton: <WorldMenu title="Graben" onBack={() => navigate(worldReturnOr(paths.menu))} sections={sections} open={menuOpen} onOpenChange={setMenuOpen} />,
            status: bag && <StatusBars bars={[bagBar(bag)]} />,
            hotbar: <Hotbar slots={slots} selected={slot} onSelect={choose} label={PROBE_HOTBAR.label} items={DIG_ITEMS} categories={PROBE_HUD.categories} />,
            feed: <EventFeed lines={lines} />,
            keyLegend: <KeyLegend entries={legendEntries(hud, mode, device)} />,
          }}
        />
      </div>
    </ConsoleFrame>
  );
}
