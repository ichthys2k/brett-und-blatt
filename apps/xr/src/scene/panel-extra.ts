/**
 * Zeilen für das Fenster über dem Tisch, die es in der Leiste am Bildschirm schon gab: Anklopfen (#1120),
 * Mitspiel-Anfragen (#299), Gäste in der Taverne (#916), Verlassen und Zeitmodus.
 * Reine Rechnung ohne three.js, damit `tests/xr-panel-extras.test.ts` sie prüfen kann.
 */
import type { TimeControl, TimePresetId } from '@brett-und-blatt/engine';
import type { ClientMessage, GameMessage, RoomMessage } from '@brett-und-blatt/online';
import { seatPageRange } from './panel-layout';

export interface PanelBtn {
  label: string;
  press: () => void;
  active?: boolean;
  disabled?: boolean;
}

export interface PanelBlock {
  lines: string[];
  rows: PanelBtn[][];
}

type Send = (message: ClientMessage) => void;

const more = (count: number): string => (count > 1 ? ` (+${count - 1})` : '');

/** Was sofort sichtbar sein muss: Anklopfende und Anfragen (Raumleitung), „mitspielen“ (Zuschauer). */
export function requestBlock(room: RoomMessage, game: GameMessage | null, you: string | null, send: Send): PanelBlock {
  const lines: string[] = [];
  const rows: PanelBtn[][] = [];
  if (room.hostId === you && you !== null) {
    // Immer nur die älteste Anfrage, der Name steht auf dem Knopf: So trifft ein Antippen nie die falsche Person.
    const knocks = room.knocks ?? [];
    const knock = knocks[0];
    if (knock) {
      const who = knock.display ? 'Tisch-Bildschirm' : knock.name;
      lines.push(knock.display ? `📺 Ein Tisch-Bildschirm möchte zuschauen.${more(knocks.length)}` : `🚪 ${knock.avatar} ${knock.name} klopft an.${more(knocks.length)}`);
      rows.push([
        { label: `✓ ${who} herein`, press: () => send({ type: 'answerKnock', id: knock.id, ok: true }), active: true },
        { label: '✕ Ablehnen', press: () => send({ type: 'answerKnock', id: knock.id, ok: false }) },
      ]);
    }
    const asking = room.members.filter((m) => m.join === 'asking');
    const first = asking[0];
    if (first) {
      lines.push(`🙋 ${first.avatar} ${first.name} möchte mitspielen.${more(asking.length)}`);
      const row: PanelBtn[] = [
        { label: `✓ ${first.name} annehmen`, press: () => send({ type: 'answerJoin', memberId: first.id, ok: true }), active: true },
        { label: '✕ Nein', press: () => send({ type: 'answerJoin', memberId: first.id, ok: false }) },
      ];
      if (asking.length > 1) row.push({ label: 'Alle annehmen', press: () => send({ type: 'acceptAllJoins' }) });
      rows.push(row);
    }
  }
  // Zuschauer in der laufenden Partie (wie `SpectatorNote` in der Leiste).
  const me = room.members.find((m) => m.id === you);
  if (game && game.yourSeat === null && me && !room.match && (room.lobby.acceptRequests ?? room.lobby.isPublic)) {
    if (me.join === 'queued') lines.push('✅ Du spielst ab der nächsten Runde mit.');
    else if (me.join === 'asking') rows.push([{ label: '🙋 Angefragt – zurückziehen', press: () => send({ type: 'cancelAskToJoin' }) }]);
    else rows.push([{ label: '🙋 Ab der nächsten Runde mitspielen', press: () => send({ type: 'askToJoin' }) }]);
  }
  return { lines, rows };
}

/** Ein Gast der öffentlichen Taverne aus Sicht der eigenen Person. */
export interface Guest {
  id: string;
  name: string;
  avatar: string;
  /** Von mir ausgeblendet. */
  blocked: boolean;
  /** Vom Raum nach Meldungen ausgeblendet. */
  reported: boolean;
}

export interface GuestControls {
  list: Guest[];
  toggle: (id: string) => void;
  report: (id: string) => void;
}

/** Seite „Gäste“: ausblenden sofort, melden erst nach Rückfrage (`confirm` = Kennung der Person). */
export function guestBlock(guests: GuestControls, page: number, confirm: string | null, setPage: (page: number) => void, setConfirm: (id: string | null) => void): PanelBlock {
  const asked = guests.list.find((g) => g.id === confirm);
  if (asked) {
    return {
      lines: [`${asked.avatar} ${asked.name} melden?`, 'Für dich verschwindet die Person sofort.', 'Melden zwei Gäste sie, ist sie für alle weg.'],
      rows: [
        [
          { label: '⚠ Ja, melden', press: () => (guests.report(asked.id), setConfirm(null)), active: true },
          { label: 'Abbrechen', press: () => setConfirm(null) },
        ],
      ],
    };
  }
  const range = seatPageRange(guests.list.length, page);
  const rows: PanelBtn[][] = guests.list.slice(range.from, range.to).map((g) => [
    { label: `${g.avatar} ${g.name}${g.reported ? ' (gemeldet)' : g.blocked ? ' (weg)' : ''}`, press: () => {}, disabled: true },
    { label: g.blocked ? '👁 zeigen' : '🙈 ausblenden', press: () => guests.toggle(g.id) },
    { label: '⚠ melden', press: () => setConfirm(g.id) },
  ]);
  if (range.pages > 1) {
    rows.push([
      { label: '▲ davor', press: () => setPage((range.current - 1 + range.pages) % range.pages) },
      { label: `Seite ${range.current + 1}/${range.pages}`, press: () => {}, disabled: true },
      { label: 'danach ▼', press: () => setPage((range.current + 1) % range.pages) },
    ]);
  }
  return { lines: ['Gäste in der Taverne', ...(guests.list.length ? ['Ausblenden wirkt nur für dich.'] : ['Gerade ist sonst niemand da.'])], rows };
}

/** Rückfrage vor dem Verlassen. */
export function leaveBlock(leave: () => void, stay: () => void): PanelBlock {
  return {
    lines: ['Tisch wirklich verlassen?', 'Die Brille kehrt zur Startseite zurück.'],
    rows: [
      [
        { label: '🚪 Ja, verlassen', press: leave },
        { label: '◀ Bleiben', press: stay, active: true },
      ],
    ],
  };
}

const TIME_ORDER: TimePresetId[] = ['relaxed', 'normal', 'fast'];
export const TIME_NAME: Record<TimePresetId, string> = { relaxed: 'Gemütlich', normal: 'Normal', fast: 'Schnell' };

export const nextTime = (time: TimePresetId): TimePresetId => TIME_ORDER[(TIME_ORDER.indexOf(time) + 1) % TIME_ORDER.length]!;

/** Kurzbeschreibung einer Zeitvorgabe (wie `describeTime` der Web-App). */
export function timeText(control: TimeControl): string {
  switch (control.kind) {
    case 'none':
      return 'ohne Uhr';
    case 'perMove': {
      const first = control.firstMoveMs !== undefined ? `erster Zug ${control.firstMoveMs / 1000} s, dann ` : '';
      return `${first}${control.moveMs / 1000} s pro Zug${control.bankMs ? ` + ${control.bankMs / 1000} s Reserve` : ''}`;
    }
    case 'chessClock':
      return `${control.baseMs / 60_000} min + ${control.incrementMs / 1000} s pro Zug`;
    case 'byoyomi':
      return `${control.mainMs / 60_000} min, dann ${control.periods} × ${control.periodMs / 1000} s pro Zug`;
  }
}
