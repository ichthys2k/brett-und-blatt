import { KnsDialog } from '@brett-und-blatt/ui';
import type { ReactNode } from 'react';
import { HudIconView } from './HudIconView';
import { shopBlock, type ShopItem, type ShopPurse, type ShopSlot } from './light';

/* Bude: Geldbeutel, Ausrüstungsplätze und Angebote. Gesperrte Angebote nennen den Grund in Worten. */
export interface ShopWindowProps {
  title: string;
  purse: ShopPurse;
  items: readonly ShopItem[];
  slots: readonly ShopSlot[];
  onBuy: (id: string) => void;
  onSell?: (slot: number) => void;
  onClose: () => void;
  /** Zeile unter Geldbeutel und Plätzen, z. B. Schalter „Von selbst einkaufen“ oder ein Hinweis. */
  tools?: ReactNode;
}

export function ShopWindow({ title, purse, items, slots, onBuy, onSell, onClose, tools }: ShopWindowProps) {
  return (
    <KnsDialog title={title} onClose={onClose} size="l" className="hud-window hud-shop" data-hud-shop="">
      <div className="hud-shop-top">
        <p className="hud-shop-purse">
          <HudIconView icon={purse.icon} />
          <b>{purse.value}</b> <span>{purse.label}</span>
        </p>
        <div className="hud-shop-slots" role="group" aria-label="Deine Plätze">
          {slots.map((s, i) => {
            if (!s.name) return <span key={i} className="hud-shop-slot hud-shop-slot-empty" aria-label={`Platz ${i + 1}: leer`} role="img">{i + 1}</span>;
            const icon = <HudIconView icon={s.icon} />;
            if (!onSell) return <span key={i} className="hud-shop-slot" role="img" aria-label={`Platz ${i + 1}: ${s.name}`} title={s.name}>{icon}</span>;
            return (
              <button key={i} type="button" className="hud-shop-slot bub-game-button" data-hud-sell={i} aria-label={`${s.name} zurückgeben (Platz ${i + 1})`} title={`${s.name} zurückgeben`} onClick={() => onSell(i)}>
                {icon}
                <span className="hud-shop-slot-x" aria-hidden="true">✕</span>
              </button>
            );
          })}
        </div>
      </div>
      {tools}
      <ul className="hud-shop-items">
        {items.map((it) => {
          const why = shopBlock(it, purse);
          return (
            <li key={it.id}>
              <button
                type="button"
                className={`hud-shop-item bub-game-button${it.recommended ? ' hud-shop-rec' : ''}${why ? ' hud-shop-off' : ''}`}
                data-hud-buy={it.id}
                aria-disabled={why ? true : undefined}
                onClick={() => !why && onBuy(it.id)}
              >
                <span className="hud-shop-icon">
                  <HudIconView icon={it.icon} />
                </span>
                <span className="hud-shop-text">
                  <b>{it.name}</b>
                  {it.recommended && <span className="hud-shop-badge">★ Empfohlen</span>}
                  <span>{it.text}</span>
                  {!!it.owned && <small>Schon {it.owned}× dabei</small>}
                  {why && <span className="hud-shop-why">{why}</span>}
                </span>
                <span className="hud-shop-cost">
                  <HudIconView icon={purse.icon} />
                  <span className="hud-sr">Preis </span>
                  {it.cost}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </KnsDialog>
  );
}
