import {
  BUILDINGS, OVEN_MAX, SMELT, TOOL_POWER, UPGRADES, canPay, lackText, needsText, GRAB_M, heapsNear, openUpgrades, secondsLeft, smelted, upgradeBlocker, upgradeState,
  BAG_CONTAINER, DIG_CATEGORIES, DIG_ITEMS, bagContainer, type Deed, type DigWork, type Spot,
} from '@brett-und-blatt/graben';
import { WARES } from '@brett-und-blatt/fabrik';
import { MATERIALS, UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { ContainerWindow } from '@brett-und-blatt/hud';
import { parseSlots, reconcileSlots, type SlotLayout, type SlotPrefer, type SlotRef } from '@brett-und-blatt/hud/light';
import { inventoryWritable } from '@brett-und-blatt/hud/store';
import { KnsActionRow, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { HEAP_DAYS, amountOf, type Bag, type Gear, type Station } from '@brett-und-blatt/werkort';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Anliegen } from './useAnliegen';

const WORK = { axe: 'Bäume fällen', hoe: 'Graben' } as const;
/** Zwei Reihen zu neun; mehr entstehen nur, wenn sonst etwas nicht hineinpasste. */
const BAG_SLOTS = 18;
/** Wo welcher Stapel liegt, merkt sich jedes Gerät selbst; wie viel man hat, steht allein im Beutel. */
const PLAETZE_KEY = 'brett-und-blatt:mutschelbach:plaetze';

function loadPlaetze(): SlotLayout {
  try {
    return parseSlots(window.localStorage.getItem(PLAETZE_KEY), DIG_ITEMS) ?? [];
  } catch {
    return [];
  }
}

function savePlaetze(slots: SlotLayout): void {
  // Ein Gast zeichnet nichts auf (#558).
  if (!inventoryWritable()) return;
  try {
    window.localStorage.setItem(PLAETZE_KEY, JSON.stringify(slots));
  } catch {
    // Speicher gesperrt: Die Aufteilung gilt, bis das Fenster zugeht.
  }
}

/** Die Plätze zum Beutel: bei jedem neuen Bestand abgeglichen. */
function usePlaetze(bag: Bag) {
  const counts = useMemo(() => Object.fromEntries(bagContainer(bag, 'ich').slots.map((s) => [s!.item, s!.count])), [bag]);
  const [arrangement, setArrangement] = useState(loadPlaetze);
  const preferRef = useRef<SlotPrefer>({});
  const countsRef = useRef(counts);
  const layout = useMemo(() => reconcileSlots(arrangement, counts, DIG_ITEMS, preferRef.current, BAG_SLOTS), [arrangement, counts]);
  useEffect(() => {
    // Der Wunsch gilt, bis sich der Bestand wirklich geändert hat (in der Gruppe erst mit der gemeinsamen Reihe).
    if (countsRef.current !== counts) preferRef.current = {};
    countsRef.current = counts;
    if (JSON.stringify(layout) === JSON.stringify(arrangement)) return;
    setArrangement(layout);
    savePlaetze(layout);
  }, [layout, arrangement, counts]);
  return {
    layout,
    bar: false,
    selected: -1,
    onChange: (next: SlotLayout) => {
      setArrangement(next);
      savePlaetze(next);
    },
    onPrefer: (prefer: SlotPrefer) => {
      preferRef.current = prefer;
    },
  };
}

export interface BeutelProps {
  work: DigWork;
  bag: Bag;
  gear: Gear;
  /** Wo die Figur steht und wohin sie blickt. */
  feet: Spot;
  yaw: number;
  /** `stay`: Das Fenster bleibt danach offen. */
  onMake: (make: (work: DigWork) => Deed | null, stay?: boolean) => void;
  onClose: () => void;
  anliegen?: Anliegen | undefined;
  /** Öffnet das Fenster eines Auftrags. */
  onAnliegen?: ((id: string) => void) | undefined;
  /** Schmale Fenster beginnen mit der Werkstatt statt mit den Plätzen. */
  werkstattZuerst?: boolean;
}

/** Fenster „Beutel“: die Plätze mit ihren Stapeln, daneben (schmal: als zweiter Reiter) die Werkstatt. */
export function BeutelFenster({ werkstattZuerst = false, ...props }: BeutelProps) {
  const { work, bag, feet, yaw, onMake, onClose } = props;
  const slots = usePlaetze(bag);
  const wareAt = (ref: SlotRef) => WARES.find((w) => w.key === slots.layout[ref.index]?.item)?.id;
  const rest = MATERIALS.filter((m) => amountOf(bag.materials, m.id) % UNITS_PER_WARE > 0);
  const dug = MATERIALS.some((m) => amountOf(bag.materials, m.id) >= UNITS_PER_WARE);
  return (
    <ContainerWindow
      title="Beutel"
      spec={{ items: DIG_ITEMS, categories: DIG_CATEGORIES, transfer: [] }}
      containers={[{ container: bagContainer(bag, 'ich'), label: 'Beutel' }]}
      slots={slots}
      onIntent={() => undefined}
      onClose={onClose}
      drop={{
        label: work.leavesHeaps ? 'Ablegen' : 'Wegwerfen',
        // Was weg ist, kommt nicht wieder: ohne Haufen am Boden nur über den Knopf, nicht durch Herausziehen.
        pull: work.leavesHeaps,
        // Nur Waren lassen sich ablegen; der Stapel eines Stoffs kann beides sein.
        allowed: (ref) => ref.container === BAG_CONTAINER && amountOf(bag.wares, wareAt(ref) ?? -1) > 0,
        // `ref` ist hier der Platz im Zählbeutel.
        run: (ref, count) => {
          const key = bagContainer(bag, 'ich').slots[ref.index]?.item;
          const ware = WARES.find((w) => w.key === key)?.id;
          if (ware !== undefined) onMake((w) => w.drop(ware, count, feet, yaw), true);
        },
      }}
      side={{ label: 'Werkstatt', start: werkstattZuerst, node: <Werkstatt {...props} /> }}
    >
      {rest.length > 0 && <p className="mutschelbach-beutel-text">Angebrochen: {rest.map((m) => m.name).join(', ')}</p>}
      {bag.wares.length > 0 && <p className="mutschelbach-beutel-text">{work.leavesHeaps ? `Abgelegtes bleibt neben dir liegen, ${HEAP_DAYS} Tage lang.` : 'In der öffentlichen Stadt ist Weggeworfenes weg.'}</p>}
      {dug && <p className="mutschelbach-beutel-text">Gegrabenes legst du mit „Schütten“ wieder aus.</p>}
    </ContainerWindow>
  );
}

/** Die Werkstatt: der Ofen, wenn man an ihm steht, dann was man bauen kann, was dafür fehlt, und was man hat. */
function Werkstatt({ work, bag, gear, feet, yaw, onMake, anliegen, onAnliegen }: BeutelProps) {
  const lying = heapsNear(work.heaps, feet, GRAB_M).filter((h) => work.mayPick(h));
  const oven = work.near('oven', feet);
  const bench = work.near('bench', feet);
  const buildings = (['bench', 'oven'] as const).filter((kind) => !work.stations.some((s) => s.kind === kind)).map((kind) => BUILDINGS[kind]);
  return (
    <div data-werkstatt="">
      {anliegen?.nah && onAnliegen && (
        <KnsSection title="Hier braucht jemand Hilfe">
          <KnsActionRow label={anliegen.nah.site.job.title} hint={anliegen.nah.site.job.giver} action="Ansehen" variant="primary" onAction={() => onAnliegen(anliegen.nah!.site.job.id)} />
        </KnsSection>
      )}
      {oven && <Ofen work={work} bag={bag} oven={oven} onMake={onMake} />}
      <KnsSection title="Bauen">
        {/* Der Ofen erst nach der Werkbank: eins nach dem anderen. */}
        {buildings.slice(0, 1).map(({ id, name, text, needs }) => {
          const lack = lackText(needs, bag);
          return (
            <KnsActionRow
              key={id} label={name} hint={`${text} ${lack ?? `Kostet ${needsText(needs)}. Steht dann vor dir.`}`}
              action="Aufstellen" variant={lack ? 'secondary' : 'primary'} disabled={lack !== null}
              onAction={() => onMake((w) => w.build(id, feet, yaw))}
            />
          );
        })}
        {openUpgrades(gear).map((u) => {
          const state = upgradeState(u, bag, gear, bench !== null);
          return (
            <KnsActionRow
              key={u.id} label={u.name} hint={`${u.text} ${upgradeBlocker(u, state, bag) ?? `Kostet ${needsText(u.needs)}.`}`}
              action="Bauen" variant={state === 'ready' ? 'primary' : 'secondary'} disabled={state !== 'ready'}
              onAction={() => onMake((w) => w.craft(u, feet))}
            />
          );
        })}
      </KnsSection>
      <KnsSection title="Das hast du">
        {(['axe', 'hoe'] as const).map((tool) => {
          const tier = gear.tools[tool];
          const best = UPGRADES.find((u) => u.tool === tool && u.tier === tier);
          return <KnsInfoRow key={tool} label={WORK[tool]} hint={best ? `${TOOL_POWER[tool][tier] / TOOL_POWER[tool][0]}-mal so schnell wie von Hand` : 'Noch ohne Werkzeug'} value={best?.name ?? 'Hände'} />;
        })}
        {lying.map((heap) => (
          <KnsActionRow
            key={`${heap[0]},${heap[1]},${heap[2]}`} label={`${WARES[heap[2]]!.name} am Boden: ${heap[3]}`} hint="So viel in den Beutel passt." action="Aufheben"
            onAction={() => onMake((w) => w.pick(heap, feet), true)}
          />
        ))}
        {[bench, oven].filter((s) => s !== null).map((station) => (
          <KnsActionRow key={station.kind} label={BUILDINGS[station.kind].name} hint="Beim Wegräumen bekommst du alles zurück." action="Wegräumen" onAction={() => onMake((w) => w.clear(station))} />
        ))}
      </KnsSection>
      {anliegen && anliegen.offen.length > 0 && onAnliegen && (
        <KnsSection title={`Die Leute brauchen dich (${anliegen.geschafft} von ${anliegen.geschafft + anliegen.offen.length} geschafft)`}>
          {anliegen.offen.filter(({ job }) => job.id !== anliegen.nah?.site.job.id).map(({ job }) => (
            <KnsActionRow key={job.id} label={job.title} hint={job.giver} action="Ansehen" onAction={() => onAnliegen(job.id)} />
          ))}
        </KnsSection>
      )}
    </div>
  );
}

function Ofen({ work, bag, oven, onMake }: { work: DigWork; bag: Bag; oven: Station; onMake: BeutelProps['onMake'] }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(timer);
  }, []);
  const done = smelted(oven, work.now);
  const left = secondsLeft(oven, work.now);
  const full = oven.load >= OVEN_MAX;
  const able = !full && canPay(SMELT.needs, bag);
  return (
    <KnsSection title="Lehmofen">
      {oven.load > 0 && (
        <KnsActionRow
          label={`Fertiges Eisen: ${done}`} hint={left === null ? 'Alles ist geschmolzen.' : `Das nächste ist in ${Math.ceil(left)} Sekunden fertig.`}
          action="Herausnehmen" variant={done > 0 ? 'primary' : 'secondary'} disabled={done === 0}
          onAction={() => onMake((w) => w.unload(oven), true)}
        />
      )}
      <KnsActionRow
        label="Eisen schmelzen" hint={`Je Eisen ${needsText(SMELT.needs)}. ${full ? 'Der Ofen ist voll.' : (lackText(SMELT.needs, bag) ?? 'Es kommt hinein, was der Beutel hergibt.')}`}
        action="Ofen füllen" variant={able && done === 0 ? 'primary' : 'secondary'} disabled={!able}
        onAction={() => onMake((w) => w.stoke(oven), true)}
      />
    </KnsSection>
  );
}
