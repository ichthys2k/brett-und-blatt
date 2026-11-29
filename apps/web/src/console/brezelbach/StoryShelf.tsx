import { useEffect } from 'react';
import { CRIB_FIGURES, CRIB_PERCENT, RESIDENTS, TREATS, cribCount, cribOf, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { KnsSection } from '@brett-und-blatt/ui';
import { ALBUM_KEY, sanitizeAlbum } from '../../lib/album';
import { saveFinds } from '../../lib/passRecorder';
import { BREZELBACH_ALBUM_TOTAL } from '../../lib/brezelbachAlbum';
import { useStory } from '../../lib/useStory';
import { cribArt, storyArt, wayArt } from './art';

/*
 * Die Weihnachtsgeschichte im Dorf (W8, #893): Lukas 2 und Matthäus 2, nach dem Kalender erzählt – von der Herbergssuche
 * über Heiligabend bis zu den Königen an Dreikönig. Dazu die Krippe als Sammlung: der Stern von Bethlehem bringt die Figuren,
 * jede lässt alle Gebäude 1 % mehr backen und bleibt für immer. Wer nur die weltliche Saison will, schaltet die Geschichte aus.
 */
export function StoryShelf({ state }: { state: BrezelbachState }) {
  const story = useStory();
  const count = cribCount(state);
  const have = cribOf(state);
  const foundIds = CRIB_FIGURES.filter((f) => (have & f.bit) !== 0).map((f) => f.id);
  const foundKey = foundIds.join(',');

  // Gefundene Figuren ins Album eintragen (Kapitel „Brezelbach“, Gruppe „Krippenfiguren“).
  useEffect(() => {
    if (foundIds.length === 0) return;
    let known: string[] = [];
    try {
      known = Object.keys(sanitizeAlbum(JSON.parse(window.localStorage.getItem(ALBUM_KEY) ?? 'null')).brezelbach?.found ?? {});
    } catch {
      known = [];
    }
    const fresh = foundIds.filter((id) => !known.includes(id));
    if (fresh.length > 0) saveFinds('brezelbach', BREZELBACH_ALBUM_TOTAL, fresh);
  }, [foundKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!story && count === 0) return null;

  const travelling = story && (story.stage === 'herbergssuche' || story.stage === 'koenige');
  const walker = story?.stage === 'koenige' ? wayArt('koenige', '🐪') : wayArt('pilger', '🫏');
  const pct = story ? Math.round(story.progress * 100) : 0;

  return (
    <KnsSection title="Die Weihnachtsgeschichte" hint={story ? story.title : `${count} von ${CRIB_FIGURES.length} Krippenfiguren gesammelt`}>
      {story && (
        <div className="bzb-story">
          <div className="bzb-story-scene">{storyArt(story.scene)}</div>
          <p className="bzb-story-text">{story.text}</p>
          {travelling && (
            <div className="bzb-story-way" role="img" aria-label={story.stage === 'koenige' ? `Die Könige sind zu ${pct} Prozent auf dem Weg zum Stall` : `Maria und Josef sind zu ${pct} Prozent auf dem Weg zum Stall`}>
              <span className="bzb-story-walker" style={{ left: `${pct}%` }} aria-hidden="true">{walker}</span>
              <span className="bzb-story-goal" aria-hidden="true">{wayArt('stall', '🛖')}</span>
            </div>
          )}
          {story.candles > 0 && (
            <p className="bzb-story-candles" aria-label={`Adventskranz: ${story.candles} von 4 Kerzen brennen`}>
              {[1, 2, 3, 4].map((n) => (
                <span key={n} aria-hidden="true" className={n <= story.candles ? 'bzb-candle bzb-candle-lit' : 'bzb-candle'}>
                  {n <= story.candles ? '🕯️' : '▫️'}
                </span>
              ))}
            </p>
          )}
        </div>
      )}
      <p className="bzb-story-hint">Der Stern von Bethlehem bringt dir die Krippenfiguren. Jede lässt alle Gebäude {CRIB_PERCENT} % mehr backen und bleibt für immer.</p>
      <ul className="bzb-crib" aria-label="Krippenfiguren">
        {/* Gefundene Figuren und nur die nächste als Umriss (#1029). */}
        {CRIB_FIGURES.filter((f) => (have & f.bit) !== 0 || f === CRIB_FIGURES.find((g) => (have & g.bit) === 0)).map((figure) => {
          const got = (have & figure.bit) !== 0;
          return (
            <li key={figure.id} className={`bzb-crib-item${got ? ' bzb-crib-have' : ''}`} title={got ? figure.text : undefined}>
              <span className="bzb-crib-art" aria-hidden="true">{cribArt(figure.id, figure.emoji)}</span>
              <span className="bzb-crib-name">{got ? figure.name : <span className="bzb-sr">Noch nicht gefunden</span>}</span>
              {!got && <span aria-hidden="true">?</span>}
            </li>
          );
        })}
      </ul>
      {CRIB_FIGURES.length - count > 1 && <p className="bzb-hidden">{count} von {CRIB_FIGURES.length} Figuren gefunden – die übrigen bringt der Stern nach und nach.</p>}
    </KnsSection>
  );
}
