import { canUseWebGL } from '@brett-und-blatt/figur3d/light';
import type { MaterialId } from '@brett-und-blatt/gelaende';
import { DIG_HOTBAR, DIG_HUD, DIG_ITEMS, DIG_MODE, MATERIAL_COLORS, bagBar, bagContainer, deedHint, slotOf, type Deed } from '@brett-und-blatt/graben';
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
import { keyOf, useDigging } from './useDigging';
import './graben.css';

/*
 * Graben von Hand (#2577, Teilprojekt D1) auf einer Probewiese unter `#/graben`: unverlinkt, bis das Gelände der offenen Welt
 * grabbar ist. Bedienung, Beutel und Meldungen kommen aus `packages/graben` und ziehen dorthin um. Texte deshalb nicht in i18n.ts.
 */

const DigStage = lazy(() => import('./DigStage'));

const colorOf = (material: MaterialId): number => Number.parseInt(MATERIAL_COLORS[keyOf(material)]!.slice(1), 16);

export function ConsoleDig() {
  const figure = useFigure();
  const [webgl] = useState(() => canUseWebGL());
  const { work, bag, chosen, warning, restart, dug, choose, step } = useDigging(MEADOW);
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
              onSlotStep={step}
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
            hotbar: <Hotbar slots={slots} selected={slotOf(chosen)} onSelect={choose} label={DIG_HOTBAR.label} items={DIG_ITEMS} categories={DIG_HUD.categories} />,
            feed: <EventFeed lines={lines} />,
            keyLegend: <KeyLegend entries={legendEntries(DIG_HUD, DIG_MODE.id, device)} />,
          }}
        />
      </div>
    </ConsoleFrame>
  );
}
