/*
 * Ein Lager öffnen wie eine Kiste (Inventar I4, Plan `docs/plaene/fabrik/inventar.md`): oben die Plätze des Lagers, unten der eigene
 * Beutel. Ziehen, Antippen, Umschalt-Klick, Sammelknöpfe und Controller kommen aus `packages/hud`; was daraus wird, steht in
 * `inventory.ts`. Das Baulager ist dasselbe Fenster, nur ohne Herausnehmen. Von weit weg oder bei fremden Lagern wird nur gezeigt.
 */
import { BAG_WARES, BAG_CONTAINER, DIG_CATEGORIES, DIG_HUD, DIG_ITEMS, DIG_MODE } from '@brett-und-blatt/graben';
import { WARES } from '@brett-und-blatt/fabrik';
import type { Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { ContainerWindow, HudRoot, InventoryGrid } from '@brett-und-blatt/hud';
import { slotContainer, type HudIntent, type SlotLayout } from '@brett-und-blatt/hud/light';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { usePlaetze } from '@brett-und-blatt/world-mutschelbach/plaetze';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { num } from '../abbauProbe/measure';
import { STORE_CONTAINER, YARD, YARD_OUT, bagCounts, bagOf, lookOnly, partText, stepsFor, storeBefore, storeCounts, storeSlots, sumOf, wishOf, type Counts, type Feet, type Wish } from './inventory';
import type { Runner } from './runner';
import './inventory.css';

/** Dasselbe Ding, solange sich die Zahlen nicht ändern. */
function useSame(counts: Counts): Counts {
  const text = JSON.stringify(counts);
  return useMemo(() => JSON.parse(text) as Counts, [text]);
}

export interface InventoryProps {
  runner: Runner;
  area: number;
  /** Lagerhaus, `YARD` = Baulager. */
  id: number;
  /** Wo die eigene Figur steht; `null`, wo es keine gibt. */
  feet: () => Feet | null;
  onClose: () => void;
}

export function InventoryDialog({ runner, area: opened, id, feet, onClose }: InventoryProps) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const { works } = runner;
  // Entfernt jemand einen Platz, rücken die späteren auf: Es zählt der Werkort, nicht die Platznummer.
  const [siteId] = useState(() => works.hills[opened]?.site.id);
  const area = works.hills.findIndex((h) => h.site.id === siteId);
  const site = works.hills[area]?.site;
  const store = site?.buildings.get(id);
  const gone = !site || (id !== YARD && store?.type.kind !== 'store');
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);

  const counts = useSame(gone ? {} : storeCounts(site, id, runner.purse));
  const capacity = store?.type.capacity ?? null;
  const [before, setBefore] = useState<SlotLayout>([]);
  const layout = useMemo(() => storeSlots(before, counts, capacity), [before, counts, capacity]);
  useEffect(() => {
    if (JSON.stringify(layout) !== JSON.stringify(before)) setBefore(layout);
  }, [layout, before]);
  if (gone) return null;

  const title = id === YARD ? `${works.hills[area]!.area.name}: Baulager` : works.storeName({ area, id });
  const only = store && store.filter >= 0 ? `, nur ${WARES[store.filter]!.name}` : '';
  const label = id === YARD ? `${runner.purse?.stock ? 'Dein Baulager' : 'Baulager'}: ${num(sumOf(counts))}` : `Lager: ${num(sumOf(counts))} von ${num(capacity!)}${only}`;
  const chest = slotContainer(STORE_CONTAINER, layout);
  const why = lookOnly(works, area, id, runner.purse, feet(), runner.locked);
  return (
    <div className="hfa-inventar" data-testid="hill-inventar">
      <HudRoot spec={DIG_HUD} mode={DIG_MODE.id} touch={false} widgets={{}}>
        {why === null ? <Moving runner={runner} purse={runner.purse!} area={area} id={id} title={title} label={label} chest={chest} onClose={onClose} /> : (
          <KnsDialog title={title} size="m" className="hud-window" onClose={onClose} actions={<KnsButton variant="primary" data-bub-autofocus="" onClick={onClose}>Schließen</KnsButton>}>
            <p className="hfa-inventar-text" role="status">{why}</p>
            <h3 className="hud-window-part-title">{label}</h3>
            <InventoryGrid container={chest} items={DIG_ITEMS} categories={DIG_CATEGORIES} label={label} held={null} onSlot={() => undefined} />
          </KnsDialog>
        )}
      </HudRoot>
    </div>
  );
}

function Moving({ runner, purse, area, id, title, label, chest, onClose }: {
  runner: Runner; purse: Purse; area: number; id: number; title: string; label: string; chest: ReturnType<typeof slotContainer>; onClose: () => void;
}) {
  const counts = useSame(bagCounts(purse));
  const slots = usePlaetze(counts);
  const bag = useMemo(() => bagOf(counts), [counts]);
  const [note, setNote] = useState<string | null>(null);
  // Der Satz liegt am Handy über den Plätzen und geht darum von selbst wieder.
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(null), 6000);
    return () => window.clearTimeout(timer);
  }, [note]);
  // In der gemeinsamen Stadt kommt eine Ablehnung erst mit der Reihe zurück. Was vor dem Öffnen gemeldet war, zählt nicht.
  const told = useRef(runner.message);
  useEffect(() => {
    if (runner.message === told.current) return;
    told.current = runner.message;
    if (runner.message) setNote(runner.message.text);
  }, [runner.message]);

  const waiting = useRef<Wish[]>([]);
  const flush = (): void => {
    const { steps, why } = stepsFor(waiting.current.splice(0), id, purse);
    setNote(why);
    for (const step of steps) {
      const { key } = WARES[step.ware]!;
      const had = purse.count(key);
      const what = { id, ware: step.ware, n: step.n };
      const done = (): void => {
        const part = partText(step, Math.abs(purse.count(key) - had));
        if (part) setNote(part);
      };
      const sent = step.out ? runner.fetch(area, what, done) : runner.stow(area, what, done);
      if (!sent && runner.message) setNote(runner.message.text);
    }
  };
  const onIntent = (intent: HudIntent): void => {
    const wish = wishOf(intent, bag, chest);
    if (!wish) return;
    // Sammelknöpfe schicken alle Stapel nacheinander, zusammen sind sie ein Handgriff.
    if (waiting.current.push(wish) === 1) queueMicrotask(flush);
  };

  return (
    <ContainerWindow
      title={title}
      spec={{ items: DIG_ITEMS, categories: DIG_CATEGORIES, transfer: [{ from: BAG_CONTAINER, to: [STORE_CONTAINER] }, ...(id === YARD ? [] : [{ from: STORE_CONTAINER, to: [BAG_CONTAINER] }])] }}
      containers={[{ container: bag, label: `Dein Beutel: ${sumOf(counts)} von ${BAG_WARES}` }, { container: chest, label }]}
      slots={slots}
      onIntent={onIntent}
      onClose={onClose}
      bulk={{ bag: BAG_CONTAINER, chest: STORE_CONTAINER, actions: id === YARD ? ['deposit'] : ['takeAll', 'deposit'] }}
    >
      {id === YARD && note !== YARD_OUT && <p className="hfa-inventar-text">{YARD_OUT}</p>}
      {note && <p className="hfa-inventar-text hfa-inventar-meldung" role="status">{note}</p>}
    </ContainerWindow>
  );
}

/** Knopf „Öffnen“ neben „Info“, solange ein Lager angetippt ist. */
export const OpenStoreButton = ({ name, onOpen }: { name: string; onOpen: () => void }) => (
  <button type="button" data-knopf="oeffnen" aria-label={`Öffnen: ${name}`} aria-haspopup="dialog" onClick={onOpen}>Öffnen</button>
);

/** Zu Fuß: das Lager, vor dem die Figur gerade steht, viermal in der Sekunde nachgesehen. */
export function useStoreBefore(runner: Runner | null, feet: () => Feet | null, on: boolean): { area: number; id: number } | null {
  const [found, setFound] = useState<{ area: number; id: number } | null>(null);
  useEffect(() => {
    if (!runner || !on) {
      setFound(null);
      return undefined;
    }
    const look = (): void => {
      const at = feet();
      const next = at && storeBefore(runner.works, at, runner.purse !== null);
      setFound((old) => (old?.area === next?.area && old?.id === next?.id ? old : next));
    };
    look();
    const timer = window.setInterval(look, 250);
    return () => window.clearInterval(timer);
  }, [runner, feet, on]);
  return found;
}
