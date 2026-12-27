import baerbel from '../assets/figuren/baerbel.webp';
import baerbelGanz from '../assets/figuren/baerbel-ganz.webp';
import berta from '../assets/figuren/berta.webp';
import bertaGanz from '../assets/figuren/berta-ganz.webp';
import biber from '../assets/figuren/biber.webp';
import biberGanz from '../assets/figuren/biber-ganz.webp';
import dachs from '../assets/figuren/dachs.webp';
import dachsGanz from '../assets/figuren/dachs-ganz.webp';
import emmi from '../assets/figuren/emmi.webp';
import emmiGanz from '../assets/figuren/emmi-ganz.webp';
import ente from '../assets/figuren/ente.webp';
import enteGanz from '../assets/figuren/ente-ganz.webp';
import eule from '../assets/figuren/eule.webp';
import euleGanz from '../assets/figuren/eule-ganz.webp';
import fuchs from '../assets/figuren/fuchs.webp';
import fuchsGanz from '../assets/figuren/fuchs-ganz.webp';
import gans from '../assets/figuren/gans.webp';
import gansGanz from '../assets/figuren/gans-ganz.webp';
import haendlerin from '../assets/figuren/haendlerin.webp';
import haendlerinGanz from '../assets/figuren/haendlerin-ganz.webp';
import hase from '../assets/figuren/hase.webp';
import haseGanz from '../assets/figuren/hase-ganz.webp';
import igel from '../assets/figuren/igel.webp';
import igelGanz from '../assets/figuren/igel-ganz.webp';
import mats from '../assets/figuren/mats.webp';
import matsGanz from '../assets/figuren/mats-ganz.webp';
import mimi from '../assets/figuren/mimi.webp';
import mimiGanz from '../assets/figuren/mimi-ganz.webp';
import otti from '../assets/figuren/otti.webp';
import ottiGanz from '../assets/figuren/otti-ganz.webp';
import reiher from '../assets/figuren/reiher.webp';
import reiherGanz from '../assets/figuren/reiher-ganz.webp';
import spatz from '../assets/figuren/spatz.webp';
import spatzGanz from '../assets/figuren/spatz-ganz.webp';
import specht from '../assets/figuren/specht.webp';
import spechtGanz from '../assets/figuren/specht-ganz.webp';

/*
 * Gemalte Bilder und Stimmen der Figuren in den Geschichten (Auswahl vom 27.12.2026). Die Aufnahmen liegen im
 * Klang-Repo unter `quests/`, benannt nach Figur und Schlüssel der Zeile; eine geänderte Zeile bleibt bis zur
 * neuen Aufnahme stumm. Wer hier fehlt, erscheint wie bisher nur mit Namen.
 */
export interface QuestFigure {
  key: string;
  portrait: string;
  full: string;
  /** Noch keine Stimme gewählt. */
  silent?: boolean;
}

export const QUEST_FIGURES: Readonly<Record<string, QuestFigure>> = {
  'Baumeister Biber': { key: 'biber', portrait: biber, full: biberGanz },
  'Bäckerin Gans': { key: 'gans', portrait: gans, full: gansGanz },
  'Emmi Eichhorn': { key: 'emmi', portrait: emmi, full: emmiGanz, silent: true },
  'Herr Igel': { key: 'igel', portrait: igel, full: igelGanz },
  'Küsterin Eule': { key: 'eule', portrait: eule, full: euleGanz },
  'Maus Mimi': { key: 'mimi', portrait: mimi, full: mimiGanz },
  'Müller Dachs': { key: 'dachs', portrait: dachs, full: dachsGanz },
  'Händlerin Maus': { key: 'haendlerin', portrait: haendlerin, full: haendlerinGanz },
  'Frau Ente': { key: 'ente', portrait: ente, full: enteGanz },
  'Briefträger Hase': { key: 'hase', portrait: hase, full: haseGanz },
  'Biberin Berta': { key: 'berta', portrait: berta, full: bertaGanz },
  'Fährfrau Otti': { key: 'otti', portrait: otti, full: ottiGanz },
  'Landvermesserin Fuchs': { key: 'fuchs', portrait: fuchs, full: fuchsGanz },
  'Spatz Sprosse': { key: 'spatz', portrait: spatz, full: spatzGanz },
  'Reiher Rudi': { key: 'reiher', portrait: reiher, full: reiherGanz },
  'Specht Pauli': { key: 'specht', portrait: specht, full: spechtGanz },
  'Maulwurf Mats': { key: 'mats', portrait: mats, full: matsGanz },
  'Wirtin Bärbel': { key: 'baerbel', portrait: baerbel, full: baerbelGanz },
};
