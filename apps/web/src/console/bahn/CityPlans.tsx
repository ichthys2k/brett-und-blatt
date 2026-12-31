/*
 * Geplante Gleise einer gemeinsamen Stadt im Bedienfeld (B8, Schalter `stadt-gleisplan`): Alle sehen dieselben Planungen und wie weit
 * die Lieferung ist. Gerechnet wird in der gemeinsamen Reihe; hier wird nur abgelesen und abgeschickt.
 */
import { WARES } from '@brett-und-blatt/fabrik';
import { fehltImLager } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { bestellt, geliefert } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import { MAX_CITY_PLANS, MAX_PLANS_EACH, planStores, priceOfTrack, refOf, type CityPlan } from '@brett-und-blatt/fabrik-gelaende/railPlans';
import type { RailPlan } from '@brett-und-blatt/fabrik-gelaende/rails';
import { around, goodsText, lackingGoods } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { useState } from 'react';
import type { GroupRunner } from '../gruppen/groupRunner';
import { GOODS_LINES } from './railGuide';
import { railPlanName, warename, type Plan } from './railModel';

/** Was für diese Planung schon da ist; leer, solange sie nicht gebaut wird. */
export function loadOf({ fuhrwerk }: Works, { work }: CityPlan): string {
  if (!fuhrwerk || !work) return '';
  const [there, all] = [geliefert(fuhrwerk, work.order), bestellt(fuhrwerk, work.order)];
  return WARES.flatMap(({ key, name }) => (all[key] ? [`${name} ${there[key] ?? 0} von ${all[key]}`] : [])).join(' · ');
}

/** Passt noch eine Planung dazu? `instead`: die, die gerade geändert wird. */
export function plansFull(runner: GroupRunner, instead?: RailPlan): boolean {
  const others = runner.works.plans.filter((plan) => plan !== instead);
  const own = runner.purse?.mine ? others.filter((plan) => runner.isOwnPlan(plan)).length : 0;
  return others.length >= MAX_CITY_PLANS || own >= MAX_PLANS_EACH;
}

/** Was Mats zu den eigenen Gleisen sagt, die gerade gebaut werden; `null`: nichts. */
export function cityLine(runner: GroupRunner): string | null {
  const { works } = runner;
  const open = works.plans.filter((plan) => plan.work && runner.isOwnPlan(plan));
  if (open.length === 0 || !works.fuhrwerk) return null;
  return open.some((plan) => fehltImLager(works, plan.work!.order)) ? GOODS_LINES.missing : GOODS_LINES.working;
}

/** Vor dem Bauen: was es kostet und was davon noch fehlt. Abgerechnet wird, was der Server vermisst. */
export function CityPrice({ runner, plan }: { runner: GroupRunner; plan: Plan }) {
  const hill = runner.works.hills[plan.from!.area]!;
  const price = priceOfTrack(plan.survey.cost);
  const missing = runner.purse && lackingGoods(hill.site, runner.purse, price, around(runner.works, hill.area));
  return (
    <>
      <span className="ezw-schild">Material: {goodsText(price)}</span>
      {missing && <span className="ezw-schild">{missing}</span>}
    </>
  );
}

export function CityPlans({ runner, editing, onEdit }: { runner: GroupRunner; editing: number; onEdit: (index: number) => void }) {
  /** Planung, für die gerade nach der Ware gefragt wird. */
  const [asked, setAsked] = useState<string | null>(null);
  const { works } = runner;
  return works.plans.map((plan, i) => {
    const ref = refOf(plan);
    const ends = planStores(works, plan);
    const wares = ends ? works.waresAt(ends.from) : [];
    const why = plan.work ? (ends ? fehltImLager(works, plan.work.order) : 'An einem Ende fehlt das Lager.') : null;
    return (
      <div key={ref} className="rail-reihe" role="group" aria-label={`Planung ${i + 1}`}>
        <span className="ezw-schild">Planung {i + 1}: {railPlanName(works, plan)}</span>
        {runner.isOwnPlan(plan) && (
          <>
            <button type="button" className="ezw-knopf" aria-pressed={editing === i} onClick={() => onEdit(i)}>Ändern</button>
            <button type="button" className="ezw-knopf" onClick={() => runner.dropPlan(ref)}>Verwerfen</button>
            {!plan.work && <button type="button" className="ezw-knopf" disabled={wares.length === 0} onClick={() => (wares.length === 1 ? runner.buildPlan(ref, wares[0]!) : setAsked(ref))}>Bauen</button>}
          </>
        )}
        {plan.work && <span className="ezw-schild">{loadOf(works, plan)}</span>}
        {why && <span className="ezw-schild">{why}</span>}
        {!plan.work && ends && wares.length === 0 && <span className="ezw-schild">Im Lager am Anfang gibt es keine Ware.</span>}
        {asked === ref && !plan.work && <span className="ezw-schild">Was soll der Zug fahren?</span>}
        {asked === ref && !plan.work && wares.map((ware) => (
          <button key={ware} type="button" className="ezw-knopf" onClick={() => {
            setAsked(null);
            runner.buildPlan(ref, ware);
          }}>{warename(ware)}</button>
        ))}
      </div>
    );
  });
}
