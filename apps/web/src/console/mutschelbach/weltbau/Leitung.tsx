import { askConfirm, askText } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { leitungsAufruf, type Person, type Sicherung } from '../../../lib/baustelleLeitung';
import { paths } from '../../../lib/router';
import { Schwebe } from './Bausteine';

/*
 * Leitung der gemeinsamen Baustelle (#2116) für den Betreiber: Einladungen, Baustopp, Sicherungen und „alles von einer
 * Person aus einem Zeitraum zurücknehmen“. Der Betreiber-Schlüssel bleibt nur im Speicher dieses Fensters.
 */

const zeit = (z: number): string => new Date(z).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/** Wert für `datetime-local` in Ortszeit. */
const ortszeit = (z: number): string => new Date(z - new Date(z).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const knopf: React.CSSProperties = { padding: '5px 10px', borderRadius: 8, border: '1px solid rgba(60,40,20,.35)', background: '#fff', font: '600 13px system-ui', cursor: 'pointer', color: '#2a2118' };

export function Leitung({ onSchliessen }: { onSchliessen: () => void }) {
  const [schluessel, setSchluessel] = useState<string | null>(null);
  const [personen, setPersonen] = useState<Person[]>([]);
  const [sicherungen, setSicherungen] = useState<Sicherung[]>([]);
  const [stopp, setStopp] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [wahl, setWahl] = useState('');
  const [von, setVon] = useState(() => ortszeit(Date.now() - 86_400_000));
  const [bis, setBis] = useState(() => ortszeit(Date.now() + 3_600_000));
  const [widerrufbar, setWiderrufbar] = useState<number | null>(null);

  async function ruf<T>(key: string, body: Record<string, unknown>): Promise<T | null> {
    const r = await leitungsAufruf<T>(key, body);
    if (r.ok) return r.wert;
    setMeldung(r.status === 401 ? 'Der Betreiber-Schlüssel stimmt nicht.' : r.status === 404 ? 'Die Baustelle ist auf dem Server nicht eingeschaltet.' : 'Das hat nicht geklappt.');
    return null;
  }
  async function lade(key: string) {
    const p = await ruf<{ personen: Person[]; stopp: boolean }>(key, { action: 'personen' });
    if (!p) return false;
    setPersonen(p.personen);
    setStopp(p.stopp);
    setSicherungen((await ruf<{ sicherungen: Sicherung[] }>(key, { action: 'sicherungen' }))?.sicherungen ?? []);
    return true;
  }
  const anmelden = async () => {
    const k = await askText({ title: 'Betreiber-Schlüssel', text: 'Bleibt nur offen, solange dieses Fenster offen ist, und wird nicht gespeichert.', action: 'Anmelden', secret: true });
    if (!k) return;
    setMeldung(null);
    if (await lade(k)) setSchluessel(k);
  };

  const einladen = async (k: string) => {
    const kuerzel = await askText({ title: 'Wen lädst du ein?', text: 'Ein Kürzel, an dem du die Person wiedererkennst (kein voller Name nötig).', action: 'Link erzeugen' });
    if (!kuerzel) return;
    const r = await ruf<{ token: string }>(k, { action: 'einladen', kuerzel });
    if (!r) return;
    const url = `${window.location.origin}${window.location.pathname}${paths.mutschelbachBau}?einladung=${r.token}`;
    setLink(url);
    setMeldung((await navigator.clipboard.writeText(url).then(() => true, () => false)) ? 'Link kopiert. Er wird nur jetzt angezeigt.' : 'Link unten markieren und kopieren. Er wird nur jetzt angezeigt.');
    await lade(k);
  };
  const ruecknahme = async (k: string) => {
    const anfrage = { action: 'ruecknahme', person: wahl, von: new Date(von).getTime(), bis: new Date(bis).getTime() };
    const name = personen.find((p) => p.id === wahl)?.kuerzel ?? wahl;
    type Ergebnis = { entfernt: number; wiederhergestellt: number; behalten: number; z: number | null };
    const v = await ruf<Ergebnis>(k, { ...anfrage, probe: true });
    if (!v) return;
    if (v.entfernt + v.wiederhergestellt === 0) return setMeldung(`Von ${name} ist in diesem Zeitraum nichts zurückzunehmen.`);
    const ok = await askConfirm({ title: `Alles von ${name} zurücknehmen?`, text: `Zeitraum ${zeit(anfrage.von)} bis ${zeit(anfrage.bis)}: ${v.entfernt} neu Gebautes verschwindet, ${v.wiederhergestellt} Änderungen werden zurückgesetzt, ${v.behalten} bleiben, weil andere daran weitergearbeitet haben. Du kannst das widerrufen.`, action: 'Zurücknehmen', danger: true });
    if (!ok) return;
    const r = await ruf<Ergebnis>(k, { ...anfrage, probe: false });
    if (!r) return;
    setWiderrufbar(r.z);
    setMeldung('Zurückgenommen.');
  };

  return (
    <Schwebe data-testid="weltbau-leitung" style={{ position: 'absolute', zIndex: 6, right: 10, top: 62, width: 380, maxHeight: 'calc(100% - 90px)', overflowY: 'auto', padding: 10, userSelect: 'text' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Baustelle leiten</strong>
        <button type="button" style={knopf} aria-label="Schließen" onClick={onSchliessen}>
          ✕
        </button>
      </div>
      {meldung && <p role="status">{meldung}</p>}
      {!schluessel ? (
        <button type="button" style={knopf} onClick={() => void anmelden()}>
          Mit Betreiber-Schlüssel anmelden
        </button>
      ) : (
        <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" style={knopf} onClick={() => void einladen(schluessel)}>
              Person einladen
            </button>
            <button type="button" style={{ ...knopf, ...(stopp ? { background: '#c0332a', color: '#fff' } : {}) }} aria-pressed={stopp} onClick={() => void ruf(schluessel, { action: 'stopp', stopp: !stopp }).then((r) => r && setStopp(!stopp))}>
              {stopp ? 'Baustopp aufheben' : 'Baustopp'}
            </button>
          </div>
          {link && <input readOnly value={link} aria-label="Einladungslink" onFocus={(e) => e.target.select()} />}
          {personen.map((p) => (
            <div key={p.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ flex: 1 }}>
                <strong>{p.kuerzel}</strong> · {p.schritte} Schritte{p.bis ? `, zuletzt ${zeit(p.bis)}` : ''}
                {p.geloescht ? ' · gelöscht' : p.gesperrt ? ' · gesperrt' : ''}
              </span>
              {!p.geloescht && <button type="button" style={knopf} onClick={() => void ruf(schluessel, { action: 'sperren', id: p.id, gesperrt: !p.gesperrt }).then(() => lade(schluessel))}>
                {p.gesperrt ? 'Entsperren' : 'Link sperren'}
              </button>}
              {!p.geloescht && (
                <button
                  type="button"
                  style={knopf}
                  onClick={() =>
                    void askConfirm({ title: `Einladung von ${p.kuerzel} löschen?`, text: 'Der Link gilt nicht mehr, und das Kürzel wird gelöscht. Das Gebaute bleibt.', action: 'Löschen', danger: true }).then(
                      (ok) => ok && ruf(schluessel, { action: 'loeschen', id: p.id }).then((r) => r && lade(schluessel)),
                    )
                  }
                >
                  Löschen
                </button>
              )}
            </div>
          ))}
          <fieldset style={{ display: 'grid', gap: 6, borderRadius: 8 }}>
            <legend>Alles von einer Person zurücknehmen</legend>
            <select aria-label="Person" value={wahl} onChange={(e) => setWahl(e.target.value)}>
              <option value="">Person wählen</option>
              {personen.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.kuerzel}
                </option>
              ))}
            </select>
            <label>
              Von <input type="datetime-local" value={von} onChange={(e) => setVon(e.target.value)} />
            </label>
            <label>
              Bis <input type="datetime-local" value={bis} onChange={(e) => setBis(e.target.value)} />
            </label>
            <button type="button" style={knopf} disabled={!wahl} onClick={() => void ruecknahme(schluessel)}>
              Vorschau und zurücknehmen
            </button>
            {widerrufbar !== null && (
              <button type="button" style={knopf} onClick={() => void ruf(schluessel, { action: 'widerrufen', z: widerrufbar }).then((r) => r && (setWiderrufbar(null), setMeldung('Die Rücknahme ist widerrufen.')))}>
                Letzte Rücknahme widerrufen
              </button>
            )}
          </fieldset>
          <details>
            <summary>Sicherungen ({sicherungen.length})</summary>
            {sicherungen.slice(0, 40).map((s) => (
              <div key={s.z} style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
                <span style={{ flex: 1 }}>
                  {zeit(s.z)} · {s.anzahl} Einträge
                </span>
                <button
                  type="button"
                  style={knopf}
                  onClick={() =>
                    void askConfirm({ title: 'Diesen Stand wiederherstellen?', text: `Die Stadt geht auf den Stand von ${zeit(s.z)} zurück, für alle und sofort. Der jetzige Stand wird vorher gesichert.`, action: 'Wiederherstellen', danger: true }).then(
                      (ok) => ok && ruf(schluessel, { action: 'wiederherstellen', z: s.z }).then((r) => r && lade(schluessel)),
                    )
                  }
                >
                  Wiederherstellen
                </button>
              </div>
            ))}
          </details>
        </div>
      )}
    </Schwebe>
  );
}
