/*
 * Bauen an der Fabrik im Gelände (#2577, D4): Werkzeuge, Häuserliste, Lager und Linien samt Zeiger-, Tasten- und Controller-Logik.
 * Gemeinsam für die Probe `#/fabrik-gelaende` und den Baumodus in der offenen Welt; die Bühne zeichnet jeweils der Aufrufer.
 * Liest die Fabrik nur: Jede Änderung geht über den `Runner`, in der Gruppe erst als Zug auf die Reise. Löst ein neuer Runner den
 * alten ab (die Gruppe lädt neu), bleiben Werkzeug, Bauplatz und Zeiger; weg ist nur, was auf Dinge im alten Stand zeigt.
 */
import { BUILDING, BUILDINGS, WARE } from '@brett-und-blatt/fabrik';
import { KnsChoiceRow, useInputSource, type PromptItem } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { sound } from '../../lib/sound';
import { num } from '../abbauProbe/measure';
import { Bauer, type Werkzeug } from '../echazwerk/bauer';
import type { Handlung } from '../echazwerk/bedienung';
import { GRUENDE, type Zug } from '../echazwerk/zug';
import { HeapCard, QuarryCard, SoilRow } from './Soil';
import { HEAP_KEEP, HEAP_SIZES, INTAKE_KEEP, quarryRecipe } from './hill';
import { useSteuerung, useTasten } from '../echazwerk/steuerung';
import type { HillGrip, StageProps } from './HillStage';
import { LineEditor, LinesDialog, NO_PAIR, SortRow, StoreCard, newDraft } from './Transport';
import type { Runner } from './runner';
import { goodsText, lacking, priceOf, stocked, unloadable } from './shared/cost';
import { COMMON_WARES, HOUSES, type Draft, type StoreRef } from './works';

type Tool = 'schauen' | 'haus' | 'bahn' | 'ebnen' | 'abreissen' | 'halde' | 'graben';
type Dialog = { art: 'linien' } | { art: 'linie'; draft: Draft; old?: { area: number; id: number } };
const TOOLS: readonly { id: Tool; label: string; icon: string }[] = [
  { id: 'schauen', label: 'Ansehen', icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z' },
  { id: 'haus', label: 'Haus', icon: 'M3 11 12 4l9 7M6 10v10h12V10M10 20v-6h4v6' },
  { id: 'bahn', label: 'Bahn', icon: 'M3 17 15 8M9 20 21 11M15 8h5v5' },
  { id: 'ebnen', label: 'Ebnen', icon: 'M3 19h18M3 14c4-7 7 3 11-3 2-3 4-3 7-2M12 3v5M10 6l2 2 2-2' },
  { id: 'abreissen', label: 'Weg', icon: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13' },
  // Ohne Zifferntaste: 6 bleibt bei den Linien.
  { id: 'graben', label: 'Graben', icon: 'M3 8c3-2 5 2 9 0s6-2 9 0M3 14c3-2 5 2 9 0s6-2 9 0M5 19h14' },
  { id: 'halde', label: 'Halde', icon: 'M3 19h18M5 19c3-1 4-10 7-10s4 9 7 10M12 4v2' },
];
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
const houseName = (type: number): string => (type === BUILDING['undershot-wheel'] ? 'Wasserrad' : BUILDINGS[type]!.name);
const LEVEL_HINT = { pointer: 'Tippe auf den Hang: Dort entsteht ein ebener Platz.', gamepad: 'A ebnet hier einen Platz.', keyboard: 'Enter ebnet hier einen Platz.' } as const;

/** Was die Bühne zum Bauen braucht; `welt` und Messwerte gibt der Aufrufer dazu. */
export type BuildStage = Omit<StageProps, 'welt' | 'onMeasure'>;

/**
 * Alles rund ums Bauen, solange der Aufrufer angezeigt wird (Tasten und Controller hängen daran). `note` steht da, solange nichts
 * anderes anliegt. `signs` gehört in die obere, `tools` (samt Fenstern) an das Ende der `.ezw`-Fläche.
 */
export function useHillBuild(runner: Runner, note: string, griff: RefObject<HillGrip | null>): { stage: BuildStage; signs: ReactNode; tools: ReactNode } {
  const { works } = runner;
  const [tool, setTool] = useState<Tool>('schauen');
  const [house, setHouse] = useState<number>(HOUSES[0]!);
  /** Ware, die neu gebaute Lager annehmen, -1 = alles. */
  const [sorted, setSorted] = useState(-1);
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<StoreRef | null>(null);
  /** Neue Steinbrüche fördern auch Abraum. Vorgabe ist ohne. */
  const [soil, setSoil] = useState(false);
  const soilRef = useRef(soil);
  soilRef.current = soil;
  /** Ware, die bei neuen Sortierweichen geradeaus fährt. */
  const [straight, setStraight] = useState<number>(WARE.soil);
  /** Kantenlänge neuer Halden in Geländeschritten. */
  const [heapSize, setHeapSize] = useState<number>(HEAP_SIZES[0].points);
  /** Angetippter Steinbruch oder Halde. */
  const [picked, setPicked] = useState<{ art: 'quarry' | 'heap'; area: number; id: number } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const bauers = useMemo(() => runner.works.hills.map((_, area) => {
    const hand: Bauer = new Bauer((made) => {
      const zug: Zug = made.art === 'haus' && made.type === BUILDING.quarry && soilRef.current ? { ...made, recipe: quarryRecipe(true) } : made;
      runner.build(area, zug, () => {
        if (zug.art === 'haus') hand.steht(zug.feld);
        else if (zug.art === 'wellen') hand.steht(zug.felder.at(-1)!);
        if (zug.art === 'bahn') sound.play('aufbau-band');
        else if (zug.art === 'haus') sound.play(zug.type === BUILDING.quarry ? 'aufbau-steinbruch' : 'block-setzen');
      });
    });
    return hand;
  }), [runner]);
  // Gewähltes und offene Fenster noch vor dem Zeichnen schließen: Was sie nennen, gibt es im neuen Stand vielleicht nicht.
  const [shown, setShown] = useState(runner);
  if (shown !== runner) {
    setShown(runner);
    setSelected(null);
    setPicked(null);
    setDialog(null);
  }
  const bauer = bauers[active]!;
  const hill = works.hills[active]!;
  useSyncExternalStore(bauers[0]!.abonniere, () => bauers[0]!.stand);
  useSyncExternalStore(bauers[1]!.abonniere, () => bauers[1]!.stand);
  useSyncExternalStore(runner.subscribe, () => runner.version);

  // Häuser prüft die Hand wie auf ebenem Grund, denn beim Setzen wird geebnet; Bahnen folgen dem Hang.
  const [hang, tal] = [works.hills[0]!, works.hills[1]!];
  useEffect(() => bauers[0]!.setzePlot(hang.plot(tool === 'haus')), [bauers, hang, tool, hang.bau, hang.groundVersion]);
  useEffect(() => bauers[1]!.setzePlot(tal.plot(tool === 'haus')), [bauers, tal, tool, tal.bau, tal.groundVersion]);
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (runner.message) bauers[activeRef.current]!.melde(runner.message.text);
  }, [bauers, runner.message]);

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
      b.setzeZeiger(old[area]!.zeiger);
    });
  }, [bauers, handFor, tool, house, sorted, straight]);
  const choose = useCallback((next: Tool, type = house, ware = sorted, sorter = straight) => {
    if (runner.locked && next !== 'schauen') {
      bauers[activeRef.current]!.melde(runner.locked);
      return;
    }
    // Nach der Wahl geht es auf dem Feld weiter; wer mit Tasten oder Controller „Haus“ wählt, kommt erst in die Häuserliste.
    (document.activeElement as HTMLElement | null)?.blur();
    if (next === 'haus' && tool !== 'haus' && inputSource !== 'pointer') setTimeout(() => document.querySelector<HTMLElement>('.hfa-liste [aria-pressed="true"]')?.focus());
    setTool(next);
    setSelected(null);
    setPicked(null);
    if (next === 'haus') {
      setHouse(type);
      setSorted(ware);
      setStraight(sorter);
    }
    for (const b of bauers) b.nimm(handFor(next, type, ware, sorter));
  }, [runner, bauers, house, sorted, straight, tool, inputSource, handFor]);
  /** Zum anderen Bauplatz wechseln; Angefangenes bleibt nicht liegen. */
  const enter = useCallback((area: number) => {
    const before = bauers[activeRef.current]!;
    before.verwirf();
    before.setzeZeiger(null);
    activeRef.current = area;
    setActive(area);
  }, [bauers]);
  const travel = (area: number): void => {
    (document.activeElement as HTMLElement | null)?.blur();
    enter(area);
    setSelected(null);
    setPicked(null);
    griff.current?.gehe(area);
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
  /** Ein Lager, ein Steinbruch oder eine Halde wird angetippt gewählt, alles andere sagt, was dort ist. */
  const inspect = useCallback((area: number, cell: number): boolean => {
    const at = runner.works.hills[area]!;
    const b = at.site.buildings.get(at.site.owner[cell]!);
    const hand = bauers[area]!;
    const heap = b ? null : at.heapAt(cell);
    setPicked(b?.type.id === BUILDING.quarry ? { art: 'quarry', area, id: b.id } : heap ? { art: 'heap', area, id: heap.id } : null);
    if (b?.type.kind === 'store') {
      hand.melde(null);
      setSelected({ area, id: b.id });
      return true;
    }
    setSelected(null);
    const found = at.explain(cell);
    hand.melde(found);
    return found !== null;
  }, [runner, bauers]);

  /** A bzw. Enter auf dem Feld; `false`, wenn nichts daraus wurde. */
  const use = (cell: number): boolean => {
    if (tool === 'ebnen') return level(active, cell);
    if (tool === 'graben') return ditch(active, cell);
    if (tool === 'halde') {
      const open = hill.heapAt(cell) !== null;
      const done = mark(active, cell, heapSize);
      if (done && open) setTimeout(() => document.querySelector<HTMLElement>('.hfa-karte [data-bauen]')?.focus());
      return done;
    }
    if (tool === 'schauen') {
      const done = inspect(active, cell);
      // Mit Tasten oder Controller geht es auf der Karte des Lagers weiter.
      const b = hill.site.buildings.get(hill.site.owner[cell]!);
      if (done && (b?.type.kind === 'store' || b?.type.id === BUILDING.quarry || (!b && hill.heapAt(cell)))) setTimeout(() => document.querySelector<HTMLElement>('.hfa-karte [data-bauen]')?.focus());
      return done;
    }
    // Was nur das Gelände verbietet (Steinbruch ohne Kalk, zu steil), weiß die Hand nicht.
    const reason = tool === 'haus' ? hill.foresee(house, cell, wareFor(house, sorted, straight)) : null;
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
      case 'werkzeug': {
        if (action.nummer < NUMBERED_TOOLS) choose(TOOLS[action.nummer]!.id);
        else if (action.nummer === NUMBERED_TOOLS) setDialog({ art: 'linien' });
        return;
      }
    }
  }, [bauer, runner, choose, selected, picked]);
  useTasten(act);
  useSteuerung(bauer, act, griff, { breite: hill.area.side, tippe: use, schaut: () => tool === 'schauen' });

  const stuck = runner.pulses.reduce((sum, p) => sum + (p?.straenge.reduce((n, v) => n + (v & 128 ? 1 : 0), 0) ?? 0), 0);
  const place = tool === 'haus' && bauer.zeiger !== null && !bauer.ebenGebaut ? hill.foresee(house, bauer.zeiger, wareFor(house, sorted, straight)) : null;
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
  const other = works.hills[1 - active]!.area;
  // Preis des gewählten Hauses und was dafür auf diesem Platz noch fehlt.
  const { purse } = runner;
  const price = tool === 'haus' && purse ? priceOf(house) : [];
  const short = purse && tool === 'haus' ? lacking(hill.site, purse, { houses: [[house, 1]], belts: 0 }) : null;
  const store = purse ? stocked(hill.site) : [];
  const carried = purse ? unloadable(purse) : [];
  const text = (typeof place === 'string' ? place : null) ?? spring ?? (typeof plan === 'string' ? plan : null) ?? said ?? heapTrouble ?? dry
    ?? (tool === 'ebnen' ? LEVEL_HINT[inputSource] : tool === 'halde' ? HEAP_HINT[inputSource] : tool === 'graben' ? DITCH_HINT[inputSource] : null);

  return {
    stage: { runner, bauers, active, onArea: enter, levelling: tool === 'ebnen' || tool === 'halde' || tool === 'graben', heap: tool === 'halde' ? heapSize : undefined, ditch: typeof plan === 'object' ? plan?.cells : undefined, onLevel: tool === 'halde' ? (area, cell) => void mark(area, cell, heapSize) : tool === 'graben' ? (area, cell) => void ditch(area, cell) : level, onTap: inspect, selected, griff, marker: inputSource !== 'pointer' },
    signs: (
      <>
        {(text ?? runner.locked ?? note) !== '' && <span className="ezw-schild" role="status">{text ?? runner.locked ?? note}</span>}
        <span className="ezw-schild hfa-stand" data-testid="hill-stand">
          {hill.area.name} · {stuck > 0 ? `Stau auf ${stuck} ${stuck === 1 ? 'Bahn' : 'Bahnen'}` : 'Alles fließt'} · Kalkstein im Berg: {num(hang.stock)}
          {heaps.length > 0 && ` · Erde auf der Halde: ${num(heaps.reduce((n, h) => n + h.amount, 0))} von ${num(heaps.reduce((n, h) => n + h.limit, 0))}`}
          {full > 0 && ' · Halde voll: Die Kippe nimmt nichts mehr an'}
          {dryWheels > 0 && ` · ${dryWheels === 1 ? 'Ein Wasserrad bekommt' : `${dryWheels} Wasserräder bekommen`} kein Wasser`}
        </span>
      </>
    ),
    tools: (
      <>
        <div className="ezw-unten">
          {selected && (
            <StoreCard works={works} store={selected} onClose={() => setSelected(null)} onLine={() => newLine(selected)} onSort={(ware) => runner.sort(selected, ware)} />
          )}
          {picked?.art === 'quarry' && (
            <QuarryCard works={works} area={picked.area} id={picked.id} onClose={() => setPicked(null)} onSoil={(on) => runner.setSoil({ area: picked.area, id: picked.id }, on)} />
          )}
          {picked?.art === 'heap' && (
            <HeapCard
              works={works} area={picked.area} id={picked.id} onClose={() => setPicked(null)}
              onRemove={() => {
                if (runner.removeHeap(picked.area, picked.id)) setPicked(null);
              }}
            />
          )}
          {tool === 'haus' && house === BUILDING.quarry && <div className="hfa-sorte"><SoilRow value={soil} onChange={setSoil} /></div>}
          {tool === 'haus' && BUILDINGS[house]!.kind === 'sorter' && (
            <div className="hfa-sorte">
              <KnsChoiceRow
                label="Geradeaus fährt" mode="inline" className="hfa-zeile" value={String(straight)} onChange={(v) => choose('haus', house, sorted, Number(v))}
                choices={[{ value: String(WARE.soil), label: 'Erde' }, { value: String(WARE.limestone), label: 'Kalkstein' }]}
              />
            </div>
          )}
          {tool === 'halde' && (
            <div className="hfa-sorte">
              <KnsChoiceRow
                label="Größe" mode="dialog" className="hfa-zeile" value={String(heapSize)} onChange={(v) => setHeapSize(Number(v))}
                choices={HEAP_SIZES.map((s) => ({ value: String(s.points), label: s.name }))}
              />
            </div>
          )}
          {tool === 'haus' && BUILDINGS[house]!.kind === 'store' && (
            <div className="hfa-sorte"><SortRow wares={COMMON_WARES} value={sorted} onChange={(ware) => choose('haus', house, ware)} /></div>
          )}
          {tool === 'haus' && purse && (
            <div className="hfa-sorte hfa-preis" data-testid="hill-preis">
              <span role="status">
                <b>{houseName(house)}:</b> {price.length === 0 ? 'kostet nichts' : `kostet ${goodsText(price)}`}
                {short && <em> {short}</em>}
                {store.length > 0 && <small>Im Baulager: {goodsText(store)}</small>}
              </span>
              {carried.length > 0 && (
                <button type="button" className="ezw-knopf" onClick={() => runner.unload(active, () => bauer.melde(`Im Baulager abgelegt: ${goodsText(carried)}.`))}>Beutel abladen</button>
              )}
            </div>
          )}
          {tool === 'haus' && (
            <div className="ezw-reihe hfa-liste" role="group" aria-label="Haus wählen">
              {HOUSES.map((type) => <button key={type} type="button" className="ezw-knopf" aria-pressed={type === house} data-fehlt={purse && lacking(hill.site, purse, { houses: [[type, 1]], belts: 0 }) ? '' : undefined} onClick={() => choose('haus', type)}>{houseName(type)}</button>)}
            </div>
          )}
          <div className="ezw-reihe ezw-reihe-umbruch" role="group" aria-label="Werkzeuge">
            {TOOLS.map(({ id, label, icon }) => (
              <button key={id} type="button" className="ezw-knopf ezw-werkzeug" aria-pressed={tool === id} data-bub-autofocus={tool === id ? '' : undefined} disabled={runner.locked !== null && id !== 'schauen'} onClick={() => choose(id)}>
                <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
                {label}
              </button>
            ))}
            <button type="button" className="ezw-knopf ezw-werkzeug" onClick={() => setDialog({ art: 'linien' })}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM19 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM7 17h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6" /></svg>
              Linien{lines > 0 ? ` (${lines})` : ''}
            </button>
            <button type="button" className="ezw-knopf ezw-werkzeug" onClick={() => travel(1 - active)}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d={active === 0 ? 'M12 4v15M6 13l6 6 6-6' : 'M12 20V5M6 11l6-6 6 6'} /></svg>
              {other.name}
            </button>
            <button type="button" className="ezw-knopf ezw-werkzeug" disabled={!runner.canUndo} onClick={undo}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10" /></svg>
              Zurück
            </button>
          </div>
        </div>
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
