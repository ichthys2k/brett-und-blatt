import { worldChipSpeech, type WorldChipDaypart, type WorldChipDaypartId, type WorldChipWeather, type WorldChipWeatherId } from './light';

/*
 * Ortsanzeige (G2 #1967): kleine Fläche oben links unter dem Menüknopf mit dem Namen des Ortes, der Tageszeit und – wenn
 * die Welt Wetter hat – dem Wetter, je als Symbol und als Wort. Optional ein Hinweis (z. B. „Dorf 1 · 12/32“) und ein Knopf
 * „Zurück an meinen Platz“, der immer sichtbar bleibt. Nur Daten per Props; das Paket liest keinen Weltzustand.
 */

export interface WorldChipProps {
  /** Name des Ortes (z. B. Brunnen); fehlt er, zeigt die Fläche `fallback`. */
  place: string;
  daypart?: WorldChipDaypart | null;
  weather?: WorldChipWeather | null;
  /** Kleiner Hinweis in der zweiten Zeile (Füllstand, Ruhe bitte). */
  note?: string | null;
  /** Knopf „Zurück an meinen Platz“ (Jugendschutz: immer erreichbar). */
  onHome?: () => void;
  homeLabel?: string;
}

const DAY_LOOK: Readonly<Record<WorldChipDaypartId, string>> = { morning: '#e9a64a', day: '#e0b62f', evening: '#d9703c', night: '#5b6aa8' };
const WEATHER_LOOK: Readonly<Record<WorldChipWeatherId, string>> = { clear: '#e0b62f', cloudy: '#8b95a3', rain: '#4f86b8', snow: '#7fa7c9' };

/** Gezeichnetes Symbol der Tageszeit: Sonne (Tag), Sonne am Horizont (Morgen, Abend), Mond (Nacht). Je mit eigener Form. */
function DaypartSymbol({ id }: { id: WorldChipDaypartId }) {
  const color = DAY_LOOK[id];
  return (
    <svg className="hud-chip-symbol" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" data-daypart={id}>
      {id === 'day' && (
        <g fill={color} stroke={color} strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4.5" stroke="none" />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" fill="none" />
        </g>
      )}
      {(id === 'morning' || id === 'evening') && (
        <g fill={color} stroke={color} strokeWidth="2" strokeLinecap="round">
          <path d="M6 17a6 6 0 0 1 12 0z" stroke="none" />
          <path d="M3 17h18M12 5v3M4.6 9.6l2 2M19.4 9.6l-2 2" fill="none" />
          {id === 'evening' && <path d="M8 21h8" fill="none" />}
        </g>
      )}
      {id === 'night' && <path d="M15.5 3.5a8.5 8.5 0 1 0 5 14.8A7 7 0 0 1 15.5 3.5z" fill={color} />}
    </svg>
  );
}

/** Symbol des Wetters: Sonne, Wolke, Wolke mit Tropfen, Wolke mit Flocken. */
function WeatherSymbol({ id }: { id: WorldChipWeatherId }) {
  const color = WEATHER_LOOK[id];
  return (
    <svg className="hud-chip-symbol" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" data-weather={id}>
      {id === 'clear' ? (
        <circle cx="12" cy="12" r="5" fill={color} />
      ) : (
        <>
          <path d="M7 16.5a4 4 0 0 1 .6-7.9 5.5 5.5 0 0 1 10.6 1.4A3.3 3.3 0 0 1 17.5 16.5z" fill={color} />
          {id === 'rain' && <path d="M8.5 19l-1 2M12.5 19l-1 2M16.5 19l-1 2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />}
          {id === 'snow' && (
            <g fill={color}>
              <circle cx="8.5" cy="20" r="1.2" />
              <circle cx="12.5" cy="20.5" r="1.2" />
              <circle cx="16.5" cy="20" r="1.2" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}

export function WorldChip({ place, daypart, weather, note, onHome, homeLabel = 'Zurück an meinen Platz' }: WorldChipProps) {
  const speech = worldChipSpeech({ place, daypart, weather, note });
  const second = [daypart?.label, weather?.label, note].filter((s): s is string => Boolean(s && s.trim()));
  return (
    <div className="hud-chip" data-hud-world="" role="group" aria-label={speech}>
      <span className="hud-chip-symbols" aria-hidden="true">
        {daypart && <DaypartSymbol id={daypart.id} />}
        {weather && weather.id !== 'clear' && <WeatherSymbol id={weather.id} />}
      </span>
      <span className="hud-chip-text">
        <span className="hud-chip-place" data-hud-world-place="" aria-live="polite">
          {place}
        </span>
        {second.length > 0 && (
          <span className="hud-chip-sub" data-hud-world-sub="">
            {second.join(' · ')}
          </span>
        )}
      </span>
      {onHome && (
        <button type="button" className="hud-chip-home bub-game-button" data-hud-world-home="" aria-label={homeLabel} title={homeLabel} onClick={onHome}>
          <span aria-hidden="true">⌂</span>
        </button>
      )}
    </div>
  );
}
