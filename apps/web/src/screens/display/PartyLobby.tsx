import { teamsFor, timePresetsOf } from '@brett-und-blatt/engine';
import type { ClientMessage, LobbySeat, MemberInfo, RoomMessage } from '@brett-und-blatt/online';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { QrCode } from '../../components/OnlineParts';
import { t } from '../../i18n';
import { announceAvatar } from '../../lib/avatar-sounds';
import { memberPictureUrl } from '../../lib/profilePicture';
import { botAvatar, botName, botPortraitUrl } from '../../lib/botPortraits';
import { PARTY_TEAM_ICONS, allSeated, countdownLeft, lobbyFacts, partyColumns, seatOfMember, waitingMembers, wanderPath } from '../../lib/partyLobby';
import type { LoadedGame } from '../../lib/registry';
import { withInvite } from '../../lib/roomInvite';
import { paths } from '../../lib/router';
import { useLobbyMusic } from '../../lib/music';
import { sound } from '../../lib/sound';
import './partyLobby.css';

/*
 * Party-Lobby auf dem Beamer (#1399): großer Raumcode mit QR, wer beitritt, fällt mit seinem gemalten Avatar in den
 * Wartebereich und hüpft dort herum, bis er einen Platz hat. Plätze stehen als Sitzschilder, bei Teamspielen in
 * farbigen Spalten. Wurde das Fenster von der Raumleitung geöffnet (`canLead`), lassen sich Avatare ziehen oder
 * antippen und auf Plätze legen, Teams mischen, mit Computern auffüllen und der Countdown starten.
 * Alles nur aus den Raumdaten – unabhängig vom Spiel.
 */

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Ziel einer Ablage: ein Platz oder der Wartebereich. */
type Drop = { seat: number } | 'wait';

function dropAt(x: number, y: number): Drop | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-party-drop]');
  if (!el) return null;
  const value = el.dataset.partyDrop!;
  return value === 'wait' ? 'wait' : { seat: Number(value) };
}

function Portrait({ avatar, figure, className = '' }: { avatar: string; figure?: string | undefined; className?: string }) {
  const url = avatar.startsWith('bot:') ? botPortraitUrl(avatar) : memberPictureUrl(avatar, figure);
  return (
    <span className={`bub-plobby-portrait ${className}`} aria-hidden="true">
      {url ? <img src={url} alt="" draggable={false} /> : <span className="bub-plobby-emoji">{avatar.startsWith('bot:') ? '🤖' : avatar}</span>}
    </span>
  );
}

/** Ein kurzer Konfettiregen an einer Stelle (rein dekorativ). */
function Confetti({ burst }: { burst: number }) {
  const pieces = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ i, x: (i * 37) % 100, d: (i * 53) % 60, hue: (i * 47) % 360, r: (i * 71) % 360 })), []);
  if (burst === 0 || reducedMotion()) return null;
  return (
    <div key={burst} className="bub-plobby-confetti" aria-hidden="true">
      {pieces.map((p) => (
        <span key={p.i} style={{ '--x': `${p.x}%`, '--d': `${p.d / 100}s`, '--h': p.hue, '--r': `${p.r}deg` } as CSSProperties} />
      ))}
    </div>
  );
}

interface Props {
  room: RoomMessage;
  game: LoadedGame | null;
  /** Darf dieses Fenster die Lobby steuern (Beamer-Fenster der Raumleitung)? */
  canLead: boolean;
  serverOffset: number;
  send: (message: ClientMessage) => void;
}

export function PartyLobby({ room, game, canLead, serverOffset, send }: Props) {
  const { lobby } = room;
  useLobbyMusic();
  const link = `${window.location.origin}${window.location.pathname}${withInvite(paths.room(room.code), room.code, room.invite ?? null)}`;
  const teams = game ? teamsFor(game.info, lobby.options, lobby.seats.length) : undefined;
  const teamCount = teams?.count ?? 0;
  // Der Leitungsplatz (#2297) gehört zu keinem Team und steht nicht bei den Sitzschildern.
  const columns = partyColumns(lobby.seats, teamCount).map((column) => (game?.info.hostSeat ? { ...column, seats: column.seats.filter((index) => index !== 0) } : column));
  const waiting = waitingMembers(lobby.seats, room.members).filter((m) => !(room.knocks ?? []).some((k) => k.id === m.id));
  const member = (id: string | null) => room.members.find((m) => m.id === id);
  const humans = lobby.seats.filter((s) => s.kind === 'human');
  const humansSeated = humans.filter((s) => s.kind === 'human' && s.memberId !== null).length;
  const filled = lobby.seats.filter((s) => s.kind === 'bot' || s.memberId !== null).length;
  const humansMissing = game ? (game.info.minHumans ?? 1) - humansSeated : 1;
  const ready = game !== null && filled >= game.info.players.min && humansMissing <= 0;
  const full = allSeated(lobby.seats) && humansSeated > 0;
  const openSeats = lobby.seats.length - filled;
  const facts = lobbyFacts({
    hostId: room.hostId,
    members: room.members,
    knocks: room.knocks ?? [],
    options: lobby.options,
    time: lobby.time,
    optionSpecs: game?.module.options ?? [],
    hasClock: game !== null && timePresetsOf(game.module, lobby.options)[lobby.time].kind !== 'none',
  });

  // Neue Mitglieder: Einflug, Band „… ist da!“, Tierlaut. Nicht beim Öffnen und nicht beim Wiederverbinden.
  const known = useRef<Set<string> | null>(null);
  const [arrivals, setArrivals] = useState<{ id: string; name: string; at: number }[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [burst, setBurst] = useState(0);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    if (!known.current) {
      known.current = new Set(room.members.map((m) => m.id));
      return;
    }
    const added = room.members.filter((m) => !known.current!.has(m.id));
    if (added.length === 0) return;
    for (const m of added) {
      known.current.add(m.id);
      announceAvatar(m.avatar);
    }
    const now = Date.now();
    setArrivals((list) => [...list, ...added.map((m) => ({ id: m.id, name: m.name, at: now }))].slice(-4));
    setFresh((set) => new Set([...set, ...added.map((m) => m.id)]));
    setBurst((b) => b + 1);
    // Jede Ankunft räumt sich selbst weg; eine neue darf den Abschied der vorigen nicht abbrechen.
    timers.current.push(
      window.setTimeout(() => {
        setArrivals((list) => list.filter((a) => a.at !== now));
        setFresh((set) => new Set([...set].filter((id) => !added.some((m) => m.id === id))));
      }, 3500),
    );
  }, [room.members]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  // „Alle da!“ einmal feiern, sobald der letzte Platz besetzt ist.
  const wasFull = useRef(full);
  useEffect(() => {
    if (full && !wasFull.current) {
      sound.play('emoji-konfetti');
      setBurst((b) => b + 1);
    }
    wasFull.current = full;
  }, [full]);

  // Countdown: Zahlen für alle; das Fenster der Leitung startet die Partie, wenn er abgelaufen ist.
  const [now, setNow] = useState(() => Date.now());
  const left = countdownLeft(room.startsAt, serverOffset, now);
  useEffect(() => {
    if (room.startsAt === undefined) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [room.startsAt]);
  const lastTick = useRef<number | null>(null);
  const started = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (left === null || left === lastTick.current) return;
    lastTick.current = left;
    if (left > 0) sound.play('ansage-glocke');
    else sound.play('ruf-los');
    if (left === 0 && canLead && started.current !== room.startsAt) {
      started.current = room.startsAt;
      send({ type: 'start' });
    }
  }, [left, canLead, room.startsAt, send]);

  // Wahl und Ziehen (nur Leitung): erst Avatar, dann Platz – mit Finger, Maus, Tastatur oder Controller.
  const [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; avatar: string; x: number; y: number } | null>(null);
  const press = useRef<{ id: string; avatar: string; x: number; y: number; moved: boolean } | null>(null);
  // Nach dem Ablegen kommt oft noch ein Klick hinterher; der soll nichts wählen.
  const justDragged = useRef(false);
  useEffect(() => {
    if (picked && !room.members.some((m) => m.id === picked)) setPicked(null);
  }, [picked, room.members]);

  const place = (id: string, target: Drop) => {
    const from = seatOfMember(lobby.seats, id);
    if (target === 'wait') {
      if (from >= 0) send({ type: 'unseat', index: from });
    } else if (from !== target.seat) {
      const seat = lobby.seats[target.seat];
      if (seat) {
        send({ type: 'placeMember', memberId: id, index: target.seat });
        sound.play('fs-pop');
      }
    }
    setPicked(null);
  };

  const onAvatarDown = (m: MemberInfo) => (event: ReactPointerEvent) => {
    if (!canLead || event.button !== 0) return;
    press.current = { id: m.id, avatar: m.avatar, x: event.clientX, y: event.clientY, moved: false };
  };
  useEffect(() => {
    if (!canLead) return;
    const move = (event: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      if (!p.moved && Math.hypot(event.clientX - p.x, event.clientY - p.y) < 8) return;
      p.moved = true;
      setDrag({ id: p.id, avatar: p.avatar, x: event.clientX, y: event.clientY });
    };
    const up = (event: PointerEvent) => {
      const p = press.current;
      press.current = null;
      if (!p?.moved) return;
      setDrag(null);
      justDragged.current = true;
      window.setTimeout(() => (justDragged.current = false), 0);
      const target = dropAt(event.clientX, event.clientY);
      if (target) place(p.id, target);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  });

  const clickAvatar = (m: MemberInfo) => {
    if (!canLead || justDragged.current) return;
    setPicked((current) => (current === m.id ? null : m.id));
  };
  const clickSeat = (index: number, seat: LobbySeat) => {
    if (!canLead || justDragged.current) return;
    if (picked) return place(picked, { seat: index });
    if (seat.kind === 'human' && seat.memberId) setPicked(seat.memberId);
  };

  const pickedName = picked ? member(picked)?.name : undefined;
  const motion = !reducedMotion();

  const seatCard = (index: number) => {
    const seat = lobby.seats[index]!;
    const m = seat.kind === 'human' ? member(seat.memberId) : undefined;
    const label =
      seat.kind === 'bot'
        ? t('display.party.seatOf', { n: index + 1, name: botName(lobby.gameId) })
        : m
          ? t('display.party.seatOf', { n: index + 1, name: m.name })
          : `${t('display.party.seat', { n: index + 1 })}: ${t('display.party.free')}`;
    const body =
      seat.kind === 'bot' ? (
        <>
          <Portrait avatar={botAvatar(lobby.gameId)} />
          <span className="bub-plobby-name">{botName(lobby.gameId)}</span>
        </>
      ) : m ? (
        <>
          <Portrait avatar={m.avatar} figure={m.figure} className={m.connected ? '' : 'bub-plobby-away'} />
          <span className="bub-plobby-name">{m.name}</span>
        </>
      ) : (
        <>
          <span className="bub-plobby-portrait bub-plobby-empty" aria-hidden="true">
            ＋
          </span>
          <span className="bub-plobby-name">{t('display.party.free')}</span>
        </>
      );
    const className = `bub-plobby-seat ${m ? 'bub-plobby-taken' : seat.kind === 'bot' ? 'bub-plobby-bot' : 'bub-plobby-open'} ${m && picked === m.id ? 'bub-plobby-picked' : ''} ${picked ? 'bub-plobby-target' : ''}`;
    // Schlüssel mit dem Sitzenden: Wechselt er, springt das Schild neu auf.
    const key = `${index}:${seat.kind === 'human' ? (seat.memberId ?? 'frei') : 'bot'}`;
    return canLead ? (
      <button key={key} type="button" className={className} data-party-drop={index} aria-label={label} aria-pressed={m ? picked === m.id : undefined} onClick={() => clickSeat(index, seat)} onPointerDown={m ? onAvatarDown(m) : undefined}>
        {body}
      </button>
    ) : (
      <div key={key} className={className} aria-label={label} role="listitem">
        {body}
      </div>
    );
  };

  return (
    <main className="bub-plobby" data-lead={canLead || undefined} data-motion={motion || undefined}>
      <div className="bub-plobby-lights" aria-hidden="true" />
      <header className="bub-plobby-head">
        <span className="bub-plobby-game">{game ? `${game.info.emoji} ${game.info.name}` : t('display.noGame')}</span>
        <span className="bub-plobby-count">{t('display.party.here', { n: humansSeated + waiting.length, m: Math.max(lobby.seats.length, humansSeated + waiting.length) })}</span>
        <ul className="bub-plobby-facts" aria-label={t('display.party.facts')}>
          {room.partyName && <li className="bub-plobby-fact">{t('display.party.from', { name: room.partyName })}</li>}
          {room.party && <li className="bub-plobby-fact">{t('display.party.code', { code: room.party })}</li>}
          {facts.leader && <li className="bub-plobby-fact">{t('display.party.leader', { name: facts.leader })}</li>}
          {facts.time && <li className="bub-plobby-fact">{t(`time.${facts.time}` as never)}</li>}
          {facts.rules.map((rule) => (
            <li key={rule} className="bub-plobby-fact">
              {rule}
            </li>
          ))}
          {facts.vr > 0 && <li className="bub-plobby-fact">{t('display.party.vr', { n: facts.vr })}</li>}
          {facts.voice > 0 && <li className="bub-plobby-fact">{t('display.party.voice', { n: facts.voice })}</li>}
        </ul>
      </header>

      <aside className="bub-plobby-join">
        <p className="bub-plobby-join-text">{t('display.join')}</p>
        <div className="bub-plobby-qr">
          <QrCode text={link} label={`${t('online.qr')}: ${link}`} />
        </div>
        <p className="bub-plobby-host">{window.location.host}</p>
        <p className="bub-plobby-code" aria-label={`${t('online.room')} ${room.code}`}>
          {room.code}
        </p>
      </aside>

      <section className="bub-plobby-stage">
        <div className={`bub-plobby-columns bub-plobby-cols-${columns.length}`}>
          {columns.map((column) => (
            <div key={column.team ?? 'alle'} className="bub-plobby-column" data-team={column.team ?? undefined}>
              {column.team !== null && (
                <h2 className="bub-plobby-team">
                  {PARTY_TEAM_ICONS[column.team] ?? '●'} {teams?.names[column.team] ?? t('display.party.team', { n: column.team + 1 })}
                </h2>
              )}
              <div className="bub-plobby-seats" role={canLead ? undefined : 'list'} data-many={lobby.seats.length > 10 || undefined}>
                {column.seats.map(seatCard)}
              </div>
            </div>
          ))}
        </div>

        <div className={`bub-plobby-meadow ${picked ? 'bub-plobby-target' : ''}`} data-party-drop="wait" aria-label={t('display.party.waiting')}>
          <span className="bub-plobby-meadow-label">{picked && seatOfMember(lobby.seats, picked) >= 0 ? t('display.party.dropHere') : t('display.party.waiting')}</span>
          {canLead && picked && seatOfMember(lobby.seats, picked) >= 0 && (
            <button type="button" className="bub-plobby-meadow-drop" onClick={() => place(picked, 'wait')}>
              ⬇ {t('display.party.dropHere')}
            </button>
          )}
          {facts.knockers.length > 0 && (
            <span className="bub-plobby-knock" role="status">
              {t('display.party.knocking', { names: facts.knockers.join(', ') })}
            </span>
          )}
          {waiting.length === 0 && <span className="bub-plobby-meadow-empty">{t('display.party.waitingEmpty')}</span>}
          {waiting.map((m, slot) => {
            const path = wanderPath(m.id, slot, waiting.length);
            const style = { '--x': `${path.x}%`, '--y': `${path.y}%`, '--range': `${path.range}vw`, '--walk': `${path.walk}s`, '--hop': `${path.hop}s`, '--delay': `${path.delay}s` } as CSSProperties;
            const className = `bub-plobby-walker ${fresh.has(m.id) ? 'bub-plobby-fresh' : ''} ${picked === m.id ? 'bub-plobby-picked' : ''}`;
            const inner = (
              <span className="bub-plobby-hopper">
                <Portrait avatar={m.avatar} figure={m.figure} />
                <span className="bub-plobby-name">{m.name}</span>
              </span>
            );
            return canLead ? (
              <button key={m.id} type="button" className={className} style={style} aria-pressed={picked === m.id} aria-label={m.name} onClick={() => clickAvatar(m)} onPointerDown={onAvatarDown(m)}>
                {inner}
              </button>
            ) : (
              <span key={m.id} className={className} style={style}>
                {inner}
              </span>
            );
          })}
        </div>
      </section>

      <footer className="bub-plobby-foot">
        <div className="bub-plobby-ticker" aria-live="polite">
          {arrivals.map((a) => (
            <span key={`${a.id}:${a.at}`} className="bub-plobby-arrival">
              🎉 {t('display.party.arrived', { name: a.name })}
            </span>
          ))}
          {arrivals.length === 0 && full && <span className="bub-plobby-arrival bub-plobby-allhere">🥳 {t('display.party.allHere')}</span>}
          {arrivals.length === 0 && !full && canLead && <span className="bub-plobby-hint">{pickedName ? t('display.party.picked', { name: pickedName }) : t('display.party.leadHint')}</span>}
        </div>
        {canLead && (
          <div className="bub-plobby-actions">
            {teamCount >= 2 && (
              <button type="button" className="bub-plobby-button" onClick={() => send({ type: 'shuffleTeams' })}>
                🔀 {t('display.party.shuffle')}
              </button>
            )}
            {openSeats > 0 && game && (
              <button type="button" className="bub-plobby-button" onClick={() => send({ type: 'fillSeats' })}>
                🤖 {t('display.party.fill')}
              </button>
            )}
            {left === null ? (
              <button type="button" className="bub-plobby-button bub-plobby-go" disabled={!ready} title={ready ? undefined : t('display.party.notReady')} onClick={() => send({ type: 'countdown', on: true })}>
                ▶ {t('display.party.start')}
              </button>
            ) : (
              <button type="button" className="bub-plobby-button" onClick={() => send({ type: 'countdown', on: false })}>
                ✋ {t('display.party.cancel')}
              </button>
            )}
          </div>
        )}
      </footer>

      {drag && (
        <span className="bub-plobby-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <Portrait avatar={drag.avatar} figure={member(drag.id)?.figure} />
        </span>
      )}
      <Confetti burst={burst} />
      {left !== null && (
        <div className="bub-plobby-countdown" role="status" aria-live="assertive">
          <span key={left} className="bub-plobby-number">
            {left > 0 ? left : t('display.party.go')}
          </span>
        </div>
      )}
    </main>
  );
}
