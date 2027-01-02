/**
 * Gelände planen (#2577, Paket G4): Zwei Ecken dort setzen, wo die Figur steht, Form und Höhe wählen und in Auftrag geben;
 * darunter die laufenden Aufträge. Alles geht über gewöhnliche Knöpfe und Fenster, also mit Finger, Maus und Controller.
 */
import { CELL_M, orderProgress, type TerrainOrder, MATERIALS } from '@brett-und-blatt/gelaende';
import { PLAN_STEP, planTargets, plannedCm, type DigWork, type GridSpot, type PlanKind, type DumpOnly } from '@brett-und-blatt/graben';
import { KnsActionRow, KnsButton, KnsChoiceRow, KnsDialog, KnsInfoRow, KnsSection, KnsStepperRow } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { inWares, marksOf, reasonText, type PlanMark } from './planMarks';
import { useChanges } from './useAnliegen';

const KINDS: readonly { value: PlanKind; label: string }[] = [
  { value: 'flat', label: 'Ebene' },
  { value: 'ramp', label: 'Rampe' },
  { value: 'dig', label: 'Abtragen' },
  { value: 'dump', label: 'Kippe' },
];
const ONLY: readonly { value: DumpOnly | 'all'; label: string }[] = [
  { value: 'all', label: 'Alles' },
  { value: 'soil', label: 'Erde' },
  { value: 'clay', label: 'Lehm' },
  { value: 'sand', label: 'Sand' },
  { value: 'lime', label: 'Kalk' },
];
const WORKERS = [
  { value: '0', label: 'Alle' },
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '4', label: '4' },
];
const PRIOS = [
  { value: '0', label: 'später' },
  { value: '1', label: 'normal' },
  { value: '2', label: 'zuerst' },
] as const;
const HINTS: Record<PlanKind, string> = {
  flat: 'Alles auf eine Höhe, gemessen an der ersten Ecke.',
  ramp: 'Von der ersten Ecke schräg zur zweiten.',
  dig: 'Nur abtragen, hinunter bis auf diese Höhe.',
  dump: 'Nur aufschütten, höchstens bis zu dieser Höhe.',
};
/** So weit über oder unter dem Boden der Ecke lässt sich die Höhe wählen, in halben Metern. */
const RANGE = 20;
const metres = (m: number): string => `${m.toLocaleString('de-DE', { maximumFractionDigits: 1 })} m`;

export interface Planning {
  open: boolean;
  /** Ist die Fläche gerade auf dem Boden zu zeigen? Dann gräbt ein Tippen nicht. `tapped`: gewählt, sonst nur darübergefahren. */
  pick: ((x: number, z: number, tapped: boolean) => void) | undefined;
  /** Eine Ecke ist gesetzt: Die Karte am Rand führt weiter. */
  started: boolean;
  marks: readonly PlanMark[];
  show(): void;
  hide(): void;
  card: React.ReactNode;
  window: React.ReactNode;
}

/** Die erlaubten Stoffe einer Kippe, zum Lesen. */
const wanted = ({ dumpMaterials }: TerrainOrder): string => MATERIALS.filter((m) => dumpMaterials.includes(m.id)).map((m) => m.name).join(', ');

/** Warum an einem Auftrag gerade niemand weiterkommt, oder was noch fehlt. */
function stateText(work: DigWork, order: TerrainOrder, helpers: Helpers): string {
  const left = orderProgress(order, work);
  if (left.done) return 'fertig';
  if (order.paused) return 'pausiert';
  const rest = `noch ${inWares(left.cutLeft + left.fillLeft)}`;
  const reach = order.targets.map(({ i, j }) => helpers?.(i, j) ?? null);
  // In der gemeinsamen Stadt packen ihre eigenen Arbeiter an (`LiveDigWork.crew`). Dort darf zwischen den Takten nichts am
  // Stand gerechnet werden, sonst rechnen Gerät und Server verschieden: deshalb nur nachsehen (`peekOrderState`).
  const city = reach[0] === null && 'crew' in work && 'orderRule' in work && work.orderRule !== 'none';
  if (!city && reach[0] === null) return `${rest}. Hier helfen keine Arbeiter.`;
  if (!city && !reach.includes(true)) return `${rest}. Zu weit weg: Die Arbeiter gehen nur etwa 128 Meter vom Bauplatz.`;
  switch (city ? work.peekOrderState(order.id) : work.orderState(order.id)) {
    case 'no-destination':
      return `${rest}. Wohin damit? Gib eine Kippe in Auftrag${city ? '' : ' oder baue ein Lagerhaus (Erde nimmt es nicht)'}.`;
    case 'no-material':
      return order.dumpMaterials.length > 0
        ? `${rest}. Es fehlt, was auf diese Kippe darf (${wanted(order)}). Gib dazu ein Abtragen in Auftrag.`
        : `${rest}. Es fehlt Erde. Gib dazu ein Abtragen in Auftrag.`;
    case 'blocked':
      return `${rest}. Der Rest liegt unter etwas, das bleiben muss, oder braucht eine bessere Hacke.`;
    default: {
      if (!city) {
        const n = helpers?.dran?.(order.id) ?? 0;
        return `${rest}. ${n === 0 ? 'Die Arbeiter kommen noch.' : n === 1 ? 'Ein Arbeiter ist dran.' : `${n} Arbeiter sind dran.`}`;
      }
      const busy = (work.crew as readonly { order: string }[]).some((c) => c.order === order.id);
      return `${rest}. ${busy ? 'Die Arbeiter der Stadt sind dran.' : 'Die Arbeiter der Stadt kommen noch.'}`;
    }
  }
}

/** Die Arbeiter der eigenen Fabrik: ob einer an den Punkt kommt, und wie viele gerade an einem Auftrag sind. */
type Helpers = (((i: number, j: number) => boolean | null) & { dran?: (order: string) => number }) | undefined;

/** `feet`: wo die Figur gerade steht (Meter). Ohne `work` geschieht nichts. */
export function usePlanning(work: DigWork | undefined, feet: () => { x: number; z: number }, helpers?: Helpers): Planning {
  const [open, setOpen] = useState(false);
  const [a, setA] = useState<GridSpot | null>(null);
  const [b, setB] = useState<GridSpot | null>(null);
  const [kind, setKind] = useState<PlanKind>('flat');
  /** Feste Zielhöhe in halben Metern; `null` = so hoch wie der Boden an der Bezugsecke. */
  const [level, setLevel] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [only, setOnly] = useState<DumpOnly | 'all'>('all');
  const [picking, setPicking] = useState(false);
  /** Worüber Maus oder Zielkreuz gerade stehen, als zweite Ecke zur Probe. */
  const [over, setOver] = useState<GridSpot | null>(null);
  const changes = useChanges(work);

  const here = (): GridSpot => {
    const { x, z } = feet();
    return { i: Math.round(x / CELL_M), j: Math.round(z / CELL_M) };
  };
  const reset = () => {
    setA(null);
    setB(null);
    setLevel(null);
    setOnly('all');
    setFailed(false);
    setPicking(false);
    setOver(null);
  };

  const end = b ?? (picking && a ? over : null);
  // Bei der Rampe gilt die Höhe an der zweiten Ecke.
  const corner = kind === 'ramp' ? end : a;
  // Liegt die Ecke auf einem Auftrag, schließt die neue Fläche an dessen Höhe an.
  const joins = work && corner ? plannedCm(work, corner) : undefined;
  const ground = work && corner ? (joins ?? work.cm(corner.i, corner.j)) : 0;
  const base = Math.round(ground / PLAN_STEP);
  const height = level ?? base;

  const preview = useMemo(() => {
    if (!work || !a || !end) return null;
    const targets = planTargets(work, { kind, a, b: end, step: 0, level: height });
    if (!targets) return { targets: [], issues: [{ kind: 'too-many-points' } as const], cut: 0, fill: 0 };
    let cut = 0;
    let fill = 0;
    for (const { i, j, cm } of targets) {
      const over = work.cm(i, j) - cm;
      if (over > 0) cut += over;
      else fill -= over;
    }
    return { targets, issues: work.orderIssues(targets), cut, fill };
  }, [work, a, end?.i, end?.j, kind, height, changes]);

  const marks = useMemo(() => {
    if (!work) return [];
    const running = work.orders.flatMap((o) => marksOf(work, o.targets));
    // Die erste Ecke bleibt sichtbar, bis es eine Fläche gibt.
    const first: PlanMark[] = a && !preview ? [{ x: a.i * CELL_M, y: work.cm(a.i, a.j) / 100 + 0.2, z: a.j * CELL_M, kind: 'cut' }] : [];
    return preview ? [...running, ...marksOf(work, preview.targets, preview.issues)] : [...running, ...first];
  }, [work, a, preview, changes]);

  const why = preview && (reasonText(preview.issues) ?? (preview.cut + preview.fill === 0 ? 'Hier gibt es nichts zu tun. Wähle eine andere Höhe.' : null));
  const second = (spot: GridSpot = here()) => {
    setB(spot);
    setFailed(false);
    setPicking(false);
    setOpen(true);
  };
  const point = () => {
    setPicking(true);
    setOpen(false);
  };
  const pick = (x: number, z: number, tapped: boolean) => {
    const spot = { i: Math.round(x / CELL_M), j: Math.round(z / CELL_M) };
    if (!tapped) setOver((old) => (old && old.i === spot.i && old.j === spot.j ? old : spot));
    else if (a) second(spot);
    else setA(spot);
  };
  const give = () => {
    if (work?.givePlan({ kind, a: a!, b: b!, step: 0, level: height, ...(kind === 'dump' && only !== 'all' ? { only } : {}) })) {
      reset();
      return;
    }
    setFailed(true);
  };

  const card = !work || open || (!a && !picking) ? null : (
    <button type="button" className="mutschelbach-mats" onClick={picking ? () => { setPicking(false); setOpen(true); } : b ? () => setOpen(true) : () => second()}>
      {picking ? `${a ? 'Zweite' : 'Erste'} Ecke antippen ✕` : b ? 'Auftrag prüfen' : 'Zweite Ecke hier'}
    </button>
  );

  const window = !work || !open ? null : (
    <KnsDialog
      title="Gelände planen"
      className="mutschelbach-planen"
      onClose={() => setOpen(false)}
      actions={
        <>
          {!b && <KnsButton variant="primary" onClick={point}>Auf dem Boden zeigen</KnsButton>}
          {!a && <KnsButton onClick={() => { setA(here()); setOpen(false); }}>Erste Ecke hier</KnsButton>}
          {a && !b && <KnsButton onClick={() => second()}>Zweite Ecke hier</KnsButton>}
          {preview && <KnsButton variant="primary" disabled={why !== null} onClick={give}>In Auftrag geben</KnsButton>}
          {a && <KnsButton onClick={reset}>Von vorn</KnsButton>}
          <KnsButton onClick={() => setOpen(false)}>Zurück</KnsButton>
        </>
      }
    >
      {!a && <p>Tippe zwei gegenüberliegende Ecken auf dem Boden an, oder stell dich nacheinander dorthin.</p>}
      {a && !b && <p>Jetzt die gegenüberliegende Ecke.</p>}
      {preview && (
        <>
          <KnsChoiceRow label="Form" hint={HINTS[kind]} value={kind} choices={KINDS} onChange={setKind} />
          <KnsStepperRow label="Zielhöhe" hint={`${joins === undefined ? 'Boden' : 'Auftrag'} an der ${kind === 'ramp' ? 'zweiten' : 'ersten'} Ecke: ${metres(ground / 100)}`} value={height} min={Math.min(base - RANGE, height)} max={Math.max(base + RANGE, height)} onChange={setLevel} format={(n) => metres((n * PLAN_STEP) / 100)} />
          {kind === 'dump' && <KnsChoiceRow label="Was darf darauf?" value={only} choices={ONLY} onChange={setOnly} />}
          <KnsInfoRow label="Abtragen" value={inWares(preview.cut)} />
          <KnsInfoRow label="Aufschütten" value={inWares(preview.fill)} />
          {(why || failed) && <p role="status">{why ?? 'Hier geht das gerade nicht.'}</p>}
        </>
      )}
      {work.orders.length > 0 && (
        <KnsSection title="Aufträge">
          {work.orders.map((order, n) => {
            const left = orderProgress(order, work);
            const state = stateText(work, order, helpers);
            const mine = work.mayChangeOrder(order);
            return (
              <div key={order.id}>
                <KnsActionRow label={`Auftrag ${n + 1}${order.origin === 'rail' ? ' (Gleis)' : ''}`} hint={state} action={order.paused ? 'Weiter' : 'Pause'} disabled={left.done || !mine} onAction={() => work.changeOrder(order.id, { paused: !order.paused })} />
                {mine && <KnsChoiceRow label="Vorrang" value={`${order.prio}`} choices={PRIOS} onChange={(prio) => work.changeOrder(order.id, { prio: Number(prio) as 0 | 1 | 2 })} />}
                {mine && !left.done && <KnsChoiceRow label="Arbeiter" hint="So viele höchstens zugleich." value={`${order.workers ?? 0}`} choices={WORKERS} onChange={(n) => work.changeOrder(order.id, { workers: Number(n) })} />}
                {mine && !work.mayCancelOrder(order) && <KnsInfoRow label="Abbrechen geht nicht" value="Hier liegt dein Gleis. Bau es erst ab." />}
                {mine && work.mayCancelOrder(order) && <KnsActionRow label="Auftrag abbrechen" hint="Der Boden bleibt, wie er ist." action="Abbrechen" onAction={() => work.cancelOrder(order.id)} />}
              </div>
            );
          })}
        </KnsSection>
      )}
    </KnsDialog>
  );

  return { open, pick: picking && !open ? pick : undefined, started: a !== null || picking, marks, show: () => setOpen(true), hide: () => setOpen(false), card, window };
}
