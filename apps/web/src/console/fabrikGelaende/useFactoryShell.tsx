/*
 * Die Fabrik als Gast der offenen Stadt (#2577): ihre Körper und ihr Bild, „Bauen“ in der Nähe und der Baumodus von oben.
 * Gemeinsam für die eigene Fabrik (`FactoryWorld.tsx`) und die einer Gruppe (`gruppen/GroupWorld.tsx`).
 */
import { FactoryBar } from './FactoryBar';
import { askAlert, KnsDialog, topModal, useDirectGamepad, useInputSource } from '@brett-und-blatt/ui';
import type { FoundMove } from '@brett-und-blatt/fabrik-gelaende/plots';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { distanceTo } from './areaScenes';
import { useBuildKeys } from './buildKeys';
import { buildKeyHint, finePointer, isBuildKey } from './buildKey';
import { createBuildSlot } from './buildSlot';
import { KalkHint } from './KalkHint';
import { CLEARED, FACTORY_SPOT, clear } from './cleared';
import { sound } from '../../lib/sound';
import { FactoryInWorld, NOWHERE, type Here } from './FactoryInWorld';
import { FoundDialog, plotAt, type Tile } from './Found';
import type { Runner } from './runner';
import { SettlementButton, SettlementDialog } from './Settlement';
import { ProjectButton, ProjectDialog } from './GreatProject';
import { InventoryDialog, useStoreBefore } from './Inventory';
import { YARD } from './inventory';
import { Sticker } from './sticker';
import { useFactoryGuide } from './useFactoryGuide';
import { WorldBuild } from './WorldBuild';
import { HANG, type Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { samplesAt } from '@brett-und-blatt/fabrik-gelaende/trade';
import { WARES } from '@brett-und-blatt/fabrik';
import { lagerOrt } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { factorySolids } from './worldSolids';
import '../echazwerk/echazwerk.css';
import './hillFactory.css';

/** Wo man an einem eigenen Platz ankommt: am Rand der Baufläche, wo es trocken und flach ist, mit Blick zur Mitte. */
function spotOf({ area, site, water }: Hill): { x: number; z: number; yaw: number } {
  const { corner, side } = area;
  const half = side / 2;
  const wet = new Set(water);
  const at = (x: number, y: number): number => y * side + x;
  const height = (cell: number): number => site.heights?.[cell] ?? 0;
  const edges = [
    { x: half, z: side + 2, yaw: 0, rim: at(half, side - 1), next: at(half, side - 6) },
    { x: half, z: -2, yaw: Math.PI, rim: at(half, 0), next: at(half, 5) },
    { x: side + 2, z: half, yaw: Math.PI / 2, rim: at(side - 1, half), next: at(side - 6, half) },
    { x: -2, z: half, yaw: -Math.PI / 2, rim: at(0, half), next: at(5, half) },
  ].map((e) => ({ ...e, bad: (wet.has(e.rim) ? 10_000 : 0) + Math.abs(height(e.rim) - height(e.next)) }));
  const { x, z, yaw } = edges.reduce((a, b) => (b.bad < a.bad ? b : a));
  return { x: corner.x + x, z: corner.z + z, yaw };
}

/** Eintrag der Tastenleiste unten links, solange „Bauen“ angeboten ist (N, weil B beim Graben die Werkstatt ist). */
const KEYS = [{ key: 'N', verb: 'Bauen', action: null }] as const;
/** So weit weg vom Platz (Meter) kommt die Figur beim Wechsel nach. */
const FAR = 60;
/** LT in der Zählung des Standard-Controllers. */
const PAD_LT = 6;

/**
 * `loaded`: die laufende Fabrik, noch `null`, solange es keine gibt. Ein neuer Runner löst den alten ab, ohne dass Bühne oder
 * Baumodus neu aufgebaut werden: Ansicht, Kamera und Werkzeug bleiben.
 * `warning`: etwa eine abgerissene Verbindung. `scope`: Stand, zu dem die Starthilfe zählt. `group`: Alle in der Gruppe bauen mit.
 *
 * Wer außerhalb der Plätze steht, kann dort einen neuen anlegen: `Works.found` bzw. in der Gruppe der Zug `found`.
 */
export function useFactoryShell(
  loaded: { runner: Runner; remove?: (siteId: number) => Promise<boolean>; restart?: () => Promise<boolean> } | null, note: string, scope: string, warning?: string, group = false,
  /** Spricht an Mats' Stelle (eigene Bahn). */
  guide?: (building: boolean) => ReactNode,
  /** Ein Gast (Gleise) hat gerade die Bedienung: Dann ruhen „Bauen“, neuer Bauplatz und Lager samt ihren Tasten. */
  busy = false,
  /** Erst die Starthilfe (bauen), dann führt `guide` weiter. */
  starterFirst = false,
) {
  const [here, setHere] = useState<Here>(NOWHERE);
  const near = here.area !== null;
  /** Kachel, für die gerade gefragt wird, ob dort ein Bauplatz entstehen soll. */
  const [asked, setAsked] = useState<Tile | null>(null);
  /** Platz, dessen Siedlung gerade gezeigt wird. */
  const [shown, setShown] = useState<number | null>(null);
  /** Platz, dessen Großprojekt gerade gezeigt wird. */
  const [project, setProject] = useState<number | null>(null);
  /** Das Lager, das gerade offen ist. */
  const [store, setStore] = useState<{ area: number; id: number } | null>(null);
  /** Der Platz, an dem der Baumodus beginnt. */
  const [start, setStart] = useState(0);
  const [wanted, setBuilding] = useState(false);
  const building = wanted && loaded !== null;
  /** „Bauen“ beginnt aus der Figurensicht; „Von oben“ ist die zweite Ansicht. */
  const [figur, setFigur] = useState(true);
  const [figurWindow, setFigurWindow] = useState(false);
  const current = useRef(loaded);
  current.current = loaded;
  const [slot] = useState(createBuildSlot);
  // In der Stadt kann die Leitung einen Platz entfernen; die späteren rücken auf, und der Baumodus stünde am falschen oder an keinem.
  const count = loaded?.runner.works.hills.length ?? 0;
  const [most, setMost] = useState(count);
  if (count > 0 && count !== most) {
    setMost(count);
    if (count < most) {
      setBuilding(false);
      setHere(NOWHERE);
      setStore(null);
      setStart(0);
    }
  }
  const { inputSource } = useInputSource();
  const offered = near && !building && !busy && loaded !== null;
  const nearest = here.area ?? 0;
  const build = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    setStart(nearest);
    setFigur(true);
    setBuilding(true);
  }, [nearest]);
  // Nahe an einem Platz bleibt „Bauen“ die Hauptsache, der neue Platz ist dann nur ein Knopf.
  const vacant = !building && !busy && loaded !== null && loaded.runner.locked === null ? here.free : null;
  const ask = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    setAsked(vacant);
  }, [vacant]);
  const founding = useRef(false);
  const found = (move: FoundMove): void => {
    setAsked(null);
    if (!loaded) return;
    founding.current = true;
    loaded.runner.found(move, () => {
      founding.current = false;
      sound.play('aufbau-graben');
      setStart(plotAt(current.current!.runner.works, move));
      setFigur(true);
      setBuilding(true);
    });
  };
  const done = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    setBuilding(false);
  }, []);
  const act = offered ? build : vacant ? ask : null;
  useEffect(() => {
    if (!act) return undefined;
    const key = (e: KeyboardEvent): void => {
      if (!isBuildKey(e) || topModal()) return;
      e.preventDefault();
      act();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [act]);
  /** Trägt die Welt ein: wo die eigene Figur steht. */
  const stands = useRef<(() => { x: number; z: number }) | null>(null);
  const feetAt = useCallback(() => stands.current?.() ?? null, []);
  const before = useStoreBefore(loaded?.runner ?? null, feetAt, offered);
  /** „Benutzen“ vor einem Lager: Klick, E und der Daumenknopf kommen aus der Welt, LT von hier. */
  const openStore = useRef<(() => void) | null>(null);
  openStore.current = before && offered ? () => {
    (document.activeElement as HTMLElement | null)?.blur();
    setStore(before);
  } : null;
  const benutzen = useCallback(() => openStore.current?.(), []);
  const closeStore = useCallback(() => setStore(null), []);
  /** E zu Fuß: das Bau- und Werkzeugmenü. Vor einem Lager öffnet E stattdessen das Lager. */
  const [tools, setTools] = useState(false);
  const werkzeuge = useCallback(() => {
    if (!openStore.current) setTools(true);
  }, []);
  // LT selbst abfragen: Die Absicht „hochrollen“ dazu meldet auch der rechte Stick, der hier nur umsieht.
  const held = useRef(false);
  useDirectGamepad(({ padIndex }) => {
    const down = (navigator.getGamepads()[padIndex]?.buttons[PAD_LT]?.value ?? 0) > 0.5;
    const pressed = down && !held.current;
    held.current = down;
    // Abseits der Plätze gehört LT dem Graben, falls man eine Schaufel dabeihat; der Knopf geht auch mit dem Zeiger (R3).
    if (!pressed || topModal()) return;
    if (openStore.current) openStore.current();
    else if (act && (offered || !digs.current)) act();
  });
  // Solange „Bauen“ angeboten ist, gehört LT allein ihm: Beim Graben schüttet er dann nicht.
  // Die eigene Bahn führt an jedem Platz, die Starthilfe allein nur an Hang und Talplatz.
  const ahead = guide && loaded && (offered || building) ? () => guide(building) : undefined;
  const starter = useFactoryGuide(
    loaded?.runner ?? null, scope, (!guide || starterFirst) && ((offered && (nearest < 2 || starterFirst)) || building), building,
    starterFirst ? ahead : undefined, !guide || starterFirst,
  );
  const mats = ahead && !starterFirst ? ahead() : starter;
  const offer = useRef(offered);
  offer.current = offered;
  const context = useCallback(() => offer.current, []);

  // Lehnt die Gruppe den Platz ab (jemand war schneller), steht der Grund sonst nur im Baumodus.
  const message = loaded?.runner.message ?? null;
  useEffect(() => {
    if (!message || !founding.current) return;
    founding.current = false;
    void askAlert({ title: 'Kein neuer Bauplatz', text: message.text });
  }, [message]);

  /** Freie Flächen und Reiseziele; neue Listen nur, wenn ein Platz dazukommt. */
  const [cleared, travel] = useMemo(() => {
    const plots = current.current?.runner.works.hills.slice(2) ?? [];
    return [
      plots.length > 0 ? [...CLEARED, ...plots.map((h) => clear(h.area))] : CLEARED,
      plots.map((h) => ({ id: h.area.region.id, label: `Bauplatz ${h.area.name}`, ...spotOf(h) })),
    ];
  }, [count]);

  /** Trägt die Welt ein: setzt die Figur um. */
  const reise = useRef<((at: { x: number; z: number; yaw: number }) => void) | null>(null);
  const digs = useRef(false);
  /*
   * „Bauen“, „Gleise verlegen“ und „Lager“ von anderswo: erst hinreisen, dann gleich öffnen, statt ein zweites Tippen zu verlangen.
   * Kommt man nicht an, verfällt der Wunsch.
   */
  const [wish, setWish] = useState<'build' | 'rail' | 'store' | null>(null);
  const openRail = useRef<(() => void) | null>(null);
  const goTo = useCallback((next: 'build' | 'rail' | 'store', at: { x: number; z: number; yaw: number } = FACTORY_SPOT) => {
    setWish(next);
    reise.current?.(at);
  }, []);
  /** Vor kein Lager gestellt: ans Baulager des nächsten Platzes, von dort öffnet es sich. */
  const toStore = (): void => {
    const hill = current.current?.runner.works.hills[nearest];
    if (!hill) return;
    const { i, j } = lagerOrt(hill.area);
    goTo('store', { x: i * CELL_M, z: j * CELL_M, yaw: 0 });
  };
  useEffect(() => {
    if (!wish) return undefined;
    if (wish === 'store' ? before && offered : offered) {
      setWish(null);
      if (wish === 'build') build();
      else if (wish === 'rail') openRail.current?.();
      else benutzen();
      return undefined;
    }
    const drop = window.setTimeout(() => setWish(null), 3000);
    return () => window.clearTimeout(drop);
  }, [wish, offered, build, before, benutzen]);
  /** Wechselt der Baumodus auf einen fernen Platz, geht die Figur mit: Nur um sie herum zeichnet die Welt den Boden genau. */
  const go = useCallback((area: number) => {
    const hill = current.current?.runner.works.hills[area];
    const at = stands.current?.();
    if (hill && at && distanceTo(hill.area, at.x, at.z) > FAR) reise.current?.(area < 2 ? FACTORY_SPOT : spotOf(hill));
  }, []);
  const solids = useCallback((feet: () => { x: number; z: number }, size: number) => {
    stands.current = feet;
    return factorySolids(() => current.current?.runner.works ?? null, feet, size, () => current.current?.runner.changes ?? 0);
  }, []);
  const inhalt = useCallback((digging: boolean) => {
    digs.current = digging;
    return loaded ? <FactoryInWorld runner={loaded.runner} feet={feetAt} onHere={setHere} slot={slot} ownsGround={!digging} /> : null;
  }, [loaded, slot, feetAt]);

  // Am Controller liegt „Bauen“ auf LT, sonst auf N.
  const hint = buildKeyHint(inputSource, finePointer());
  // Vor einem Lager öffnet LT das Lager.
  const padlessHint = buildKeyHint(inputSource, finePointer(), '');
  // In den Fernländern liegt die Probe für den Handelsposten (D8).
  const [find, setFind] = useState<number | null>(null);
  useEffect(() => {
    const look = window.setInterval(() => {
      const at = stands.current?.();
      const works = current.current?.runner.works;
      setFind((at && works && samplesAt(at.x, at.z).find((ware) => !works.samples.includes(ware))) ?? null);
    }, 500);
    return () => window.clearInterval(look);
  }, []);
  const take = (ware: number): void => {
    const name = WARES[ware]!.name;
    current.current?.runner.takeSample(ware, () => {
      setFind(null);
      void askAlert({ title: `Probe eingepackt: ${name}`, text: `Jetzt kann ein Handelsposten an deiner Fabrik ${name} liefern, für eine Mutschel je Stück.` });
    });
  };

  // Zu Fuß haben die Knöpfe unten dieselben Buchstaben wie im Baumodus.
  useBuildKeys('.hill-zu-fuss', !building);

  const newPlot = (hint: string): ReactNode => (
    <button type="button" className="hfa-werkzeug hfa-neu" data-knopf="bauplatz" onClick={ask}>
      <Sticker art="bauen" size={26} />
      Bauplatz hier anlegen{hint}
    </button>
  );
  /** `extra`: ein Knopf eines Gasts (Gleise), der neben „Bauen“ steht statt frei über dem Bild. */
  const overlay = (extra?: ReactNode, /** Die gemeinsame Leiste des Fabrikspiels (`FactoryBar`); `dig`: die Grabstelle. */ game?: { dig: { current: { x: number; z: number; yaw: number } | null }; hasRail: boolean; openRail: () => void; plan?: (() => void) | null }): ReactNode => {
    openRail.current = game?.openRail ?? null;
    return (
    <>
      {game && !building && loaded && (
        <div className="ezw-zu-fuss hill-zu-fuss">
          {offered && (warning || !mats ? <span className="ezw-schild" role="status">{warning ?? note}</span> : null)}
          {mats}
          {offered && <KalkHint runner={loaded.runner} />}
          {offered && <SettlementButton runner={loaded.runner} area={nearest} onOpen={() => setShown(nearest)} />}
          {offered && <ProjectButton runner={loaded.runner} area={nearest} onOpen={() => setProject(nearest)} />}
          {vacant && newPlot(offered || (inputSource === 'gamepad' && digs.current) ? '' : hint)}
          <FactoryBar
            at={near ? 'factory' : digs.current ? 'dig' : 'away'}
            toDig={() => game.dig.current && reise.current?.(game.dig.current)}
            toBuild={() => goTo('build')}
            toRail={() => goTo('rail')}
            toStore={toStore}
            build={offered ? build : null}
            store={before && offered ? benutzen : null}
            hasRail={game.hasRail}
            plan={game.plan ?? null}
            rail={extra}
            buildHint={before ? padlessHint : hint}
            storeHint={inputSource === 'gamepad' ? ' (LT)' : hint && ' (E)'}
          />
        </div>
      )}
      {!game && offered && (
        <div className="ezw-zu-fuss hill-zu-fuss">
          {warning || !mats ? <span className="ezw-schild" role="status">{warning ?? note}</span> : null}
          {mats}
          <div className="hfa-nebeneinander">
            <button type="button" className="hfa-werkzeug" onClick={build}>
              <Sticker art="bauen" size={40} />
              Bauen{before ? padlessHint : hint}
            </button>
            {before && (
              <button type="button" className="hfa-werkzeug" data-knopf="lager" onClick={benutzen}>
                <Sticker art="stack-yard" size={40} />
                {before.id === YARD ? 'Baulager' : 'Lager'} öffnen{inputSource === 'gamepad' ? ' (LT)' : hint && ' (E)'}
              </button>
            )}
            {extra}
          </div>
          <SettlementButton runner={loaded.runner} area={nearest} onOpen={() => setShown(nearest)} />
          <ProjectButton runner={loaded.runner} area={nearest} onOpen={() => setProject(nearest)} />
          {vacant && newPlot('')}
        </div>
      )}
      {!game && !offered && vacant && <div className="ezw-zu-fuss hill-zu-fuss">{newPlot(inputSource === 'gamepad' && digs.current ? '' : hint)}</div>}
      {tools && !building && loaded && (
        <KnsDialog title="Bauen und Werkzeuge" size="s" onClose={() => setTools(false)}>
          {/* Nach jeder Wahl ist das Fenster wieder zu. */}
          <div className="hfa-menue" onClick={(e) => (e.target as Element).closest('button') && setTools(false)}>
            {game ? (
              <FactoryBar
                at={near ? 'factory' : digs.current ? 'dig' : 'away'}
                toDig={() => game.dig.current && reise.current?.(game.dig.current)}
                toBuild={() => goTo('build')}
                toRail={() => goTo('rail')}
                toStore={toStore}
                build={offered ? build : null}
                store={null}
                hasRail={game.hasRail}
                plan={game.plan ?? null}
                rail={extra}
                buildHint=""
                storeHint=""
              />
            ) : (
              <nav className="hfa-leiste" aria-label="Fabrik">
                {offered && (
                  <button type="button" className="hfa-werkzeug" onClick={build}>
                    <Sticker art="bauen" size={32} />
                    Bauen
                  </button>
                )}
                {extra}
              </nav>
            )}
            {vacant && newPlot('')}
          </div>
        </KnsDialog>
      )}
      {find !== null && !building && (
        <div className="ezw-zu-fuss hill-probe">
          <button type="button" className="hfa-werkzeug" data-knopf="probe" data-taste="L" onClick={() => take(find)}>
            <Sticker art="beutel" size={40} />
            Probe mitnehmen: {WARES[find]!.name}
          </button>
        </div>
      )}
      {asked && loaded && <FoundDialog works={loaded.runner.works} tile={asked} group={group} onFound={found} onClose={() => setAsked(null)} />}
      {shown !== null && loaded && <SettlementDialog runner={loaded.runner} area={shown} onClose={() => setShown(null)} />}
      {store && loaded && <InventoryDialog runner={loaded.runner} area={store.area} id={store.id} feet={feetAt} onClose={closeStore} />}
      {project !== null && loaded && <ProjectDialog runner={loaded.runner} area={project} onClose={() => setProject(null)} />}
      {building && loaded && <WorldBuild runner={loaded.runner} note={mats ? '' : note} warning={warning} guide={<>{mats}<KalkHint runner={loaded.runner} /></>} slot={slot} founding={{ group, start, go, remove: group ? undefined : loaded.remove, restart: group ? undefined : loaded.restart }} figur={figur} onView={setFigur} onWindow={setFigurWindow} onDone={done} />}
    </>
    );
  };
  // Aus der Figurensicht läuft man weiter: Die Welt ruht nur, solange ein Fenster offen ist.
  const baut = building && figur;
  return { solids, inhalt, feet: feetAt, baut, building: (building && (!figur || figurWindow)) || asked !== null || shown !== null || project !== null || store !== null, overlay, near, context, benutzen, werkzeuge, cleared, travel, reise, tasten: act ? KEYS : undefined };
}
