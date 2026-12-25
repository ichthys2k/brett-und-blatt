import { useEffect, useRef, type CSSProperties } from 'react';
import { stickerChessSvg, type StickerType } from './stickerfiguren';

/** Eine lebende Aufkleber-Figur; `delay` versetzt Atmen und Blinzeln, damit nicht alle im Takt wippen. */
export function StickerPiece({ type, white, delay, walking = false }: { type: StickerType; white: boolean; delay?: number; walking?: boolean }) {
  const own = delay ?? (type.charCodeAt(0) * 7 + (white ? 3 : 11)) % 23;
  return (
    <span
      className={`ch-piece-img ch-stk ch-stk-${type} ${walking ? 'ch-stk-walking' : ''}`}
      style={{ '--stk-d': `${-own * 0.37}s` } as CSSProperties}
      // Eigene, feste Zeichnung aus dem Repo.
      dangerouslySetInnerHTML={{ __html: stickerChessSvg(type, white) }}
    />
  );
}

export const STICKER_BATTLE_MS = 2400;

const NAMES: Record<StickerType, string> = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
const BANG: Record<StickerType, string> = { p: 'Pieks!', n: 'Hü-hopp!', b: 'Simsala!', r: 'Rumms!', q: 'Wusch!', k: 'Bonk!' };

/**
 * Kampf der Sticker-Bande: Angreifer und Opfer treten groß über dem Brett gegeneinander an, jede Figurenart auf
 * ihre Weise. Das Opfer sieht Sternchen und purzelt davon; niemand wird verletzt. Antippen oder eine Taste
 * überspringt.
 */
export function StickerBattle({ attacker, attackerWhite, victim, onDone }: { attacker: StickerType; attackerWhite: boolean; victim: StickerType; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const id = window.setTimeout(() => done.current(), STICKER_BATTLE_MS);
    const skip = () => done.current();
    window.addEventListener('keydown', skip);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', skip);
    };
  }, []);
  const label = `Kampf: ${attackerWhite ? 'weißer' : 'schwarzer'} ${NAMES[attacker]} schlägt ${attackerWhite ? 'schwarzen' : 'weißen'} ${NAMES[victim]}`;
  return (
    <div className={`ch-stk-battle ch-stk-by-${attacker}`} role="img" aria-label={label} onPointerDown={() => done.current()}>
      <div className="ch-stk-stage">
        <span className="ch-stk-burst" />
        <div className="ch-stk-atk">
          <StickerPiece type={attacker} white={attackerWhite} delay={3} />
        </div>
        <div className="ch-stk-def">
          <StickerPiece type={victim} white={!attackerWhite} delay={9} />
          <span className="ch-stk-dizzy" aria-hidden="true">
            <i>★</i>
            <i>★</i>
            <i>★</i>
          </span>
        </div>
        <span className="ch-stk-shot" aria-hidden="true">✦</span>
        <span className="ch-stk-bang">{BANG[attacker]}</span>
      </div>
    </div>
  );
}
