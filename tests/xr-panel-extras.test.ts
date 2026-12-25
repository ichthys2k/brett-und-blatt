/**
 * VR-Fenster: Anklopfen, Mitspiel-Anfragen, Gäste, Verlassen, Zeitmodus und die 3D-Kennzeichnung
 * in der Spielauswahl.
 */
import { describe, expect, it, vi } from 'vitest';
import type { ClientMessage, GameMessage, RoomMessage } from '../packages/online/src';
import { GAME_CHOICES } from '../apps/xr/src/catalog';
import { guestBlock, nextTime, requestBlock, timeText, type GuestControls } from '../apps/xr/src/scene/panel-extra';
import { loadTimePresets } from '../apps/xr/src/scene/time-presets';
import { TABLES } from '../apps/xr/src/tables';

const room = (patch: Partial<RoomMessage> = {}): RoomMessage =>
  ({ hostId: 'm1', members: [{ id: 'm1', name: 'Anna', avatar: '🦊' }], lobby: { seats: [], options: {}, time: 'normal', isPublic: false, gameId: 'chess' }, ...patch }) as unknown as RoomMessage;

describe('VR-Fenster: Anklopfen und Anfragen', () => {
  it('lässt die Raumleitung Anklopfende hereinlassen oder ablehnen', () => {
    const sent: ClientMessage[] = [];
    const knocks = [
      { id: 'k1', name: 'Ben', avatar: '🐻' },
      { id: 'k2', name: 'Cem', avatar: '🐸' },
    ];
    const block = requestBlock(room({ knocks }), null, 'm1', (m) => sent.push(m));
    expect(block.lines[0]).toContain('Ben klopft an. (+1)');
    for (const b of block.rows[0]!) b.press();
    expect(sent).toEqual([
      { type: 'answerKnock', id: 'k1', ok: true },
      { type: 'answerKnock', id: 'k1', ok: false },
    ]);
  });

  it('zeigt anderen nichts davon', () => {
    expect(requestBlock(room({ knocks: [{ id: 'k1', name: 'Ben', avatar: '🐻' }] }), null, 'm2', () => {})).toEqual({ lines: [], rows: [] });
  });

  it('beantwortet Mitspiel-Anfragen und lässt Zuschauer anfragen', () => {
    const sent: ClientMessage[] = [];
    const members = [
      { id: 'm1', name: 'Anna', avatar: '🦊' },
      { id: 'm2', name: 'Ben', avatar: '🐻', join: 'asking' },
    ] as unknown as RoomMessage['members'];
    requestBlock(room({ members }), null, 'm1', (m) => sent.push(m)).rows[0]![0]!.press();
    const open = room({ members: [{ id: 'm3', name: 'Cem', avatar: '🐸' }] as unknown as RoomMessage['members'], lobby: { ...room().lobby, acceptRequests: true } });
    requestBlock(open, { yourSeat: null } as GameMessage, 'm3', (m) => sent.push(m)).rows[0]![0]!.press();
    expect(sent).toEqual([{ type: 'answerJoin', memberId: 'm2', ok: true }, { type: 'askToJoin' }]);
  });
});

describe('VR-Fenster: Gäste', () => {
  it('meldet erst nach der Rückfrage', () => {
    const report = vi.fn();
    const guests: GuestControls = { list: [{ id: 'm2', name: 'Ben', avatar: '🐻', blocked: false, reported: false }], toggle: vi.fn(), report };
    let confirm: string | null = null;
    const block = () => guestBlock(guests, 0, confirm, () => {}, (id) => (confirm = id));
    block().rows[0]![2]!.press();
    expect(confirm).toBe('m2');
    expect(report).not.toHaveBeenCalled();
    block().rows[0]![0]!.press();
    expect(report).toHaveBeenCalledWith('m2');
    expect(confirm).toBeNull();
  });
});

describe('VR-Fenster: Zeitmodus und Spielauswahl', () => {
  it('schaltet im Kreis und liest die Vorgaben des Spiels', async () => {
    expect([nextTime('relaxed'), nextTime('normal'), nextTime('fast')]).toEqual(['normal', 'fast', 'relaxed']);
    const chess = await loadTimePresets('chess', {});
    expect(timeText(chess!.normal)).toMatch(/min|pro Zug/);
    expect(await loadTimePresets('quiz-chess', {})).toEqual(chess);
    expect(await loadTimePresets('gibt-es-nicht', {})).toBeNull();
  });

  it('kennzeichnet jedes Spiel mit Tisch als 3D', () => {
    for (const id of Object.keys(TABLES)) expect(GAME_CHOICES.find((g) => g.id === id)?.board, id).toBe(true);
    for (const id of ['bingo', 'quartett', 'who-am-i', 'quiz-chess']) expect(GAME_CHOICES.find((g) => g.id === id)?.board, id).toBe(true);
  });
});
