import {
  ICONS,
  Icon,
  type IconName,
  KnsActionRow,
  KnsBanner,
  KnsButton,
  KnsChoiceRow,
  KnsCode,
  KnsDialog,
  KnsEmpty,
  KnsField,
  KnsGameBar,
  KnsIconButton,
  KnsGrid,
  KnsInfoRow,
  KnsLinkRow,
  KnsList,
  KnsListItem,
  KnsPage,
  KnsSeatRow,
  KnsSection,
  KnsSheet,
  KnsShelf,
  KnsSliderRow,
  KnsSplit,
  KnsStepperRow,
  KnsSubTabs,
  KnsTextRow,
  KnsTile,
  KnsToggleRow,
  KnsToolbar,
  CashierLazy,
  RewriteLazy,
  TilesLazy,
  LineLazy,
  AnswerInput,
  MalkreuzLazy,
  NumberLineLazy,
  PlaceValueLazy,
  ScaleLazy,
  WRITTEN_MODES,
  WrittenCalcLazy,
  ZonePickerLazy,
  LearnFigure,
  type WrittenMode,
} from "@brett-und-blatt/ui";
import { checkTypedAnswer, MAP_BOARDS, parseAnswerTool, ZONE_BOARDS, zoneCount, type SubtractionMethod } from "@brett-und-blatt/engine";
import { lazy, Suspense, useState } from "react";
import { paths } from "../lib/router";
import { ConsoleFrame } from "./ConsoleFrame";
import { consoleArt } from './consoleArt';

/*
 * Schauseite der Konsolen-Bausteine (#636, U1): jeder Baustein in seinen Zuständen, nur mit Beispielwerten und
 * ohne Speicher. Erreichbar über /?modus=konsole#/bausteine; in keinem Menü verlinkt. Die Texte sind Beispiele
 * und stehen deshalb nicht in i18n.ts.
 */

const CATEGORIES = [
  { id: "knoepfe", label: "Knöpfe", icon: "🔘" },
  { id: "zeilen", label: "Zeilen", icon: "☰" },
  { id: "listen", label: "Listen", icon: "📋" },
  { id: "kacheln", label: "Kacheln", icon: "🧩" },
  { id: "meldungen", label: "Meldungen", icon: "💬" },
  { id: "formular", label: "Formular", icon: "✏️" },
  { id: "tisch", label: "Spieltisch", icon: "🎲" },
  { id: "rechnen", label: "Rechnen", icon: "✏️" },
  { id: "hud", label: "HUD", icon: "▦" },
] as const;

// HUD-Bausteine der Welten (#1804): erst beim Öffnen des Reiters laden, damit das Startbündel nicht wächst.
const GalleryHud = lazy(() => import("./GalleryHud"));

type CategoryId = (typeof CATEGORIES)[number]["id"];

const SUBTABS = [
  { id: "eins", label: "Spielen", href: paths.gallery },
  { id: "zwei", label: "Schwarzes Brett", href: paths.gallery },
  { id: "drei", label: "Turniere", href: paths.gallery },
  { id: "vier", label: "Klassen", href: paths.gallery },
  { id: "fuenf", label: "Vereine", href: paths.gallery },
];

function Buttons() {
  const [dialog, setDialog] = useState<"s" | "m" | "l" | null>(null);
  return (
    <>
      <KnsSection
        title="KnsButton"
        hint="Genau eine Hauptaktion je Ansicht; Gefährliches fragt nach."
      >
        <div className="flex flex-wrap gap-3 p-4">
          <KnsButton variant="primary">Spielen</KnsButton>
          <KnsButton>Einladen</KnsButton>
          <KnsButton variant="danger">Löschen</KnsButton>
          <KnsButton variant="quiet">Später</KnsButton>
          <KnsButton variant="primary" size="l">
            Groß
          </KnsButton>
          <KnsButton disabled>Gesperrt</KnsButton>
        </div>
      </KnsSection>
      <KnsSection title="KnsDialog">
        <KnsActionRow
          label="Kleines Fenster"
          hint="50 u breit"
          action="Öffnen"
          onAction={() => setDialog("s")}
        />
        <KnsActionRow
          label="Mittleres Fenster"
          hint="80 u breit"
          action="Öffnen"
          onAction={() => setDialog("m")}
        />
        <KnsActionRow
          label="Großes Fenster"
          hint="110 u breit"
          action="Öffnen"
          onAction={() => setDialog("l")}
        />
      </KnsSection>
      <KnsSection title="KnsCode">
        <div className="p-4">
          <KnsCode value="🦊🍀🎲🌙" label="Tischcode" />
        </div>
      </KnsSection>
      {dialog && (
        <KnsDialog
          title="Klasse auflösen?"
          size={dialog}
          onClose={() => setDialog(null)}
          actions={
            <>
              <KnsButton data-bub-autofocus onClick={() => setDialog(null)}>
                Abbrechen
              </KnsButton>
              <KnsButton variant="danger" onClick={() => setDialog(null)}>
                Auflösen
              </KnsButton>
            </>
          }
        >
          <p>
            Alle Mitglieder verlieren den Zugang. Das lässt sich nicht
            rückgängig machen.
          </p>
        </KnsDialog>
      )}
    </>
  );
}

function Rows() {
  const [toggle, setToggle] = useState(true);
  const [volume, setVolume] = useState(70);
  const [look, setLook] = useState("sticker");
  const [back, setBack] = useState("rot");
  const [name, setName] = useState("Cornelius");
  const [seats, setSeats] = useState(4);
  return (
    <>
      <KnsSection title="Schalter und Regler">
        <KnsToggleRow
          label="Musik"
          hint="Spielt Stücke passend zum Spiel."
          checked={toggle}
          onChange={setToggle}
        />
        <KnsToggleRow
          label="Gesperrt"
          checked={false}
          onChange={() => undefined}
          disabled
        />
        <KnsSliderRow
          label="Lautstärke Musik"
          value={volume}
          min={0}
          max={100}
          step={5}
          onChange={setVolume}
          format={(v) => `${v} %`}
        />
      </KnsSection>
      <KnsSection title="Auswahl">
        <KnsChoiceRow
          label="Aussehen"
          hint="Bis vier Möglichkeiten: Knopfleiste"
          value={look}
          onChange={setLook}
          choices={[
            { value: "sticker", label: "Sticker" },
            { value: "plain", label: "Schlicht" },
          ]}
        />
        <KnsChoiceRow
          label="Kartenrücken"
          hint="Mehr als vier: Fenster"
          value={back}
          onChange={setBack}
          choices={["rot", "blau", "grün", "gold", "schwarz", "Wappen"].map(
            (value) => ({
              value,
              label: value[0]!.toUpperCase() + value.slice(1),
            }),
          )}
        />
        <KnsStepperRow
          label="Plätze"
          value={seats}
          min={2}
          max={6}
          onChange={setSeats}
        />
      </KnsSection>
      <KnsSection title="Symbole (Icon)">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(5.5rem, 1fr))', gap: '0.75rem' }}>
          {(Object.keys(ICONS) as IconName[]).map((name) => (
            <div key={name} style={{ display: 'grid', justifyItems: 'center', gap: '0.25rem', fontSize: '0.75rem' }}>
              <span style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <Icon name={name} size={16} />
                <Icon name={name} size={24} />
                <Icon name={name} size={32} />
              </span>
              {ICONS[name].label}
            </div>
          ))}
        </div>
      </KnsSection>
      <KnsSection title="Text, Verweise und Anzeige">
        <KnsTextRow
          label="Name"
          value={name}
          onChange={setName}
          maxLength={24}
        />
        <KnsLinkRow label="Impressum" href={paths.imprint} />
        <KnsLinkRow label="Pass" href={paths.pass} value="Cornelius" />
        <KnsLinkRow
          label="Quellcode"
          href="https://github.com/ichthys2k/brett-und-blatt"
          external
        />
        <KnsInfoRow label="Version" value="2026.11.21" />
        <KnsActionRow
          label="App zurücksetzen"
          hint="Löscht alle Einstellungen auf diesem Gerät."
          action="Zurücksetzen"
          variant="danger"
          onAction={() => undefined}
        />
      </KnsSection>
    </>
  );
}

function Lists() {
  const [hidden, setHidden] = useState<string[]>([]);
  const rooms = [
    { id: "a", emoji: "🃏", title: "Skat", meta: "Anna · 1 Platz frei" },
    { id: "b", emoji: "♟️", title: "Schach", meta: "Ben · 1 Platz frei" },
    { id: "c", emoji: "🎲", title: "Kniffel", meta: "Clara · 3 Plätze frei" },
  ].filter((room) => !hidden.includes(room.id));
  return (
    <>
      <KnsSection
        title="KnsList"
        hint="Ganze Zeile = Hauptaktion (A), rechts höchstens zwei Nebenknöpfe."
      >
        <div className="p-3">
          {rooms.length > 0 ? (
            <KnsList>
              {rooms.map((room) => (
                <KnsListItem
                  key={room.id}
                  leading={room.emoji}
                  title={room.title}
                  meta={room.meta}
                  trailing="offen"
                  onActivate={() => undefined}
                  actions={
                    <KnsButton
                      variant="quiet"
                      aria-label={`${room.title} ausblenden`}
                      onClick={() => setHidden((list) => [...list, room.id])}
                    >
                      Ausblenden
                    </KnsButton>
                  }
                />
              ))}
              <KnsListItem
                leading="🔒"
                title="Nur Anzeige"
                meta="ohne Aktion"
              />
            </KnsList>
          ) : (
            <KnsEmpty
              icon="🌙"
              title="Gerade keine offenen Tische"
              text="Eröffne selbst einen Tisch."
              action={
                <KnsButton onClick={() => setHidden([])}>
                  Wieder zeigen
                </KnsButton>
              }
            />
          )}
        </div>
      </KnsSection>
      <KnsSection title="KnsSubTabs">
        <div className="p-3">
          <KnsSubTabs tabs={SUBTABS} current="eins" />
        </div>
      </KnsSection>
    </>
  );
}

function Tiles() {
  return (
    <>
      <KnsShelf title="KnsShelf" subtitle="Waagrecht rollende Reihe">
        {["🃏", "♟️", "🎲", "🧩", "🀄", "🎯"].map((art, index) => (
          <li key={art}>
            <KnsTile
              onActivate={() => undefined}
              art={art}
              title={`Spiel ${index + 1}`}
              meta="2–4 Spieler"
              badge={index % 2 ? "🎮" : "🎮↔"}
              mark={index === 0 ? "★" : undefined}
            />
          </li>
        ))}
      </KnsShelf>
      <KnsSection title="KnsGrid">
        <KnsGrid>
          <li>
            <KnsTile
              href={paths.gallery}
              art={consoleArt('galerie-welt', '🌐')}
              title="Online"
              meta="Mit anderen spielen"
              variant="link"
            />
          </li>
          <li>
            <KnsTile
              href={paths.gallery}
              art={consoleArt('galerie-buecher', '📚')}
              title="Lernen"
              meta="Karteikasten und Lernpakete für die Schule"
              variant="link"
            />
          </li>
          <li>
            <KnsTile
              href={paths.gallery}
              art={consoleArt('helfer-wuerfel', '🎲')}
              title="Helfer"
              meta="Würfel, Uhr und Punkte"
              variant="link"
            />
          </li>
        </KnsGrid>
      </KnsSection>
    </>
  );
}

function Notices() {
  const [floating, setFloating] = useState(false);
  return (
    <>
      <div className="flex flex-col gap-3">
        <KnsBanner title="Hinweis">Die Konsole ist jetzt Standard.</KnsBanner>
        <KnsBanner
          tone="success"
          title="Neuer Stempel"
          action={<KnsButton>Ansehen</KnsButton>}
          onClose={() => undefined}
        >
          Du hast „Erste Partie“ bekommen.
        </KnsBanner>
        <KnsBanner tone="warning">Die Verbindung ist langsam.</KnsBanner>
        <KnsBanner
          tone="danger"
          title="Das hat nicht geklappt"
          action={<KnsButton>Nochmal</KnsButton>}
        >
          Prüfe die Verbindung.
        </KnsBanner>
        <div>
          <KnsButton onClick={() => setFloating(true)}>
            Schwebende Meldung zeigen
          </KnsButton>
        </div>
      </div>
      <KnsSection title="KnsEmpty">
        <KnsEmpty
          icon="📭"
          title="Noch nichts da"
          text="Hier erscheinen deine Aushänge."
          action={<KnsButton variant="primary">Aushang schreiben</KnsButton>}
        />
      </KnsSection>
      {floating && (
        <KnsBanner
          floating
          title="Neue Oberfläche"
          action={
            <KnsButton onClick={() => setFloating(false)}>Verstanden</KnsButton>
          }
          onClose={() => setFloating(false)}
        >
          Die frühere findest du unter Einstellungen → Aussehen.
        </KnsBanner>
      )}
    </>
  );
}

function Form() {
  const [title, setTitle] = useState("");
  return (
    <KnsSection title="KnsField">
      <div className="p-4">
        <KnsField
          label="Name des Turniers"
          hint="Höchstens 40 Zeichen."
          error={title.length > 40 ? "Der Name ist zu lang." : undefined}
        >
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </KnsField>
        <KnsField label="Spiel">
          <select defaultValue="skat">
            <option value="skat">Skat</option>
            <option value="schach">Schach</option>
          </select>
        </KnsField>
      </div>
    </KnsSection>
  );
}

/** Bausteine für den Spieltisch (#666, Phase 2 P1). */
function Table() {
  const [sheet, setSheet] = useState<"end" | "start" | null>(null);
  const [notes, setNotes] = useState(false);
  return (
    <>
      <KnsSection
        title="KnsGameBar"
        hint="Kopfzeile der Partie: zurück, Titel, rechts Symbolknöpfe."
      >
        <KnsGameBar
          title="Skat"
          subtitle="Runde 3 · du bist am Zug"
          onBack={() => undefined}
          actions={
            <>
              <KnsIconButton icon="?" label="Regeln" />
              <KnsIconButton icon="🔊" label="Ton" />
              <KnsIconButton
                icon="⋯"
                label="Mehr"
                onClick={() => setSheet("end")}
              />
            </>
          }
        />
      </KnsSection>
      <KnsSection
        title="KnsToolbar und KnsIconButton"
        hint="Mindestens 44 px; der Name steht immer für Bildschirmleser bereit."
      >
        <div className="grid gap-3 p-4">
          <KnsToolbar label="Spielzüge">
            <KnsIconButton
              icon="📝"
              label="Notizen"
              pressed={notes}
              onClick={() => setNotes((on) => !on)}
            />
            <KnsIconButton icon="↶" label="Zug zurücknehmen" />
            <KnsIconButton icon="💡" label="Tipp" variant="primary" />
            <KnsIconButton icon="💬" label="Reaktionen" attention />
            <KnsIconButton icon="🏳" label="Aufgeben" variant="danger" />
            <KnsIconButton icon="⏸" label="Pause" disabled />
          </KnsToolbar>
          <KnsToolbar label="Mit Namen">
            <KnsIconButton icon="🏆" label="Siegerehrung" showLabel />
            <KnsIconButton icon="⏮" label="Nachspielen" showLabel />
            <KnsIconButton
              icon="🔁"
              label="Revanche"
              showLabel
              variant="primary"
            />
          </KnsToolbar>
        </div>
      </KnsSection>
      <KnsSection
        title="KnsSeatRow"
        hint="Spielerzeile; „am Zug“ mit Akzentrand."
      >
        <div className="grid gap-2 p-4">
          <KnsSeatRow
            name="Cornelius"
            leading="♠"
            detail="Du · 4:32"
            score={42}
            active
          />
          <KnsSeatRow
            name="Computer"
            leading="🤖"
            detail="Computer · mittel"
            score={18}
            thinking
          />
          <KnsSeatRow name="Mira" leading="🦊" score={27} away />
          <KnsSeatRow
            name="Jonas"
            leading="🐻"
            detail="Gewinner der letzten Runde"
            score={61}
            winner
          />
        </div>
      </KnsSection>
      <KnsSection
        title="KnsSheet"
        hint="Schublade: im Querformat von der Seite, im Hochformat von unten."
      >
        <div className="flex flex-wrap gap-3 p-4">
          <KnsButton onClick={() => setSheet("end")}>
            Schublade rechts
          </KnsButton>
          <KnsButton onClick={() => setSheet("start")}>
            Schublade links
          </KnsButton>
        </div>
      </KnsSection>
      {sheet && (
        <KnsSheet title="Mehr" side={sheet} onClose={() => setSheet(null)}>
          <KnsActionRow
            label="Neu starten"
            action="Neu starten"
            onAction={() => setSheet(null)}
          />
          <KnsActionRow
            label="Figurensatz"
            hint="Klassisch"
            action="Ändern"
            onAction={() => setSheet(null)}
          />
          <KnsActionRow
            label="Aufgeben"
            action="Aufgeben"
            onAction={() => setSheet(null)}
          />
        </KnsSheet>
      )}
    </>
  );
}

const WRITTEN_EXAMPLES = {
  plus: "schriftlich(plus; 4728; 396; 85)",
  minus: "schriftlich(minus; 532; 278)",
  mal: "schriftlich(mal; 352; 23)",
  geteilt: "schriftlich(geteilt; 840; 8)",
  geteiltRest: "schriftlich(geteilt; 844; 8)",
} as const;

/** Dezimalzahlen (#1780): Komma unter Komma, Nachkommastellen zählen, Komma im Ergebnis, Teiler mit Komma. */
const WRITTEN_DECIMAL_EXAMPLES = {
  plus: "schriftlich(plus; 3,75; 12,4)",
  minus: "schriftlich(minus; 17,1; 7,22)",
  mal: "schriftlich(mal; 3,75; 1,2)",
  geteilt: "schriftlich(geteilt; 0,75; 4)",
  geteiltDezimal: "schriftlich(geteilt; 3,6; 0,4)",
} as const;

/** Antwort-Werkzeug „Schriftlich rechnen“ (#1776): alle vier Rechenarten, die Verfahren der Subtraktion und die drei Modi. */
function Written() {
  const [op, setOp] = useState<"plus" | "minus" | "mal" | "geteilt">("minus");
  const [rest, setRest] = useState(true);
  const [decimal, setDecimal] = useState(false);
  const [decimalDivisor, setDecimalDivisor] = useState(false);
  const [method, setMethod] = useState<SubtractionMethod>("abziehen-entbuendeln");
  const [mode, setMode] = useState<WrittenMode>("guided");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = decimal ? (op === "geteilt" && decimalDivisor ? WRITTEN_DECIMAL_EXAMPLES.geteiltDezimal : WRITTEN_DECIMAL_EXAMPLES[op]) : op === "geteilt" && rest ? WRITTEN_EXAMPLES.geteiltRest : WRITTEN_EXAMPLES[op];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe und Modus" hint="Das Werkzeug zeigt die Aufgabe auf Karopapier; die Antwort geht über onSubmit zurück.">
        <KnsChoiceRow
          label="Rechenart"
          value={op}
          onChange={(value) => { setOp(value); setAnswer(null); }}
          choices={[
            { value: "plus", label: "Addition" },
            { value: "minus", label: "Subtraktion" },
            { value: "mal", label: "Multiplikation" },
            { value: "geteilt", label: "Division" },
          ]}
        />
        <KnsToggleRow label="Dezimalzahlen" hint="3,75 + 12,4: Komma unter Komma, graue Endnullen; bei mal zählt das Kind die Nachkommastellen" checked={decimal} onChange={(value) => { setDecimal(value); setAnswer(null); }} />
        {op === "geteilt" && !decimal && <KnsToggleRow label="Mit Rest" hint="844 : 8 = 105 R 4" checked={rest} onChange={(value) => { setRest(value); setAnswer(null); }} />}
        {op === "geteilt" && decimal && <KnsToggleRow label="Teiler mit Komma" hint="3,6 : 0,4: erst das Komma verschieben, dann 36 : 4" checked={decimalDivisor} onChange={(value) => { setDecimalDivisor(value); setAnswer(null); }} />}
        {op === "minus" && (
          <KnsChoiceRow
            label="Verfahren"
            value={method}
            onChange={(value) => { setMethod(value); setAnswer(null); }}
            choices={[
              { value: "abziehen-entbuendeln", label: "Abziehen, entbündeln" },
              { value: "ergaenzen-erweitern", label: "Ergänzen, erweitern" },
              { value: "abziehen-erweitern", label: "Abziehen, erweitern" },
              { value: "ergaenzen-entbuendeln", label: "Ergänzen, entbündeln" },
            ]}
          />
        )}
        <KnsChoiceRow label="Modus" value={mode} onChange={(value) => { setMode(value); setAnswer(null); }} choices={WRITTEN_MODES.map((m) => ({ value: m.value, label: m.label }))} />
      </KnsSection>
      <KnsSection title="WrittenCalc" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <WrittenCalcLazy spec={spec} tool={tool} mode={mode} autoFocus={false} settings={{ subtractionMethod: method }} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

const PLACE_VALUE_EXAMPLES = {
  legen: "stellenwert(legen; 347)",
  buendeln: "stellenwert(buendeln; 0; 0; 3; 14)",
  buendelnDrei: "stellenwert(buendeln; 0; 2; 13; 15)",
} as const;

/** Antwort-Werkzeug „Stellenwert-Material“ (#1778): Zahl legen und Plättchen bündeln. */
function PlaceValueDemo() {
  const [kind, setKind] = useState<keyof typeof PLACE_VALUE_EXAMPLES>("legen");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = PLACE_VALUE_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Stellenwerttafel mit Plättchen; die Antwort ist die dargestellte Zahl.">
        <KnsChoiceRow
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "legen", label: "Zahl legen (347)" },
            { value: "buendeln", label: "Bündeln (3 Z, 14 E)" },
            { value: "buendelnDrei", label: "Bündeln (2 H, 13 Z, 15 E)" },
          ]}
        />
      </KnsSection>
      <KnsSection title="PlaceValue" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <PlaceValueLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

const NUMBER_LINE_EXAMPLES = {
  einordnen: "zahlenstrahl(einordnen; 0; 100; 10; 70)",
  einordnenFein: "zahlenstrahl(einordnen; 300; 400; 10; 340)",
  runden: "zahlenstrahl(runden; 300; 400; 10; 347)",
  rundenHunderter: "zahlenstrahl(runden; 0; 1000; 100; 640)",
} as const;

/** Antwort-Werkzeug „Zahlenstrahl“ (#1778): Zahl einordnen und runden. */
function NumberLineDemo() {
  const [kind, setKind] = useState<keyof typeof NUMBER_LINE_EXAMPLES>("einordnen");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = NUMBER_LINE_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Marker ziehen, tippen oder mit Pfeilen setzen; die Antwort ist die gewählte Zahl.">
        <KnsChoiceRow
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "einordnen", label: "Einordnen (0 bis 100)" },
            { value: "einordnenFein", label: "Einordnen (300 bis 400)" },
            { value: "runden", label: "Runden auf Zehner" },
            { value: "rundenHunderter", label: "Runden auf Hunderter" },
          ]}
        />
      </KnsSection>
      <KnsSection title="NumberLine" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <NumberLineLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

/** Formeleditor (#1893): Bruch, Hochzahl, Wurzel und Variablen; die Antwort geht als Text an die Prüfung. */
function FormulaDemo() {
  const [answer, setAnswer] = useState<string | null>(null);
  const [target, setTarget] = useState("(x+1)/2");
  const [result, setResult] = useState<string | null>(null);
  return (
    <KnsSection title="Formeleditor" hint="Terme eingeben wie im Heft. Abgegeben wird der Text, den die Prüfung liest. Beispielaufgabe: Gib (x + 1) : 2 als Bruch ein.">
      <div className="p-4">
        <AnswerInput formula onSubmit={(text) => { setAnswer(text); setResult(checkTypedAnswer(text, target) ? "richtig" : "falsch"); }} />
        {answer !== null && <p role="status">Abgegebene Antwort: {answer} – {result} (gesucht: {target})</p>}
        <KnsChoiceRow
          label="Gesuchter Term"
          value={target}
          onChange={(value) => { setTarget(value); setAnswer(null); }}
          choices={[
            { value: "(x+1)/2", label: "(x+1)/2" },
            { value: "x^2-1", label: "x² − 1" },
            { value: "3/4", label: "3/4" },
            { value: "sqrt(2)", label: "√2" },
          ]}
        />
      </div>
    </KnsSection>
  );
}

const MALKREUZ_EXAMPLES = {
  zz: "malkreuz(23; 14)",
  ze: "malkreuz(47; 6)",
  hze: "malkreuz(243; 3)",
} as const;

/** Antwort-Werkzeug „Malkreuz“ (#1779): Teilprodukte in den Feldern, dann die Summe. */
function MalkreuzDemo() {
  const [kind, setKind] = useState<keyof typeof MALKREUZ_EXAMPLES>("zz");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = MALKREUZ_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Felder ausfüllen und mit Enter prüfen; erst wenn alle stimmen, öffnet sich die Summe. Die Antwort ist das Produkt.">
        <KnsChoiceRow
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "zz", label: "23 · 14 (vier Felder)" },
            { value: "ze", label: "47 · 6 (zwei Felder)" },
            { value: "hze", label: "243 · 3 (drei Felder)" },
          ]}
        />
      </KnsSection>
      <KnsSection title="Malkreuz" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <MalkreuzLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

const SCALE_EXAMPLES = {
  ganz: "waage(2; 3; 1; 5)",
  minus: "waage(3; -5; -2; 20)",
  bruch: "waage(2; 3; 0; 6)",
  klammer: "waage(klammer; 2; 3; 14)",
  klammerBeide: "waage(klammer; 3; -2; 2; 1)",
} as const;

/** Antwort-Werkzeug „Waage“ (#1779): Gleichung durch Umformen auf beiden Seiten lösen. */
function ScaleDemo() {
  const [kind, setKind] = useState<keyof typeof SCALE_EXAMPLES>("ganz");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = SCALE_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Zahl einstellen, Umformung tippen (gilt für beide Seiten); steht x = Zahl da, gibt Abgeben die Lösung ab.">
        <KnsChoiceRow
          mode="inline"
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "ganz", label: "2x + 3 = x + 5" },
            { value: "minus", label: "3x − 5 = 20 − 2x" },
            { value: "bruch", label: "2x + 3 = 6 (Bruch)" },
            { value: "klammer", label: "2(x + 3) = 14 (Klammer)" },
            { value: "klammerBeide", label: "3(x − 2) = 2(x + 1) (zwei Klammern)" },
          ]}
        />
      </KnsSection>
      <KnsSection title="Scale" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <ScaleLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

const LINE_EXAMPLES = {
  steigend: "gerade(2; -1)",
  fallend: "gerade(-1; 3)",
  waagerecht: "gerade(0; 2)",
  bruch: "gerade(1/2; 1)",
  bruchFallend: "gerade(-2/3; 1)",
} as const;

/** Antwort-Werkzeug „Gerade zeichnen“ (#1779): zwei Punkte im Koordinatengitter setzen. */
function LineDemo() {
  const [kind, setKind] = useState<keyof typeof LINE_EXAMPLES>("steigend");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = LINE_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Zwei Punkte setzen (tippen oder Zeiger bewegen). Liegen beide auf der Geraden, ist die Antwort die Steigung m, sonst die gezeichnete Gleichung.">
        <KnsChoiceRow
          mode="inline"
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "steigend", label: "y = 2x − 1" },
            { value: "fallend", label: "y = −x + 3" },
            { value: "waagerecht", label: "y = 2 (waagerecht)" },
            { value: "bruch", label: "y = ½x + 1 (Bruch)" },
            { value: "bruchFallend", label: "y = −⅔x + 1 (Bruch)" },
          ]}
        />
      </KnsSection>
      <KnsSection title="Line" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <LineLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

const CASHIER_EXAMPLES = {
  euro: "kasse(700; 1000)",
  cent: "kasse(345; 500)",
  zwei: "kasse(1275; 2000)",
} as const;

/** Antwort-Werkzeug „Kasse“ (#1769): Wechselgeld mit Münzen und Scheinen herausgeben, durch Ergänzen vom Preis zum bezahlten Betrag. */
function CashierDemo() {
  const [kind, setKind] = useState<keyof typeof CASHIER_EXAMPLES>("cent");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = CASHIER_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Münzen und Scheine antippen, bis du vom Preis beim bezahlten Betrag angekommen bist. Die Antwort ist die Summe des Wechselgelds.">
        <KnsChoiceRow
          mode="inline"
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "euro", label: "7,00 € von 10 €" },
            { value: "cent", label: "3,45 € von 5 €" },
            { value: "zwei", label: "12,75 € von 20 €" },
          ]}
        />
      </KnsSection>
      <KnsSection title="Kasse" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <CashierLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

const TILES_EXAMPLES = {
  zusammen: "kacheln(zusammenfassen; 2; 3; -1; 1; 1)",
  rechteck: "kacheln(ausmultiplizieren; 2; 3; 1)",
  rechteckMinus: "kacheln(ausmultiplizieren; -2; 3; 0)",
  rechteckVorzahl: "kacheln(ausmultiplizieren; 2; 1; 1; 3; 1)",
  rechteckVorzahlMinus: "kacheln(ausmultiplizieren; 2; -1; 3; 2; 1)",
  quadratisch: "kacheln(quadratisch; 2; -1; 3; 1; 2; -1; 2)",
  gleichung: "kacheln(gleichung; 3; 2; 1; 8)",
} as const;

/** Antwort-Werkzeug „Algebra-Kacheln“ (#1972): Terme legen, Nullpaare entfernen, Rechtecke füllen, Gleichungen lösen. */
function TilesDemo() {
  const [kind, setKind] = useState<keyof typeof TILES_EXAMPLES>("zusammen");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = TILES_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Kacheln antippen und legen; eine positive und eine negative Kachel gleicher Art tippst du nacheinander an, dann heben sie sich auf.">
        <KnsChoiceRow
          mode="inline"
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "zusammen", label: "Term legen und zusammenfassen" },
            { value: "rechteck", label: "Rechteck (x + 2)(x + 3)" },
            { value: "rechteckMinus", label: "Rechteck (x − 2)(x + 3)" },
            { value: "rechteckVorzahl", label: "Rechteck (2x + 1)(x + 3)" },
            { value: "rechteckVorzahlMinus", label: "Rechteck (2x − 1)(3x + 2)" },
            { value: "quadratisch", label: "Term mit x² zusammenfassen" },
            { value: "gleichung", label: "Gleichung mit Kacheln" },
          ]}
        />
      </KnsSection>
      <KnsSection title="Algebra-Kacheln" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <TilesLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

const REWRITE_EXAMPLES = {
  zusammen: "umformen(zusammenfassen; 2; 3; -1; 1; 1)",
  klammer: "umformen(klammer; 3; 2; -4; 5; 0)",
  klammerpaar: "umformen(klammerpaar; 2; 1; 3; -4; 1; -1; 0)",
  binom: "umformen(binom; 2; 3; 1)",
  dritte: "umformen(dritte; 3; 4; 0)",
  gleichung: "umformen(gleichung; 3; 1; 1; 7)",
} as const;

/** Antwort-Werkzeug „Termumformen“ (#1972): Zeile für Zeile, jede Zeile wird geprüft. */
function RewriteDemo() {
  const [kind, setKind] = useState<keyof typeof REWRITE_EXAMPLES>("zusammen");
  const [answer, setAnswer] = useState<string | null>(null);
  const spec = REWRITE_EXAMPLES[kind];
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Aufgabe" hint="Schreibe jede Umformung als neue Zeile. Falsche Schritte werden markiert; bei Gleichungen nennst du, was du auf beiden Seiten gerechnet hast.">
        <KnsChoiceRow
          mode="inline"
          label="Aufgabe"
          value={kind}
          onChange={(value) => { setKind(value); setAnswer(null); }}
          choices={[
            { value: "zusammen", label: "Umformen: zusammenfassen" },
            { value: "klammer", label: "Umformen: Klammer auflösen" },
            { value: "klammerpaar", label: "Umformen: zwei Klammern" },
            { value: "binom", label: "Umformen: binomische Formel" },
            { value: "dritte", label: "Umformen: dritte binomische Formel" },
            { value: "gleichung", label: "Umformen: Gleichung" },
          ]}
        />
      </KnsSection>
      <KnsSection title="Termumformen" hint={`Aufgabe: ${spec}`}>
        <div className="p-4">
          <RewriteLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
          {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
        </div>
      </KnsSection>
    </>
  );
}

/** Bildzonen (#2012, Lernart „Bild-Hotspot“): Tafel, markierte Zone und die beiden Fragearten; „Antippen“ ist das Werkzeug `zone(...)` beim Tippen. */
function ZoneDemo() {
  const [board, setBoard] = useState<string>("pflanzenzelle");
  const [mode, setMode] = useState<"was" | "wo" | "tippen">("was");
  const [part, setPart] = useState(3);
  const [answer, setAnswer] = useState<string | null>(null);
  const count = zoneCount(board);
  const spec = `zone(${board})`;
  const tool = parseAnswerTool(spec)!;
  return (
    <>
      <KnsSection title="Bildzonen" hint="Eine Bildtafel mit nummerierten Zonen. „Was ist markiert?“ zeigt eine Zone mit Pfeil, „Wo ist …?“ zeigt alle Nummern (in Auswahlrunden antwortet man mit der Nummer), „Antippen“ ist das Werkzeug beim Tippen.">
        <KnsChoiceRow
          mode="dialog"
          label="Tafel"
          value={board}
          onChange={(value) => { setBoard(value); setPart(1); setAnswer(null); }}
          choices={Object.entries({ ...ZONE_BOARDS, ...MAP_BOARDS }).map(([value, b]) => ({ value, label: b.label }))}
        />
        <KnsChoiceRow
          mode="inline"
          label="Frageart"
          value={mode}
          onChange={(value) => { setMode(value); setAnswer(null); }}
          choices={[
            { value: "was", label: "Was ist markiert?" },
            { value: "wo", label: "Wo ist …? (Nummern)" },
            { value: "tippen", label: "Wo ist …? (antippen)" },
          ]}
        />
        {mode === "was" && (
          <KnsChoiceRow
            mode="inline"
            label="Markierter Teil"
            value={String(part)}
            onChange={(value) => setPart(Number(value))}
            choices={Array.from({ length: count }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
          />
        )}
      </KnsSection>
      <KnsSection title="Ansicht" hint={mode === "tippen" ? `Aufgabe: ${spec}` : `Bild: figur:${board}(${mode === "was" ? part : 0})`}>
        <div className="p-4">
          {mode === "tippen" ? (
            <>
              <ZonePickerLazy spec={spec} tool={tool} autoFocus={false} onSubmit={setAnswer} />
              {answer !== null && <p role="status">Abgegebene Antwort: {answer}</p>}
            </>
          ) : (
            <LearnFigure code={`figur:${board}(${mode === "was" ? part : 0})`} />
          )}
        </div>
      </KnsSection>
    </>
  );
}

/** Schauseite der Bausteine in der Konsolen-Oberfläche. */
export function Gallery() {
  const [category, setCategory] = useState<CategoryId>("knoepfe");
  return (
    <ConsoleFrame tab={null}>
      <KnsPage
        title="Bausteine"
        subtitle="Schauseite der Konsolen-Oberfläche (#636)"
        actions={<KnsButton variant="primary">Hauptaktion</KnsButton>}
      >
        <KnsSplit
          nav={CATEGORIES}
          current={category}
          onSelect={(id) => setCategory(id as CategoryId)}
        >
          {category === "knoepfe" && <Buttons />}
          {category === "zeilen" && <Rows />}
          {category === "listen" && <Lists />}
          {category === "kacheln" && <Tiles />}
          {category === "meldungen" && <Notices />}
          {category === "formular" && <Form />}
          {category === "tisch" && <Table />}
          {category === "hud" && (
            <Suspense fallback={<p className="p-4">Lädt …</p>}>
              <GalleryHud />
            </Suspense>
          )}
          {category === "rechnen" && (
            <>
              <Written />
              <PlaceValueDemo />
              <NumberLineDemo />
              <MalkreuzDemo />
              <ScaleDemo />
              <LineDemo />
              <FormulaDemo />
              <CashierDemo />
              <TilesDemo />
              <RewriteDemo />
              <ZoneDemo />
            </>
          )}
        </KnsSplit>
      </KnsPage>
    </ConsoleFrame>
  );
}
