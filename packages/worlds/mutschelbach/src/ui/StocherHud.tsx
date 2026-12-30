/* Anzeige im Stocherkahn: was die Stange gerade macht, wie weit man noch drücken kann, und große Knöpfe. */
import { WARNUNG, type KahnStand } from './useStocherkahn';

type Geraet = 'touch' | 'gamepad' | 'tastatur';

function hinweis(stand: KahnStand, geraet: Geraet): string {
  if (!stand.selbst) return 'Du sitzt. Der Stocherer fährt.';
  const stossen = geraet === 'gamepad' ? 'A' : geraet === 'tastatur' ? 'Leertaste oder W' : '„Stoßen“';
  switch (stand.phase) {
    case 'ruht':
      return `Halte ${stossen}: Die Stange fällt auf den Grund.`;
    case 'heben':
      return 'Stange nach vorn holen …';
    case 'fallen':
      return 'Die Stange fällt …';
    case 'druecken':
      return stand.druck > WARNUNG ? 'Loslassen! Sonst steckt sie fest.' : 'Du drückst dich ab. Weiter halten.';
    case 'steckt':
      return 'Die Stange steckt im Schlamm. Loslassen und herausziehen!';
    case 'ziehen':
      return 'Die Stange schleift als Ruder: nach links oder rechts lenken, dann wieder stoßen.';
  }
}

export function StocherHud({ stand, geraet, onStossen, onRuder }: { stand: KahnStand; geraet: Geraet; onStossen: (an: boolean) => void; onRuder: (r: number) => void }) {
  const halten = (name: string, taste: string, an: () => void, aus: () => void, id: string) => (
    <button
      type="button"
      data-stocher={id}
      className="mutschelbach-drache-knopf"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        an();
      }}
      onPointerUp={aus}
      onPointerCancel={aus}
      onLostPointerCapture={aus}
      onContextMenu={(e) => e.preventDefault()}
    >
      <strong>{name}</strong>
      <small>{taste}</small>
    </button>
  );
  return (
    <div className="mutschelbach-drache mutschelbach-stocher" data-geraet={geraet}>
      <div className="mutschelbach-drache-tempo">
        <span role="status">{hinweis(stand, geraet)}</span>
        {stand.selbst && (
          <div className="mutschelbach-drache-balken" role="meter" aria-label="Schräge der Stange" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stand.druck * 100)} data-warnung={stand.druck > WARNUNG || undefined}>
            <div style={{ width: `${stand.druck * 100}%` }} />
          </div>
        )}
      </div>
      {stand.selbst && (
        <div className="mutschelbach-drache-knoepfe">
          {halten('Links', geraet === 'tastatur' ? 'A' : '', () => onRuder(-1), () => onRuder(0), 'links')}
          {halten('Stoßen', geraet === 'gamepad' ? 'A' : geraet === 'tastatur' ? 'Leertaste' : '', () => onStossen(true), () => onStossen(false), 'stossen')}
          {halten('Rechts', geraet === 'tastatur' ? 'D' : '', () => onRuder(1), () => onRuder(0), 'rechts')}
        </div>
      )}
    </div>
  );
}
