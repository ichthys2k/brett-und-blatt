import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { motionAllowed } from '../../lib/motionAllowed';

/*
 * Freie Spielwahl (#1644): Wünschen sich die beiden Verschiedenes, entscheidet der Münzwurf. Gelost hat der Server
 * (`pickGame`), hier wird sein Ergebnis nur gezeigt – beide Geräte sehen dasselbe, Neuladen wirft nicht neu.
 */

/** Dauer des Wurfs; dieselbe Zeit steht bei `.kns-coin-throw` in console.css. */
export const COIN_FLIP_MS = 2600;

export interface CoinSide {
  name: string;
  game: string;
  emoji: string;
}

export interface CoinFlipProps {
  /** Die beiden Wünsche, Seite 0 und 1 der Partie. */
  sides: readonly [CoinSide, CoinSide];
  winner: 0 | 1;
  /** Die eigene Seite, damit dort „Du gewinnst“ steht. */
  you: number;
  /** Merker je Partie: Der Wurf läuft je Sitzung nur einmal, danach liegt die Münze still. */
  seenKey: string;
}

const seen = (key: string): boolean => {
  try {
    return sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};

export function CoinFlip({ sides, winner, you, seenKey }: CoinFlipProps) {
  const [flying, setFlying] = useState(() => motionAllowed() && !seen(seenKey));
  useEffect(() => {
    if (!flying) return;
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(seenKey, '1');
      } catch {
        // Ohne Speicher läuft der Wurf beim nächsten Mal eben noch einmal.
      }
      setFlying(false);
    }, COIN_FLIP_MS);
    return () => window.clearTimeout(timer);
  }, [flying, seenKey]);
  const [a, b] = sides;
  const won = sides[winner];
  return (
    <div className="kns-coin">
      <p className="kns-coin-wishes">{t('tournament.coin.wishes', { a: a.name, gameA: a.game, b: b.name, gameB: b.game })}</p>
      <div className={flying ? 'kns-coin-stage kns-coin-throw' : 'kns-coin-stage'} aria-hidden="true">
        <div className={`kns-coin-disc kns-coin-lands-${winner}`}>
          {sides.map((side, index) => (
            <span key={index} className={`kns-coin-face kns-coin-face-${index}`}>
              <span className="kns-coin-emoji">{side.emoji}</span>
              <span className="kns-coin-name">{side.name}</span>
            </span>
          ))}
        </div>
      </div>
      <p className="kns-coin-result" role="status">
        {flying ? t('tournament.coin.flying') : winner === you ? t('tournament.coin.youWon', { game: won.game }) : t('tournament.coin.won', { name: won.name, game: won.game })}
      </p>
    </div>
  );
}
