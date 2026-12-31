/*
 * Was die Siedlung braucht (#2577, D6): ein Schild mit dem nächsten Bedarf und ein Fenster mit allen Waren und Stufen. Gemeinsam
 * für Baumodus und zu Fuß. Regeln in `settlement.ts`.
 */
import { RECIPES, WARES, type WareId } from '@brett-und-blatt/fabrik';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { STAGES, settlementOf } from '@brett-und-blatt/fabrik-gelaende/settlement';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { sound } from '../../lib/sound';
import { num } from '../abbauProbe/measure';
import { houseName } from './BuildBar';
import type { Runner } from './runner';
import { Sticker, isArt } from './sticker';
import { villageAt } from './village';

/** Wo die Ware herkommt: das Haus, das sie holt oder macht. */
export const sourceOf = (ware: WareId): string => houseName(RECIPES.find((r) => r.outputs[0]?.[0] === ware)!.building);

/** „Siedlung: Weiler · braucht Brett (noch 12), Korn (noch 5)“ oder `null`, wo es noch keine gibt. */
export function settlementLine(hill: Hill): string | null {
  const view = villageAt(hill);
  if (!view) return null;
  const { stage, needs } = view.settlement;
  const open = needs.filter((n) => n.have < n.want).map((n) => `${WARES[n.ware]!.name} (noch ${num(n.want - n.have)})`);
  return `Siedlung: ${STAGES[stage]!.name}${open.length > 0 ? ` · braucht ${open.join(', ')}` : ' · alles erreicht'}`;
}

/** Ruft `grown` mit dem Namen, sobald die Siedlung dieses Platzes eine Stufe weiter ist, während man zusieht. */
export function useSettlementNews(hill: Hill | null, grown: (text: string) => void): void {
  const stage = hill ? settlementOf(hill.site.delivered).stage : 0;
  const seen = useRef({ id: hill?.site.id, stage });
  const tell = useRef(grown);
  tell.current = grown;
  useEffect(() => {
    const before = seen.current;
    seen.current = { id: hill?.site.id, stage };
    if (!hill || before.id !== hill.site.id || stage <= before.stage) return;
    sound.play('aufbau-erz');
    tell.current(`Die Siedlung ist gewachsen: ${STAGES[stage]!.name}! ${STAGES[stage]!.who}`);
  }, [hill, stage]);
}

/** Knopf mit dem Stand für unterwegs; ein Tipp öffnet das Fenster. */
export function SettlementButton({ runner, area, onOpen }: { runner: Runner; area: number; onOpen: () => void }) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const hill = runner.works.hills[area];
  const line = hill && settlementLine(hill);
  useSettlementNews(hill ?? null, () => undefined);
  return line ? (
    <button type="button" className="hfa-werkzeug hfa-neu hfa-siedlung" data-knopf="siedlung" data-taste="J" onClick={onOpen}>
      <Sticker art="siedlung" size={26} />
      {line}
    </button>
  ) : null;
}

export function SettlementDialog({ runner, area, onClose }: { runner: Runner; area: number; onClose: () => void }) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const hill = runner.works.hills[area]!;
  const view = villageAt(hill);
  const { stage, needs, people, houses } = settlementOf(hill.site.delivered);
  const next = STAGES[stage + 1];
  const missing = view ? houses.length + 1 - view.houses.length - (view.square ? 1 : 0) : 0;
  return (
    <KnsDialog title={`Siedlung: ${STAGES[stage]!.name}`} size="s" onClose={onClose} data-testid="siedlung" actions={<KnsButton variant="primary" data-bub-autofocus="" onClick={onClose}>Verstanden</KnsButton>}>
      <div className="hfa-bedarf">
        <p><b>{people === 0 ? 'Noch wohnt hier niemand.' : `${num(people)} Leute in ${houses.length} ${houses.length === 1 ? 'Haus' : 'Häusern'}.`}</b> {next ? `Als Nächstes: ${next.name}. ${next.who}` : 'Größer wird sie zurzeit nicht. Gut gemacht!'}</p>
        {next && <p>Dafür muss im Haus „Ziel“ ankommen:</p>}
        <ul>
          {needs.map(({ ware, have, want }) => {
            const { key, name } = WARES[ware]!;
            const done = have >= want;
            return (
              <li key={ware} data-fertig={done ? '' : undefined}>
                {isArt(key) && <Sticker art={key} size={36} />}
                <span className="hfa-bedarf-text">
                  <span><b>{name}</b> {done ? '✓ geschafft' : `${num(have)} von ${num(want)}`}</span>
                  <progress max={want} value={have} aria-label={`${name}: ${have} von ${want}`} />
                  {!done && <small>kommt aus: {sourceOf(ware)}</small>}
                </span>
              </li>
            );
          })}
        </ul>
        {!view && <p>So geht es los: Setz das Haus „Ziel“ (unter „Extra“) und führ eine Bahn hinein. Dann entsteht daneben ein Dorfplatz.</p>}
        {missing > 0 && <p>Für {missing === 1 ? 'ein Haus' : `${missing} Häuser`} ist kein Platz. Lass flache Stellen frei.</p>}
        {next && <p>Fehlt etwas, wächst die Siedlung nur nicht weiter. Es geht nichts verloren. Kommt eine Ware hier nicht vor, bring sie mit einer Linie her.</p>}
        <ol aria-label="Stufen">
          {STAGES.slice(1).map((s, i) => <li key={s.name} aria-current={i + 1 === stage ? 'step' : undefined} data-fertig={i + 1 <= stage ? '' : undefined}>{s.name}</li>)}
        </ol>
      </div>
    </KnsDialog>
  );
}
