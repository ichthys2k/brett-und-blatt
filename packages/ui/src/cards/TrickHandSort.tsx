import { createDokoContract, sortHand, type CardId, type TrickContract } from '@brett-und-blatt/engine';
import { useRef } from 'react';
import { HandSortBar } from './HandSortBar';
import { useHandOrder, useMovedFocus } from './useHandOrder';

/** Ohne Trumpf: je Farbe Ass, 10, König, Dame, Bube … */
const PLAIN = createDokoContract('fleischlos');

const MODES = ['auto', 'color'] as const;
const LABELS = { auto: 'Trumpf zuerst', color: 'Nach Farbe' };

/**
 * Eigene Hand eines Stichspiels: „Trumpf zuerst“ (Standard), „Nach Farbe“ oder selbst gelegt. Nur Anzeige.
 * `container` gehört an ein Element um die Hand, jede Karte trägt `data-hand-id`.
 */
export function useTrickHand({ game, cards, contract, seat, round }: { game: string; cards: readonly CardId[]; contract: TrickContract; seat: number | null; round: number }) {
  // Verdeckte Karten (Zuschauer, Tisch-Bildschirm) haben keine Kennung: nichts umstellen.
  const hidden = cards.includes('back');
  const order = useHandOrder<CardId, (typeof MODES)[number]>({
    storageKey: `brett-und-blatt:${game}-sortierung`,
    hand: hidden ? [] : cards,
    seat: hidden ? null : seat,
    modes: MODES,
    sortBy: (hand, mode) => sortHand(hand, mode === 'color' ? PLAIN : contract),
    round,
  });
  const container = useRef<HTMLDivElement>(null);
  useMovedFocus(order.moved, container);
  return { ...order, hand: hidden ? [...cards] : order.hand, container };
}

export function TrickHandSortBar({ order }: { order: ReturnType<typeof useTrickHand> }) {
  if (order.hand.length < 2 || order.hand.includes('back')) return null;
  return (
    <HandSortBar
      sort={order.sort}
      modes={order.modes}
      labels={LABELS}
      draggable={false}
      onChoose={order.choose}
      arrange={{ active: order.arranging, picked: order.picked !== null, onToggle: order.toggleArranging }}
    />
  );
}
