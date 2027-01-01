/*
 * Bedienfeld zum Abstecken (D7): Punkte setzen, heben, Bauweise wählen, die Meldungen und das Höhenprofil lesen, bauen.
 * Alles sind gewöhnliche Knöpfe, damit es mit Finger, Maus, Tastatur und Controller geht; „Punkt in die Mitte“ ersetzt das Antippen.
 */
import { topModal, useInputIntent, type PromptItem } from '@brett-und-blatt/ui';
import { UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { gleisRueckgabe } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { sound } from '../../lib/sound';
import { CITY_NO_RAIL } from '@brett-und-blatt/fabrik-gelaende/stadtSperre';
import { goodsText } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { Runner } from '../fabrikGelaende/runner';
import { BUILDS, GRADES, MAX_PLANS, MAX_RAILS, RADII, UP_STEP, asRailPlan, pegsOf, planRail, radiusOf, railPlanName, storeNear, trainTravel, warename, type Plan, type Rail, type RailPlan } from './railModel';
import { preview } from './railAim';
import { layPlan, refOf, type RailEarth } from './railEarth';
import { priceOf, type RailGoods } from './railGoods';
import type { RailStore } from './railStore';
import type { GroupRunner } from '../gruppen/groupRunner';
import { CityPlans, CityPrice, plansFull as cityFull } from './CityPlans';
import { Sticker, type ArtName } from '../fabrikGelaende/sticker';
import { FigurBau, type BuildHand } from '../fabrikGelaende/FigurBau';
import { finePointer } from '../fabrikGelaende/buildKey';
import { useBuildKeys } from '../fabrikGelaende/buildKeys';
import { EARTH_LINES, FIGUR_LINES, GOODS_LINES, canEase, ease, panelLine } from './railGuide';
import { MatsCard } from './RailMats';
import './rail.css';

const PAN = 16;

/** `earth`: neben dem Graben; führen dort Arbeiter den Erdbau aus, wird „Bauen“ ein Geländeauftrag. `goods`: Mit Anlieferung kostet das Gleis Material, das Träger bringen. `city`: Hier plant und baut die gemeinsame Stadt. */
export function RailPanel({ runner, store, earth: ground = null, goods = null, city = null }: { runner: Runner; store: RailStore; earth?: RailEarth | null; goods?: RailGoods | null; city?: GroupRunner | null }) {
  const { pegs, chosen, rails, plans, editing, figur, camera, radius, grade, seek } = useSyncExternalStore(store.subscribe, store.get);
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const aim = useSyncExternalStore(store.aim.subscribe, store.aim.get);
  const sight = useSyncExternalStore(store.sight.subscribe, store.sight.get);
  const [ware, setWare] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  useEffect(() => setRefusal(null), [pegs]);
  // Absagen der Stadt kommen erst mit der Reihe zurück; was beim Öffnen schon dastand, gilt nicht dem Gleis.
  const [stale] = useState(runner.message);
  const said = refusal ?? (city && runner.message !== stale ? runner.message?.text : null);
  const earth = ground?.ordering ? ground : null;
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Mit der Figur bekommt kein Knopf den Fokus: Die Leertaste springt dort.
    if (figur) return void (document.activeElement as HTMLElement | null)?.blur();
    store.surface(surface.current);
    root.current?.querySelector<HTMLElement>('[data-haupt]')?.focus({ preventScroll: true });
    return () => store.surface(null);
  }, [store, figur]);
  useInputIntent((intent) => {
    if (figur || intent !== 'menu') return false;
    store.close();
    return true;
  }, 25);
  // Die Tasten der Leiste (`data-taste`) und E fürs Menü; von oben heben und senken E und Q.
  useBuildKeys('.rail-bau.fab-figur', figur);
  // E und Q (mit der Figur Bild auf und ab) heben und senken den gewählten Punkt. Von oben ruht die Welt und braucht die Tasten nicht.
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || topModal() !== (figur ? null : root.current)) return;
      if (!figur && e.code === 'KeyO' && !e.repeat) return store.view(true);
      const step = e.code === (figur ? 'PageUp' : 'KeyE') ? UP_STEP : e.code === (figur ? 'PageDown' : 'KeyQ') ? -UP_STEP : 0;
      if (!step) return;
      const { pegs: now, chosen: at } = store.get();
      const picked = now[at];
      if (!picked) return;
      e.preventDefault();
      store.change(at, { up: picked.up + step });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [store, figur]);

  const old = plans[editing]?.track;
  const plan = planRail(runner.works, pegs, { radius, grade, earth, instead: old });
  const pull = aim ? preview(runner.works, pegs, store.pegAt(aim.x, aim.z), { radius, grade, earth, instead: old, figur }) : null;
  const wares = plan.from ? runner.works.waresAt(plan.from) : [];
  const chosenWare = ware !== null && wares.includes(ware) ? ware : wares[0];
  const full = rails.length >= MAX_RAILS;
  const ready = !full && plan.problems.length === 0 && pegs.length > 1 && !!plan.from && !!plan.to && chosenWare !== undefined;
  const draft = store.shared && !city ? null : asRailPlan(runner.works, plan);
  const plansFull = city ? cityFull(city, plans[editing]) : editing < 0 && plans.length >= MAX_PLANS;
  const priced = goods?.on ? goods : null;
  const travel = ready && plan.survey.line ? trainTravel(plan.survey.line) : null;
  const peg = pegs[chosen];

  const lay = ({ from, to, track }: Plan, load: number, time: { there: number; back: number }, planned: number): void => {
    runner.saveRail(from!, to!, load, time, track, (line) => {
      sound.play('aufbau-band');
      store.add({ track, from: from!, to: to!, line }, planned);
    });
  };
  const others = plans.filter((_, i) => i !== editing);
  const save = (): void => {
    if (!draft) return;
    if (city) return void city.planRail({ from: plan.from!, to: plan.to!, track: draft.track }, plans[editing], store.drafted);
    if (plan.problems[0] === CITY_NO_RAIL) return setRefusal(CITY_NO_RAIL);
    if (earth?.taken(draft.track, others)) return setRefusal(EARTH_LINES.twice);
    if (earth && old && refOf(old) !== refOf(draft.track)) earth.drop(old);
    store.savePlan(draft);
  };
  /** Mit Arbeitern entsteht zuerst der Boden, und Träger bringen das Material; das Gleis folgt, wenn alles fertig ist (`layReady`). */
  const order = (now: RailEarth, saved: RailPlan): void => {
    if (plansFull) return setRefusal('Es sind schon 4 Strecken geplant. Verwirf erst eine.');
    if (now.taken(saved.track, others)) return setRefusal(EARTH_LINES.twice);
    if (now.ordering && now.needed(plan.survey)) {
      const no = now.start(saved.track, old);
      if (no) return setRefusal(no);
    } else if (old && refOf(old) !== refOf(saved.track)) now.drop(old);
    if (ware !== null && chosenWare !== undefined) store.wishes.set(refOf(saved.track), chosenWare);
    store.savePlan(saved);
    priced?.order(saved, plan.survey.cost);
    store.close();
  };
  /** Eine Planung, die schon so in der Stadt liegt, wird gleich gebaut, jede andere erst hineingelegt. */
  const buildInCity = (at: GroupRunner): void => {
    at.planRail({ from: plan.from!, to: plan.to!, track: plan.track }, plans[editing], (ref) => {
      store.drafted();
      setMore(true);
      at.buildPlan(ref, chosenWare!);
    });
  };
  const build = (): void => {
    if (!ready || !travel) return;
    if (city) return buildInCity(city);
    if (ground && draft && (priced || (earth && earth.needed(plan.survey)))) order(ground, draft);
    else lay(plan, chosenWare, travel, editing);
  };
  // Baut die Planung gleich; gibt es etwas zu melden oder zu wählen, öffnet sie sich stattdessen zum Ändern.
  const buildPlan = (index: number): void => {
    const { track } = plans[index]!;
    const drafted = planRail(runner.works, pegsOf(runner.works, track, earth?.shown), { radius: radiusOf(track), earth, instead: track });
    if (ground && priced && (ground.stateOf(track) || drafted.problems.length === 0)) {
      const no = earth && earth.needed(drafted.survey) ? earth.start(track) : null;
      if (no) setRefusal(no);
      else if (!priced.order(plans[index]!, drafted.survey.cost)) setRefusal(EARTH_LINES.store);
      return;
    }
    if (earth && drafted.problems.length === 0 && earth.needed(drafted.survey)) {
      setRefusal(earth.start(track));
      return;
    }
    const loads = drafted.from ? runner.works.waresAt(drafted.from) : [];
    if (!full && drafted.problems.length === 0 && drafted.survey.line && loads.length === 1) {
      lay(drafted, loads[0]!, trainTravel(drafted.survey.line), index);
      return;
    }
    store.editPlan(index);
    setMore(false);
  };

  const eases = canEase(plan, pegs);
  const giveRack = (): void => store.replace(ease(runner.works, pegs, earth?.shown));
  const cannotBuild = !ready || (city !== null && plansFull);
  const next = eases ? 'Zahnrad einbauen' : cannotBuild ? null : 'Gleis bauen';
  const cancel = (): boolean => {
    if (!peg) return false;
    store.removePeg(chosen);
    return true;
  };
  const hand: BuildHand = {
    use: store.tapHere,
    cancel,
    demolish: cancel,
    cycle: (step) => peg && store.change(chosen, { up: peg.up + step * UP_STEP }),
  };
  const prompts = useMemo<readonly PromptItem[]>(() => [
    { key: 'RT', label: 'Punkt setzen' },
    ...(peg ? [{ key: 'LT', label: 'Punkt weg' }, { key: 'LB/RB', label: 'Tiefer/Höher' }] : []),
    ...(next ? [{ key: 'Y', label: next }] : []),
    { key: 'B', label: peg ? 'Zurück' : 'Fertig' },
  ], [peg !== undefined, next]);
  const line = panelLine(runner.works, plan, pegs, seek);
  // Am Finger stehen „Punkt hier setzen“ und „Punkt weg“ groß am Daumen (`FigurBau`).
  const thumbs = figur && !finePointer();
  const notes = (
    <>
      {priced && ready && plan.from && <GoodsNote goods={priced} plan={plan} old={plans[editing]} />}
      {city && ready && <CityPrice runner={city} plan={plan} />}
      {earth && ready && <EarthNote cut={plan.survey.earth.cut} fill={plan.survey.earth.fill} />}
      {editing >= 0 && <span className="ezw-schild">Du änderst Planung {editing + 1}</span>}
      {travel && plan.survey.line && (
        <span className="ezw-schild">{Math.round(plan.survey.line.length / 100)} m Gleis, Fahrt {Math.round((travel.there + 200) / 20)} s</span>
      )}
    </>
  );
  const taste = (key: string): string | undefined => (figur ? key : undefined);

  return (
    <div
      ref={root} className={figur ? 'ezw hill-bau rail-bau fab-figur' : 'ezw hill-bau rail-bau'} role={figur ? 'group' : 'dialog'} aria-modal={figur ? undefined : true} aria-label="Gleise verlegen"
      // Ein angeklickter Knopf behielte den Fokus, und die Leertaste (Springen) drückte ihn wieder.
      onClick={figur ? () => {
        if (!topModal() && !root.current?.hasAttribute('data-maus-frei')) (document.activeElement as HTMLElement | null)?.blur();
      } : undefined}
    >
      <div ref={surface} className="hill-flaeche" data-testid="rail-flaeche" />
      <div className="ezw-oben">
        <button type="button" className="ezw-knopf" data-haupt="" onClick={store.close}>✓ Fertig</button>
        <MatsCard line={(figur && FIGUR_LINES[line]) || line} />
        <button type="button" className="ezw-knopf" data-knopf="ansicht" data-taste="O" onClick={() => store.view(!figur)}>{figur ? 'Von oben' : 'Zur Figur'}</button>
      </div>
      {!figur && <div className="rail-schieben" role="group" aria-label="Ansicht">
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Norden" onClick={() => store.pan(0, -PAN)}>▲</button>
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Westen" onClick={() => store.pan(-PAN, 0)}><span>▲</span></button>
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Osten" onClick={() => store.pan(PAN, 0)}><span>▲</span></button>
        <button type="button" className="ezw-knopf" aria-label="Ansicht nach Süden" onClick={() => store.pan(0, PAN)}><span>▲</span></button>
        <button type="button" className="ezw-knopf" aria-label="Näher" onClick={() => store.zoom(1 / 1.25)}>＋</button>
        <button type="button" className="ezw-knopf" aria-label="Weiter weg" onClick={() => store.zoom(1.25)}>－</button>
        <span className="rail-kreuz" aria-hidden="true">+</span>
      </div>}
      {/* Zum Auswählen unter „Mehr“ gibt die Welt die Maus frei. */}
      <div className="rail-unten" data-maus-frei={figur && more ? '' : undefined}>
        {more && pegs.length > 1 && plan.survey.line && <Profile plan={plan} />}
        {more && peg && (
          <div className="rail-reihe">
            <button type="button" className="ezw-knopf" aria-label="Vorheriger Punkt" disabled={chosen === 0} onClick={() => store.choose(chosen - 1)}>‹</button>
            <span className="ezw-schild">Punkt {chosen + 1}{storeNear(runner.works, peg.x, peg.z) ? ' (Lager)' : ''}: {peg.up > 0 ? '+' : ''}{peg.up.toLocaleString('de-DE')} m</span>
            <button type="button" className="ezw-knopf" aria-label="Nächster Punkt" disabled={chosen === pegs.length - 1} onClick={() => store.choose(chosen + 1)}>›</button>
            <button type="button" className="ezw-knopf" aria-keyshortcuts={figur ? 'PageUp' : 'E'} onClick={() => store.change(chosen, { up: peg.up + UP_STEP })}>Höher</button>
            <button type="button" className="ezw-knopf" aria-keyshortcuts={figur ? 'PageDown' : 'Q'} onClick={() => store.change(chosen, { up: peg.up - UP_STEP })}>Tiefer</button>
            {chosen < pegs.length - 1 && BUILDS.map((b) => (
              <button key={b.id} type="button" className="ezw-knopf" aria-pressed={peg.build === b.id} onClick={() => store.change(chosen, { build: b.id })}>{b.name}</button>
            ))}
            {chosen < pegs.length - 1 && (
              <button type="button" className="ezw-knopf" aria-pressed={peg.rack === true} onClick={() => store.change(chosen, { rack: !peg.rack })}>Zahnstange</button>
            )}
            {pegs.length > 2 && <button type="button" className="ezw-knopf" onClick={store.even}>Gleichmäßig steigen</button>}
          </div>
        )}
        {more && (
          <div className="rail-reihe">
            <div className="rail-reihe" role="group" aria-label="Halbmesser der Bögen">
              <span className="ezw-schild">Bogen</span>
              {RADII.map((r) => (
                <button key={r} type="button" className="ezw-knopf" aria-pressed={radius === r} onClick={() => store.curve(r)}>{r} m</button>
              ))}
            </div>
            <div className="rail-reihe" role="group" aria-label="Größte Steigung">
              <span className="ezw-schild">Steigung höchstens</span>
              {GRADES.map((g) => (
                <button key={g} type="button" className="ezw-knopf" aria-pressed={grade === g} onClick={() => store.steepest(g)}>{g / 10} %</button>
              ))}
            </div>
          </div>
        )}
        {more && rails.map((rail, i) => (
          <div key={i} className="rail-reihe">
            <span className="ezw-schild">Gleis {i + 1}: {runner.works.storeName(rail.from)} → {runner.works.storeName(rail.to)}</span>
            <button type="button" className="ezw-knopf" onClick={() => {
              runner.removeRail(rail, () => store.remove(i));
            }}>Abbauen</button>
            {rail.delivered && <BackNote runner={runner} rail={rail} />}
          </div>
        ))}
        {more && city && <CityPlans runner={city} editing={editing} onEdit={(i) => {
          store.editPlan(i);
          setMore(false);
        }} />}
        {more && !store.shared && plans.map((saved, i) => {
          const state = ground?.stateOf(saved.track);
          const load = goods?.stateOf(saved);
          const done = ground?.ready(saved, goods) === true;
          const waits = done ? ground!.waits(saved) : null;
          const unpaid = !!priced && !load;
          const loads = done && !waits ? runner.works.waresAt(ground!.endsOf(saved)!.from) : [];
          return (
          <div key={i} className="rail-reihe" role="group" aria-label={`Planung ${i + 1}`}>
            <span className="ezw-schild">Planung {i + 1}: {railPlanName(runner.works, saved)}</span>
            <button type="button" className="ezw-knopf" aria-pressed={editing === i} onClick={() => {
              store.editPlan(i);
              setMore(false);
            }}>Ändern</button>
            <button type="button" className="ezw-knopf" onClick={() => {
              ground?.drop(saved.track);
              store.dropPlan(i);
            }}>Verwerfen</button>
            {(unpaid || (!state && !done)) && <button type="button" className="ezw-knopf" disabled={full} onClick={() => buildPlan(i)}>{state && unpaid ? 'Material bestellen' : 'Bauen'}</button>}
            {state && !state.done && <span className="ezw-schild">Boden: {state.level} von {state.points} Stellen fertig</span>}
            {(state?.why ?? waits) && <span className="ezw-schild">{state?.why ?? waits}</span>}
            {load && !load.done && <span className="ezw-schild">{load.goods.map(({ ware, da, braucht }) => `${warename(ware)} ${da} von ${braucht}`).join(' · ')}</span>}
            {load?.why && <span className="ezw-schild">{load.why}</span>}
            {load?.done && !done && <span className="ezw-schild">Material ist da</span>}
            {loads.length > 0 && <span className="ezw-schild">{load ? 'Alles da.' : 'Boden fertig.'} Was soll der Zug fahren?</span>}
            {loads.map((ware) => (
              <button key={ware} type="button" className="ezw-knopf" onClick={() => layPlan(runner, store, ground!, i, ware, goods)}>{warename(ware)}</button>
            ))}
          </div>
          );
        })}
        {said && (
          <div className="rail-reihe">
            <span className="ezw-schild" role="status">{said}</span>
          </div>
        )}
        {full && pegs.length > 1 && (
          <div className="rail-reihe">
            <span className="ezw-schild">Mehr als {MAX_RAILS} Gleise gehen nicht.</span>
          </div>
        )}
        {wares.length > 1 && (
          <div className="rail-reihe" role="group" aria-label="Ware">
            {wares.map((w) => (
              <button key={w} type="button" className="ezw-knopf" aria-pressed={w === chosenWare} onClick={() => setWare(w)}>{warename(w)}</button>
            ))}
          </div>
        )}
        {pull && (
          <div className="rail-reihe">
            <span className="ezw-schild" data-testid="rail-zeiger">{pull.line}</span>
          </div>
        )}
        {figur && (ready || editing >= 0) && <div className="rail-reihe">{notes}</div>}
        <div className={figur ? 'rail-reihe hfa-werkzeuge' : 'rail-reihe'}>
          {!thumbs && <Tool art="graben" label={figur ? 'Punkt hier setzen' : 'Punkt in die Mitte'} taste={taste('1')} disabled={full} onPress={() => (figur ? store.tapHere() : camera && store.tap(camera.x, camera.z))} />}
          {peg && !thumbs && <Tool art="zurueck" label="Punkt weg" taste={taste('2')} onPress={() => store.removePeg(chosen)} />}
          {plan.from && plan.to && plan.from.area !== plan.to.area && rails.length < MAX_RAILS && (
            <Tool art="linien" label={seek === 'busy' ? 'Suche läuft …' : 'Weg vorschlagen'} knopf="vorschlag" taste={taste('3')} onPress={store.suggest} />
          )}
          {eases && <Tool art="wooden-gear" label="Zahnrad einbauen" knopf="zahnrad" taste={taste('4')} onPress={giveRack} />}
          <Tool art="bahn" label="Gleis bauen" knopf="bauen-gleis" taste={taste('5')} main disabled={cannotBuild} onPress={build} />
          {draft && (
            <Tool art="paper" label={plansFull ? 'Planungen voll' : 'Planung speichern'} knopf="planung" taste={taste('6')} disabled={plansFull} onPress={save} />
          )}
          <Tool art="mehr" label="Mehr" knopf="mehr" taste={taste('0')} expanded={more} onPress={() => setMore(!more)} />
          {!figur && notes}
        </div>
      </div>
      {figur && (
        <FigurBau
          hand={hand} aim={sight} onDone={store.close} prompts={prompts} onField={() => setMore(false)}
          pick={() => (eases ? giveRack() : !cannotBuild && build())}
          labels={{ set: 'Punkt hier setzen', cancel: peg ? 'Punkt weg' : null, keys: 'Klick oder F setzt einen Punkt · Rechtsklick nimmt ihn weg · Bild ↑ ↓ höher, tiefer · E Menü · Alt halten: Maus frei' }}
        />
      )}
    </div>
  );
}

function Tool({ art, label, knopf, taste, main, disabled, expanded, onPress }: {
  art: ArtName; label: string; knopf?: string; taste?: string | undefined; main?: boolean; disabled?: boolean; expanded?: boolean; onPress: () => void;
}) {
  return (
    <button type="button" className="hfa-werkzeug" data-knopf={knopf} data-taste={taste} data-haupt={main ? '' : undefined} disabled={disabled} aria-expanded={expanded} onClick={onPress}>
      <Sticker art={art} size={36} />
      {label}
    </button>
  );
}

/** Vor dem Bauen: was das Gleis kostet und was davon noch fehlt. `old`: die Planung, die gerade geändert wird. */
function GoodsNote({ goods, plan, old }: { goods: RailGoods; plan: Plan; old: RailPlan | undefined }) {
  const ordered = old && goods.orderOf(old) !== null;
  if (ordered && refOf(old.track) === refOf(plan.track)) return null;
  const price = goodsText(priceOf(plan.survey.cost));
  const missing = ordered ? GOODS_LINES.back : goods.missing(plan.from!, plan.survey.cost);
  // Ist noch gar nichts da, stünde dieselbe Liste zweimal.
  const nothing = missing?.includes(price) === true;
  return (
    <>
      <span className="ezw-schild">{nothing ? 'Material fehlt noch' : 'Material'}: {price}</span>
      {missing && !nothing && <span className="ezw-schild">{missing}</span>}
    </>
  );
}

/** Vor dem Abbauen: was zurückkommt, und was davon nicht mehr ins Lager passt. */
function BackNote({ runner, rail: { from, delivered } }: { runner: Runner; rail: Rail }) {
  const { lager, baulager } = gleisRueckgabe(runner.works, from, delivered!);
  return (
    <>
      {lager.length > 0 && <span className="ezw-schild">Beim Abbauen zurück ins Lager: {goodsText(lager)}</span>}
      {baulager.length > 0 && <span className="ezw-schild">Passt nicht ins Lager und kommt beim Abbauen ins Baulager: {goodsText(baulager)}</span>}
    </>
  );
}

/** Vor dem Bauen: wie viel Erde bewegt wird, und ob welche fehlt oder übrig bleibt. */
function EarthNote({ cut, fill }: { cut: number; fill: number }) {
  const n = Math.round(Math.abs(cut - fill) / UNITS_PER_WARE);
  if (cut + fill === 0) return null;
  return <span className="ezw-schild">{n === 0 ? 'Die Erde geht genau auf' : cut < fill ? `Es fehlt Erde: ${n} Waren von anderswo` : `Erde übrig: ${n} Waren`}</span>;
}

/** Höhenprofil: braun der Boden, dunkel das Gleis; die Punkte sind die Pflöcke. */
function Profile({ plan }: { plan: Plan }) {
  const { line, ground } = plan.survey;
  const { samples, length } = line!;
  const all = [...ground, ...samples.map((s) => s.y)];
  const [lo, hi] = [Math.min(...all) - 100, Math.max(...all) + 100];
  const x = (s: number): number => (s / length) * 300;
  const y = (cm: number): number => 58 - ((cm - lo) / Math.max(400, hi - lo)) * 56;
  const path = (values: readonly number[]): string => values.map((v, i) => `${i ? 'L' : 'M'}${x(samples[i]!.s).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return (
    <svg className="rail-profil" viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Höhenprofil: Boden und Gleis">
      <path d={`${path(ground)}L300 60L0 60Z`} fill="#8a6b45" />
      <path d={path(samples.map((s) => s.y))} fill="none" stroke="#fff4d8" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
