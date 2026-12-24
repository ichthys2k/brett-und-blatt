import { iconNode } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { t } from '../i18n';
import { setTheme, useChosenTheme } from '../lib/look';
import { setSoundSettings, useSoundSettings } from '../lib/sound';

/*
 * Schnellschalter des Menüs: Klänge, Musik und ein dritter Schalter je nach Ort (am Spieltisch „3D“, sonst
 * „Dunkel“). Dieselben Kacheln stehen im Menü-Fenster und in der Schublade am Spieltisch.
 */

/** Ein Mond: im Symbolsatz gibt es keinen. */
const MOON = (
  <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
    <path d="M15 3a9 9 0 1 0 6 14C13 18 9 10 15 3z" fill="#f2d062" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

export interface QuickTile {
  icon: ReactNode;
  label: string;
  on: boolean;
  onToggle: () => void;
}

function Tile({ icon, label, on, onToggle }: QuickTile) {
  return (
    // `aria-pressed` hält die Schublade offen (`closeDrawerOnAction`), `data-bub-keep-open` das Menü-Fenster.
    <button type="button" className="kns-quicktile" aria-pressed={on} data-bub-keep-open="" onClick={onToggle}>
      <span className="kns-quicktile-icon" aria-hidden="true">
        {typeof icon === 'string' ? iconNode(icon) : icon}
      </span>
      <span>{label}</span>
    </button>
  );
}

export function QuickTiles({ third }: { third?: QuickTile }) {
  const settings = useSoundSettings();
  return (
    <div className="kns-quicktiles" role="group" aria-label={t('console.quick.tiles')}>
      <Tile icon="lautsprecher" label={t('console.quick.tileEffects')} on={!settings.effectsOff} onToggle={() => setSoundSettings({ effectsOff: !settings.effectsOff })} />
      <Tile icon="musiknote" label={t('console.options.cat.music')} on={!settings.musicOff} onToggle={() => setSoundSettings({ musicOff: !settings.musicOff })} />
      {third && <Tile {...third} />}
    </div>
  );
}

/** Der dritte Schalter außerhalb der Partie: Dunkel an oder aus. */
export function useDarkTile(): QuickTile {
  const theme = useChosenTheme();
  const dark = theme === 'dark' || (theme === 'auto' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  return { icon: MOON, label: t('console.quick.tileDark'), on: dark, onToggle: () => setTheme(dark ? 'light' : 'dark') };
}
