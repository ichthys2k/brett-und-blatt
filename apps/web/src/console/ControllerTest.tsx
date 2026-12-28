import { KnsInfoRow, KnsLinkRow, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';

/*
 * „Was kommt bei der Seite an?“ (Steam Deck): Schickt das Gerät Controller-Tasten oder ahmt es Maus und Tastatur nach?
 * Steam tut im Desktop-Modus ohne Controller-Vorlage das Zweite – dann fehlt der Controller hier.
 */

const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'L3', 'R3', 'Kreuz hoch', 'Kreuz runter', 'Kreuz links', 'Kreuz rechts'];
const GUIDE = 'https://github.com/ichthys2k/brett-und-blatt/blob/main/docs/steam-deck.md';

export function ControllerTest() {
  const [pad, setPad] = useState('');
  const [button, setButton] = useState('');
  const [key, setKey] = useState('');

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const found = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
      setPad(found?.id ?? '');
      const down = found?.buttons.findIndex((b) => b.pressed) ?? -1;
      if (down >= 0) setButton(BUTTONS[down] ?? `Taste ${down}`);
    };
    raf = requestAnimationFrame(tick);
    const onKey = (e: KeyboardEvent) => setKey(e.key === ' ' ? 'Leertaste' : e.key);
    window.addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  return (
    <KnsSection title="Controller-Test" hint="Drücke ein paar Tasten. Steht hier nur eine Tastatur-Taste, ahmt das Gerät eine Tastatur nach (Steam Deck: Controller-Vorlage „Gamepad“ wählen).">
      <KnsInfoRow label="Controller" value={pad || 'keiner erkannt'} />
      <KnsInfoRow label="Letzte Controller-Taste" value={button || '–'} />
      <KnsInfoRow label="Letzte Tastatur-Taste" value={key || '–'} />
      <KnsLinkRow label="Steam Deck einrichten" href={GUIDE} external />
    </KnsSection>
  );
}
