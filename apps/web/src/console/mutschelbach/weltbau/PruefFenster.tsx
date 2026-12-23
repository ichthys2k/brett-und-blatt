import type { Befund } from '@brett-und-blatt/weltbau';
import { IconKnopf, Schwebe } from './Bausteine';

/** Ergebnis von „Stadt prüfen“ (#2116, Etappe 5): Was klappt beim Spielen nicht? Ein Klick fliegt hin. */
export function PruefFenster({ befunde, onSpring, onNochmal, onZu }: { befunde: readonly Befund[]; onSpring: (p: [number, number]) => void; onNochmal: () => void; onZu: () => void }) {
  return (
    <Schwebe data-testid="weltbau-pruefung" style={{ position: 'absolute', zIndex: 6, right: 10, top: 62, width: 320, maxHeight: 'calc(100% - 200px)', overflowY: 'auto', padding: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <strong style={{ flex: 1 }}>Prüfung der Stadt</strong>
        <IconKnopf symbol="lupe" label="Noch einmal prüfen" onClick={onNochmal} />
        <IconKnopf symbol="kreuz" label="Schließen" onClick={onZu} />
      </div>
      {befunde.length === 0 ? (
        <p style={{ margin: '8px 0 0' }}>Alles in Ordnung: Aufträge spielbar, Stationen erreichbar, keine Zone zu voll.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
          {befunde.map((b, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => onSpring(b.p)}
                style={{ width: '100%', textAlign: 'left', padding: '8px 10px', margin: '3px 0', borderRadius: 8, border: '1px solid rgba(60,40,20,.25)', borderLeft: `5px solid ${b.fehler ? '#c0392b' : '#e0a32b'}`, background: 'rgba(255,255,255,.8)', color: '#2a2118', font: '13px system-ui', cursor: 'pointer' }}
              >
                {b.fehler ? '' : 'Hinweis: '}
                {b.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Schwebe>
  );
}
