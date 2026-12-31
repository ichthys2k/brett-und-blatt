/**
 * Gelände planen (#2577, Paket G4): Zwei Ecken dort setzen, wo die Figur steht, Form und Höhe wählen und in Auftrag geben;
 * darunter die laufenden Aufträge. Alles geht über gewöhnliche Knöpfe und Fenster, also mit Finger, Maus und Controller.
 */
import { CELL_M, orderProgress } from '@brett-und-blatt/gelaende';
import { PLAN_STEP, planTargets, type DigWork, type GridSpot, type PlanKind } from '@brett-und-blatt/graben';
import { KnsActionRow, KnsButton, KnsChoiceRow, KnsDialog, KnsInfoRow, KnsSection, KnsStepperRow } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { inWares, marksOf, reasonText, type PlanMark } from './planMarks';
import { useChanges } from './useAnliegen';

const KINDS: readonly { value: PlanKind; label: string }[] = [
  { value: 'flat', label: 'Ebene' },
  { value: 'ramp', label: 'Rampe' },
  { value: 'dump', label: 'Kippe' },
];
const PRIOS = [
  { value: '0', label: 'später' },
  { value: '1', label: 'normal' },
  { value: '2', label: 'zuerst' },
] as const;
const HINTS: Record<PlanKind, string> = {
  flat: 'Alles auf eine Höhe, gemessen an der ersten Ecke.',
  ramp: 'Von der ersten Ecke schräg zur zweiten.',
  dump: 'Nur aufschütten, höchstens bis zu dieser Höhe.',
};

export interface Planning {
  open: boolean;
  /** Eine Ecke ist gesetzt: Die Karte am Rand führt weiter. */
  started: boolean;
  marks: readonly PlanMark[];
  show(): void;
  hide(): void;
  card: React.ReactNode;
  window: React.ReactNode;
}

/** `feet`: wo die Figur gerade steht (Meter). Ohne `work` geschieht nichts. */
export function usePlanning(work: DigWork | undefined, feet: () => { x: number; z: number }): Planning {
  const [open, setOpen] = useState(false);
  const [a, setA] = useState<GridSpot | null>(null);
  const [b, setB] = useState<GridSpot | null>(null);
  const [kind, setKind] = useState<PlanKind>('flat');
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const changes = useChanges(work);

  const here = (): GridSpot => {
    const { x, z } = feet();
    return { i: Math.round(x / CELL_M), j: Math.round(z / CELL_M) };
  };
  const reset = () => {
    setA(null);
    setB(null);
    setStep(0);
    setFailed(false);
  };

  const preview = useMemo(() => {
    if (!work || !a || !b) return null;
    const targets = planTargets(work, { kind, a, b, step });
    if (!targets) return { targets: [], issues: [{ kind: 'too-many-points' } as const], cut: 0, fill: 0 };
    let cut = 0;
    let fill = 0;
    for (const { i, j, cm } of targets) {
      const over = work.cm(i, j) - cm;
      if (over > 0) cut += over;
      else fill -= over;
    }
    return { targets, issues: work.orderIssues(targets), cut, fill };
  }, [work, a, b, kind, step, changes]);

  const marks = useMemo(() => {
    if (!work) return [];
    const running = work.orders.flatMap((o) => marksOf(work, o.targets));
    return preview ? [...running, ...marksOf(work, preview.targets, preview.issues)] : running;
  }, [work, preview, changes]);

  const why = preview && (reasonText(preview.issues) ?? (preview.cut + preview.fill === 0 ? 'Hier gibt es nichts zu tun. Wähle eine andere Höhe.' : null));
  const second = () => {
    setB(here());
    setFailed(false);
    setOpen(true);
  };
  const give = () => {
    if (work?.givePlan({ kind, a: a!, b: b!, step })) {
      reset();
      return;
    }
    setFailed(true);
  };

  const card = !work || !a || open ? null : (
    <button type="button" className="mutschelbach-mats" onClick={b ? () => setOpen(true) : second}>
      {b ? 'Auftrag prüfen' : 'Zweite Ecke hier'}
    </button>
  );

  const window = !work || !open ? null : (
    <KnsDialog
      title="Gelände planen"
      onClose={() => setOpen(false)}
      actions={
        <>
          {!a && <KnsButton variant="primary" onClick={() => { setA(here()); setOpen(false); }}>Erste Ecke hier</KnsButton>}
          {a && !b && <KnsButton variant="primary" onClick={second}>Zweite Ecke hier</KnsButton>}
          {preview && <KnsButton variant="primary" disabled={why !== null} onClick={give}>In Auftrag geben</KnsButton>}
          {a && <KnsButton onClick={reset}>Von vorn</KnsButton>}
          <KnsButton onClick={() => setOpen(false)}>Zurück</KnsButton>
        </>
      }
    >
      {!a && <p>Stell dich an eine Ecke der Fläche.</p>}
      {a && !b && <p>Lauf zur gegenüberliegenden Ecke.</p>}
      {preview && (
        <>
          <KnsChoiceRow label="Form" hint={HINTS[kind]} value={kind} choices={KINDS} onChange={setKind} />
          <KnsStepperRow label="Höhe" value={step} min={-20} max={20} onChange={setStep} format={(n) => `${n > 0 ? '+' : ''}${((n * PLAN_STEP) / 100).toLocaleString('de-DE')} m`} />
          <KnsInfoRow label="Abtragen" value={inWares(preview.cut)} />
          <KnsInfoRow label="Aufschütten" value={inWares(preview.fill)} />
          {(why || failed) && <p role="status">{why ?? 'Hier geht das gerade nicht.'}</p>}
        </>
      )}
      {work.orders.length > 0 && (
        <KnsSection title="Aufträge">
          {work.orders.map((order, n) => {
            const left = orderProgress(order, work);
            const state = left.done ? 'fertig' : order.paused ? 'pausiert' : `noch ${inWares(left.cutLeft + left.fillLeft)}`;
            const mine = work.mayChangeOrder(order);
            return (
              <div key={order.id}>
                <KnsActionRow label={`Auftrag ${n + 1}${order.origin === 'rail' ? ' (Gleis)' : ''}`} hint={state} action={order.paused ? 'Weiter' : 'Pause'} disabled={left.done || !mine} onAction={() => work.changeOrder(order.id, { paused: !order.paused })} />
                {mine && <KnsChoiceRow label="Vorrang" value={`${order.prio}`} choices={PRIOS} onChange={(prio) => work.changeOrder(order.id, { prio: Number(prio) as 0 | 1 | 2 })} />}
                {mine && !work.mayCancelOrder(order) && <KnsInfoRow label="Abbrechen geht nicht" value="Hier liegt dein Gleis. Bau es erst ab." />}
                {mine && work.mayCancelOrder(order) && <KnsActionRow label="Auftrag abbrechen" hint="Der Boden bleibt, wie er ist." action="Abbrechen" onAction={() => work.cancelOrder(order.id)} />}
              </div>
            );
          })}
        </KnsSection>
      )}
    </KnsDialog>
  );

  return { open, started: a !== null, marks, show: () => setOpen(true), hide: () => setOpen(false), card, window };
}
