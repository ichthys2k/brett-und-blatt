/*
 * Info-Karte zum gewählten oder angetippten Haus (Plan `docs/plaene/fabrik/oberflaeche.md`, P2 und P5): der Knopf „Info“ und sein Fenster. Die Zahlen
 * kommen aus `buildingInfo.ts`; ein Tipp auf ein Haus davor oder danach wechselt auf dessen Karte.
 */
import { BUILDINGS, WARES } from '@brett-und-blatt/fabrik';
import { KnsButton, KnsDialog, useInputSource } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';
import { houseArt, houseName } from './BuildBar';
import { infoFor } from './buildingInfo';
import { Sticker, isArt } from './sticker';

const amount = (n: number): string => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

function Wares({ list }: { list: readonly (readonly [number, number])[] }) {
  return list.map(([ware, n]) => {
    const { key, name } = WARES[ware]!;
    return (
      <span key={ware} className="hfa-ware">
        {isArt(key) && <Sticker art={key} size={28} />}
        {amount(n)} {name}
      </span>
    );
  });
}

function Houses({ title, types, onShow }: { title: string; types: readonly number[]; onShow: (type: number) => void }) {
  return types.length > 0 && (
    <div role="group" aria-label={title}>
      <b>{title}:</b>
      <div className="hfa-info-haeuser">
        {types.map((type) => (
          <button key={type} type="button" data-haus={BUILDINGS[type]!.key} onClick={() => onShow(type)}>
            <Sticker art={houseArt(type)} size={30} />
            {houseName(type)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** `recipe` gilt nur für die Karte des gewählten Hauses, alle anderen zeigen ihr erstes Rezept. */
export function InfoButton({ type, recipe }: { type: number; recipe?: number | undefined }) {
  const [shown, setShown] = useState<number | null>(null);
  const info = shown === null ? null : infoFor(shown, shown === type ? recipe : undefined);
  const opener = useRef<HTMLButtonElement>(null);
  const { inputSource } = useInputSource();
  const close = (): void => {
    setShown(null);
    // Nach den Wechseln weiß die Fokusverwaltung nicht mehr, wohin zurück.
    if (inputSource !== 'pointer') setTimeout(() => opener.current?.focus());
  };
  return (
    <>
      <button ref={opener} type="button" data-knopf="info" data-taste="I" aria-label={`Info: ${houseName(type)}`} aria-haspopup="dialog" onClick={() => setShown(type)}>Info</button>
      {info && (
        // Je Haus ein neues Fenster: Es beginnt oben und hat den Fokus wieder bei sich.
        <KnsDialog
          key={shown} title={info.name} size="s" layerClassName="hfa-infokarte" data-testid="hill-info" onClose={close}
          actions={<KnsButton variant="primary" data-bub-autofocus="" onClick={close}>Verstanden</KnsButton>}
          // Über dem ✕ liegt nichts mehr zum Anwählen: Dort rollt die Karte ganz nach oben, sonst bliebe ihr Anfang mit Tasten verborgen.
          onFocus={(e) => {
            if (e.target.classList.contains('kns-dialog-close')) e.currentTarget.querySelector('[data-scroll-container]')?.scrollTo({ top: 0 });
          }}
        >
          <div className="hfa-info">
            <p>{info.sentence}</p>
            {info.outputs.length > 0 && (
              <div>
                <b>Je Minute{info.per && ` und ${info.per}`}:</b>
                <p className="hfa-info-reihe">
                  {info.inputs.length > 0 ? 'braucht' : 'holt'}
                  {info.inputs.length > 0 && (
                    <>
                      <Wares list={info.inputs.map((f) => [f.ware, f.perMinute])} />
                      <span className="hfa-pfeil">→ macht</span>
                    </>
                  )}
                  <Wares list={info.outputs.map((f) => [f.ware, f.perMinute])} />
                </p>
              </div>
            )}
            <p className="hfa-info-reihe"><b>Kostet:</b> {info.cost.length === 0 ? 'nichts' : <Wares list={info.cost} />}</p>
            <p><b>Kraft:</b> {info.power.give > 0 ? `gibt ${info.power.give}` : info.power.use > 0 ? `braucht ${info.power.use}` : 'braucht keine'}</p>
            <p><b>Größe:</b> {info.size.width} × {info.size.height} Felder</p>
            <Houses title="Wird gebraucht für" types={info.usedBy} onShow={setShown} />
            <Houses title="Kommt von" types={info.madeBy} onShow={setShown} />
          </div>
        </KnsDialog>
      )}
    </>
  );
}
