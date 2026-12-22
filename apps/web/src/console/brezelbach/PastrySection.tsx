import { PASTRIES, activePastry, choosePastry, pastryCondition, pastryUnlocked, type BrezelbachState, type PastryId } from '@brett-und-blatt/brezelbach';
import { KnsChoiceRow, KnsSection } from '@brett-und-blatt/ui';
import { updateBrezelbach } from '../../lib/brezelbachStore';
import { passSyncSoon } from '../../lib/playerPass';
import { pastryUrl } from './art';

/**
 * Gebäckwahl (#2215): was man antippt und wie die Währung heißt. Reine Darstellung. Gesperrte Sorten stehen mit ihrer
 * Bedingung in der Liste.
 */
export function PastrySection({ state, device }: { state: BrezelbachState; device: string }) {
  const current = activePastry(state);
  return (
    <KnsSection title="Dein Gebäck" hint="Was du antippst und sammelst. Am Spiel ändert sich sonst nichts.">
      <KnsChoiceRow<PastryId>
        label="Gebäck wählen"
        value={current.id}
        choices={PASTRIES.map((p) => ({
          value: p.id,
          label: (
            <span className="bzb-pastry-name">
              <img className="bzb-pastry-img" src={pastryUrl(p)} alt="" width={32} height={32} decoding="async" draggable={false} />
              {p.one}
            </span>
          ),
          hint: pastryCondition(state, p),
          disabled: !pastryUnlocked(state, p),
        }))}
        onChange={(id) => {
          updateBrezelbach((s) => choosePastry(s, device, id, Date.now()));
          passSyncSoon(2000);
        }}
      />
    </KnsSection>
  );
}
