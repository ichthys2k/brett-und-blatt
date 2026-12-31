/** Aus Sollpunkten wird, was im Bild und im Fenster steht. */
import { RAIL_KEEPS } from '@brett-und-blatt/graben';
import { CELL_M, ORDER_TOLERANCE, UNITS_PER_WARE, type HeightField, type OrderIssue, type OrderPoint } from '@brett-und-blatt/gelaende';

export interface PlanMark {
  x: number;
  y: number;
  z: number;
  kind: 'cut' | 'fill' | 'blocked';
}

/** Was noch zu tun ist: je Punkt eine Marke, über dem Boden oder auf der Sollhöhe, je nachdem, was höher liegt. */
export function marksOf(field: HeightField, targets: readonly OrderPoint[], issues: readonly OrderIssue[] = []): PlanMark[] {
  const bad = new Set(issues.flatMap((issue) => ('i' in issue ? [`${issue.i},${issue.j}`] : [])));
  return targets.flatMap(({ i, j, cm }): PlanMark[] => {
    const ground = field.cm(i, j);
    const blocked = bad.has(`${i},${j}`);
    if (!blocked && Math.abs(ground - cm) <= ORDER_TOLERANCE) return [];
    return [{ x: i * CELL_M, y: Math.max(ground, cm) / 100 + 0.12, z: j * CELL_M, kind: blocked ? 'blocked' : ground > cm ? 'cut' : 'fill' }];
  });
}

/** „3 Waren“: ganze Waren, aufgerundet. */
export function inWares(units: number): string {
  const n = Math.ceil(units / UNITS_PER_WARE);
  return `${n} ${n === 1 ? 'Ware' : 'Waren'}`;
}

const REASONS: Record<OrderIssue['kind'], string> = {
  blocked: 'Hier steht etwas, das bleiben muss.',
  steep: 'Zu steil, die Erde würde wieder rutschen. Nimm eine längere Rampe oder weniger Höhe.',
  overlap: 'Hier läuft schon ein Auftrag.',
  'too-many-orders': 'Es sind schon zu viele Aufträge offen.',
  'too-many-points': 'Die Fläche ist zu groß.',
  outside: 'Hier geht es nicht.',
  edge: 'Hier geht es nicht.',
  shape: 'Hier geht es nicht.',
};

export const reasonText = (issues: readonly OrderIssue[]): string | null => {
  const [issue] = issues;
  if (!issue) return null;
  return issue.kind === 'blocked' && issue.reason === 'rail' ? RAIL_KEEPS : REASONS[issue.kind];
};
