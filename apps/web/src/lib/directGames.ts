import { paths } from './router';

/*
 * Eigenständige 3D-Spiele mit eigener Seite (weder Spielmodul noch Welt), die die Bibliothek, das Start-Regal
 * „Welten & Abenteuer“ und die Übersicht „3D-Welten“ als eigene Kachel zeigen.
 */
// Gleich `FZ_MAX_PLAYERS` (Test); ohne Import, damit die Karten nicht im Startbündel landen.
const MAX_PLAYERS = 32;

export const FIGURENZAUBER = {
  id: 'figurenzauber',
  name: 'Figurenzauber',
  symbol: '🧙',
  // Allein geht es mit Computerspielern.
  players: { min: 1, max: MAX_PLAYERS },
  meta: `3D-Spiel mit geheimen Rollen · 1–${MAX_PLAYERS} Spieler`,
  description: 'Verdeckte Rollen in 3D: Verwandler verzaubern zu Holzfiguren, Wächter enttarnen sie mit der Laterne, Gäste sammeln Siegel und entkommen.',
  howToPlay: [
    'Lege einen Tisch an und lade mit dem Link oder dem Code ein. Zu viert geht es los, „Computer dazu“ füllt freie Plätze.',
    'Deine Rolle ist geheim: Verwandler, Wächter oder Gast.',
    'Gäste holen alle Siegel, besetzen die beiden Winden und entkommen durchs Tor.',
    'Verwandler verzaubern heimlich alle anderen. Wächter leuchten mit der Laterne nur auf Verwandler.',
    'Reden geht nur mit festen Sätzen und Gesten.',
  ],
  href: paths.figurenzauber,
  online: true,
} as const;

export const ECHAZWERK = {
  id: 'echazwerk',
  name: 'Echazwerk',
  symbol: '🏘️',
  players: { min: 1, max: 1 },
  meta: '3D-Aufbauspiel an der Echaz · 1 Spieler',
  description: 'Baue Werkstätten und Förderbahnen und mach aus einer Wiese eine Stadt voller Handwerk: von der ersten Mutschel bis zum roten Tuch der Zünfte.',
  howToPlay: [
    'Stelle Häuser auf die Wiese und verbinde sie mit Bahnen. Die Anleitung oben sagt dir den nächsten Schritt.',
    'Jede Stufe hat ein Ziel: so viele Waren in einer Minute. Danach geht es mit derselben Fabrik weiter.',
    'Abreißen gibt alles zurück, und Bretter kannst du immer sägen. Du kannst dich nicht festbauen.',
    'Dein Stand bleibt auf diesem Gerät.',
  ],
  // Gelistet führt in die Spielstufen; die freie Fabrik mit den drei Plätzen bleibt unter `#/echazwerk`.
  href: paths.echazwerkStufe,
  online: false,
} as const;

export const DIRECT_GAMES: readonly (typeof FIGURENZAUBER | typeof ECHAZWERK)[] = [FIGURENZAUBER, ECHAZWERK];
