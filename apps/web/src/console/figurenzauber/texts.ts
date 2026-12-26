import type { FzAction, FzReject, FzRole, FzView } from '@brett-und-blatt/world-figurenzauber';

export const ROLE_NAME: Record<FzRole, string> = { verwandler: 'Verwandler', waechter: 'Wächter', gast: 'Gast' };

export const ROLE_TEXT: Record<FzRole, string> = {
  verwandler: 'Verzaubere unbemerkt alle anderen in Holzfiguren: durch Berühren oder mit einer geworfenen Karte.',
  waechter: 'Du trägst die Laterne. Leuchte den Verwandler an, um ihn zu enttarnen. Triffst du jemand anderen, wirst du selbst zur Holzfigur.',
  gast: 'Sammelt alle Siegel. Dann haltet beide Winden besetzt und entkommt durchs Tor. Liegt eine Laterne, darfst du sie aufheben.',
};

export const REJECT_TEXT: Record<FzReject, string> = {
  phase: 'Das geht erst, wenn die Runde läuft.',
  dead: 'Als Geist geht das nicht.',
  role: 'Das kann deine Rolle nicht.',
  cooldown: 'Einen Augenblick noch.',
  target: 'Das geht bei dieser Person nicht.',
  range: 'Zu weit weg.',
  sight: 'Etwas versperrt die Sicht.',
  closed: 'Das Tor ist noch zu.',
  players: 'Es fehlen noch Mitspielende.',
  forbidden: 'Das geht gerade nicht.',
};

export const DONE_TEXT: Partial<Record<FzAction['act'], string>> = {
  pickup: 'Du trägst jetzt die Laterne.',
  seal: 'Siegel gesammelt.',
  touch: 'Du hast gezaubert.',
  card: 'Du hast die Karte geworfen.',
  lantern: 'Du hast geleuchtet.',
  power: 'Du hast den Stromschalter umgelegt.',
  sneak: 'Du bist durch den Geheimweg geschlüpft.',
};

export function endText(ending: NonNullable<FzView['ending']>): { title: string; text: string } {
  if (ending.winner === 'zauber') return { title: 'Der Zauber gewinnt', text: 'Alle anderen stehen als Holzfiguren da.' };
  const text = ending.reason === 'unmasked' ? 'Der Verwandlungszauber ist enttarnt.' : ending.reason === 'escaped' ? 'Die Gäste sind durchs Tor entkommen.' : 'Die Zeit ist um und die Gäste sind noch da.';
  return { title: 'Die Gäste gewinnen', text };
}

export const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
