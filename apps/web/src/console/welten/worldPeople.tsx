import type { PeopleBandAction, PeopleBandProps } from '@brett-und-blatt/hud';
import { istOeffentlicherRaum, NAMEN_LAGE_STANDARD, setNamenLage } from '@brett-und-blatt/welt3d/sozial/namen';
import type { PeoplePerson } from '@brett-und-blatt/hud/light';
import { askConfirm } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import type { RoomConnection, RoomState } from '../../lib/online';
import { party, usePartyState } from '../../lib/party';
import type { WorldVoiceControl } from '../../lib/worldVoice';
import { openPartyDialog } from '../PartyBar';

/*
 * Leuteband der Welten (Vorhaben #1964, G1 #1966): baut aus Party (`lib/party.ts`), Raum und Sprache die Daten für
 * `PeopleBand` aus packages/hud. Party-Mitglieder stehen zuerst, dann die übrigen Mitspieler im Raum; wer in beiden steht
 * (gleicher Name), erscheint in geschlossenen Räumen nur in der Party. Stummschalten, Ausblenden und Melden gehen an Party bzw. Raum. Das Band
 * zeichnet die Welt selbst (Zone `people` im HUD oder fest oben rechts).
 */

export interface WorldPeopleOptions {
  roomState: RoomState | null | undefined;
  connection: RoomConnection | null | undefined;
  voiceControl?: WorldVoiceControl;
  /** Lokal ausgeblendete Mitglieder des Raums (nur für mich). */
  hidden?: ReadonlySet<string>;
  onToggleHidden?: (id: string) => void;
  /** „In meine Party einladen“; nur gesetzt, wo es das gibt (private Räume der Stadt). */
  onInvite?: (id: string) => void;
  /** Sprachknopf des Raums (`useRoomVoice`), steht im Band. */
  tools?: ReactNode;
  /** Weitere Einträge der aufgeklappten Liste. */
  actions?: readonly PeopleBandAction[];
}

const PARTY = 'party:';
const ROOM = 'room:';

export function useWorldPeople({ roomState, connection, voiceControl, hidden, onToggleHidden, onInvite, tools, actions = [] }: WorldPeopleOptions): PeopleBandProps {
  const partyState = usePartyState();
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set());
  const view = partyState.view;
  const inParty = partyState.code !== null && view !== null && (partyState.status === 'open' || partyState.status === 'connecting');
  const room = roomState?.status === 'open' ? roomState.room : null;
  const you = roomState?.you ?? null;
  const roomVoice = voiceControl?.voiceState;

  // Namensschilder (#2210): wie weit Namen über den Figuren reichen, wer zur Party gehört und wer ausgeblendet ist.
  const oeffentlich = istOeffentlicherRaum(room);
  const partyNamen = inParty && view ? view.members.map((m) => m.name).join('\n') : '';
  useEffect(() => {
    setNamenLage({ oeffentlich, party: new Set(partyNamen ? partyNamen.split('\n') : []), versteckt: hidden ?? new Set() });
    return () => setNamenLage(NAMEN_LAGE_STANDARD);
  }, [oeffentlich, partyNamen, hidden]);

  const { people, avatars } = useMemo(() => {
    const list: PeoplePerson[] = [];
    const avatarMap = new Map<string, { avatar: string; figure?: string | undefined }>();
    const partyNames = new Set<string>();
    if (inParty && view) {
      for (const m of view.members) {
        const mine = m.id === view.you;
        partyNames.add(m.name);
        avatarMap.set(PARTY + m.id, m);
        list.push({
          id: PARTY + m.id,
          name: m.name,
          party: true,
          you: mine,
          speaking: partyState.voice.speaking.includes(m.id),
          muted: partyState.voice.silenced.includes(m.id),
          micOff: Boolean(m.voiceMuted),
          ready: Boolean(m.ready),
          away: !m.connected,
          canMute: !mine && Boolean(m.voice),
          canReport: !mine && partyState.voice.joined && Boolean(m.voice),
        });
      }
    }
    for (const m of room?.members ?? []) {
      if (!m.connected) continue;
      const mine = m.id === you;
      // Wer schon in der Party steht, erscheint nur dort. Party und Raum haben verschiedene Kennungen, verglichen wird der Name;
      // unter Fremden bleibt deshalb jede Person auch hier stehen, damit man sie ausblenden und melden kann.
      if (!oeffentlich && partyNames.has(m.name)) continue;
      avatarMap.set(ROOM + m.id, m);
      list.push({
        id: ROOM + m.id,
        name: mine ? `${m.name}` : m.name,
        you: mine,
        speaking: roomVoice?.speaking.includes(m.id) ?? false,
        muted: roomVoice?.silenced.includes(m.id) ?? false,
        micOff: Boolean(m.voiceMuted),
        hidden: hidden?.has(m.id) ?? false,
        reported: reported.has(m.id),
        canMute: !mine && Boolean(m.voice) && Boolean(voiceControl?.voice),
        canHide: !mine && Boolean(onToggleHidden),
        canReport: !mine && Boolean(connection),
        canInvite: !mine && Boolean(onInvite) && !hidden?.has(m.id) && !reported.has(m.id),
      });
    }
    return { people: list, avatars: avatarMap };
  }, [inParty, view, oeffentlich, partyState.voice, room, you, roomVoice, hidden, reported, voiceControl?.voice, onToggleHidden, onInvite, connection]);

  const onMute = useCallback(
    (id: string, mute: boolean) => {
      if (id.startsWith(PARTY)) party.silence(id.slice(PARTY.length), mute);
      else if (id.startsWith(ROOM)) voiceControl?.voice?.silence(id.slice(ROOM.length), mute);
    },
    [voiceControl?.voice],
  );
  const onHide = useCallback(
    (id: string) => {
      if (id.startsWith(ROOM)) onToggleHidden?.(id.slice(ROOM.length));
    },
    [onToggleHidden],
  );
  const report = useCallback(
    (id: string) => {
      if (id.startsWith(PARTY)) party.report(id.slice(PARTY.length));
      else if (id.startsWith(ROOM)) {
        const member = id.slice(ROOM.length);
        // Melden (#1869): feste Nachricht ohne Text; für mich ist die Person danach stumm und ausgeblendet.
        connection?.send({ type: 'reportMember', member });
        voiceControl?.voice?.silence(member, true);
        setReported((cur) => new Set(cur).add(member));
        if (!hidden?.has(member)) onToggleHidden?.(member);
      }
    },
    [connection, voiceControl?.voice, hidden, onToggleHidden],
  );
  const onReport = useCallback(
    async (id: string) => {
      const person = people.find((p) => p.id === id);
      if (person && (await askConfirm(t('voice.reportConfirm', { name: person.name })))) report(id);
    },
    [people, report],
  );
  const invite = useMemo(() => (onInvite ? (id: string) => onInvite(id.slice(ROOM.length)) : undefined), [onInvite]);
  const avatarOf = useCallback((p: PeoplePerson) => {
    const value = avatars.get(p.id);
    return value?.avatar ? <Avatar value={value.avatar} own={Boolean(p.you)} figure={value.figure} /> : null;
  }, [avatars]);

  const allActions = useMemo<PeopleBandAction[]>(
    () => [{ id: 'party', label: inParty ? t('party.pillOpen') : t('party.title'), hint: inParty ? undefined : t('party.create'), onSelect: openPartyDialog }, ...actions],
    [inParty, actions],
  );

  return { people, avatarOf, onMute, onHide, onReport: (id) => void onReport(id), onReportConfirmed: report, ...(invite ? { onInvite: invite } : {}), actions: allActions, tools };
}
