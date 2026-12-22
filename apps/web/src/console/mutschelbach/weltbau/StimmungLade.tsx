import { HudIconView } from '@brett-und-blatt/hud';
import { symbolIcon } from '@brett-und-blatt/hud/light';
import { TAGESZEITEN, WETTERLAGEN, wirkRadius, WIRKUNGEN, type Stimmung, type Tageszeit, type Wetter, type WirkArt } from '@brett-und-blatt/weltbau';
import type { CSSProperties } from 'react';
import { IconKnopf } from './Bausteine';
import type { WirkWahl } from './typen';

/*
 * Schublade „Stimmung“ des Welt-Editors (#2116, Etappe 2): Tageszeit und Wetter der ganzen Stadt, dazu Wirkungen, die man
 * an einen Ort setzt.
 */
const ZEICHEN: Record<Tageszeit | Wetter | WirkArt, string> = {
  tag: 'sonne', morgen: 'sonnenaufgang', abend: 'sonnenuntergang', nacht: 'mond', lauf: 'drehen',
  klar: 'wetter', bewoelkt: 'wolke', nebel: 'nebel', regen: 'regen', schnee: 'flocke',
  schmetterlinge: 'schmetterling', gluehwuermchen: 'stern', blaetter: 'blatt', rauch: 'rauch', licht: 'laterne',
  voegel: 'vogel', grillen: 'note', froesche: 'frosch', bach: 'welle',
};

const kachel = (an: boolean): CSSProperties => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 2,
  width: 76,
  padding: '6px 2px',
  borderRadius: 10,
  border: an ? '2px solid #2f7bff' : '1px solid rgba(60,40,20,.25)',
  background: an ? 'rgba(47,123,255,.16)' : 'rgba(255,255,255,.75)',
  color: '#2a2118',
  font: '12px system-ui',
  cursor: 'pointer',
});

const reihe: CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap' };
const titel: CSSProperties = { margin: '12px 0 6px', fontWeight: 600 };

function Kachel({ zeichen, name, an, onClick }: { zeichen: string; name: string; an: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={name} title={name} aria-pressed={an} style={kachel(an)} onClick={onClick}>
      <span aria-hidden="true" style={{ display: 'grid', width: 26, height: 26 }}>
        <HudIconView icon={symbolIcon(zeichen)} />
      </span>
      <span aria-hidden="true" lang="de" style={{ textAlign: 'center', hyphens: 'auto', overflowWrap: 'anywhere', maxWidth: '100%' }}>{name.split(' (')[0]}</span>
    </button>
  );
}

export function StimmungLade({ stimmung, onStimmung, wirk, aktiv, onWirk, anzahl }: { stimmung: Stimmung; onStimmung: (s: Stimmung) => void; wirk: WirkWahl; aktiv: boolean; onWirk: (w: WirkWahl) => void; anzahl: number }) {
  const [, min, max] = WIRKUNGEN[wirk.art].radius;
  return (
    <div data-testid="weltbau-stimmung">
      <p style={{ ...titel, marginTop: 0 }}>Tageszeit (ganze Stadt)</p>
      <div style={reihe}>
        {(Object.keys(TAGESZEITEN) as Tageszeit[]).map((z) => (
          <Kachel key={z} zeichen={ZEICHEN[z]} name={TAGESZEITEN[z]} an={stimmung.zeit === z} onClick={() => onStimmung({ ...stimmung, zeit: z })} />
        ))}
      </div>
      <p style={titel}>Wetter (ganze Stadt)</p>
      <div style={reihe}>
        {(Object.keys(WETTERLAGEN) as Wetter[]).map((w) => (
          <Kachel key={w} zeichen={ZEICHEN[w]} name={WETTERLAGEN[w]} an={stimmung.wetter === w} onClick={() => onStimmung({ ...stimmung, wetter: w })} />
        ))}
      </div>
      <p style={titel}>An einen Ort setzen</p>
      <div style={reihe}>
        {(Object.keys(WIRKUNGEN) as WirkArt[]).map((a) => (
          <Kachel key={a} zeichen={ZEICHEN[a]} name={WIRKUNGEN[a].name} an={aktiv && !wirk.entfernen && wirk.art === a} onClick={() => onWirk({ art: a, radius: WIRKUNGEN[a].radius[0], entfernen: false })} />
        ))}
      </div>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 10 }}>
        Reichweite
        <input type="range" aria-label="Reichweite" min={min} max={max} step={0.5} value={wirk.radius} onChange={(e) => onWirk({ ...wirk, radius: wirkRadius(wirk.art, Number(e.target.value)) })} style={{ flex: 1 }} />
        <span style={{ minWidth: 42 }}>{wirk.radius} m</span>
      </label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
        <IconKnopf symbol="loeschen" label="Wirkung wegnehmen (auch mit Umschalt)" aktiv={aktiv && wirk.entfernen} onClick={() => onWirk({ ...wirk, entfernen: !wirk.entfernen })} />
        <span style={{ opacity: 0.8 }}>{anzahl === 1 ? '1 Wirkung gesetzt' : `${anzahl} Wirkungen gesetzt`}</span>
      </div>
    </div>
  );
}
