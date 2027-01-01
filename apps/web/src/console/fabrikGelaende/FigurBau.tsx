/*
 * Bauen aus der Figurensicht (#2577), Teil über der Welt: Fadenkreuz, Knöpfe und die Belegung von Maus, Tasten und
 * Controller. Man läuft und sieht sich um wie sonst; gesetzt wird nur per Klick oder Knopf.
 */
import { topModal, useDirectGamepad, usePromptItems, type PromptItem } from '@brett-und-blatt/ui';
import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { finePointer, isBuildKey } from './buildKey';
import { closePanels } from './buildKeys';
import { crossY, type AimReport } from './FigurZeiger';
import './figurBau.css';

/** Was Knöpfe und Tasten mit der Hand tun. */
export interface BuildHand {
  /** Nur ansehen: Der große Knopf heißt dann „Ansehen“, und ohne Auswahl (`idle`) entfällt „Abbrechen“. */
  looking?: boolean;
  idle?: boolean;
  /** Setzen bzw. das Werkzeug am Ziel benutzen. */
  use: (outside: { x: number; z: number } | null) => void;
  /** `false`, wenn nichts angefangen und nichts in der Hand war. */
  cancel: () => boolean;
  demolish: () => void;
  cycle: (step: 1 | -1) => void;
}

const PROMPTS: readonly PromptItem[] = [
  { key: 'RT', label: 'Setzen' },
  { key: 'B', label: 'Abbrechen' },
  { key: 'LT', label: 'Abreißen' },
  { key: 'LB/RB', label: 'Werkzeug' },
  { key: 'Y', label: 'Haus wählen' },
];
const LABELS = { set: 'Setzen', cancel: 'Abbrechen', keys: 'Klick oder F setzt · Rechtsklick bricht ab · Q Haus wählen · E Menü · Alt halten: Maus frei' };
/** Nummern im Standard-Controller. */
const PAD = { b: 1, y: 3, lb: 4, rb: 5, lt: 6, rt: 7 } as const;

/** Öffnet den Katalog, ein zweites Mal schließt ihn. */
const openCatalog = (): void => {
  const close = document.querySelector<HTMLElement>('.fab-figur [data-testid="hill-katalog"] .hfa-zu');
  if (close) return close.click();
  const button = document.querySelector<HTMLElement>('[data-katalog]');
  if (button) button.click();
  // Ohne Katalogknopf (anderes Werkzeug in der Hand): erst „Haus“ nehmen.
  else document.querySelector<HTMLElement>('.fab-figur [data-knopf="haus"]')?.click();
};

/** `pick`: was Q und Y tun. `onField`: ein Klick ins Spiel, während die Maus noch frei ist. `labels.cancel` `null`: nichts abzubrechen. */
export function FigurBau({ hand, aim, onDone, pick = openCatalog, onField, prompts = PROMPTS, labels = LABELS }: {
  hand: BuildHand; aim: AimReport | null; onDone: () => void;
  pick?: () => void; onField?: () => void; prompts?: readonly PromptItem[]; labels?: { set: string; cancel: string | null; keys: string };
}) {
  usePromptItems(prompts);
  const now = useRef({ hand, aim, onDone, pick, onField });
  now.current = { hand, aim, onDone, pick, onField };
  useEffect(() => {
    const use = (): void => now.current.hand.use(now.current.aim?.outside ?? null);
    const key = (e: KeyboardEvent): void => {
      if (topModal() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const name = e.key.toLowerCase();
      if (name !== 'f' && name !== 'q' && !isBuildKey(e)) return;
      e.preventDefault();
      if (name === 'f') use();
      else if (name === 'q') now.current.pick();
      else now.current.onDone();
    };
    // Gebaut wird nur mit schon gefangener Maus: Der Klick, der sie fängt, baut nicht.
    const mouse = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse' || topModal()) return;
      if (!document.pointerLockElement) {
        // Ein Klick ins Spiel legt Katalog und Karte weg, sonst finge er die Maus nicht wieder.
        if (e.button === 0 && e.target instanceof HTMLCanvasElement) {
          flushSync(() => {
            closePanels('.fab-figur');
            now.current.onField?.();
          });
        }
        return;
      }
      if (e.button === 0) use();
      else if (e.button === 2) now.current.hand.cancel();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', mouse, true);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', mouse, true);
    };
  }, []);
  // Was beim Start schon gedrückt ist, zählt erst nach dem Loslassen: Mit LT öffnet man das Bauen.
  const held = useRef<boolean[] | null>(null);
  useDirectGamepad(({ padIndex }) => {
    const buttons = navigator.getGamepads()[padIndex]?.buttons;
    if (!buttons) return;
    const down = buttons.map((b) => b.pressed || b.value > 0.5);
    const before = held.current ?? down;
    held.current = down;
    const pressed = (n: number): boolean => Boolean(down[n]) && !before[n];
    if (topModal()) return;
    const { hand: h, onDone: done, aim: at } = now.current;
    if (pressed(PAD.rt)) h.use(at?.outside ?? null);
    else if (pressed(PAD.lt)) h.demolish();
    else if (pressed(PAD.lb)) h.cycle(-1);
    else if (pressed(PAD.rb)) h.cycle(1);
    else if (pressed(PAD.y)) now.current.pick();
    else if (pressed(PAD.b) && !h.cancel()) done();
  });

  const fine = finePointer();
  // Bildschirmhöhe aus der Bildkoordinate (-1 unten, 1 oben).
  const top = `${aim && !aim.first ? (1 - crossY()) * 50 : 50}%`;
  return (
    <>
      <div className="fab-kreuz" style={{ top }} aria-hidden="true" />
      {aim?.far && <span className="fab-weit" style={{ top }} role="status">Zu weit weg, geh näher ran.</span>}
      {!fine && (
        <div className="fab-knoepfe">
            {labels.cancel && !hand.idle && <button type="button" className="hfa-werkzeug" data-knopf="abbrechen" onClick={() => now.current.hand.cancel()}>{labels.cancel}</button>}
            <button type="button" className="hfa-werkzeug fab-setzen" data-knopf="setzen" onClick={() => now.current.hand.use(now.current.aim?.outside ?? null)}>{hand.looking ? 'Ansehen' : labels.set}</button>
        </div>
      )}
      {fine && <span className="fab-tasten">{labels.keys}</span>}
    </>
  );
}
