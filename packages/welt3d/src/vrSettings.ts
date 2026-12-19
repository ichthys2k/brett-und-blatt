/*
 * Einstellungen des Laufens in VR (#2063): Gleiten oder Teleport, Drehen, Abdunklung, Arme, Ich-Ansicht. Je Gerät gespeichert
 * unter `brett-und-blatt:welt-vr-gehen` und für alle Welten gemeinsam. Ohne three-Code (unter `./vr-einstellungen`), damit
 * auch Menüseiten, die die Bühne erst später nachladen, die Einstellung ohne three lesen und schreiben können.
 */
import { useCallback, useState } from 'react';
import { DEFAULT_VR_LOCOMOTION, VR_LOCOMOTION_KEY, parseVrLocomotion, serializeVrLocomotion, type VrLocomotionSettings } from './light/vrLocomotion';

/** Einstellungen des Laufens in VR; Änderungen werden je Gerät gespeichert und gelten in allen Welten. */
export function useVrLocomotionSettings(): [VrLocomotionSettings, (patch: Partial<VrLocomotionSettings>) => void] {
  const [settings, setSettings] = useState<VrLocomotionSettings>(() => {
    try {
      return parseVrLocomotion(typeof window === 'undefined' ? null : window.localStorage.getItem(VR_LOCOMOTION_KEY));
    } catch {
      return { ...DEFAULT_VR_LOCOMOTION };
    }
  });
  const patch = useCallback((p: Partial<VrLocomotionSettings>) => {
    setSettings((cur) => {
      const next = { ...cur, ...p };
      try {
        window.localStorage.setItem(VR_LOCOMOTION_KEY, serializeVrLocomotion(next));
      } catch {
        // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
      }
      return next;
    });
  }, []);
  return [settings, patch];
}
