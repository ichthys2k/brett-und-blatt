/*
 * Die Arbeiter an den Geländeaufträgen der Stadt als Figuren (#2577): Sie stehen, wo die gemeinsame Reihe zuletzt gegraben,
 * geschüttet oder gefällt hat (`LiveDigWork.crew`), laufen dorthin und bücken sich bei der Arbeit. Nur Anzeige, nichts davon
 * wird gesichert oder gerechnet.
 */
import type { LiveDigWork } from '@brett-und-blatt/graben';
import { CELL_M, heightAt } from '@brett-und-blatt/gelaende';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { Koerper } from '../echazwerk/haeuser';

/** Mehr Figuren als eine Stadt Arbeiter hat braucht es nie. */
const MOST = 8;
const SCALE = 1.25;
/** So weit neben der Stelle steht jemand, damit die Figuren nicht ineinander stecken. */
const BESIDE: readonly (readonly [number, number])[] = [[-1, 0.3], [1, -0.3], [0.3, 1], [-0.3, -1], [-1, -0.9], [1, 0.9], [-0.9, 1], [0.9, -1]];
const STEP_M_PER_S = 6;

/** Wie die Träger der Fabrik, aber mit Beinen und mit der Schaufel in den Händen. */
function digger() {
  const k = new Koerper();
  for (const z of [-0.12, 0.12]) k.quader(0, 0, z, 0.17, 0.68, 0.17, '#4a3a30');
  k.quader(0, 0.68, 0, 0.3, 0.62, 0.46, '#c9502f');
  k.quader(0.02, 1.32, 0, 0.3, 0.3, 0.3, '#e8b48c');
  k.quader(0.02, 1.62, 0, 0.44, 0.07, 0.44, '#c99a5b');
  k.quader(0.36, 0.28, 0.14, 0.08, 0.9, 0.08, '#8a5a2b');
  k.quader(0.44, 0.1, 0.14, 0.3, 0.2, 0.24, '#8f959c');
  return k.fertig();
}

interface Figure {
  x: number;
  z: number;
  heading: number;
}

export function CrewFigures({ work }: { work: LiveDigWork }) {
  const mesh = useMemo(() => {
    const made = new InstancedMesh(digger(), new MeshLambertMaterial({ vertexColors: true }), MOST);
    made.frustumCulled = false;
    made.count = 0;
    return made;
  }, []);
  useEffect(() => () => {
    mesh.geometry.dispose();
    (mesh.material as MeshLambertMaterial).dispose();
    mesh.dispose();
  }, [mesh]);
  const figures = useMemo<Figure[]>(() => [], []);
  const scratch = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), tilt: new Quaternion(), at: new Vector3(), size: new Vector3(), up: new Vector3(0, 1, 0), side: new Vector3(0, 0, 1) }), []);

  useFrame(({ clock }, dt) => {
    const jobs = work.crew;
    const count = Math.min(jobs.length, MOST);
    figures.length = count;
    const { m, q, tilt, at, size, up, side } = scratch;
    for (let n = 0; n < count; n++) {
      const job = jobs[n]!;
      const [dx, dz] = BESIDE[n]!;
      const [tx, tz] = [job.i * CELL_M + dx, job.j * CELL_M + dz];
      const figure = (figures[n] ??= { x: tx, z: tz, heading: 0 });
      const [x, z] = [tx - figure.x, tz - figure.z];
      const away = Math.hypot(x, z);
      // Weit weg (anderer Auftrag): gleich dort auftauchen statt quer durch das Land zu laufen.
      const walk = away > 30 ? away : Math.min(away, STEP_M_PER_S * dt);
      if (away > 0) {
        figure.x += (x / away) * walk;
        figure.z += (z / away) * walk;
      }
      const walking = away > 0.05;
      figure.heading = walking ? Math.atan2(-z, x) : Math.atan2(-(job.j * CELL_M - figure.z), job.i * CELL_M - figure.x);
      const beat = clock.elapsedTime * 7 + n * 1.7;
      const bend = walking ? 0 : Math.max(0, Math.sin(beat)) * 0.55;
      q.setFromAxisAngle(up, figure.heading).multiply(tilt.setFromAxisAngle(side, -bend));
      at.set(figure.x, heightAt(work, figure.x, figure.z) + (walking ? Math.abs(Math.sin(beat)) * 0.08 : 0), figure.z);
      mesh.setMatrixAt(n, m.compose(at, q, size.setScalar(SCALE)));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={mesh} />;
}
