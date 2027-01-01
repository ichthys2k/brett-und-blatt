/* Karte zu einer Baustelle: was schon da ist, warum nichts kommt, „Zuerst bauen“ und „Abbrechen“. Die Regeln stehen in `baustellen.ts`. */
import { WARES } from '@brett-und-blatt/fabrik';
import { eilt, gebracht, warumWartet } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { KnsButton } from '@brett-und-blatt/ui';
import { houseName } from './BuildBar';

export function BuildSiteCard({ works, area, id, foreign, onRush, onCancel, onClose }: { works: Works; area: number; id: number; foreign: (owner: string) => boolean; onRush: () => void; onCancel: () => void; onClose: () => void }) {
  const site = works.hills[area]!.baustellen.find((b) => b.id === id);
  if (!site || !works.fuhrwerk) return null;
  const why = warumWartet(works, site);
  return (
    <div className="hfa-karte" data-maus-frei="" role="group" aria-label="Baustelle" data-testid="hill-baustelle">
      <strong>Baustelle: {houseName(site.type)}</strong>
      <span>{gebracht(works.fuhrwerk, site).map(({ ware, da, braucht }) => `${WARES[ware]!.name} ${da} von ${braucht}`).join(' · ')}</span>
      {why && <span role="status">{why}</span>}
      <div className="hfa-knoepfe">
        {!foreign(site.owner) && site.bestellung !== 0 && <KnsButton onClick={onRush}>{eilt(works.fuhrwerk, site) ? 'Kommt zuerst ✓' : 'Zuerst bauen'}</KnsButton>}
        {!foreign(site.owner) && <KnsButton variant="danger" onClick={onCancel}>Abbrechen</KnsButton>}
        <KnsButton data-bauen="" onClick={onClose}>Schließen</KnsButton>
      </div>
    </div>
  );
}
