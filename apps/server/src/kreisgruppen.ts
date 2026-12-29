/*
 * Gruppen des Aufbauspiels in Klassen und privaten Lobbys (#2577, Schalter `aufbau-gruppen`). Klasse und Lobby merken sich nur die
 * Kennungen ihrer Gruppen; die Gruppe selbst erfährt nicht, wo sie sich zeigt. Wer zur Klasse oder Lobby gehört, sieht die Namen
 * darin und kommt ohne Link hinein, solange die Leitung der Gruppe das erlaubt.
 */
import { GROUP_ID, type GroupCard } from '@brett-und-blatt/werkort/group';

const KEY = 'aufbau-gruppen';
export const CIRCLE_MAX_GROUPS = 24;

export interface CircleChange {
  add?: string;
  drop?: string[];
}

interface CircleStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: string[]): Promise<void>;
}

/** Ändert die Liste und liefert sie; ist sie voll, bleibt sie, wie sie war. */
export async function changeCircleGroups(storage: CircleStorage, { add, drop = [] }: CircleChange): Promise<string[]> {
  const before = ((await storage.get(KEY)) as string[] | undefined) ?? [];
  const after = before.filter((id) => !drop.includes(id));
  if (add && !after.includes(add) && after.length < CIRCLE_MAX_GROUPS) after.push(add);
  if (after.length !== before.length || add) await storage.put(KEY, after);
  return after;
}

interface CircleGroup {
  card(): Promise<GroupCard | null>;
  act(json: string, vouched?: boolean): Promise<{ status: number; body: string }>;
}
interface CircleReply {
  status: number;
  value: Record<string, unknown>;
  /** Fremdes Gerät oder falscher Code: zählt als Fehlversuch. */
  miss?: boolean;
}

export async function circleAct(circle: (change?: CircleChange) => Promise<string[] | null>, group: (id: string) => CircleGroup, body: Record<string, unknown>): Promise<CircleReply> {
  const ids = await circle();
  if (!ids) return { status: 404, value: { error: 'missing' }, miss: true };
  const { action, id, key, name } = body;
  if (action === 'list') {
    const cards = await Promise.all(ids.map(async (each) => ({ id: each, card: await group(each).card() })));
    const gone = cards.filter(({ card }) => !card).map((each) => each.id);
    if (gone.length > 0) await circle({ drop: gone });
    return { status: 200, value: { groups: cards.flatMap(({ id: each, card }) => (card ? [{ id: each, ...card }] : [])) } };
  }
  if (typeof id !== 'string' || !GROUP_ID.test(id)) return { status: 400, value: { error: 'body' } };
  if (action === 'join') {
    if (!ids.includes(id)) return { status: 404, value: { error: 'missing' } };
    const { status, body: text } = await group(id).act(JSON.stringify({ action: 'join', key, name }), true);
    return { status, value: JSON.parse(text) as Record<string, unknown> };
  }
  if (action !== 'show') return { status: 400, value: { error: 'action' } };
  if (!ids.includes(id) && ids.length >= CIRCLE_MAX_GROUPS) return { status: 409, value: { error: 'many' } };
  // Zeigen darf eine Gruppe nur ihre Leitung; `door` prüft das.
  const { status, body: text } = await group(id).act(JSON.stringify({ action: 'door', key, open: true }));
  if (status === 200 && !(await circle({ add: id }))?.includes(id)) return { status: 409, value: { error: 'many' } };
  return { status, value: JSON.parse(text) as Record<string, unknown> };
}
