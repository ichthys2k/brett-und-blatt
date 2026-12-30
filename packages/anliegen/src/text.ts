/** Die Liste zum Abhaken: ein kurzer Satz je Punkt, aus den Daten gerechnet, damit Text und Prüfung nie auseinanderlaufen. */
import { WARES, type WareKey } from '@brett-und-blatt/fabrik';
import { CELL_M, MATERIALS, SPECIES } from '@brett-und-blatt/gelaende';
import { coverOn, type FlowStop, type NeedState } from './check';
import type { Area, Goods, Job, Need } from './types';

const metres = (cm: number): string => (cm < 100 ? `${cm} cm` : `${String(cm / 100).replace('.', ',')} m`);
const sizeOf = ([[x0, y0], [x1, y1]]: Area): string => `${(x1 - x0 + 1) * CELL_M} × ${(y1 - y0 + 1) * CELL_M} m`;
const TREES = { beech: 'Buchen', spruce: 'Fichten' } as const satisfies Record<(typeof SPECIES)[1 | 2]['key'], string>;

export function needText(need: Need): string {
  switch (need.kind) {
    case 'flat': return `Ebne ${sizeOf(need.area)}, höchstens ${metres(need.slack)} Unterschied`;
    case 'pit': return `Grabe ${metres(need.depth)} tief, ${need.cells * CELL_M * CELL_M} m² groß`;
    case 'mound': return `Schütte ${metres(need.height)} hoch auf, ${need.cells * CELL_M * CELL_M} m² groß`;
    case 'flow': return `Grabe eine Rinne, ${metres(need.depth)} tief und immer bergab`;
    case 'pool': return `Lass Wasser ${metres(need.depth)} tief stehen, ${need.cells * CELL_M * CELL_M} m² groß${need.lining ? `, Grund aus ${materialName(need.lining)}` : ''}`;
    case 'way': return `Baue einen Weg, je 2 m höchstens ${metres(need.step)} hoch`;
    case 'cover': return `Bedecke ${sizeOf(need.area)} mit ${materialName(need.material)}`;
    case 'trees': return `Pflanze ${need.count} ${need.species ? TREES[need.species] : 'Bäume'}`;
    case 'goods': return `Bringe ${goodsText(need.goods)}`;
  }
}

const materialName = (key: string): string => MATERIALS.find((m) => m.key === key)!.name;

/** „12 Bretter und 4 Seil“ geht schief, „Brett: 12“ nie. */
export function goodsText(goods: Goods, brought: Goods = {}): string {
  return (Object.entries(goods) as [WareKey, number][])
    .map(([key, count]) => `${WARES.find((w) => w.key === key)!.name}: ${brought[key] ? `${Math.min(count, brought[key])} von ${count}` : count}`)
    .join(', ');
}

/** Stand in Worten, „fertig“ oder ein Bruch, der bei allem außer Waren und Bäumen nur grob ist. */
export function progressText({ need, done, have, want }: NeedState): string {
  if (done) return 'fertig';
  if (need.kind === 'trees' || need.kind === 'goods') return `${have} von ${want}`;
  const quarter = Math.floor((have / want) * 4);
  return ['noch am Anfang', 'ein Stück geschafft', 'zur Hälfte', 'fast fertig'][quarter]!;
}

/** Was zu tun ist samt Stand, ohne eine Zahl doppelt zu nennen: „Bringe Holz: 0 von 10“, nicht „Bringe Holz: 10: 0 von 10“. */
export function needLine(state: NeedState): string {
  const { need, have, want, done } = state;
  if (need.kind === 'goods' && !done) {
    const wares = Object.keys(need.goods) as WareKey[];
    if (wares.length === 1) return `Bringe ${WARES.find((w) => w.key === wares[0])!.name}: ${have} von ${want}`;
  }
  if (need.kind === 'flow' && !done) {
    return `Rinne vom roten zum blauen Fähnchen, ${metres(need.depth)} tief: ${Math.max(0, have - 1) * CELL_M} von ${(want - 1) * CELL_M} m`;
  }
  return `${needText(need)} (${progressText(state)})`;
}

const STOPS: Readonly<Record<FlowStop, string>> = {
  shallow: 'Folge den gelben Punkten: An der orangen Spitze ist es noch nicht tief genug.',
  uphill: 'Dort geht es bergauf: Grab an der orangen Spitze noch tiefer.',
  pit: 'Das Loch ist zu tief, da kommt das Wasser nicht heraus. Schütte es an der blauen Spitze auf.',
  bank: 'Der Rand ist zu niedrig: Schütte an der blauen Spitze etwas auf.',
};

/** Was der Rinne gerade fehlt, in Worten. */
export const flowText = (stop: FlowStop): string => STOPS[stop];

/** „Schritt 1 von 2: “ vor dem Ebnen oder Graben, „Schritt 2 von 2: “ vor dem Belag darauf; sonst leer. */
export function stepLabel(job: Pick<Job, 'needs'>, need: Need): string {
  if (coverOn(job, need)) return 'Schritt 1 von 2: ';
  return need.kind === 'cover' && job.needs.some((n) => coverOn(job, n) === need.material) ? 'Schritt 2 von 2: ' : '';
}
