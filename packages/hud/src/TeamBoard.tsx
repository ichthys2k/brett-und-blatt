import { KnsDialog } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { TeamMark } from './TeamMark';
import { percent, type TeamBoardTeam } from './light';

/*
 * Teamtafel: beide Teams mit Teamwert, je Figur nur Stufe, Zustand und Trockenheit – keine Punkte und keine Rangfolge
 * einzelner Menschen; die Reihenfolge kommt unverändert vom Aufrufer.
 */
export interface TeamBoardProps {
  title: string;
  teams: readonly TeamBoardTeam[];
  note?: string;
  onClose: () => void;
}

export function TeamBoard({ title, teams, note, onClose }: TeamBoardProps) {
  return (
    <KnsDialog title={title} onClose={onClose} size="l" className="hud-window hud-teamboard" data-hud-teamboard="">
      <div className="hud-teams">
        {teams.map((t) => (
          <section key={t.name} className="hud-team" style={{ borderTopColor: t.color }} aria-label={`${t.name}: ${t.total}`}>
            <header className="hud-team-head">
              <TeamMark mark={t.mark} color={t.color} />
              <h3>{t.name}</h3>
              <b>{t.total}</b>
            </header>
            <ul>
              {t.members.map((m) => (
                <li key={m.id} className={`hud-member${m.mine ? ' hud-member-mine' : ''}`} data-hud-member={m.id}>
                  <HudIconView icon={m.icon} />
                  <span className="hud-member-name">
                    <span>
                      {m.name}
                      {m.mine && <em> (du)</em>}
                    </span>
                    <small>
                      {[m.level !== undefined ? `Stufe ${m.level}` : '', m.state].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  {m.dry !== undefined && (
                    <span className="hud-member-dry">
                      <span className="hud-sr">{m.dry <= 0 ? 'nass' : `${percent(m.dry)} Prozent trocken`}</span>
                      <span className="hud-meterbar" aria-hidden="true">
                        <span style={{ width: `${percent(m.dry)}%` }} />
                      </span>
                      <small aria-hidden="true">{m.dry <= 0 ? 'nass' : `${percent(m.dry)} %`}</small>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {note && <p className="hud-teams-note">{note}</p>}
    </KnsDialog>
  );
}
