import { HudIconView } from '@brett-und-blatt/hud';
import { figurePortraits } from '@brett-und-blatt/strategie/stage';
import { useEffect, useState } from 'react';

import { HEROES, HERO_IDS, SLOTS, type HeroId } from '../heroes';
import { ABILITY_ICONS } from './icons';

/* Auswahl der Figur: Karten mit Bild (nach Art filterbar, der Kasten rollt), dazu die gewählte Figur mit ihren Fähigkeiten in Worten. */

/** Alle Arten in der Reihenfolge ihres ersten Auftretens. */
const roles = (): string[] => [...new Set(HERO_IDS.map((id) => HEROES[id].role))];

export type Portraits = Partial<Record<HeroId, string>>;

/** Bilder aller Figuren in Teamfarbe (einmal gezeichnet, danach aus dem Speicher). */
export function usePortraits(team: 1 | 2): Portraits {
  const [state, setState] = useState<{ team: 1 | 2; urls: Portraits }>({ team, urls: {} });
  useEffect(() => {
    // Erst nach dem ersten Bild der Seite: Das Zeichnen dauert auf schwachen Geräten einen Augenblick.
    const timer = window.setTimeout(() => setState({ team, urls: figurePortraits(HERO_IDS, team) as Portraits }), 30);
    return () => window.clearTimeout(timer);
  }, [team]);
  return state.urls;
}

const EASE = ['', 'Leicht zu spielen', 'Mit etwas Übung', 'Für Geübte'] as const;

export interface HeroPickerProps {
  team: 1 | 2;
  pick: HeroId;
  /** Schon von Mitspielenden gewählt: Kennung der Figur → Name. */
  taken: Readonly<Partial<Record<HeroId, string>>>;
  onPick: (id: HeroId) => void;
}

export function HeroPicker({ team, pick, taken, onPick }: HeroPickerProps) {
  const portraits = usePortraits(team);
  const hero = HEROES[pick];
  const [role, setRole] = useState('');
  const shown = HERO_IDS.filter((id) => !role || HEROES[id].role === role);
  return (
    <section className="sba-picker" aria-label="Wähle deine Figur">
      <div className="sba-roster">
        <div className="sba-filter" role="group" aria-label="Nach Art filtern">
          {['', ...roles()].map((r) => (
            <button key={r} type="button" aria-pressed={r === role} className="sba-chip bub-game-button" onClick={() => setRole(r)}>
              {r || `Alle (${HERO_IDS.length})`}
            </button>
          ))}
        </div>
        <div className="sba-cards" role="radiogroup" aria-label="Figuren">
          {shown.map((id) => {
            const h = HEROES[id];
            const by = taken[id];
            return (
              <button key={id} type="button" role="radio" aria-checked={id === pick} disabled={Boolean(by)} className="sba-card bub-game-button" style={{ ['--sba-hero' as string]: h.color }} data-hero={id} onClick={() => onPick(id)}>
                <span className="sba-card-art">{portraits[id] ? <img src={portraits[id]} alt="" draggable={false} /> : <span className="sba-card-wait" />}</span>
                <span className="sba-card-text">
                  <b>{h.name}</b>
                  <span className="sba-role">{by ? `Gewählt von ${by}` : h.role}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <article className="sba-detail" style={{ ['--sba-hero' as string]: hero.color }} aria-live="polite" data-hero-detail={pick}>
        <header>
          <span className="sba-detail-art">{portraits[pick] && <img src={portraits[pick]} alt="" draggable={false} />}</span>
          <div>
            <h2>{hero.name}</h2>
            <p className="sba-tags">
              <span className="sba-tag sba-tag-role">{hero.role}</span>
              <span className="sba-tag">
                <span className="sba-ease" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <i key={n} className={n <= hero.ease ? 'on' : ''} />
                  ))}
                </span>
                {EASE[hero.ease]}
              </span>
            </p>
            <p className="sba-line">{hero.line}</p>
          </div>
        </header>
        <ul className="sba-abilities">
          {SLOTS.map((slot, i) => {
            const a = hero.abilities[slot];
            return (
              <li key={slot}>
                <span className="sba-ability-icon">
                  <HudIconView icon={ABILITY_ICONS[pick][i]!} />
                  <kbd>{slot.toUpperCase()}</kbd>
                </span>
                <span>
                  <b>{a.name}</b>
                  {i === 3 && <small> ab Stufe 4</small>}
                  <span className="sba-ability-text">{a.describe(1)}</span>
                </span>
              </li>
            );
          })}
          <li className="sba-passive">
            <span className="sba-ability-icon sba-ability-always">★</span>
            <span>
              <b>{hero.passive.name}</b>
              <small> wirkt immer</small>
              <span className="sba-ability-text">{hero.passive.text}</span>
            </span>
          </li>
        </ul>
      </article>
    </section>
  );
}
