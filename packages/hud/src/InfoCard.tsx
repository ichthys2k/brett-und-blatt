import { useEffect } from 'react';
import { HudIconView } from './HudIconView';
import { useHud } from './HudRoot';
import { INFO_CARD_KIND_LABELS, infoCardKey, infoCardLines, infoCardSpeech, type InfoCardData } from './light';

/*
 * Infokarte (G4 #1969): kleine Karte zu dem, was man gerade anschaut. Titel mit Art („Bauwerk“, „Bewohner“, „Ort“), bis zu
 * drei Angaben und – wenn etwas nicht geht – die Sperrgründe, mit Wort „Geht nicht“ (nie nur Farbe oder Symbol). Nur Anzeige:
 * kein Fokus, keine Eingabe; der Vorleser bekommt einen Satz, wenn das Ziel wechselt (gedrosselt über `HudRoot`).
 */

export interface InfoCardProps {
  card: InfoCardData;
  /** Höchstens so viele Angaben; Standard 3, auf der niedrigen Bühne weniger. */
  maxRows?: number;
}

export function InfoCard({ card, maxRows }: InfoCardProps) {
  const hud = useHud();
  const rows = maxRows ?? (hud.form === 'phone-landscape' ? 2 : 3);
  const lines = infoCardLines(card, rows);
  const speech = infoCardSpeech(card, rows);
  const key = infoCardKey(card);
  useEffect(() => {
    if (key) hud.announce(speech);
    // Nur bei Wechsel des Ziels oder der Sperrgründe ansagen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const blocked = lines.blocked.length > 0;
  return (
    <div className={`hud-info${blocked ? ' hud-info-blocked' : ''}`} role="group" aria-label={speech} data-hud-info={card.id} data-hud-info-kind={card.kind}>
      <div className="hud-info-head">
        {card.icon && (
          <span className="hud-info-icon" aria-hidden="true">
            <HudIconView icon={card.icon} />
          </span>
        )}
        <span className="hud-info-titles">
          <span className="hud-info-title">{card.title}</span>
          <span className="hud-info-kind">{card.subtitle?.trim() || INFO_CARD_KIND_LABELS[card.kind]}</span>
        </span>
      </div>
      {lines.rows.length > 0 && (
        <dl className="hud-info-rows" aria-hidden="true">
          {lines.rows.map((row) => (
            <div key={row.label} className="hud-info-row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {blocked &&
        lines.blocked.map((reason) => (
          <p key={reason} className="hud-info-why" data-hud-info-blocked="" aria-hidden="true">
            <strong>Geht nicht:</strong> {reason}
          </p>
        ))}
      {lines.ok && (
        <p className="hud-info-ok" aria-hidden="true">
          {lines.ok}
        </p>
      )}
    </div>
  );
}
