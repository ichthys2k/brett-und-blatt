import { parseCrest } from "@brett-und-blatt/engine";
import {
  askConfirm,
  KnsActionRow,
  KnsButton,
  KnsDialog,
  KnsField,
  KnsGrid,
  KnsList,
  KnsListItem,
  KnsTile,
  KnsToggleRow,
  PlayerCrest,
} from "@brett-und-blatt/ui";
import { useEffect, useState, type FormEvent } from "react";
import { Avatar } from "../../components/Avatar";
import { t } from "../../i18n";
import { passBook, type PassEntry } from "../../lib/passes";
import {
  afterFailure,
  askAtStart,
  checkPin,
  createPinLock,
  loadAttempts,
  PIN_MAX,
  PIN_MIN,
  remainingSeconds,
  saveAttempts,
  setAskAtStart,
  takeStartAsk,
  validPin,
} from "../../lib/passLock";
import { GAME_SERVER } from "../../lib/online";
import { navigate, paths } from "../../lib/router";
import {
  newPass,
  switchPass,
  syncPassEntry,
} from "../../lib/playerPass";
import { removePassCompletely } from "../../lib/passRemove";

/*
 * „Wer spielt?“ in der Konsole (#704, Nachbau des klassischen `PassPicker`, #139/#559): mehrere Spielerpässe auf
 * einem Gerät wechseln, neu anlegen (auch als Gast), entfernen und mit einer Geräte-PIN schützen. Auf Wunsch fragt
 * die App beim Start, wer spielt. Wechsel, Neuanlage und Entfernen des aktiven Passes laden die Seite neu.
 * Seit #1083 wie Steams „Account wechseln“: oben eine Kachelreihe mit allen Pässen des Geräts und „➕ Neuer Pass“,
 * ein Klick wechselt; Verwaltung, Klasse, Holen/Schicken und Gast liegen unter „Weitere Optionen“.
 */

type PinTask = { id: string; kind: "switch" | "remove" | "clear" | "set" };

const nameOf = (entry: PassEntry) => entry.name || t("passes.noName");

/** Eingabe einer Geräte-PIN: prüft (oder legt fest) lokal, mit wachsender Wartezeit bei Fehlversuchen (#559). */
function PinDialog({
  entry,
  task,
  onDone,
  onCancel,
}: {
  entry: PassEntry;
  task: PinTask;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const name = nameOf(entry);
  const setting = task.kind === "set";

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    if (setting) {
      if (!validPin(pin))
        return setMessage(
          t("passes.pinInvalid", { min: PIN_MIN, max: PIN_MAX }),
        );
      if (pin !== again) return setMessage(t("passes.pinMismatch"));
      setBusy(true);
      passBook.setLock(entry.id, await createPinLock(pin));
      saveAttempts(entry.id, null);
      return onDone();
    }
    const wait = remainingSeconds(loadAttempts(entry.id), Date.now());
    if (wait > 0) return setMessage(t("passes.pinWait", { s: wait }));
    setBusy(true);
    const ok = entry.lock ? await checkPin(entry.lock, pin) : true;
    setBusy(false);
    if (!ok) {
      const failed = afterFailure(loadAttempts(entry.id), Date.now());
      saveAttempts(entry.id, failed);
      setPin("");
      const left = remainingSeconds(failed, Date.now());
      return setMessage(
        left > 0 ? t("passes.pinWait", { s: left }) : t("passes.pinWrong"),
      );
    }
    saveAttempts(entry.id, null);
    if (task.kind === "clear") passBook.setLock(entry.id, null);
    onDone();
  }

  const heading = setting
    ? `${t("passes.pinSet")}: ${name}`
    : task.kind === "switch"
      ? t("passes.pinAskSwitch", { name })
      : task.kind === "remove"
        ? t("passes.pinAskRemove", { name })
        : t("passes.pinAskClear", { name });
  const digits = (value: string) => value.replace(/\D/g, "");
  return (
    <KnsDialog
      title={heading}
      size="s"
      onClose={onCancel}
      actions={
        <>
          <KnsButton onClick={onCancel}>{t("passes.pinCancel")}</KnsButton>
          <KnsButton
            variant="primary"
            disabled={busy || !pin}
            onClick={() => void submit()}
          >
            {t("passes.pinOk")}
          </KnsButton>
        </>
      }
    >
      <form onSubmit={(event) => void submit(event)}>
        <KnsField
          label={
            setting
              ? t("passes.pinNew", { min: PIN_MIN, max: PIN_MAX })
              : t("passes.pinField")
          }
          error={message || undefined}
        >
          <input
            className="kns-input"
            data-bub-autofocus=""
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={PIN_MAX}
            value={pin}
            onChange={(event) => setPin(digits(event.target.value))}
          />
        </KnsField>
        {setting && (
          <KnsField label={t("passes.pinRepeat")} hint={t("passes.pinNote")}>
            <input
              className="kns-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={PIN_MAX}
              value={again}
              onChange={(event) => setAgain(digits(event.target.value))}
            />
          </KnsField>
        )}
        {/* Enter schickt ab; die Knöpfe stehen unten im Fenster. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </KnsDialog>
  );
}

function PassIcon({ entry }: { entry: PassEntry }) {
  // Das Begleittier (Bild des Passes) zuerst, wie in der Kopfzeile; das Wappen nur, wenn es kein Bild gibt.
  if (entry.avatar) return <Avatar value={entry.avatar} />;
  const crest = parseCrest(entry.crest);
  if (crest)
    return (
      <PlayerCrest
        spec={crest}
        size={40}
        label={t("crest.of", { name: nameOf(entry) })}
      />
    );
  return <>🙂</>;
}

/** Das Fenster „Wer spielt?“ mit allen Pässen des Geräts. */
export function ConsolePassSwitch({ onClose }: { onClose: () => void }) {
  const [version, setVersion] = useState(0);
  const [task, setTask] = useState<PinTask | null>(null);
  const [startAsk, setStartAskState] = useState(askAtStart);
  const [more, setMore] = useState(false);
  void version;
  const entries = passBook.list();
  const activeId = passBook.activeId();
  const taskEntry = task
    ? entries.find((entry) => entry.id === task.id)
    : undefined;

  async function confirmRemove(entry: PassEntry) {
    if (
      !(await askConfirm({
        title: `${t("passes.remove")}: ${nameOf(entry)}`,
        text:
          entry.hasCode || entry.guest
            ? t("passes.removeConfirm")
            : t("passes.removeNoCode"),
        action: t("passes.remove"),
        danger: true,
      }))
    )
      return;
    await removePassCompletely(entry.id);
    setVersion((v) => v + 1);
  }
  function finishTask() {
    if (!task || !taskEntry) return;
    const { kind } = task;
    setTask(null);
    setVersion((v) => v + 1);
    if (kind === "switch") switchPass(taskEntry.id);
    else if (kind === "remove") void confirmRemove(taskEntry);
  }

  return (
    <>
      <KnsDialog
        title={t("passes.title")}
        size="l"
        onClose={onClose}
        actions={
          <>
            <KnsButton onClick={onClose}>{t("passes.close")}</KnsButton>
          </>
        }
      >
        <p className="kns-online-text">{t("passes.intro")}</p>
        <KnsGrid label={t("passes.title")} className="kns-pass-tiles">
          {entries.map((entry) => {
            const active = entry.id === activeId;
            return (
              <li key={entry.id}>
                <KnsTile
                  variant="link"
                  art={<PassIcon entry={entry} />}
                  title={nameOf(entry)}
                  meta={
                    [
                      active ? t("passes.active") : "",
                      entry.lock ? `🔒 ${t("passes.lockedBadge")}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || undefined
                  }
                  mark={active ? "✓" : undefined}
                  aria-label={
                    active
                      ? `${nameOf(entry)}: ${t("passes.active")}`
                      : `${nameOf(entry)}: ${t("passes.choose")}`
                  }
                  data-kns-autofocus={active ? "" : undefined}
                  onActivate={
                    active
                      ? onClose
                      : () =>
                          entry.lock
                            ? setTask({ id: entry.id, kind: "switch" })
                            : switchPass(entry.id)
                  }
                />
              </li>
            );
          })}
          <li>
            <KnsTile
              variant="link"
              art="➕"
              title={t("passes.newShort")}
              onActivate={() => newPass()}
            />
          </li>
        </KnsGrid>
        <KnsToggleRow
          label={t("passes.askAtStart")}
          hint={t("passes.askAtStartHint")}
          checked={startAsk}
          onChange={(next) => {
            setAskAtStart(next);
            setStartAskState(next);
          }}
        />
        <KnsActionRow
          label={t("passes.more")}
          action={more ? "▴" : "▾"}
          onAction={() => setMore((open) => !open)}
        />
        {more && (
          <>
            <KnsList>
              {entries.map((entry) => {
                const active = entry.id === activeId;
                const meta = [
                  active ? t("passes.active") : "",
                  entry.lock ? `🔒 ${t("passes.lockedBadge")}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <KnsListItem
                    key={entry.id}
                    focusId={`pass:${entry.id}`}
                    leading={<PassIcon entry={entry} />}
                    title={nameOf(entry)}
                    meta={meta || undefined}
                    trailing={active ? undefined : t("passes.choose")}
                    label={
                      active
                        ? `${nameOf(entry)}: ${t("passes.active")}`
                        : `${nameOf(entry)}: ${t("passes.choose")}`
                    }
                    onActivate={
                      active
                        ? undefined
                        : () =>
                            entry.lock
                              ? setTask({ id: entry.id, kind: "switch" })
                              : switchPass(entry.id)
                    }
                    actions={
                      <>
                        {active && !entry.guest && (
                          <KnsButton
                            variant="quiet"
                            onClick={() =>
                              setTask({
                                id: entry.id,
                                kind: entry.lock ? "clear" : "set",
                              })
                            }
                          >
                            {entry.lock
                              ? t("passes.pinClear")
                              : t("passes.pinSet")}
                          </KnsButton>
                        )}
                        <KnsButton
                          variant="quiet"
                          aria-label={`${t("passes.remove")}: ${nameOf(entry)}`}
                          onClick={() =>
                            entry.lock
                              ? setTask({ id: entry.id, kind: "remove" })
                              : void confirmRemove(entry)
                          }
                        >
                          🗑
                        </KnsButton>
                      </>
                    }
                  />
                );
              })}
            </KnsList>
            {GAME_SERVER && (
              <>
                <KnsActionRow
                  label={t("passes.classLogin")}
                  action="›"
                  onAction={() => {
                    onClose();
                    navigate(paths.classLoginStart);
                  }}
                />
                <KnsActionRow
                  label={t("passes.fetch")}
                  action="›"
                  onAction={() => {
                    onClose();
                    navigate(paths.passFetch);
                  }}
                />
                {entries.some((entry) => !entry.guest) && (
                  <KnsActionRow
                    label={t("passes.send")}
                    action="›"
                    onAction={() => {
                      onClose();
                      navigate(paths.passSend);
                    }}
                  />
                )}
              </>
            )}
            <KnsActionRow
              label={t("passes.guest")}
              hint={t("passes.guestHint")}
              action="›"
              onAction={() => newPass({ guest: true })}
            />
            <KnsActionRow
              label={t("pass.chronik.link")}
              action="›"
              onAction={() => {
                onClose();
                navigate(paths.pass);
              }}
            />
          </>
        )}
      </KnsDialog>
      {task && taskEntry && (
        <PinDialog
          key={`${task.id}:${task.kind}`}
          entry={taskEntry}
          task={task}
          onDone={finishTask}
          onCancel={() => setTask(null)}
        />
      )}
    </>
  );
}

/** Beim ersten Bildschirm einer Sitzung: Pass abgleichen und, falls gewünscht, „Wer spielt?“ fragen. */
let startChecked = false;
export function usePassStartAsk(open: () => void): void {
  useEffect(() => {
    if (startChecked) return;
    startChecked = true;
    syncPassEntry();
    if (takeStartAsk() && passBook.list().length > 0) open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
