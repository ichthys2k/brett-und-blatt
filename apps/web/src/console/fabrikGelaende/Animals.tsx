/* Fenster „Lasttiere“: wer rund um diesen Platz Material bringt, und das Aufwerten auf die nächste Stufe. Regeln in `baustellen.ts` und `fuhren.ts`. */
import { WARES, type Site } from '@brett-und-blatt/fabrik';
import { lasttiereAn } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { STUFEN, naechsteStufe, type StufeNr } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import { goodsText, lackingGoods, upgradePrice } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { KnsButton, KnsDialog, KnsEmpty } from '@brett-und-blatt/ui';
import { useSyncExternalStore } from 'react';
import { sound } from '../../lib/sound';
import type { Runner } from './runner';
import { Sticker, isArt } from './sticker';

/** „trägt 20, langsamer“: verglichen mit der Stufe davor. */
const skills = (stufe: StufeNr, before?: StufeNr): string =>
  `trägt ${STUFEN[stufe].ladung}${before !== undefined && STUFEN[stufe].wiese > STUFEN[before].wiese ? ', geht langsamer' : ''}`;

export function AnimalsDialog({ runner, area, near, onClose }: { runner: Runner; area: number; near: readonly Site[]; onClose: () => void }) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const { works, purse } = runner;
  const hill = works.hills[area]!;
  const animals = lasttiereAn(works, hill);
  return (
    <KnsDialog title="Lasttiere" onClose={onClose} data-testid="lasttiere">
      {animals.length === 0 && <KnsEmpty title="Hier arbeitet noch kein Lasttier" text="Setz ein Haus, das Material kostet. Dann kommen zwei Träger und zwei Esel." />}
      <ul className="hfa-linien">
        {animals.map(({ id, stufe }, n) => {
          const next = naechsteStufe(stufe);
          const price = next === null ? [] : upgradePrice(next);
          const short = next !== null && purse ? lackingGoods(hill.site, purse, price, near) : null;
          return (
            <li key={id}>
              <span><strong>{n + 1}. {STUFEN[stufe].name}</strong>, {skills(stufe)}</span>
              {next === null ? <span className="hfa-zustand">Mehr geht nicht.</span> : (
                <>
                  <span>Als Nächstes: {STUFEN[next].name}, {skills(next, stufe)}</span>
                  {purse && (
                    <span className="hfa-tierpreis">
                      {price.map(([ware]) => {
                        const { key } = WARES[ware]!;
                        return isArt(key) && <Sticker key={key} art={key} size={24} />;
                      })}
                      <span>Kostet {goodsText(price)}</span>
                    </span>
                  )}
                  {short && <span className="hfa-zustand" data-gut="nein">{short}</span>}
                  <div className="hfa-knoepfe">
                    <KnsButton
                      variant="primary" disabled={short !== null || runner.locked !== null} aria-label={`${n + 1}. ${STUFEN[stufe].name} aufwerten: ${STUFEN[next].name}`}
                      onClick={() => runner.upgrade(area, id, next, () => sound.play('block-setzen'))}
                    >
                      Aufwerten
                    </KnsButton>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </KnsDialog>
  );
}
