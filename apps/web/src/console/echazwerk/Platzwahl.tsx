/* Die drei Speicherplätze der freien Fabrik: ansehen, wechseln, den offenen Platz leeren. */
import { KnsButton, KnsDialog, KnsList, KnsListItem, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { PLAETZE, platzName, type Speicherplatz } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { DATENBANK, inhaltVon, ladeStand, type PlatzInhalt } from './speicher';
import type { Werk } from './werk';

type Inhalt = PlatzInhalt | null | 'laedt' | 'unlesbar';

const TAG = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });

function beschreibe(inhalt: Inhalt): string {
  if (inhalt === 'laedt') return 'Einen Moment …';
  if (inhalt === 'unlesbar') return 'Lässt sich gerade nicht lesen';
  if (!inhalt) return 'Noch frei';
  const haeuser = inhalt.haeuser === 0 ? 'Leere Wiese' : inhalt.haeuser === 1 ? 'Ein Haus' : `${inhalt.haeuser} Häuser`;
  return inhalt.zeit === null ? haeuser : `${haeuser}, zuletzt am ${TAG.format(inhalt.zeit)}`;
}

export function Platzwahl({ platz, werk, onWahl, onZu }: { platz: Speicherplatz; werk: Werk; onWahl: (platz: Speicherplatz) => void; onZu: () => void }) {
  const [inhalte, setInhalte] = useState<Partial<Record<Speicherplatz, Inhalt>>>({});
  useEffect(() => {
    let da = true;
    for (const p of PLAETZE) {
      if (p === platz) continue;
      void ladeStand(DATENBANK[p]).then(inhaltVon).catch(() => 'unlesbar' as const).then((inhalt) => {
        if (da) setInhalte((alle) => ({ ...alle, [p]: inhalt }));
      });
    }
    return () => void (da = false);
  }, [platz]);
  const hier = werk.stand.bau?.gebaeude.length ?? 0;

  const leere = async (): Promise<void> => {
    if (!(await askConfirm({ title: `${platzName(platz)} leeren?`, text: 'Alle Häuser, Bahnen und Waren auf diesem Platz sind dann weg. Das lässt sich nicht zurücknehmen.', action: 'Leeren', cancel: 'Behalten', danger: true }))) return;
    werk.neu();
    onZu();
  };

  return (
    <KnsDialog
      title="Deine Plätze"
      onClose={onZu}
      actions={<KnsButton variant="danger" disabled={werk.stand.bau === null} onClick={() => void leere()}>{platzName(platz)} leeren</KnsButton>}
    >
      <p className="ezw-platz-satz">Auf jedem Platz steht eine eigene Fabrik. Sie arbeiten weiter, auch wenn du weg bist.</p>
      <KnsList>
        {PLAETZE.map((p) => (
          <KnsListItem
            key={p}
            title={platzName(p)}
            meta={p === platz ? beschreibe({ haeuser: hier, zeit: null }) : beschreibe(inhalte[p] === undefined ? 'laedt' : inhalte[p])}
            trailing={p === platz ? 'Hier bist du' : 'Öffnen'}
            onActivate={() => (p === platz ? onZu() : onWahl(p))}
          />
        ))}
      </KnsList>
    </KnsDialog>
  );
}
