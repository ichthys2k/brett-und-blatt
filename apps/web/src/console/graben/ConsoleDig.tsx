import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import { MATERIALS, type MaterialId } from '@brett-und-blatt/gelaende';
import { DIG_HOTBAR, DIG_HUD, DIG_ITEMS, DIG_MODE, MATERIAL_COLORS, bagBar, bagContainer, deedHint, materialAt, nextChoice, slotOf, type Deed } from '@brett-und-blatt/graben';
import {
  EventFeed, HudRoot, Hotbar, KeyLegend, StatusBars, WorldMenu, useEventFeed, useHudKeys, useHudPad, useInputDevice, type HudPlacement, type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { legendEntries, resolveHotbar } from '@brett-und-blatt/hud/light';
import { KnsEmpty, KnsPage, askConfirm, type SoundName } from '@brett-und-blatt/ui';
import { useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFigure } from '../../lib/figureStore';
import { navigate, paths } from '../../lib/router';
import { sound } from '../../lib/sound';
import { ConsoleFrame, worldReturnOr } from '../ConsoleFrame';
import { PROBE_ID } from './meadow';
import { useDigSave, type SaveState } from './useDigSave';
import './graben.css';

/*
 * Graben von Hand (#2577, Teilprojekt D1) auf einer Probewiese unter `#/graben`: unverlinkt, bis das Gelände der offenen Welt
 * grabbar ist. Bedienung, Beutel und Meldungen kommen aus `packages/graben` und ziehen dorthin um. Texte deshalb nicht in i18n.ts.
 */

const DigStage = lazy(() => import('./DigStage'));

const SAVE_NOTES: Partial<Record<SaveState, string>> = {
  foreign: 'Die Grube ist in einem anderen Fenster offen. Hier wird nichts gespeichert.',
  unreadable: 'Der gespeicherte Stand lässt sich nicht lesen. Er bleibt liegen, hier wird nichts gespeichert.',
  blocked: 'Dieser Browser speichert nichts. Beim Neuladen ist die Grube weg.',
  full: 'Der Speicher ist voll. Die letzten Änderungen sind nicht gesichert.',
};

const SOUNDS: Readonly<Record<string, readonly SoundName[]>> = {
  soil: ['abbau-schlag-erde-a'],
  clay: ['abbau-schlag-erde-a'],
  'river-sand': ['abbau-schlag-sand-a', 'abbau-schlag-sand-b', 'abbau-schlag-sand-c'],
};
const STONE: readonly SoundName[] = ['abbau-schlag-stein-b', 'abbau-schlag-stein-c'];

const keyOf = (material: MaterialId): string => MATERIALS.find((m) => m.id === material)!.key;
const colorOf = (material: MaterialId): number => Number.parseInt(MATERIAL_COLORS[keyOf(material)]!.slice(1), 16);

function play(deed: Deed): void {
  if (deed.kind === 'dug') {
    const names = SOUNDS[keyOf(deed.material)] ?? STONE;
    sound.play(names[Math.floor(Math.random() * names.length)]!, { rate: 0.94 + Math.random() * 0.12 });
  } else sound.play(deed.kind === 'dumped' ? 'kenney-aufprall-weich' : 'kenney-hud-geht-nicht', { volume: 0.6 });
}

export function ConsoleDig() {
  const figure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const { work, state, restart } = useDigSave();
  const [bag, setBag] = useState(work?.bag ?? null);
  const [chosen, setChosen] = useState<MaterialId>(MATERIALS[0]!.id);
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

  useEffect(() => setBag(work?.bag ?? null), [work]);
  useEffect(() => {
    const text = SAVE_NOTES[state];
    pin('ablage', text ? { text, tone: 'warning' } : null);
  }, [state, pin]);

  const onDeeds = useCallback((deeds: Deed[]) => {
    if (!work) return;
    setBag(work.bag);
    for (const deed of deeds) {
      play(deed);
      const hint = deedHint(deed);
      if (hint) push(hint, 'warning');
      if (deed.kind === 'dug') setChosen((now) => nextChoice(work.bag, now, deed.material));
    }
  }, [work, push]);

  const slot = slotOf(chosen);
  const choose = (index: number) => setChosen((now) => materialAt(index) ?? now);
  const stepSlot = useCallback((delta: -1 | 1) => setChosen((now) => MATERIALS[(slotOf(now) + delta + MATERIALS.length) % MATERIALS.length]!.id), []);
  const noAction = () => undefined;
  useHudKeys({ spec: DIG_HUD, mode: DIG_MODE.id, onSlot: choose, onAction: noAction, enabled: !paused });
  useHudPad({ spec: DIG_HUD, mode: DIG_MODE.id, onAction: noAction, enabled: !paused });
  const slots = useMemo(() => resolveHotbar(DIG_HOTBAR, bag ? { beutel: bagContainer(bag, PROBE_ID) } : {}, DIG_ITEMS), [bag]);
  const graphics = useGrafikMenue();

  const askRestart = async () => {
    setAsking(true);
    const yes = await askConfirm({ title: 'Neu anfangen?', text: 'Grube und Beutel dieser Probe werden geleert.', action: 'Neu anfangen', danger: true });
    setAsking(false);
    if (yes) restart();
  };
  const screen = immersionMenuItems(vm, 'Umsehen mit der Maus, Mausrad zoomt');
  const sections: WorldMenuSection[] = [
    ...(screen.length > 0 ? [{ id: 'bildschirm', items: screen }] : []),
    { id: 'world', title: 'Grafik', items: graphics },
    { id: 'restart', items: [{ id: 'neu', label: 'Neu anfangen', hint: 'Leert Grube und Beutel', danger: true, onSelect: () => void askRestart() }] },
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
              paused={paused}
              touch={touch}
              placement={placement}
              onSlotStep={stepSlot}
              onDeeds={onDeeds}
              colorOf={colorOf}
            />
          )}
        </Suspense>
        <HudRoot
          spec={DIG_HUD}
          mode={DIG_MODE.id}
          touch={touch}
          onPlaced={setPlacement}
          widgets={{
            menuButton: <WorldMenu title="Graben" onBack={() => navigate(worldReturnOr(paths.menu))} sections={sections} open={menuOpen} onOpenChange={setMenuOpen} />,
            status: bag && <StatusBars bars={[bagBar(bag)]} />,
            hotbar: <Hotbar slots={slots} selected={slot} onSelect={choose} label={DIG_HOTBAR.label} items={DIG_ITEMS} categories={DIG_HUD.categories} />,
            feed: <EventFeed lines={lines} />,
            keyLegend: <KeyLegend entries={legendEntries(DIG_HUD, DIG_MODE.id, device)} />,
          }}
        />
      </div>
    </ConsoleFrame>
  );
}
