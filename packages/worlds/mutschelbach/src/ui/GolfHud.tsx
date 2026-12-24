import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { BAHNEN, HOECHSTENS, PAR_GESAMT, bahn } from '../golf/bahnen';
import { gespielt, kartenZeilen, parBisher, parText, rundeFertig, summe, type KartenZeile, type Runde } from '../golf/runde';
import type { GolfStand } from '../golf/spiel';

/*
 * Anzeigen des Minigolf-Parks (#2112): Leiste oben in der Mitte (Bahn, Par, Schläge, Kraft) und die gemeinsame
 * Ergebniskarte. Die Karte ordnet nach Namen und nennt keinen Platz; Zahlen stehen immer auch als Wort für den Vorleser.
 */

export function GolfLeiste({ runde, stand }: { runde: Runde; stand: GolfStand }) {
  const b = runde.bahn === null ? undefined : bahn(runde.bahn);
  if (!b) return null;
  const n = runde.schlaege;
  const was = stand.phase === 'laden' ? 'Loslassen schlägt' : stand.phase === 'rollt' ? 'Der Ball rollt' : n === 0 ? 'Zielen, dann halten' : `Noch ${HOECHSTENS - n} Schläge`;
  return (
    <div className="hud-run mutschelgolf-leiste" data-golf-leiste="" data-phase={stand.phase} role="group" aria-label={`Bahn ${b.plan.nr}, ${b.plan.name}. Par ${b.plan.par}. ${n === 1 ? 'Ein Schlag' : `${n} Schläge`}.`}>
      <span className="hud-run-main" aria-hidden="true">
        <strong>Bahn {b.plan.nr}</strong>
        <span>Par {b.plan.par}</span>
        <span data-golf-schlaege={n}>{n === 1 ? '1 Schlag' : `${n} Schläge`}</span>
      </span>
      <span className="hud-run-sub" aria-hidden="true">
        {was}
      </span>
      <span className="mutschelgolf-kraft" aria-hidden="true">
        <span style={{ width: `${stand.kraft}%` }} data-stufe={stand.kraft > 75 ? 'viel' : stand.kraft > 45 ? 'mittel' : 'wenig'} />
      </span>
    </div>
  );
}

export interface GolfKarteProps {
  zeilen: readonly KartenZeile[];
  best: number | null;
  onNeu: () => void;
  onClose: () => void;
}

export function GolfKarte({ zeilen, best, onNeu, onClose }: GolfKarteProps) {
  const eigene = zeilen.find((z) => z.ich)?.karte ?? [];
  const fertig = rundeFertig(eigene);
  return (
    <KnsDialog
      title={fertig ? 'Runde geschafft!' : 'Ergebniskarte'}
      onClose={onClose}
      className="bub-game-panel mutschelgolf-karte"
      data-golf-karte=""
      actions={
        <>
          <KnsButton onClick={onClose}>Weiter</KnsButton>
          {gespielt(eigene) > 0 && <KnsButton onClick={onNeu}>Neue Runde</KnsButton>}
        </>
      }
    >
      <p>
        {fertig ? `Alle neun Bahnen mit ${summe(eigene)} Schlägen, ${parText(summe(eigene), PAR_GESAMT)}.` : gespielt(eigene) === 0 ? 'Noch keine Bahn gespielt. Du kannst an jeder Bahn anfangen.' : `${gespielt(eigene)} von neun Bahnen, ${parText(summe(eigene), parBisher(eigene))}.`}
        {best !== null && ` Deine beste Runde auf diesem Gerät: ${best}.`}
      </p>
      <div className="mutschelgolf-tabelle">
        <table>
          <thead>
            <tr>
              <th scope="col">Bahn</th>
              {BAHNEN.map((b) => (
                <th key={b.nr} scope="col" title={b.name}>
                  {b.nr}
                </th>
              ))}
              <th scope="col">Summe</th>
            </tr>
          </thead>
          <tbody>
            <tr className="mutschelgolf-par">
              <th scope="row">Par</th>
              {BAHNEN.map((b) => (
                <td key={b.nr}>{b.par}</td>
              ))}
              <td>{PAR_GESAMT}</td>
            </tr>
            {kartenZeilen(zeilen).map((z) => (
              <tr key={z.id} {...(z.ich ? { 'data-ich': '' } : {})}>
                <th scope="row">{z.name}</th>
                {z.karte.map((n, i) => (
                  <td key={i}>{n || '–'}</td>
                ))}
                <td>{summe(z.karte) || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </KnsDialog>
  );
}
