import {
  DEFAULT_CALM_SETTINGS,
  INITIAL_CALM,
  MAX_ANIMALS,
  SECONDS_RANGE,
  SPIKE_RANGE,
  TARGET_RANGE,
  calmProgress,
  smoothLevel,
  stepCalm,
  type CalmSettings,
  type CalmState,
} from "@brett-und-blatt/quests";
import {
  KnsActionRow,
  KnsBanner,
  KnsButton,
  KnsChoiceRow,
  KnsInfoRow,
  KnsLinkRow,
  KnsPage,
  KnsSection,
  KnsSliderRow,
  KnsToggleRow,
  askConfirm,
} from "@brett-und-blatt/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { classAct, loadClasses } from "../../lib/classes";
import type { ClassView } from "@brett-und-blatt/online";
import { useFeature } from "../../lib/features";
import { paths } from "../../lib/router";
import {
  FREE_MEADOW,
  addAnimals,
  animalsOf,
  clearMeadow,
  loadStill,
  saveStill,
  type StillState,
} from "../../lib/stillarbeit";
import { classCompanions, recentCompanions } from "../../lib/stillCompanions";
import {
  micAvailable,
  startMicMeter,
  type MicFailure,
  type MicMeter,
} from "../../lib/stillarbeitMic";
import { ConsoleFrame } from "../ConsoleFrame";
import { FeatureOffRow } from "../FeatureOff";
import { Meadow } from "./Meadow";
import "./stillarbeit.css";
import { pollWhileVisible } from "../../lib/pollVisible";

/*
 * Stillarbeits-Tiere (#1771): Die Lehrkraft öffnet die Wiese am Beamer. Solange es im Raum leise ist, kommen nach und nach Tiere; bei Lärm
 * ziehen Wolken auf, nichts geht verloren und niemand wird gewertet. Die Lautstärke misst der Browser nur im Arbeitsspeicher (kein Aufnehmen,
 * Speichern oder Senden); das Mikrofon geht erst nach ausdrücklichem Tippen an und nur, wenn der Schalter `stillarbeit-mikrofon` an ist.
 * Sonst gibt es den Handmodus („leise“ und „laut“ tippen). Logik: `packages/quests/src/calm.ts`.
 */

const TICK_MS = 250;

const failureText: Record<MicFailure, string> = {
  denied:
    "Das Mikrofon wurde nicht erlaubt. Du kannst stattdessen von Hand „leise“ und „laut“ antippen.",
  none: "Es wurde kein Mikrofon gefunden. Du kannst stattdessen von Hand „leise“ und „laut“ antippen.",
  unsupported:
    "Dieser Browser kann das Mikrofon hier nicht nutzen. Du kannst stattdessen von Hand „leise“ und „laut“ antippen.",
  failed:
    "Das Mikrofon ließ sich nicht einschalten. Du kannst stattdessen von Hand „leise“ und „laut“ antippen.",
};

export function ConsoleStillarbeit() {
  const classes = loadClasses();
  const [state, setState] = useState<StillState>(() => {
    const loaded = loadStill();
    return loaded.current !== FREE_MEADOW &&
      !loadClasses().some((c) => c.code === loaded.current)
      ? { ...loaded, current: FREE_MEADOW }
      : loaded;
  });
  const meadow = state.current;
  // Die Begleittiere der zuletzt benutzten Pässe (nur lokal gelesen); ohne sie oder bei „aus“ bleiben die einfachen Wiesentiere.
  const ownCompanions = useMemo(
    () => (state.companions ? recentCompanions() : []),
    [state.companions],
  );
  // Mit Schalter `stillarbeit-klassentiere` und gewählter Klasse: die Tiere der zuletzt angemeldeten Kinder (nur die Leitung bekommt sie vom Server).
  const classTiere = useFeature(
    "stillarbeit-klassentiere",
    meadow === FREE_MEADOW ? null : meadow,
  );
  const [classView, setClassView] = useState<ClassView | null>(null);
  useEffect(() => {
    setClassView(null);
    if (!state.companions || !classTiere || meadow === FREE_MEADOW) return;
    let alive = true;
    const load = () =>
      void classAct(meadow, "view").then((reply) => {
        if (alive && reply.ok) setClassView(reply.view);
      });
    load();
    const stop = pollWhileVisible(load, 90_000);
    return () => {
      alive = false;
      stop();
    };
  }, [state.companions, classTiere, meadow]);
  const fromClass = useMemo(
    () =>
      classTiere && meadow !== FREE_MEADOW ? classCompanions(classView) : [],
    [classTiere, meadow, classView],
  );
  const companions = fromClass.length > 0 ? fromClass : ownCompanions;
  const micAllowed = useFeature(
    "stillarbeit-mikrofon",
    meadow === FREE_MEADOW ? null : meadow,
  );
  const [running, setRunning] = useState(false);
  const [beamer, setBeamer] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [loudByHand, setLoudByHand] = useState(false);
  const [calm, setCalm] = useState<CalmState>(INITIAL_CALM);
  const [lastArrived, setLastArrived] = useState<number | undefined>(undefined);

  const stateRef = useRef(state);
  stateRef.current = state;
  const calmRef = useRef(calm);
  const micRef = useRef<MicMeter | null>(null);
  const handRef = useRef(loudByHand);
  handRef.current = loudByHand;
  const runningRef = useRef(running);
  runningRef.current = running;
  const lastTick = useRef(0);
  const mounted = useRef(true);

  const stopMic = useCallback(() => {
    micRef.current?.stop();
    micRef.current = null;
    setMicOn(false);
  }, []);

  // Beim Verlassen der Seite, beim Schließen des Tabs und wenn der Schalter ausgeht: Mikrofon sicher beenden.
  useEffect(() => {
    const leave = () => micRef.current?.stop();
    window.addEventListener("pagehide", leave);
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.removeEventListener("pagehide", leave);
      leave();
      micRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (!micAllowed && micRef.current) stopMic();
  }, [micAllowed, stopMic]);

  // Der Takt: nur im Lauf; im Pausenzustand bleibt der Stand stehen (das Mikrofon darf trotzdem den Pegel zeigen).
  useEffect(() => {
    lastTick.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const dt = now - lastTick.current;
      lastTick.current = now;
      const mic = micRef.current;
      const measured = mic ? mic.read() : null;
      const current = stateRef.current;
      const here = animalsOf(current, current.current);
      const full = here >= MAX_ANIMALS;
      if (!runningRef.current) {
        // Pause: nur der Pegel läuft mit, damit sich das Ziel einstellen lässt; Ruhezeit und Wolken bleiben stehen.
        const level =
          measured === null
            ? calmRef.current.level
            : smoothLevel(calmRef.current.level, measured, dt);
        calmRef.current = { ...calmRef.current, level };
        setCalm(calmRef.current);
        return;
      }
      const step = stepCalm(
        calmRef.current,
        { dtMs: dt, measured, loudByHand: handRef.current },
        current.settings,
        full,
      );
      calmRef.current = step.state;
      setCalm(step.state);
      if (step.arrived > 0) {
        const next = addAnimals(current, current.current, step.arrived);
        stateRef.current = next;
        setState(next);
        setLastArrived(animalsOf(next, next.current) - 1);
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const update = (patch: Partial<CalmSettings>) => {
    const next = { ...state, settings: { ...state.settings, ...patch } };
    saveStill(next);
    setState(next);
  };
  const chooseMeadow = (code: string) => {
    const next = { ...state, current: code };
    saveStill(next);
    setState(next);
    setLastArrived(undefined);
  };

  const enableMic = async () => {
    setMicNote(null);
    try {
      const meter = await startMicMeter();
      if (!mounted.current) return meter.stop();
      micRef.current = meter;
      meter.onEnded(() => {
        micRef.current = null;
        setMicOn(false);
        setMicNote(
          "Das Mikrofon wurde vom Gerät beendet. Die Stillarbeit läuft im Handmodus weiter.",
        );
      });
      setMicOn(true);
    } catch (error) {
      setMicNote(
        failureText[
          (typeof error === "string" && error in failureText
            ? error
            : "failed") as MicFailure
        ],
      );
    }
  };

  const toggleBeamer = () => {
    const next = !beamer;
    setBeamer(next);
    try {
      if (next)
        void document.documentElement
          .requestFullscreen?.()
          .catch(() => undefined);
      else if (document.fullscreenElement)
        void document.exitFullscreen().catch(() => undefined);
    } catch {
      // Vollbild ist nur ein Wunsch.
    }
  };

  // Vollbild verlassen (Esc, Browser-Knopf): auch die Vollbild-Ansicht schließen; Bedienleiste nach 3 s Ruhe ausblenden.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setBeamer(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    if (!beamer) return;
    let timer = 0;
    const wake = () => {
      setAwake(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAwake(false), 3000);
    };
    wake();
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    for (const e of events) window.addEventListener(e, wake);
    return () => {
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, wake);
    };
  }, [beamer]);

  const animals = animalsOf(state, meadow);
  const settings = state.settings;
  const overTarget = micOn && calm.level > settings.target;
  const mood = !running
    ? "Pause. Start, wenn ihr bereit seid."
    : calm.cloudy
      ? "Wolken ziehen auf. Die Tiere warten, bis es wieder ruhig ist."
      : animals >= MAX_ANIMALS
        ? "Die Wiese ist voll. Was für eine Klasse!"
        : "Es ist ruhig. Das nächste Tier kommt bald.";

  const startStop = (
    <KnsButton variant="primary" size="l" onClick={() => setRunning((r) => !r)}>
      {running ? "Pause" : animals > 0 ? "Weiter" : "Stillarbeit starten"}
    </KnsButton>
  );

  const micIndicator = micOn && (
    <span className="still-mic-on" role="status">
      Mikrofon an
    </span>
  );

  const stage = (
    <>
      <Meadow
        animals={animals}
        companions={companions}
        cloudy={running && calm.cloudy}
        {...(lastArrived !== undefined ? { lastArrived } : {})}
      />
      <div className="still-status">
        {startStop}
        <span className="still-count">
          {animals === 1
            ? "1 Tier auf der Wiese"
            : `${animals} Tiere auf der Wiese`}
        </span>
        <span className="still-mood" role="status" aria-live="polite">
          {mood}
        </span>
        <div
          className="still-next"
          role="progressbar"
          aria-label="Bis zum nächsten Tier"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(calmProgress(calm, settings) * 100)}
        >
          <span
            style={{
              width: `${Math.round(calmProgress(calm, settings) * 100)}%`,
            }}
          />
        </div>
        {micIndicator}
        {micOn && (
          <KnsButton variant="danger" onClick={stopMic}>
            Mikrofon ausschalten
          </KnsButton>
        )}
      </div>
    </>
  );

  if (beamer) {
    return (
      <div className="still-full" data-awake={awake ? "" : undefined}>
        <Meadow
          animals={animals}
          companions={companions}
          cloudy={running && calm.cloudy}
          {...(lastArrived !== undefined ? { lastArrived } : {})}
        />
        <div className="still-full-bar">
          <button
            type="button"
            className="still-full-icon"
            onClick={() => setRunning((r) => !r)}
            aria-label={
              running ? "Pause" : animals > 0 ? "Weiter" : "Stillarbeit starten"
            }
            title={running ? "Pause" : "Start"}
          >
            {running ? "❚❚" : "▶"}
          </button>
          <span className="still-full-count">
            {animals === 1 ? "1 Tier" : `${animals} Tiere`}
          </span>
          <span className="still-mood" role="status" aria-live="polite">
            {mood}
          </span>
          {micIndicator}
          {!micOn && <HandButtons loud={loudByHand} onChange={setLoudByHand} />}
          <button
            type="button"
            className="still-full-icon still-full-exit"
            onClick={toggleBeamer}
            aria-label="Vollbild beenden"
            title="Vollbild beenden (Esc)"
          >
            ⤡
          </button>
        </div>
        <div
          className="still-full-next"
          role="progressbar"
          aria-label="Bis zum nächsten Tier"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(calmProgress(calm, settings) * 100)}
        >
          <span
            style={{
              width: `${Math.round(calmProgress(calm, settings) * 100)}%`,
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <ConsoleFrame tab="learn">
      <KnsPage
        title="Stillarbeit mit Tieren"
        subtitle="Solange es leise ist, kommen Tiere auf die Wiese. Bei Lärm ziehen Wolken auf, nichts geht verloren."
        className="still-page"
        actions={
          <KnsButton
            onClick={toggleBeamer}
            title="Wiese im Vollbild zeigen (Beamer)"
          >
            ⛶ Vollbild
          </KnsButton>
        }
      >
        {stage}
        {
          <>
            <KnsSection
              title="Lautstärke"
              hint="Mit Mikrofon misst der Browser den Pegel im Raum, ohne etwas aufzunehmen. Ohne Mikrofon tippst du selbst „leise“ oder „laut“."
            >
              <KnsBanner tone="info" title="Datenschutz">
                Das Mikrofon misst nur, wie laut es ist. Es wird nichts
                aufgenommen, gespeichert oder gesendet, und es geht erst an,
                wenn du es hier antippst. Beim Verlassen der Seite wird es
                ausgeschaltet.
              </KnsBanner>
              {micAllowed ? (
                micAvailable() ? (
                  micOn ? (
                    <KnsInfoRow
                      label="Mikrofon"
                      hint="Der Balken zeigt den Pegel im Raum, die Marke das Ziel."
                      value="an"
                    />
                  ) : (
                    <KnsActionRow
                      label="Mikrofon einschalten"
                      hint="Der Browser fragt dich um Erlaubnis."
                      action="Einschalten"
                      variant="primary"
                      onAction={() => void enableMic()}
                    />
                  )
                ) : (
                  <KnsInfoRow
                    label="Mikrofon"
                    hint={failureText.unsupported}
                    value="–"
                  />
                )
              ) : (
                <FeatureOffRow feature="stillarbeit-mikrofon" />
              )}
              {micNote && <KnsBanner tone="warning">{micNote}</KnsBanner>}
              {micOn && (
                <div className="kns-row kns-row-wide">
                  <div
                    className="still-meter"
                    role="meter"
                    aria-label="Lautstärke im Raum"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(calm.level)}
                    aria-valuetext={`${Math.round(calm.level)} von 100`}
                    data-over={overTarget ? "" : undefined}
                  >
                    <div
                      className="still-meter-fill"
                      style={{ width: `${Math.round(calm.level)}%` }}
                    />
                    <div
                      className="still-meter-target"
                      style={{ left: `${settings.target}%` }}
                    />
                  </div>
                </div>
              )}
              {!micOn && (
                <div className="kns-row kns-row-wide">
                  <HandButtons loud={loudByHand} onChange={setLoudByHand} />
                </div>
              )}
            </KnsSection>
            <KnsSection title="Einstellungen">
              <KnsChoiceRow
                label="Wiese für"
                hint="Jede Klasse hat ihre eigene Wiese. Sie bleibt auf diesem Gerät gespeichert."
                value={meadow}
                choices={[
                  { value: FREE_MEADOW, label: "Ohne Klasse" },
                  ...classes.map((c) => ({ value: c.code, label: c.name })),
                ]}
                onChange={chooseMeadow}
              />
              <KnsToggleRow
                label="Begleittiere der Pässe"
                hint={
                  classTiere && meadow !== FREE_MEADOW
                    ? "Auf der Wiese laufen die Begleittiere der Kinder, die sich zuletzt in dieser Klasse angemeldet haben, neueste zuerst (höchstens 12). Es werden keine Namen gezeigt. Ohne Tiere der Klasse laufen die Tiere der Pässe dieses Geräts, sonst die einfachen Wiesentiere."
                    : "Auf der Wiese laufen die Begleittiere der Pässe, die zuletzt auf diesem Gerät benutzt wurden, neueste zuerst. Es werden keine Namen gezeigt und nichts gesendet. Ohne Pässe mit Tier kommen die einfachen Wiesentiere."
                }
                checked={state.companions}
                onChange={(on) => {
                  const next = { ...state, companions: on };
                  saveStill(next);
                  setState(next);
                }}
              />
              <KnsSliderRow
                label="Lautstärkeziel"
                hint="0 ist ganz leise, 100 sehr laut. Alles darüber gilt als laut; mit Mikrofon zeigt der Balken oben den Pegel."
                value={settings.target}
                min={TARGET_RANGE.min}
                max={TARGET_RANGE.max}
                step={TARGET_RANGE.step}
                onChange={(target) => update({ target })}
                format={(v) => String(v)}
              />
              <KnsSliderRow
                label="Dauer bis zum nächsten Tier"
                value={settings.secondsPerAnimal}
                min={SECONDS_RANGE.min}
                max={SECONDS_RANGE.max}
                step={SECONDS_RANGE.step}
                onChange={(secondsPerAnimal) => update({ secondsPerAnimal })}
                format={(v) =>
                  v >= 60
                    ? `${Math.floor(v / 60)} Min.${v % 60 ? ` ${v % 60} s` : ""}`
                    : `${v} s`
                }
              />
              <KnsSliderRow
                label="Kurze Spitzen erlaubt"
                hint="So lange darf es laut sein, bevor Wolken aufziehen."
                value={settings.spikeSeconds}
                min={SPIKE_RANGE.min}
                max={SPIKE_RANGE.max}
                step={SPIKE_RANGE.step}
                onChange={(spikeSeconds) => update({ spikeSeconds })}
                format={(v) => `${v} s`}
              />
              <KnsActionRow
                label="Neue Stunde"
                hint="Leert die Wiese. Die Klassenquest behält, was ihr schon geschafft habt."
                action="Wiese leeren"
                disabled={animals === 0}
                onAction={() =>
                  void askConfirm({
                    title: "Wiese leeren?",
                    text: "Die Tiere gehen nach Hause und die nächste Stunde beginnt mit einer leeren Wiese.",
                  }).then((ok) => {
                    if (!ok) return;
                    const next = clearMeadow(stateRef.current, meadow);
                    stateRef.current = next;
                    setState(next);
                    setLastArrived(undefined);
                    calmRef.current = INITIAL_CALM;
                    setCalm(INITIAL_CALM);
                  })
                }
              />
              <KnsActionRow
                label="Standard"
                hint={`Ziel ${DEFAULT_CALM_SETTINGS.target}, ${DEFAULT_CALM_SETTINGS.secondsPerAnimal} s, ${DEFAULT_CALM_SETTINGS.spikeSeconds} s Spitzen`}
                action="Zurücksetzen"
                onAction={() => update({ ...DEFAULT_CALM_SETTINGS })}
              />
            </KnsSection>
            <KnsSection title="Klassenquest">
              <KnsLinkRow
                label="Zum Quest-Buch"
                hint="Jedes Tier zählt für die Quest „Die Stillarbeits-Wiese“."
                href={paths.quests}
              />
            </KnsSection>
          </>
        }
      </KnsPage>
    </ConsoleFrame>
  );
}

function HandButtons({
  loud,
  onChange,
}: {
  loud: boolean;
  onChange: (loud: boolean) => void;
}) {
  return (
    <div
      className="still-hand"
      role="group"
      aria-label="Von Hand: Wie ist es im Raum?"
    >
      <KnsButton size="l" aria-pressed={!loud} onClick={() => onChange(false)}>
        Es ist leise
      </KnsButton>
      <KnsButton size="l" aria-pressed={loud} onClick={() => onChange(true)}>
        Es ist laut
      </KnsButton>
    </div>
  );
}
