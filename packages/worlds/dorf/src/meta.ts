import type { WorldInfo } from '@brett-und-blatt/welt3d/light';

/**
 * Steckbrief von „Dorf Brezelbach“ (#1836, Etappe D0 „Karte und Rundgang“).
 * Strikt frei von `three`, `@react-three/*` und DOM-APIs.
 */
export const meta: WorldInfo = {
  id: 'dorf',
  name: 'Dorf Mutschelland',
  description:
    'Das Dorf als gemeinsame Lobby: Marktplatz mit Brunnen, Rathaus, Taverne, Spielviertel Brettgasse und Abenteuerplatz, eine Stadtmauer mit drei Toren und davor Felder, Wald, Fluss und Windmühle. Bis zu 64 Leute laufen, plaudern und treffen sich. Experiment: Die Hauptlobby ist jetzt Mutschelbach, das Dorf bleibt als unfertiger Versuch erreichbar.',
  genre: 'adventure',
  players: { min: 1, max: 64 },
  cameras: ['third', 'first', 'vrDiorama'],
  vrCamera: 'vrDiorama',
  howToPlay: [
    'Du startest am Brunnen auf dem Marktplatz. Laufe mit WASD oder den Pfeiltasten (am Handy mit dem linken Stick), springe mit der Leertaste und sieh dich mit der Maus oder dem rechten Stick um.',
    'Rund um den Platz stehen Marktstände, Bänke, die Figurenbühne und das Schwarze Brett. Das Rathaus mit dem Turm liegt im Norden, die Taverne „Zur goldenen Mutschel“ im Westen.',
    'In der Brettgasse östlich vom Brunnen stehen Spieltische: tritt an einen heran und öffne mit T (am Controller Steuerkreuz rechts) das Brettspiel dazu, allein oder online.',
    'Der Abenteuerplatz im Südosten zeigt die Portalbögen zu den Welten; ihre Funktion kommt später dazu.',
    'Drei Tore (Nord, Süd, West) führen durch die Stadtmauer hinaus zu Feldern, Wald, Fluss mit Brücke und der Windmühle. Über Treppen an der Innenseite erreichst du den Wehrgang auf der Mauer.',
    'Mit G öffnest du die Reaktionen (Winken, Jubeln …), mit der Ansicht-Taste wechselst du zwischen Ego- und 3rd-Person-Sicht und die Tageszeit wechselt von selbst.',
    'Im Dorf wird nicht gebaut: Blöcke setzen und abbauen sind aus, damit das Dorf für alle gleich bleibt. Zum Bauen geh ins Klötzchenland.',
    'Mit dem Tischcode kommen Freunde in dasselbe Dorf; bis zu 64 Leute sehen sich gegenseitig laufen und winken.',
  ],
  draft: false,
  experiment: true,
  requiresServerSaveFeature: false,
  hud: true,
};
