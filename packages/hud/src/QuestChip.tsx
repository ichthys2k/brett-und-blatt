import { useEffect } from 'react';
import { useHud } from './HudRoot';
import { questChipCount, questChipFraction, questChipKey, questChipLine, questChipSpeech, type QuestChipData } from './light';

/*
 * Questanzeige (G5 #1970) in der Zielzone oben in der Mitte (links unter dem Menü auf dem Handy hoch): Titel der aktiven Quest,
 * das nächste Ziel mit „n von m“ und ein Balken. Nur Anzeige (kein Fokus, keine Eingabe); der Vorleser bekommt einen Satz,
 * wenn der Schritt wechselt. Nichts blinkt, nichts zählt herunter, kein Mangeltext: eine geschaffte Quest sagt nur „Geschafft“.
 * Die Daten wählt die Web-App aus dem Quest-Stand des Passes; der Baustein kennt kein Quest-Paket.
 */

export interface QuestChipProps {
  quest: QuestChipData;
}

export function QuestChip({ quest }: QuestChipProps) {
  const hud = useHud();
  const speech = questChipSpeech(quest);
  const key = questChipKey(quest);
  useEffect(() => {
    if (key) hud.announce(speech);
    // Nur bei Wechsel der Quest oder des Schritts ansagen, nicht bei jedem Zähler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const compact = hud.form === 'phone-landscape';
  const line = questChipLine(quest);
  const count = questChipCount(quest);
  const fraction = questChipFraction(quest);
  return (
    <div className={`hud-quest${quest.done ? ' hud-quest-done' : ''}${compact ? ' hud-quest-compact' : ''}`} role="group" aria-label={speech} data-hud-quest={quest.id} data-hud-quest-done={quest.done ? '' : undefined}>
      <span className="hud-quest-head" aria-hidden="true">
        <span className="hud-quest-title">{quest.title}</span>
        {count && <span className="hud-quest-count">{count}</span>}
        {quest.binding && <span className="hud-quest-binding">{quest.binding}</span>}
      </span>
      {line && !compact && (
        <span className="hud-quest-line" aria-hidden="true">
          {line}
        </span>
      )}
      <span className="hud-quest-bar" aria-hidden="true">
        <span className="hud-quest-bar-fill" style={{ width: `${Math.round(fraction * 100)}%` }} />
      </span>
    </div>
  );
}
