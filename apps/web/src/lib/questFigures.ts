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
import oskar from '../assets/figuren/oskar.webp';
import oskarGanz from '../assets/figuren/oskar-ganz.webp';
import emil from '../assets/figuren/emil.webp';
import emilGanz from '../assets/figuren/emil-ganz.webp';
import paula from '../assets/figuren/paula.webp';
import paulaGanz from '../assets/figuren/paula-ganz.webp';
import hedda from '../assets/figuren/hedda.webp';
import heddaGanz from '../assets/figuren/hedda-ganz.webp';
import dora from '../assets/figuren/dora.webp';
import doraGanz from '../assets/figuren/dora-ganz.webp';
import schafigel from '../assets/figuren/schafigel.webp';
import schafigelGanz from '../assets/figuren/schafigel-ganz.webp';
import biene from '../assets/figuren/biene.webp';
import bieneGanz from '../assets/figuren/biene-ganz.webp';
import minka from '../assets/figuren/minka.webp';
import minkaGanz from '../assets/figuren/minka-ganz.webp';
import pepper from '../assets/figuren/pepper.webp';
import pepperGanz from '../assets/figuren/pepper-ganz.webp';
import kapitaenin from '../assets/figuren/kapitaenin.webp';
import kapitaeninGanz from '../assets/figuren/kapitaenin-ganz.webp';
import quak from '../assets/figuren/quak.webp';
import quakGanz from '../assets/figuren/quak-ganz.webp';
import raven from '../assets/figuren/raven.webp';
import ravenGanz from '../assets/figuren/raven-ganz.webp';

/*
 * Gemalte Bilder und Stimmen der Figuren in den Geschichten (Auswahl vom 27.12.2026). Die Aufnahmen liegen im
 * Klang-Repo unter `quests/`, benannt nach Figur und Schlüssel der Zeile; eine geänderte Zeile bleibt bis zur
 * neuen Aufnahme stumm. Wer hier fehlt, erscheint wie bisher nur mit Namen.
 */
export interface QuestFigure {
  key: string;
  portrait?: string;
  full?: string;
}

export const QUEST_FIGURES: Readonly<Record<string, QuestFigure>> = {
  // Noch ohne gemaltes Bild.
  'Stallmeisterin Luchs': { key: 'luchs' },
  'Baumeister Biber': { key: 'biber', portrait: biber, full: biberGanz },
  'Bäckerin Gans': { key: 'gans', portrait: gans, full: gansGanz },
  'Emmi Eichhorn': { key: 'emmi', portrait: emmi, full: emmiGanz },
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
  'Otter Oskar': { key: 'oskar', portrait: oskar, full: oskarGanz },
  'Ente Emil': { key: 'emil', portrait: emil, full: emilGanz },
  'Eule Paula': { key: 'paula', portrait: paula, full: paulaGanz },
  'Hase Hedda': { key: 'hedda', portrait: hedda, full: heddaGanz },
  'Dachs Dora': { key: 'dora', portrait: dora, full: doraGanz },
  'Schäfer Igel': { key: 'schafigel', portrait: schafigel, full: schafigelGanz },
  'Gärtnerin Biene': { key: 'biene', portrait: biene, full: bieneGanz },
  'Küsterin Minka': { key: 'minka', portrait: minka, full: minkaGanz },
  'Postman Pepper': { key: 'pepper', portrait: pepper, full: pepperGanz },
  'Kapitänin Schildkröte': { key: 'kapitaenin', portrait: kapitaenin, full: kapitaeninGanz },
  'Professor Quak': { key: 'quak', portrait: quak, full: quakGanz },
  'Mr. Raven': { key: 'raven', portrait: raven, full: ravenGanz },
  // Der Zettel aus dem Glockenkapitel hat kein Gesicht; unterschrieben ist er mit „B.“, er klingt wie Biber.
  'Auf dem Zettel': { key: 'zettel' },
  // Die Figuren der Hochalb-Aufträge haben schon eine Stimme, aber noch kein gemaltes Bild.
  'Wegwartin Gams': { key: 'gams' },
  'Bergführer Kolk': { key: 'kolk' },
  'Wetterfrosch Fridolin': { key: 'fridolin' },
  'Rangerin Senta': { key: 'senta' },
  'Professorin Uhu': { key: 'uhu' },
  'Mr. Marmot': { key: 'marmot' },
};
