import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';

const GO_MS = 700;

/**
 * Startzähler 3-2-1 über dem Spielfeld (#2313). Die Zahl kommt aus dem Spielstand (`GameUi.startCountdown`), hier wird nur
 * angezeigt: Solange gezählt wird, ist das Spielfeld verdeckt – sonst suchte man schon vor dem Start. „Los!“ fängt keine
 * Eingaben ab.
 */
export function StartCountdown({ count }: { count: number | null }) {
  const [go, setGo] = useState(false);
  const before = useRef(count);
  useEffect(() => {
    const counted = (before.current ?? 0) > 0;
    before.current = count;
    if (count !== 0 || !counted) {
      setGo(false);
      return;
    }
    setGo(true);
    const timer = window.setTimeout(() => setGo(false), GO_MS);
    return () => window.clearTimeout(timer);
  }, [count]);

  const counting = (count ?? 0) > 0;
  if (!counting && !go) return null;
  return (
    <div className="bub-start-count" data-counting={counting || undefined} role="status" aria-live="assertive">
      <span key={counting ? count : 'los'}>{counting ? count : t('play.countdownGo')}</span>
    </div>
  );
}
