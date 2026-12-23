import { lazy, Suspense } from 'react';
import { registerAnswerTool } from './registry';
import type { AnswerToolProps } from './types';
import type { TilesProps } from './kacheln/Tiles';
import type { RewriteProps } from './umformen/Rewrite';
import type { CashierProps } from './kasse/Cashier';
import type { LineProps } from './gerade/Line';
import type { ParabolaProps } from './parabel/Parabola';
import type { MalkreuzProps } from './malkreuz/Malkreuz';
import type { ScaleProps } from './waage/Scale';
import type { NumberLineProps } from './zahlenstrahl/NumberLine';
import type { PlaceValueProps } from './stellenwert/PlaceValue';
import type { WrittenCalcProps } from './written/WrittenCalc';
import type { ZonePickerProps } from './zone/ZonePicker';
import type { PianoKeysProps } from './taste/PianoKeys';
import type { SentenceToolProps } from './satz/SentenceTool';
import type { EquationProps } from './gleichung/Equation';
import type { FormTableToolProps } from './formen/FormTableTool';
import type { OrderToolProps } from './reihenfolge/OrderTool';

/*
 * Anmeldung der mitgelieferten Werkzeuge (#1776): „Schriftlich rechnen“ wird erst geladen, wenn eine Aufgabe es braucht (das Raster, die
 * Schritte und ihre Texte stecken sonst im Hauptpaket). Der Schlüssel setzt die Oberfläche bei jeder neuen Aufgabe zurück.
 */

const WrittenCalcInner = lazy(() => import('./written/WrittenCalc').then((m) => ({ default: m.WrittenCalc })));

/** „Schriftlich rechnen“, nachgeladen; mit Modus (`mode`) für Schauseiten und Einstellungen. */
export function WrittenCalcLazy(props: WrittenCalcProps) {
  return (
    <Suspense fallback={<div className="bub-wcalc-loading" role="status">Rechenblatt wird geladen …</div>}>
      <WrittenCalcInner key={`${props.spec}|${props.settings?.subtractionMethod ?? ''}|${props.mode ?? 'guided'}`} {...props} />
    </Suspense>
  );
}

registerAnswerTool('schriftlich', (props: AnswerToolProps) => <WrittenCalcLazy {...props} />);

const PlaceValueInner = lazy(() => import('./stellenwert/PlaceValue').then((m) => ({ default: m.PlaceValue })));

/** „Stellenwert-Material“ (#1778), nachgeladen. */
export function PlaceValueLazy(props: PlaceValueProps) {
  return (
    <Suspense fallback={<div className="bub-pv-loading" role="status">Stellenwerttafel wird geladen …</div>}>
      <PlaceValueInner key={props.spec} {...props} />
    </Suspense>
  );
}

const NumberLineInner = lazy(() => import('./zahlenstrahl/NumberLine').then((m) => ({ default: m.NumberLine })));

/** „Zahlenstrahl“ (#1778), nachgeladen. */
export function NumberLineLazy(props: NumberLineProps) {
  return (
    <Suspense fallback={<div className="bub-nl-loading" role="status">Zahlenstrahl wird geladen …</div>}>
      <NumberLineInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('stellenwert', (props: AnswerToolProps) => <PlaceValueLazy {...props} />);
registerAnswerTool('zahlenstrahl', (props: AnswerToolProps) => <NumberLineLazy {...props} />);

const MalkreuzInner = lazy(() => import('./malkreuz/Malkreuz').then((m) => ({ default: m.Malkreuz })));

/** „Malkreuz“ (#1779), nachgeladen. */
export function MalkreuzLazy(props: MalkreuzProps) {
  return (
    <Suspense fallback={<div className="bub-mk-loading" role="status">Malkreuz wird geladen …</div>}>
      <MalkreuzInner key={props.spec} {...props} />
    </Suspense>
  );
}

const ScaleInner = lazy(() => import('./waage/Scale').then((m) => ({ default: m.Scale })));

/** „Waage“ (#1779), nachgeladen. */
export function ScaleLazy(props: ScaleProps) {
  return (
    <Suspense fallback={<div className="bub-wg-loading" role="status">Waage wird geladen …</div>}>
      <ScaleInner key={props.spec} {...props} />
    </Suspense>
  );
}

const LineInner = lazy(() => import('./gerade/Line').then((m) => ({ default: m.Line })));

/** „Gerade zeichnen“ (#1779), nachgeladen. */
export function LineLazy(props: LineProps) {
  return (
    <Suspense fallback={<div className="bub-gz-loading" role="status">Koordinatengitter wird geladen …</div>}>
      <LineInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('malkreuz', (props: AnswerToolProps) => <MalkreuzLazy {...props} />);
registerAnswerTool('waage', (props: AnswerToolProps) => <ScaleLazy {...props} />);
registerAnswerTool('gerade', (props: AnswerToolProps) => <LineLazy {...props} />);

const ParabolaInner = lazy(() => import('./parabel/Parabola').then((m) => ({ default: m.Parabola })));

/** „Parabel zeichnen“ (#1902), nachgeladen. */
export function ParabolaLazy(props: ParabolaProps) {
  return (
    <Suspense fallback={<div className="bub-gz-loading" role="status">Koordinatengitter wird geladen …</div>}>
      <ParabolaInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('parabel', (props: AnswerToolProps) => <ParabolaLazy {...props} />);
registerAnswerTool('betrag', (props: AnswerToolProps) => <ParabolaLazy {...props} />);
registerAnswerTool('wurzel', (props: AnswerToolProps) => <ParabolaLazy {...props} />);

const CashierInner = lazy(() => import('./kasse/Cashier').then((m) => ({ default: m.Cashier })));

/** „Kasse“ (#1769), nachgeladen. */
export function CashierLazy(props: CashierProps) {
  return (
    <Suspense fallback={<div className="bub-ks-loading" role="status">Kasse wird geladen …</div>}>
      <CashierInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('kasse', (props: AnswerToolProps) => <CashierLazy {...props} />);

const TilesInner = lazy(() => import('./kacheln/Tiles').then((m) => ({ default: m.Tiles })));

/** „Algebra-Kacheln“ (#1972), nachgeladen. */
export function TilesLazy(props: TilesProps) {
  return (
    <Suspense fallback={<div className="bub-ak-loading" role="status">Kacheln werden geladen …</div>}>
      <TilesInner key={props.spec} {...props} />
    </Suspense>
  );
}

const RewriteInner = lazy(() => import('./umformen/Rewrite').then((m) => ({ default: m.Rewrite })));

/** „Termumformen“ (#1972), nachgeladen. */
export function RewriteLazy(props: RewriteProps) {
  return (
    <Suspense fallback={<div className="bub-um-loading" role="status">Rechenblatt wird geladen …</div>}>
      <RewriteInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('kacheln', (props: AnswerToolProps) => <TilesLazy {...props} />);
registerAnswerTool('umformen', (props: AnswerToolProps) => <RewriteLazy {...props} />);

const ZonePickerInner = lazy(() => import('./zone/ZonePicker').then((m) => ({ default: m.ZonePicker })));

/** „Bildzonen antippen“ (#2012), nachgeladen. */
export function ZonePickerLazy(props: ZonePickerProps) {
  return (
    <Suspense fallback={<div className="bub-zp-loading" role="status">Bild wird geladen …</div>}>
      <ZonePickerInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('zone', (props: AnswerToolProps) => <ZonePickerLazy {...props} />);

const SentenceToolInner = lazy(() => import('./satz/SentenceTool').then((m) => ({ default: m.SentenceTool })));

/** „Im Satz markieren“ (#2006), nachgeladen. */
export function SentenceToolLazy(props: SentenceToolProps) {
  return (
    <Suspense fallback={<div className="bub-sz-loading" role="status">Satz wird geladen …</div>}>
      <SentenceToolInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('satz', (props: AnswerToolProps) => <SentenceToolLazy {...props} />);

const EquationInner = lazy(() => import('./gleichung/Equation').then((m) => ({ default: m.Equation })));

/** „Reaktionsgleichung ausgleichen“ (#2006), nachgeladen. */
export function EquationLazy(props: EquationProps) {
  return (
    <Suspense fallback={<div className="bub-rg-loading" role="status">Gleichung wird geladen …</div>}>
      <EquationInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('gleichung', (props: AnswerToolProps) => <EquationLazy {...props} />);

const PianoKeysInner = lazy(() => import('./taste/PianoKeys').then((m) => ({ default: m.PianoKeys })));

/** „Taste antippen“ (#2006), nachgeladen. */
export function PianoKeysLazy(props: PianoKeysProps) {
  return (
    <Suspense fallback={<div className="bub-kt-loading" role="status">Klaviatur wird geladen …</div>}>
      <PianoKeysInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('taste', (props: AnswerToolProps) => <PianoKeysLazy {...props} />);

const FormTableToolInner = lazy(() => import('./formen/FormTableTool').then((m) => ({ default: m.FormTableTool })));

/** „Formentabelle ausfüllen“ (#2216), nachgeladen. */
export function FormTableToolLazy(props: FormTableToolProps) {
  return (
    <Suspense fallback={<div className="bub-ft-loading" role="status">Tabelle wird geladen …</div>}>
      <FormTableToolInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('formen', (props: AnswerToolProps) => <FormTableToolLazy {...props} />);

const OrderToolInner = lazy(() => import('./reihenfolge/OrderTool').then((m) => ({ default: m.OrderTool })));

/** „Reihenfolge legen“ (#2297), nachgeladen. */
export function OrderToolLazy(props: OrderToolProps) {
  return (
    <Suspense fallback={<div className="bub-ord-loading" role="status">Teile werden geladen …</div>}>
      <OrderToolInner key={props.spec} {...props} />
    </Suspense>
  );
}

registerAnswerTool('reihenfolge', (props: AnswerToolProps) => <OrderToolLazy {...props} />);
