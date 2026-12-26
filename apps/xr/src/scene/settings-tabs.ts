/**
 * Die Einstellungen im Fenster über dem Tisch („↕ Tisch“), in Reiter gegliedert: Tisch, Bewegen,
 * Hände & Spielzeug, Ton. Ohne three.js, Test `tests/xr-einstellungen.test.ts`.
 */
import { getAudioSettings, nextSpeechMode, setAudioSettings, speechMode } from '../audio-settings';
import { fanMode, setFanMode } from '../hand-fan';
import { gesturesEnabled, setGesturesEnabled } from '../gestures';
import { setVibration, vibrationEnabled } from '../haptics';
import { knockStore } from '../knock';
import { getVolume, setVolume } from '../sound';
import { stopSpeech } from '../vorleser';
import { setTableLocked, tableLocked } from '../table-grab';
import { toyStore } from '../toys';
import { getHandedness, getMoveMode, getPosture, getTurnMode, goHome, isAmbienceOn, isAutoTidy, isPerfShown, isVignetteOn, isWristMenuOn, openIntro, setAmbience, setAutoTidy, setHandedness, setMoveMode, setPerfShown, setPosture, setTurnMode, setVignette, setWristMenu } from '../ui-state';
import type { PanelBlock, PanelBtn } from './panel-extra';

export type SettingsTab = 'table' | 'move' | 'hands' | 'sound';

export const SETTINGS_TABS: readonly { id: SettingsTab; label: string }[] = [
  { id: 'table', label: '🪑 Tisch' },
  { id: 'move', label: '🚶 Bewegen' },
  { id: 'hands', label: '🤚 Hände' },
  { id: 'sound', label: '🔊 Ton' },
];

/** Mixed Reality (#370): Tisch auf eine Fläche legen und verkleinern; nur in einer Mixed-Reality-Sitzung vorhanden. */
export interface ViewPlacement {
  placing: boolean;
  placed: boolean;
  percent: number;
  start: () => void;
  cancel: () => void;
  release: () => void;
  bigger: () => void;
  smaller: () => void;
}

export interface ViewAdjust {
  up: () => void;
  down: () => void;
  closer: () => void;
  farther: () => void;
  reset: () => void;
  turnLeft: () => void;
  turnRight: () => void;
}

export interface SettingsContext {
  adjust: ViewAdjust;
  placement?: ViewPlacement;
}

function tableRows({ adjust, placement }: SettingsContext, lines: string[]): PanelBtn[][] {
  const rows: PanelBtn[][] = [
    [
      { label: 'Tisch höher ▲', press: adjust.up },
      { label: 'Tisch tiefer ▼', press: adjust.down },
    ],
    [
      { label: '↺ Tisch drehen', press: adjust.turnLeft },
      { label: 'Tisch drehen ↻', press: adjust.turnRight },
    ],
    [
      { label: 'Tisch näher', press: adjust.closer },
      { label: 'Tisch weiter weg', press: adjust.farther },
    ],
    [
      { label: tableLocked() ? '🔒 Tisch fest' : '✋ Tisch greifbar', press: () => setTableLocked(!tableLocked()), active: !tableLocked() },
      { label: 'Zurücksetzen', press: adjust.reset },
    ],
  ];
  if (placement) {
    if (placement.placing) lines.push('Blick auf eine Fläche, Abzug oder Tippen legt den Tisch ab.');
    rows.push([
      placement.placing ? { label: 'Abbrechen', press: placement.cancel } : { label: 'Auf Fläche legen', press: placement.start, active: placement.placed },
      { label: 'Schweben', press: placement.release, disabled: !placement.placed },
    ]);
    rows.push([
      { label: 'Tisch kleiner', press: placement.smaller },
      { label: `Größe ${placement.percent} %`, press: () => {}, disabled: true },
      { label: 'Tisch größer', press: placement.bigger },
    ]);
  }
  return rows;
}

/** Bewegen (T2, #909): Teleport oder stufenlos, Drehen, Vignette, Haltung, zurück zum Platz. */
function moveRows(): PanelBtn[][] {
  return [
    [
      { label: getMoveMode() === 'teleport' ? '🚶 Teleport' : '🚶 Stufenlos', press: () => setMoveMode(getMoveMode() === 'teleport' ? 'smooth' : 'teleport') },
      { label: getTurnMode() === 'snap' ? '↻ in Schritten' : '↻ stufenlos', press: () => setTurnMode(getTurnMode() === 'snap' ? 'smooth' : 'snap') },
    ],
    [
      { label: isVignetteOn() ? '◐ Vignette' : 'ohne Vignette', press: () => setVignette(!isVignetteOn()), active: isVignetteOn() },
      { label: getPosture() === 'sitting' ? '🪑 Sitzen' : '🧍 Stehen', press: () => setPosture(getPosture() === 'sitting' ? 'standing' : 'sitting') },
    ],
    [{ label: '↩ Zurück zum Platz', press: () => goHome() }],
  ];
}

/** Hände und Spielzeug: Händigkeit, Gesten, Handgelenk-Menü, Fächer, Umwerfen und Aufräumen (T7, #914). */
function handRows(): PanelBtn[][] {
  return [
    [
      { label: getHandedness() === 'right' ? '🤚 Rechtshänder' : '🤚 Linkshänder', press: () => setHandedness(getHandedness() === 'right' ? 'left' : 'right') },
      { label: gesturesEnabled() ? '👍 Gesten an' : 'Gesten aus', press: () => setGesturesEnabled(!gesturesEnabled()), active: gesturesEnabled() },
    ],
    [
      { label: isWristMenuOn() ? '⌚ Handgelenk-Menü an' : 'Handgelenk-Menü aus', press: () => setWristMenu(!isWristMenuOn()), active: isWristMenuOn() },
      { label: fanMode() === 'hand' ? '🃏 Fächer an der Hand' : '🃏 Fächer am Tisch', press: () => setFanMode(fanMode() === 'hand' ? 'table' : 'hand'), active: fanMode() === 'hand' },
    ],
    [
      { label: '👊 Auf den Tisch hauen', press: () => knockStore.bump() },
      { label: '🧹 Aufräumen', press: () => (knockStore.tidy(), toyStore.tidy()) },
    ],
    [
      { label: isAutoTidy() ? '🧹 Von selbst aufräumen' : 'Aufräumen nur per Knopf', press: () => setAutoTidy(!isAutoTidy()), active: isAutoTidy() },
      { label: '❓ Tasten zeigen', press: openIntro },
    ],
  ];
}

const SPEECH_LABEL = { off: '🗣 Vorlesen aus', button: '🗣 Vorlesen: Knopf', auto: '🗣 Vorlesen: von selbst' } as const;

/** Musik lauter oder leiser in Schritten von 10 %; dabei geht sie an. */
function musicStep(step: number): void {
  const next = Math.round(Math.min(1, Math.max(0.1, getAudioSettings().music + step)) * 20) / 20;
  setAudioSettings({ music: next, musicOff: false });
}

function soundRows(): PanelBtn[][] {
  const volume = getVolume();
  const { music, musicOff } = getAudioSettings();
  return [
    [
      { label: '🔈 leiser', press: () => setVolume(volume - 0.1) },
      { label: volume > 0 ? `Ton ${Math.round(volume * 100)} %` : 'Ton aus', press: () => setVolume(volume > 0 ? 0 : 0.7), active: volume > 0 },
      { label: '🔊 lauter', press: () => setVolume(volume + 0.1) },
    ],
    [
      { label: '🎵 leiser', press: () => musicStep(-0.1) },
      { label: musicOff ? 'Musik aus' : `Musik ${Math.round(music * 100)} %`, press: () => setAudioSettings({ musicOff: !musicOff }), active: !musicOff },
      { label: '🎵 lauter', press: () => musicStep(0.1) },
    ],
    [{ label: SPEECH_LABEL[speechMode()], press: () => (stopSpeech(), setAudioSettings({ speechMode: nextSpeechMode(speechMode()) })), active: speechMode() !== 'off' }],
    [
      { label: isAmbienceOn() ? '🔥 Raumklang an' : 'Raumklang aus', press: () => setAmbience(!isAmbienceOn()), active: isAmbienceOn() },
      { label: vibrationEnabled() ? '📳 Vibration an' : 'Vibration aus', press: () => setVibration(!vibrationEnabled()), active: vibrationEnabled() },
    ],
    [{ label: isPerfShown() ? '📊 Leistungsanzeige an' : 'Leistungsanzeige aus', press: () => setPerfShown(!isPerfShown()), active: isPerfShown() }],
  ];
}

/** Die ganze Seite: Reiterzeile zuerst, darunter die Knöpfe des gewählten Reiters. */
export function settingsBlock(tab: SettingsTab, setTab: (tab: SettingsTab) => void, context: SettingsContext): PanelBlock {
  const lines: string[] = ['Einstellungen'];
  const rows: PanelBtn[][] = [SETTINGS_TABS.map((t) => ({ label: t.label, press: () => setTab(t.id), active: t.id === tab }))];
  if (tab === 'table') {
    rows.push(...tableRows(context, lines));
    lines.push('Neu ausrichten: Meta-Taste halten.');
  } else rows.push(...(tab === 'move' ? moveRows() : tab === 'hands' ? handRows() : soundRows()));
  return { lines, rows };
}
