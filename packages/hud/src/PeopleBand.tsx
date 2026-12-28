import { Icon, KnsButton, KnsDialog, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useHud } from './HudRoot';
import { portalTarget } from './WorldMenu';
import { PEOPLE_UPDATE_MS, orderPeople, peopleSummary, personStatus, type PeoplePerson } from './light';
import { useXrPublish, xrPeopleSlot } from './xrMenuStore';

/*
 * Leuteband (Vorhaben #1964, G1 #1966): oben rechts in jeder Welt, am selben Platz. Zeigt die Party zuerst, dann die
 * übrigen Mitspieler als kleine Gesichter mit „spricht“, „stumm“ und „bereit“; antippen öffnet die Liste mit
 * Stummschalten, Ausblenden und Melden. Alle Daten und Handlungen kommen über Props (keine Netzlogik im Paket). Die
 * Anzeige folgt den Daten höchstens viermal je Sekunde (`PEOPLE_UPDATE_MS`, Leitplanke 8), nie je Bild.
 */

export interface PeopleBandAction {
  id: string;
  label: string;
  hint?: string;
  onSelect: () => void;
}

export interface PeopleBandProps {
  people: readonly PeoplePerson[];
  /** Gesicht einer Person (z. B. das Bild aus dem Pass); ohne: Anfangsbuchstabe. */
  avatarOf?: (person: PeoplePerson) => ReactNode;
  onMute?: (id: string, mute: boolean) => void;
  onHide?: (id: string, hide: boolean) => void;
  onReport?: (id: string) => void;
  /** Melden ohne Rückfrage: Die VR-Tafel fragt selbst nach (die Rückfrage am Bildschirm sieht man in der Brille nicht). */
  onReportConfirmed?: (id: string) => void;
  /** „In meine Party einladen“ (nur, wo die App es anbietet). */
  onInvite?: (id: string) => void;
  /** Folgen ein- und ausschalten; nur für Personen mit `canFollow` bzw. `following`. */
  onFollow?: (id: string) => void;
  /** Weitere Einträge in der Liste (z. B. „Party öffnen“, „Sagen und Leute“). */
  actions?: readonly PeopleBandAction[];
  /** Bedienelemente im Band selbst (z. B. der Sprachknopf eines Raums). */
  tools?: ReactNode;
  /** Umwelt vor den Gesichtern (Tageszeit, Wetter, Ort). */
  env?: ReactNode;
  /** Höchstzahl der Gesichter im Band (Standard 4); der Rest steht als „+n“. */
  maxFaces?: number;
  /** Selbst fest oben rechts setzen (Welten ohne `HudRoot`). */
  fixed?: boolean;
  className?: string;
}

/** Folgt `value` höchstens alle `ms` Millisekunden; gleicher Inhalt löst nichts aus. */
export function useThrottledValue<T>(value: T, ms: number, key: string): T {
  const [shown, setShown] = useState({ value, key });
  const latest = useRef({ value, key });
  latest.current = { value, key };
  const last = useRef(0);
  const timer = useRef<number | null>(null);
  useEffect(() => {
    if (key === shown.key) return;
    const wait = last.current + ms - Date.now();
    if (wait <= 0) {
      last.current = Date.now();
      setShown(latest.current);
      return;
    }
    if (timer.current !== null) return;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      last.current = Date.now();
      setShown(latest.current);
    }, wait);
  }, [key, ms, shown.key]);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  return shown.value;
}

function Face({ person, avatarOf }: { person: PeoplePerson; avatarOf?: (person: PeoplePerson) => ReactNode }) {
  const own = avatarOf?.(person);
  return (
    <span className="hud-face" data-party={person.party ? '' : undefined} data-speaking={person.speaking ? '' : undefined} data-away={person.away ? '' : undefined} data-ready={person.ready ? '' : undefined} aria-hidden="true">
      {own ?? <span className="hud-face-letter">{(person.name.trim()[0] ?? '?').toUpperCase()}</span>}
      {(person.muted || person.micOff) && (
        <span className="hud-face-mark">
          <Icon name="lautsprecher-aus" size={14} />
        </span>
      )}
      {person.ready && !person.muted && !person.micOff && (
        <span className="hud-face-mark hud-face-ready">
          <Icon name="haken-einfach" size={14} />
        </span>
      )}
    </span>
  );
}

export function PeopleBand({ people, avatarOf, onMute, onHide, onReport, onReportConfirmed, onInvite, onFollow, actions = [], tools, env, maxFaces = 4, fixed = false, className = '' }: PeopleBandProps) {
  // VR-Menü (`XrHud`): dieselben Personen und Rückrufe.
  const calls = useRef({ onMute, onHide, onReportConfirmed });
  calls.current = { onMute, onHide, onReportConfirmed };
  useXrPublish(xrPeopleSlot, JSON.stringify([people, Boolean(onMute), Boolean(onHide), Boolean(onReportConfirmed)]), () => ({
    people,
    ...(calls.current.onMute ? { mute: (id: string, mute: boolean) => calls.current.onMute?.(id, mute) } : {}),
    ...(calls.current.onHide ? { hide: (id: string, hide: boolean) => calls.current.onHide?.(id, hide) } : {}),
    ...(calls.current.onReportConfirmed ? { report: (id: string) => calls.current.onReportConfirmed?.(id) } : {}),
  }));
  const key = JSON.stringify(people);
  const shown = useThrottledValue(people, PEOPLE_UPDATE_MS, key);
  const [open, setOpen] = useState(false);
  const hud = useHud();
  const ordered = orderPeople(shown).filter((p) => !p.hidden || p.party);
  const faces = ordered.slice(0, maxFaces);
  const more = ordered.length - faces.length;
  const summary = peopleSummary(shown);
  const hasParty = shown.some((p) => p.party);
  return (
    <div className={`hud-people${fixed ? ' hud-people-fixed' : ''} ${className}`.trim()} data-hud-people="" data-count={shown.length}>
      {env && <div className="hud-people-env">{env}</div>}
      {tools && <div className="hud-people-tools">{tools}</div>}
      <button type="button" className="hud-people-band bub-game-button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Leute: ${summary}`} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(true)}>
        <Icon name={hasParty ? 'personen' : 'person'} className="hud-people-icon" />
        {faces.length === 0 ? (
          <span className="hud-people-alone">Allein</span>
        ) : (
          <span className="hud-people-faces">
            {faces.map((p) => (
              <Face key={p.id} person={p} avatarOf={avatarOf} />
            ))}
            {more > 0 && <span className="hud-people-more">+{more}</span>}
          </span>
        )}
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <KnsDialog title="Leute hier" size="m" onClose={() => setOpen(false)} className="hud-people-dialog bub-game-panel" data-hud-people-dialog="">
            {(['party', 'others'] as const).map((group) => {
              const list = orderPeople(shown).filter((p) => (group === 'party' ? p.party : !p.party));
              if (group === 'party' && list.length === 0) return null;
              return (
                <KnsSection key={group} title={group === 'party' ? 'Deine Party' : 'Mitspieler hier'}>
                  {list.length === 0 && <p className="kns-row-hint">Sonst ist noch niemand da.</p>}
                  <ul className="hud-people-list">
                    {list.map((p) => (
                      <li key={p.id} className="hud-people-row" data-hud-person={p.id}>
                        <Face person={p} avatarOf={avatarOf} />
                        <span className="hud-people-name">
                          <strong>{p.name}</strong>
                          {personStatus(p) && <span className="kns-row-hint">{personStatus(p)}</span>}
                        </span>
                        {!p.you && (
                          <span className="hud-people-actions">
                            {(p.canFollow || p.following) && onFollow && (
                              <KnsButton
                                variant="quiet"
                                data-hud-follow=""
                                onClick={() => {
                                  setOpen(false);
                                  onFollow(p.id);
                                }}
                                aria-label={p.following ? `${p.name} nicht mehr folgen` : `${p.name} folgen`}
                              >
                                {p.following ? 'Nicht mehr folgen' : 'Folgen'}
                              </KnsButton>
                            )}
                            {p.canInvite && onInvite && (
                              <KnsButton
                                variant="quiet"
                                data-hud-invite=""
                                onClick={() => {
                                  setOpen(false);
                                  onInvite(p.id);
                                }}
                                aria-label={`${p.name} in meine Party einladen`}
                              >
                                Einladen
                              </KnsButton>
                            )}
                            {p.canMute && onMute && (
                              <KnsButton variant="quiet" onClick={() => onMute(p.id, !p.muted)} aria-label={`${p.name} ${p.muted ? 'wieder hören' : 'stumm schalten'}`}>
                                {p.muted ? 'Hören' : 'Stumm'}
                              </KnsButton>
                            )}
                            {p.canHide && onHide && (
                              <KnsButton variant="quiet" onClick={() => onHide(p.id, !p.hidden)} aria-label={`${p.name} ${p.hidden ? 'wieder einblenden' : 'für mich ausblenden'}`}>
                                {p.hidden ? 'Einblenden' : 'Ausblenden'}
                              </KnsButton>
                            )}
                            {p.canReport && onReport && (
                              <KnsButton variant="quiet" disabled={p.reported} onClick={() => onReport(p.id)} aria-label={`${p.name} melden`}>
                                {p.reported ? 'Gemeldet' : 'Melden'}
                              </KnsButton>
                            )}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </KnsSection>
              );
            })}
            {actions.length > 0 && (
              <KnsSection>
                {actions.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="kns-row kns-row-button hud-menu-row"
                    data-hud-people-action={a.id}
                    onClick={() => {
                      setOpen(false);
                      a.onSelect();
                    }}
                  >
                    <span className="kns-row-text">
                      <span className="kns-row-label">{a.label}</span>
                      {a.hint && <span className="kns-row-hint">{a.hint}</span>}
                    </span>
                    <span className="kns-row-control" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
              </KnsSection>
            )}
          </KnsDialog>,
          portalTarget(hud.portal),
        )}
    </div>
  );
}
