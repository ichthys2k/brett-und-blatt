import { KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { FEST_IDS, pastryText } from '@brett-und-blatt/brezelbach';
import { FESTIVALS } from '@brett-und-blatt/brezelbach';
import { goldenSoundEnabled, setGoldenSoundEnabled, usePastry } from '../../lib/brezelbachStore';
import { festEnabled, onFestSettings, setFestEnabled } from '../../lib/festSettings';
import { onSeasonSetting, seasonEventsEnabled, seasonMusicEnabled, setSeasonEventsEnabled, setSeasonMusicEnabled, setSnowEnabled, setStoryEnabled, snowEnabled, storyEnabled } from '../../lib/seasonEvent';
import { useSeasonEvent } from '../../lib/useSeasonEvent';

/** Schalter für Goldene Brezel und Jahreszeiten-Events: gemeinsam für das Hamburgermenü und die Einstellungen von Brezelbach. */
export function BrezelbachSettingsToggles({ withSeasons = true }: { withSeasons?: boolean } = {}) {
  const seasonEvent = useSeasonEvent();
  const pastry = usePastry();
  const [, bump] = useState(0);
  useEffect(() => onSeasonSetting(() => bump((n) => n + 1)), []);
  useEffect(() => onFestSettings(() => bump((n) => n + 1)), []);
  const [goldenSound, setGoldenSound] = useState(goldenSoundEnabled);
  return (
    <>
      <KnsSection title={pastryText('Mutschelland: Goldene Mutschel', pastry)}>
        <KnsToggleRow
          label={pastryText('Glöckchen, wenn eine goldene Mutschel erscheint', pastry)}
          hint={pastryText('Ein leiser Klang, damit du sie auch hörst.', pastry)}
          checked={goldenSound}
          onChange={(on) => {
            setGoldenSoundEnabled(on);
            setGoldenSound(on);
          }}
        />
      </KnsSection>
      {withSeasons && <KnsSection title="Mutschelland: Jahreszeiten-Events" hint="Zum 1. Advent beginnt die Weihnachtsbäckerei, zu Dreikönig endet sie.">
        <KnsToggleRow label="Feste in Mutschelland feiern" hint={seasonEvent ? 'Gerade ist Weihnachtsbäckerei.' : 'Gerade läuft kein Fest.'} checked={seasonEventsEnabled()} onChange={(on) => setSeasonEventsEnabled(on)} />
        {FEST_IDS.map((id) => (
          <KnsToggleRow key={id} label={`${FESTIVALS[id].emoji} ${FESTIVALS[id].name} feiern`} hint={`${FESTIVALS[id].text} Aus: das Fest läuft nicht, Gefundenes bleibt.`} checked={festEnabled(id)} onChange={(on) => setFestEnabled(id, on)} />
        ))}
        <KnsToggleRow label="Weihnachtsgeschichte erzählen" hint="Stall, Krippe, Hirten und Könige im Dorf. Aus: nur die weltliche Weihnachtsbäckerei." checked={storyEnabled()} onChange={(on) => setStoryEnabled(on)} />
        <KnsToggleRow label="Schnee über der ganzen Seite" hint="Leise fallende Flocken, Schneehaube und Eisblumen. Bei „weniger Bewegung“ liegt nur die ruhige Schneehaube." checked={snowEnabled()} onChange={(on) => setSnowEnabled(on)} />
        <KnsToggleRow label="Weihnachtsmusik auf dieser Seite" hint="Eigene Weihnachtslieder, nur hier und nur in der Saison. Lautstärke und „Musik aus“ stehen unter Einstellungen, Ton." checked={seasonMusicEnabled()} onChange={(on) => setSeasonMusicEnabled(on)} />
      </KnsSection>}
    </>
  );
}
