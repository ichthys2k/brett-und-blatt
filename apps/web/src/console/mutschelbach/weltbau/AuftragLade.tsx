import { AUFTRAEGE, AUFTRAG_DINGE, AUFTRAG_TITEL, spielbar, WIRKUNGEN, type AuftragArt, type WeltAuftrag, type WirkArt } from '@brett-und-blatt/weltbau';
import type { CSSProperties } from 'react';
import { IconKnopf } from './Bausteine';
import type { AuftragWahl } from './typen';

/*
 * Schublade „Aufträge“ des Welt-Editors (#2116, Etappe 4): Art, Titel und „wenn geschafft, dann“ aus festen Listen; die
 * Stationen setzt man mit Klicks in die Stadt. Belohnt wird nur mit einem Stempel.
 */
const wahl: CSSProperties = { flex: 1, minWidth: 0, padding: 4, borderRadius: 8 };
const zeile: CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', marginTop: 8 };
const knopf = (an: boolean): CSSProperties => ({
  padding: '6px 10px',
  minHeight: 36,
  borderRadius: 10,
  border: an ? '2px solid #2f7bff' : '1px solid rgba(60,40,20,.25)',
  background: an ? 'rgba(47,123,255,.16)' : 'rgba(255,255,255,.75)',
  color: '#2a2118',
  font: '13px system-ui',
  cursor: 'pointer',
});

export function AuftragLade({ wahl: w, aktiv, auftraege, onWahl, onWeg }: { wahl: AuftragWahl; aktiv: boolean; auftraege: readonly WeltAuftrag[]; onWahl: (w: AuftragWahl) => void; onWeg: (id: string) => void }) {
  // Jede Änderung an den Einstellungen gilt für den nächsten neuen Auftrag.
  const neu = (teil: Partial<AuftragWahl>) => onWahl({ ...w, ...teil, aktiv: null, entfernen: false });
  return (
    <div data-testid="weltbau-auftraege">
      <p style={{ margin: '0 0 6px', fontWeight: 600 }}>Was soll man hier tun?</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(Object.keys(AUFTRAEGE) as AuftragArt[]).map((a) => (
          <button key={a} type="button" aria-pressed={w.art === a} style={knopf(w.art === a)} onClick={() => neu({ art: a })}>
            {AUFTRAEGE[a].name}
          </button>
        ))}
      </div>
      <p style={{ margin: '6px 0 0', opacity: 0.8 }}>{AUFTRAEGE[w.art].hilfe}.</p>
      <label style={zeile}>
        Titel
        <select aria-label="Titel" style={wahl} value={w.titel} onChange={(e) => neu({ titel: Number(e.target.value) })}>
          {AUFTRAG_TITEL.map((t, i) => (
            <option key={t} value={i}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {w.art === 'botengang' && (
        <label style={zeile}>
          Bringen
          <select aria-label="Bringen" style={wahl} value={w.ding} onChange={(e) => neu({ ding: Number(e.target.value) })}>
            {AUFTRAG_DINGE.map((t, i) => (
              <option key={t} value={i}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
      <label style={zeile}>
        Wenn geschafft, dann
        <select aria-label="Wenn geschafft, dann" style={wahl} value={w.dann} onChange={(e) => neu({ dann: e.target.value as WirkArt | '' })}>
          <option value="">nichts Besonderes</option>
          {(Object.keys(WIRKUNGEN) as WirkArt[]).map((a) => (
            <option key={a} value={a}>
              {WIRKUNGEN[a].name}
            </option>
          ))}
        </select>
      </label>
      <div style={zeile}>
        <button type="button" style={knopf(aktiv && !w.aktiv && !w.entfernen)} onClick={() => neu({})}>
          Neuer Auftrag
        </button>
        <IconKnopf symbol="loeschen" label="Auftrag wegnehmen (auch mit Umschalt)" aktiv={aktiv && w.entfernen} onClick={() => onWahl({ ...w, entfernen: !w.entfernen })} />
      </div>
      <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
        {auftraege.map((q) => (
          <li key={q.id} style={{ ...zeile, marginTop: 6 }}>
            <button type="button" aria-pressed={w.aktiv === q.id} style={{ ...knopf(w.aktiv === q.id), flex: 1, textAlign: 'left' }} onClick={() => onWahl({ ...w, art: q.a, titel: q.t, ding: q.d ?? w.ding, dann: q.w ?? '', aktiv: q.id, entfernen: false })}>
              {AUFTRAG_TITEL[q.t]} · {AUFTRAEGE[q.a].name} · {q.s.length}/{AUFTRAEGE[q.a].max}
              {!spielbar(q) && ' · noch eine Station'}
            </button>
            <IconKnopf symbol="loeschen" label={`${AUFTRAG_TITEL[q.t]} löschen`} onClick={() => onWeg(q.id)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
