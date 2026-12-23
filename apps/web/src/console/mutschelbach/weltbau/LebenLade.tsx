import { anzahlMax, REVIER, SAETZE, TIERE, type TierArt, type WesenArt } from '@brett-und-blatt/weltbau';
import type { CSSProperties } from 'react';
import { IconKnopf, TeilBild } from './Bausteine';
import type { LebenWahl } from './typen';

/*
 * Schublade „Bewohner und Tiere“ des Welt-Editors (#2116, Etappe 3): Wer soll wo leben? Man setzt ein Revier; wie sie
 * sich darin bewegen, rechnet das Spiel. Bewohner sagen nur einen der festen Sätze.
 */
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

const regler: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', marginTop: 10 };

export function LebenLade({ leben, aktiv, onLeben, anzahl }: { leben: LebenWahl; aktiv: boolean; onLeben: (l: LebenWahl) => void; anzahl: number }) {
  const waehle = (art: WesenArt) => onLeben({ ...leben, art, anzahl: Math.min(leben.anzahl, anzahlMax(art)), entfernen: false });
  const an = (art: WesenArt) => aktiv && !leben.entfernen && leben.art === art;
  return (
    <div data-testid="weltbau-leben">
      <p style={{ margin: '0 0 6px', fontWeight: 600 }}>Wer soll hier leben?</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" aria-label="Bewohner" title="Bewohner" aria-pressed={an('bewohner')} style={kachel(an('bewohner'))} onClick={() => waehle('bewohner')}>
          <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 56, height: 56, fontSize: 12 }}>
            <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="12" cy="7" r="4" />
              <path d="M4 21c0-5 3.5-8 8-8s8 3 8 8" />
            </svg>
          </span>
          <span aria-hidden="true">Bewohner</span>
        </button>
        {(Object.keys(TIERE) as TierArt[]).map((a) => (
          <button key={a} type="button" aria-label={TIERE[a].name} title={TIERE[a].name} aria-pressed={an(a)} style={kachel(an(a))} onClick={() => waehle(a)}>
            <TeilBild kit={TIERE[a].kit} model={TIERE[a].model} size={56} />
            <span aria-hidden="true">{TIERE[a].name}</span>
          </button>
        ))}
      </div>
      <label style={regler}>
        Anzahl
        <input type="range" aria-label="Anzahl" min={1} max={anzahlMax(leben.art)} step={1} value={leben.anzahl} onChange={(e) => onLeben({ ...leben, anzahl: Number(e.target.value) })} style={{ flex: 1 }} />
        <span style={{ minWidth: 42 }}>{leben.anzahl}</span>
      </label>
      <label style={regler}>
        Revier
        <input type="range" aria-label="Revier" min={REVIER.min} max={REVIER.max} step={1} value={leben.radius} onChange={(e) => onLeben({ ...leben, radius: Number(e.target.value) })} style={{ flex: 1 }} />
        <span style={{ minWidth: 42 }}>{leben.radius} m</span>
      </label>
      {leben.art === 'bewohner' && (
        <label style={regler}>
          Sagt
          <select aria-label="Sagt" value={leben.satz} onChange={(e) => onLeben({ ...leben, satz: Number(e.target.value) })} style={{ flex: 1, minWidth: 0, padding: 4, borderRadius: 8 }}>
            {SAETZE.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
        <IconKnopf symbol="loeschen" label="Revier wegnehmen (auch mit Umschalt)" aktiv={aktiv && leben.entfernen} onClick={() => onLeben({ ...leben, entfernen: !leben.entfernen })} />
        <span style={{ opacity: 0.8 }}>{anzahl === 1 ? '1 Revier' : `${anzahl} Reviere`}</span>
      </div>
    </div>
  );
}
