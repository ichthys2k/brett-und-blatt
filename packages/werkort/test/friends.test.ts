import { describe, expect, it } from 'vitest';
import { FRIENDS_MAX, FRIENDS_TTL_MS, FRIEND_INVITE_MS, friendAct, friendCreate, friendExpired, friendSeat, friendVisit, memberNumber, type FriendCircle, type FriendDeps, type FriendMeeting, type FriendStep, type FriendView } from '../src/friends';

const DAY = 86_400_000;
const keyOf = (n: number) => n.toString(16).padStart(32, '0');
/** Umkehrbar statt sicher: Für die Regeln genügt, dass verschiedene Texte verschieden bleiben. */
const proof = async (text: string) => [31, 37].map((k) => [...new TextEncoder().encode(text)].reduce((h, b) => (h * k + b) >>> 0, 7).toString(16).padStart(8, '0')).join('') + text;

class World {
  circle: FriendCircle | null = null;
  now = 1_000 * DAY;
  gone: string[] = [];
  private meeting: FriendMeeting | null = null;
  private count = 0;
  private deps(): FriendDeps {
    return { now: this.now, proof, random: () => (++this.count + 0xabc).toString(16).padStart(32, '0'), cleanName: (raw) => raw.trim() || null, meeting: { get: () => this.meeting, set: (m) => { this.meeting = m; } } };
  }
  private take(step: FriendStep): FriendStep {
    if (step.circle !== undefined) this.circle = step.circle;
    if (step.gone) this.gone.push(step.gone);
    return step;
  }
  async create(n = 1) { return this.take(await friendCreate({ key: keyOf(n), name: `P${n}` }, this.deps())); }
  async act(n: number, action: string, more: Record<string, unknown> = {}) { return this.take(await friendAct(this.circle!, { key: keyOf(n), action, name: `P${n}`, ...more }, this.deps())); }
  async invite(n = 1) { return (await this.act(n, 'invite')).value.invite as string; }
}
const view = (step: FriendStep) => step.value.circle as FriendView;
const who = (w: World, n: number) => w.circle!.members.find((m) => m.name === `P${n}`)!.who;
const number = (w: World, n: number) => memberNumber(w.circle!.members.find((m) => m.name === `P${n}`)!);

describe('Private Welt mit Freunden', () => {
  it('nur wer eingeladen ist, kommt hinein, und höchstens acht', async () => {
    const w = new World();
    expect((await w.create()).status).toBe(201);
    for (const more of [{}, { invite: keyOf(9) }, { invite: 'x' }]) expect((await w.act(2, 'join', more)).status).toBe(403);
    const invite = await w.invite();
    for (let n = 2; n <= FRIENDS_MAX; n++) expect(view(await w.act(n, 'join', { invite })).members).toHaveLength(n);
    expect(await w.act(9, 'join', { invite })).toMatchObject({ status: 409, value: { error: 'full' } });
    // Wer schon drin ist, tritt nicht doppelt bei.
    expect(view(await w.act(3, 'join', { invite })).members).toHaveLength(FRIENDS_MAX);
  });

  it('Fremde und nur die Leitung: Einladen, Herausnehmen, Weitergeben', async () => {
    const w = new World();
    await w.create();
    await w.act(2, 'join', { invite: await w.invite() });
    for (const action of ['view', 'leave', 'invite', 'meet', 'remove']) expect((await w.act(3, action, { who: number(w, 1) })).status).toBe(403);
    for (const action of ['invite', 'lead', 'remove']) expect(await w.act(2, action, { who: number(w, 1) })).toMatchObject({ status: 403, value: { error: 'lead' } });
    expect(view(await w.act(1, 'view')).inviteUntil).toBe(w.now + FRIEND_INVITE_MS);
    expect(view(await w.act(2, 'view')).inviteUntil).toBeNull();
    // Schlüssel und Prüfwerte bleiben beim Server.
    expect(JSON.stringify((await w.act(2, 'view')).value)).not.toContain(keyOf(1));
    // Die Kennung aus Stand und Protokoll gilt hier nicht.
    expect((await w.act(1, 'lead', { who: who(w, 2) })).status).toBe(404);
    await w.act(1, 'lead', { who: number(w, 2) });
    expect(w.circle!.lead).toBe(who(w, 2));
    expect((await w.act(1, 'invite')).status).toBe(403);
    expect((await w.act(2, 'remove', { who: number(w, 2) })).status).toBe(404);
  });

  it('ein Link gilt einen Tag, ein neuer ersetzt ihn, und nach dem Herausnehmen gilt keiner mehr', async () => {
    const w = new World();
    await w.create();
    const first = await w.invite();
    const second = await w.invite();
    expect((await w.act(2, 'join', { invite: first })).status).toBe(403);
    w.now += FRIEND_INVITE_MS;
    expect((await w.act(2, 'join', { invite: second })).status).toBe(403);
    const third = await w.invite();
    await w.act(2, 'join', { invite: third });
    const out = who(w, 2);
    await w.act(1, 'remove', { who: number(w, 2) });
    expect(w.gone).toEqual([out]);
    expect((await w.act(2, 'view')).status).toBe(403);
    expect((await w.act(2, 'join', { invite: third })).status).toBe(403);
  });

  it('geht die Leitung, übernimmt, wer am längsten dabei ist; mit der letzten Person verschwindet die Welt', async () => {
    const w = new World();
    await w.create();
    const invite = await w.invite();
    await w.act(2, 'join', { invite });
    await w.act(3, 'join', { invite });
    await w.act(1, 'leave');
    expect(w.circle).toMatchObject({ lead: who(w, 2), invite: null });
    await w.act(3, 'leave');
    expect(w.circle!.lead).toBe(who(w, 2));
    await w.act(2, 'leave');
    expect(w.circle).toBeNull();
  });

  it('die Mitgliederliste führt eigene Nummern, keine Kennungen aus dem Stand', async () => {
    const w = new World();
    const made = view(await w.create());
    await w.act(2, 'join', { invite: await w.invite() });
    const seen = view(await w.act(2, 'view'));
    expect(seen).toMatchObject({ you: number(w, 2), lead: number(w, 1), members: [{ who: number(w, 1), name: 'P1' }, { who: number(w, 2), name: 'P2' }] });
    expect(made.you).toBe(number(w, 1));
    for (const n of [1, 2]) expect(JSON.stringify(seen)).not.toContain(who(w, n));
  });

  it('es zählt der ganze Prüfwert, nicht das Kürzel', async () => {
    const w = new World();
    await w.create();
    const { proof: whole, who: short } = w.circle!.members[0]!;
    expect(friendSeat(w.circle!, whole)?.who).toBe(short);
    expect(friendSeat(w.circle!, `${short}gefunden`)).toBeNull();
  });

  it('merkt sich den Besuch höchstens einmal am Tag und läuft ohne Besuch ab', async () => {
    const w = new World();
    await w.create();
    const { circle, now } = w;
    expect(friendVisit(circle!, now + DAY - 1)).toBeNull();
    expect(friendVisit(circle!, now + DAY)!.usedAt).toBe(now + DAY);
    expect(friendExpired(circle!, now + FRIENDS_TTL_MS - 1)).toBe(false);
    expect(friendExpired(circle!, now + FRIENDS_TTL_MS)).toBe(true);
  });

  it('legen zwei zugleich einen Treffpunkt an, gilt der erste', async () => {
    const w = new World();
    await w.create();
    await w.act(2, 'join', { invite: await w.invite() });
    const [a, b] = [{ code: 'A', invite: 'a'.repeat(16) }, { code: 'B', invite: 'b'.repeat(16) }];
    expect((await w.act(1, 'meet', { room: a, instead: null })).value.room).toEqual(a);
    expect((await w.act(2, 'meet', { room: b, instead: null })).value.room).toEqual(a);
    expect((await w.act(2, 'meet', { room: b, instead: 'A' })).value.room).toEqual(b);
    expect((await w.act(2, 'meet', { room: { code: 'C', invite: 'zu kurz' }, instead: 'B' })).value.room).toEqual(b);
  });

  it('nimmt keine leeren Namen und keine falschen Schlüssel', async () => {
    const w = new World();
    expect((await friendCreate({ key: 'kurz', name: 'A' }, w['deps']())).status).toBe(400);
    expect((await friendCreate({ key: keyOf(1), name: ' ' }, w['deps']())).status).toBe(400);
    await w.create();
    expect((await w.act(1, 'rename', { name: ' ' })).status).toBe(400);
    expect(view(await w.act(1, 'rename', { name: 'Neu' })).members[0]!.name).toBe('Neu');
  });
});
