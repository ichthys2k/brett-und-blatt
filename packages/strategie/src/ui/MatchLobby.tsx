import { TeamMark } from '@brett-und-blatt/hud';
import { KnsButton } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { TEAM_INFO, type RosterEntry } from '../light';
import './lobby.css';

/*
 * Aufstellung vor der Runde für beide Strategie-Spiele: zwei Teams mit Menschen und Bots, darunter die Einstellungen des
 * Spiels (`children`) und der Start. Nur die Raumleitung startet; alle anderen sehen, worauf sie warten.
 */

export interface LobbyChoice<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
}

/** Eine Zeile mit wenigen festen Möglichkeiten (Bots, Dauer, Landschaft). */
export function LobbyOption<T extends string | number>({ label, value, choices, disabled = false, onPick }: { label: string; value: T; choices: readonly LobbyChoice<T>[]; disabled?: boolean; onPick: (v: T) => void }) {
  const hint = choices.find((c) => c.value === value)?.hint;
  return (
    <div className="strat-option" role="group" aria-label={label}>
      <span className="strat-option-label">{label}</span>
      <div className="strat-option-row">
        {choices.map((c) => (
          <button key={c.value} type="button" className="strat-choice bub-game-button" aria-pressed={c.value === value} disabled={disabled} data-choice={c.value} onClick={() => onPick(c.value)}>
            {c.label}
          </button>
        ))}
      </div>
      {hint && <p className="strat-option-hint">{hint}</p>}
    </div>
  );
}

export interface MatchLobbyProps {
  title: string;
  subtitle: string;
  roster: readonly RosterEntry[];
  me: string;
  isHost: boolean;
  ready: boolean;
  online: boolean;
  perTeam: number;
  /** Text eines Platzes ohne Mensch, z. B. „Bot“. */
  emptySeat?: string;
  /** Zusatz hinter dem Namen, z. B. die gewählte Heldin. */
  seatNote?: (entry: RosterEntry) => ReactNode;
  onTeam: (team: 1 | 2) => void;
  onStart: () => void;
  startLabel?: string;
  /** Warum gerade nicht gestartet werden kann. */
  blocked?: string | null;
  code?: string | null;
  copied?: boolean;
  onCopyRoom?: (() => void) | undefined;
  onCreateRoom?: (() => void) | undefined;
  onJoinRoom?: (() => void) | undefined;
  roomBusy?: boolean;
  /** Kurzanleitung in wenigen Zeilen. */
  help?: readonly string[];
  /** Vor der Aufstellung, z. B. die Wahl der Figur. */
  lead?: ReactNode;
  children?: ReactNode;
}

export function MatchLobby(p: MatchLobbyProps) {
  const myTeam = p.roster.find((r) => r.id === p.me)?.team ?? 1;
  return (
    <div className="strat-lobby" data-strat-lobby="">
      {/* `role="dialog"`: Nur in einem Fenster lässt `useWorldIntentGuard` Steuerkreuz, Pfeiltasten und A zu; sonst startet mit dem Controller keine Runde. */}
      <div className="strat-lobby-card bub-game-panel" role="dialog" aria-label={`${p.title}: Aufstellung`}>
        <header className="strat-lobby-head">
          <h1>{p.title}</h1>
          <p>{p.subtitle}</p>
        </header>
        {p.lead}
        <div className="strat-teams">
          {([1, 2] as const).map((team) => {
            const info = TEAM_INFO[team];
            const seats = p.roster.filter((r) => r.team === team);
            const full = seats.length >= p.perTeam;
            return (
              <section key={team} className="strat-team" style={{ ['--strat-team' as string]: info.color }} aria-label={info.name}>
                <h2>
                  <TeamMark mark={info.mark} color={info.color} /> {info.name}
                </h2>
                <ul>
                  {seats.map((r) => (
                    <li key={r.id} className={r.id === p.me ? 'strat-seat strat-seat-me' : 'strat-seat'}>
                      <span className="strat-seat-name">{r.id === p.me && r.name !== 'Du' ? `${r.name} (du)` : r.name}</span>
                      {p.seatNote && <span className="strat-seat-note">{p.seatNote(r)}</span>}
                    </li>
                  ))}
                  {Array.from({ length: Math.max(0, p.perTeam - seats.length) }, (_, i) => (
                    <li key={`frei-${i}`} className="strat-seat strat-seat-free">
                      {p.emptySeat ?? 'Bot'}
                    </li>
                  ))}
                </ul>
                {myTeam !== team && (
                  <button type="button" className="strat-choice bub-game-button" disabled={full} data-team={team} onClick={() => p.onTeam(team)}>
                    {full ? 'Team ist voll' : 'Hierhin wechseln'}
                  </button>
                )}
              </section>
            );
          })}
        </div>
        {p.children}
        {p.help && p.help.length > 0 && (
          <ul className="strat-help">
            {p.help.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}
        <footer className="strat-lobby-foot">
          {p.isHost ? (
            <KnsButton variant="primary" onClick={p.onStart} disabled={!p.ready || Boolean(p.blocked)} data-action="start-round" autoFocus>
              {p.startLabel ?? 'Runde starten'}
            </KnsButton>
          ) : (
            <p className="strat-wait" role="status">
              {p.ready ? 'Warte, bis die Raumleitung startet.' : 'Verbinde mit dem Raum …'}
            </p>
          )}
          {p.blocked && p.isHost && <p className="strat-wait">{p.blocked}</p>}
          {!p.online && p.onCreateRoom && (
            <KnsButton onClick={p.onCreateRoom} disabled={p.roomBusy} data-action="create-room">
              {p.roomBusy ? 'Erstelle …' : 'Online mit anderen'}
            </KnsButton>
          )}
          {!p.online && p.onJoinRoom && (
            <KnsButton onClick={p.onJoinRoom} data-action="join-room">
              Raum beitreten
            </KnsButton>
          )}
          {p.online && p.code && p.onCopyRoom && (
            <KnsButton onClick={p.onCopyRoom} data-action="copy-room">
              {p.copied ? 'Kopiert!' : `Raum ${p.code}: Link kopieren`}
            </KnsButton>
          )}
        </footer>
      </div>
    </div>
  );
}
